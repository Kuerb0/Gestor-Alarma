// node tests/test_juego.js  → debe acabar en "TEST OK"
// Tiempo de juego: suma de hoy y de la semana, límites, cuándo se avisa, y qué rutas reconoce el vigía como juego.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const J = require('../juego'), Cat = require('../categorias_uso'), { crear } = require('../uso');
const M = 6e4, H = 36e5, en = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(); // 21-12-2026 = lunes
const tr = (i, min, d = 'Factorio', extra = {}) => ({ i, f: i + min * M, n: 'a', exe: 'f.exe', d: 'x', j: d, ...extra });

{ // semana de lunes a domingo
  assert.deepStrictEqual(J.claves(en(27, 23)), { d: '2026-12-27', s: '2026-12-21' });
  assert.deepStrictEqual(J.claves(en(21, 0)), { d: '2026-12-21', s: '2026-12-21' });
  assert.deepStrictEqual(J.claves(en(28, 0)), { d: '2026-12-28', s: '2026-12-28' });
}
{ // qué cuenta como juego: detectado o puesto a mano en «Juegos»; una regla del usuario manda; los lanzadores no son jugar
  const cfg = Cat.porDefecto(), es = t => J.esJuego(t, Cat.clasificar(t, cfg));
  assert.ok(es(tr(0, 1))); assert.strictEqual(Cat.clasificar(tr(0, 1), cfg), 'Juegos');
  assert.ok(!es({ n: 'a', exe: 'foo.exe', d: 'Foo' })); assert.ok(!es({ n: 'a', exe: 'steam.exe', d: 'Steam' }));
  assert.ok(!es(tr(0, 1, 'X', { n: 's' })), 'en segundo plano no se juega');
  cfg.reglas.push({ campo: 'exe', op: 'es', valor: 'f.exe', cat: 'Herramientas' }); assert.ok(!es(tr(0, 1)));
  const sin = { categorias: [{ nombre: Cat.SIN, color: '#555a66' }], reglas: [] }; assert.ok(es(tr(0, 1)) === false && J.esJuego(tr(0, 1), Cat.clasificar(tr(0, 1), sin)), 'sin la categoría Juegos también cuenta');
}
{ // sumas: ayer cuenta en la semana, el domingo anterior no, y un tramo que cruza la medianoche se reparte
  const l = [tr(en(20, 12), 60), tr(en(24, 12), 60, 'CK3'), tr(en(26, 23, 50), 20), tr(en(27, 10), 30, 'CK3'), tr(en(27, 11), 15)];
  const r = J.resumen(l, {}, en(27, 12));
  assert.strictEqual(r.hoy, 55 * M); assert.strictEqual(r.semana, 125 * M);
  assert.deepStrictEqual(r.juegos, [{ d: 'CK3', ms: 30 * M }, { d: 'Factorio', ms: 25 * M }]);
  assert.strictEqual(r.limHoy, null); assert.strictEqual(r.limSem, null); assert.strictEqual(r.jugando, null);
  assert.strictEqual(J.resumen(l, {}, en(27, 12), tr(en(27, 11), 60)).jugando, 'Factorio');
}
{ // límites: valen para ese día o esa semana; al siguiente quedan solo como sugerencia
  let e = J.ponLimite({}, 'dia', 120, en(27, 10)); e = J.ponLimite(e, 'semana', 600, en(27, 10));
  let r = J.resumen([], e, en(27, 12)); assert.strictEqual(r.limHoy, 120); assert.strictEqual(r.limSem, 600);
  r = J.resumen([], e, en(28, 12)); assert.strictEqual(r.limHoy, null); assert.strictEqual(r.limSem, null); assert.strictEqual(r.sugHoy, 120); assert.strictEqual(r.sugSem, 600);
  assert.strictEqual(J.resumen([], J.ponLimite(e, 'dia', 0, en(27, 11)), en(27, 12)).limHoy, 0, '0 = sin límite');
  assert.strictEqual(J.resumen([], J.ponLimite({}, 'dia', 9999, en(27, 11)), en(27, 12)).limHoy, 1440);
  for (const m of [NaN, 'x', null, -5]) assert.deepStrictEqual(J.ponLimite(e, 'dia', m, en(27, 11)), e);
  assert.deepStrictEqual(J.ponLimite(e, 'otro', 5, en(27, 11)), e);
  assert.deepStrictEqual(J.sanear('basura'), J.sanear({})); assert.strictEqual(J.sanear({ limites: { '2026-12-27': 'x' } }).limites['2026-12-27'], undefined);
}
{ // avisos
  const t = en(27, 12), rev = (min, e, jugando = 'CK3', ahora = t) => J.revisar({ ...J.resumen([tr(ahora - min * M, min)], e, ahora), jugando }, e, ahora);
  let x = rev(0.5, {}); assert.deepStrictEqual(x.avisos, [], 'el primer minuto no pregunta');
  x = rev(2, {}); assert.deepStrictEqual(x.avisos, ['limite']);
  assert.deepStrictEqual(rev(5, x.est).avisos, [], 'solo pregunta una vez al día');
  assert.deepStrictEqual(rev(2, {}, null).avisos, [], 'sin jugar no pregunta');
  let e = J.ponLimite(x.est, 'dia', 60, t);
  assert.deepStrictEqual(rev(59, e).avisos, []);
  x = rev(60, e); assert.deepStrictEqual(x.avisos, ['dia']); assert.deepStrictEqual(rev(70, x.est).avisos, [], 'solo avisa una vez');
  e = J.ponLimite(x.est, 'dia', 90, t); assert.deepStrictEqual(rev(80, e).avisos, []); x = rev(91, e); assert.deepStrictEqual(x.avisos, ['dia'], 'ampliar el límite vuelve a avisar');
  assert.deepStrictEqual(rev(95, J.ponLimite(x.est, 'dia', 30, t)).avisos, [], 'bajarlo después no repite');
  e = J.ponLimite(J.ponLimite({}, 'dia', 60, t), 'semana', 60, t); assert.deepStrictEqual(rev(61, e).avisos, ['dia', 'semana']);
  assert.deepStrictEqual(rev(300, J.ponLimite({}, 'dia', 0, t)).avisos, [], 'sin límite no avisa');
  assert.deepStrictEqual(rev(61, e, null).avisos, [], 'fuera del juego no molesta');
}
{ // uso.js guarda el nombre del juego y sabe si el vigía sigue vivo
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'juego-test-')), t0 = en(27, 10), u = crear({ dir, ahora: () => t0 });
  assert.ok(!u.vivo(t0));
  u.entrada(JSON.stringify({ k: 'a', exe: 'ck3.exe', d: 'ck3', t: 'CK3', i: false, j: 'Crusader Kings III' }), t0);
  assert.strictEqual(u.abiertos(t0 + 5e3)[0].j, 'Crusader Kings III'); assert.ok(u.vivo(t0 + 5e3)); assert.ok(!u.vivo(t0 + H), 'tras una suspensión lo abierto no cuenta');
  u.cerrar(t0 + 10e3); assert.strictEqual(u.leerDias('20261227', '20261227')[0].j, 'Crusader Kings III');
  fs.rmSync(dir, { recursive: true, force: true });
}
if (process.platform === 'win32') { // la función real del vigía con rutas inventadas (la lista de juegos de Windows, también inventada)
  const ps = fs.readFileSync(path.join(__dirname, '..', 'pantalla_completa.ps1'), 'utf8').replace(/\r\n/g, '\n'), f = /function Juego\([\s\S]*?\n}/.exec(ps)[0];
  const casos = [['C:\\Steam\\steamapps\\common\\Crusader Kings III\\binaries\\ck3.exe', 'Crusader Kings III'], ['C:\\Steam\\steamapps\\common\\wallpaper_engine\\ui.exe', '-'], ['C:\\XboxGames\\Halo\\Content\\h.exe', 'Halo'],
    ['C:\\Program Files\\Epic Games\\Launcher\\Portal\\l.exe', '-'], ['C:\\Riot Games\\Riot Client\\r.exe', '-'], ['C:\\curseforge\\minecraft\\Install\\javaw.exe', 'Minecraft'], ['C:\\Otra\\javaw.exe', '-'], ['C:\\Juegos\\suelto.exe', 'desc'], ['C:\\Windows\\explorer.exe', '-']];
  const guion = `$ProgressPreference='SilentlyContinue'\n$juegos = @{}\nfunction Datos($r, $p) { @{ d = 'desc' } }\nfunction JuegosDeWindows { @('C:\\curseforge\\minecraft\\Install\\javaw.exe', 'C:\\juegos\\SUELTO.exe') }\n${f}\n` + casos.map(([r]) => `$x = Juego '${r}'; if ($x) { $x } else { '-' }`).join('\n');
  const r = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(guion, 'utf16le').toString('base64')], { encoding: 'utf8' }).trim().split(/\r?\n/);
  casos.forEach(([c, v], i) => assert.strictEqual(r[i], v, c));
}
console.log('TEST OK');
