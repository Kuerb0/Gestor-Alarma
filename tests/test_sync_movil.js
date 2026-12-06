const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('../sync_movil');

// registrar: nuevo y cambiado = ahora; igual conserva mod; desaparecido = borrado con ahora
let r = S.registrar([{ id: 'a', texto: 'x', mod: 5 }, { id: 'b', texto: 'y', mod: 6 }, { id: 'c', texto: 'z', mod: 7 }], [{ id: 'a', texto: 'x' }, { id: 'b', texto: 'Y' }, { id: 'd', texto: 'n' }], [], 100);
assert.deepStrictEqual(r.lista.map(x => [x.id, x.mod]), [['a', 5], ['b', 100], ['d', 100]]);
assert.deepStrictEqual(r.borrados, [{ id: 'c', mod: 100 }]);
r = S.registrar([], [{ id: 'c', texto: 'z' }], [{ id: 'c', mod: 100 }], 200); assert.deepStrictEqual(r.borrados, [], 'un id que reaparece deja de estar borrado');

// fecha opcional de la tarea: ponerla o quitarla cuenta como cambio (mod = ahora) y viaja por fusionar
r = S.registrar([{ id: 'a', texto: 'x', mod: 5 }], [{ id: 'a', texto: 'x', fecha: '2026-12-30' }], [], 300); assert.strictEqual(r.lista[0].mod, 300); assert.strictEqual(r.lista[0].fecha, '2026-12-30');
r = S.registrar([{ id: 'a', texto: 'x', fecha: '2026-12-30', mod: 5 }], [{ id: 'a', texto: 'x' }], [], 400); assert.strictEqual(r.lista[0].mod, 400); assert(!('fecha' in r.lista[0]));
assert.strictEqual(S.fusionar([{ id: 'a', texto: 'x', mod: 1 }], [], [{ items: [{ id: 'a', texto: 'x', fecha: '2026-12-30', mod: 9 }], borrados: [] }]).lista[0].fecha, '2026-12-30');

// fusionar: gana el mod más reciente; un borrado más nuevo quita; uno más viejo no
const loc = [{ id: 'a', texto: 'pc', mod: 10, creada: '1' }, { id: 'b', texto: 'pc', mod: 10, creada: '2' }];
const rem = [{ items: [{ id: 'a', texto: 'movil', mod: 20, creada: '1' }, { id: 'n', texto: 'nuevo', mod: 1, creada: '3' }, { id: 'b', texto: 'movil', mod: 5, creada: '2' }], borrados: [{ id: 'z', mod: 9 }] }];
let f = S.fusionar(loc, [], rem);
assert.deepStrictEqual(f.lista.map(x => x.id + ':' + x.texto), ['a:movil', 'b:pc', 'n:nuevo']);
f = S.fusionar(loc, [], [{ items: [], borrados: [{ id: 'a', mod: 30 }, { id: 'b', mod: 3 }] }]);
assert.deepStrictEqual(f.lista.map(x => x.id), ['b'], 'borrado nuevo quita, viejo no');
assert.deepStrictEqual(f.borrados, [{ id: 'a', mod: 30 }]);
f = S.fusionar([{ id: 'a', texto: 'otra vez', mod: 40 }], [{ id: 'a', mod: 30 }], []); assert.strictEqual(f.lista.length, 1, 'recrear gana al borrado viejo');

// ficheros: escribe el propio, lee los de otros, ignora rotos y el suyo
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
assert.strictEqual(S.leerRemotos(path.join(d, 'no')), null, 'sin carpeta → null');
assert.strictEqual(S.escribir(d, { tareas: [{ id: 'a', texto: 't', mod: 1 }], tareas_borradas: [], notas: [], notas_borradas: [] }, 'PC'), true);
assert.strictEqual(S.escribir(d, { tareas: [{ id: 'a', texto: 't', mod: 1 }], tareas_borradas: [], notas: [], notas_borradas: [] }, 'PC'), false, 'sin cambios no reescribe');
fs.writeFileSync(path.join(d, 'nothing-movil.json'), JSON.stringify({ v: 1, tareas: [{ id: 'm', texto: 'del móvil', mod: 2 }, { texto: 'sin id' }], notas: [] }));
fs.writeFileSync(path.join(d, 'nothing-roto.json'), '{');
const L = S.leerRemotos(d, 'PC'); assert.strictEqual(L.length, 1); assert.deepStrictEqual(L[0].tareas.map(x => x.id), ['m']);
fs.rmSync(d, { recursive: true });

// ---- GitHub contra un servidor HTTP local falso (nada de red real)
const http = require('http');
// notas anidadas (campos opcionales padre/titulo/orden): viajan intactos y gana el mod más reciente (un movimiento remoto posterior se impone)
{
  const loc = [{ id: 'h', texto: 'x', creada: 'c', mod: 5, padre: 'a' }];
  const f = S.fusionar(loc, [], [{ items: [{ id: 'h', texto: 'x', creada: 'c', mod: 9, padre: 'b', titulo: 'T', orden: 'alfa-asc' }], borrados: [] }]);
  assert.deepStrictEqual(f.lista, [{ id: 'h', texto: 'x', creada: 'c', mod: 9, padre: 'b', titulo: 'T', orden: 'alfa-asc' }]);
  const g = S.registrar([{ id: 'h', texto: 'x', creada: 'c', mod: 5, padre: 'a' }], [{ id: 'h', texto: 'x', creada: 'c', padre: 'b' }], []);
  assert(g.lista[0].mod > 5 && g.lista[0].padre === 'b', 'mover cambia el mod');
}
(async () => {
  const files = new Map(), peticiones = []; let forzar = 0; // forzar: código de error a devolver
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      peticiones.push({ m: req.method, u: req.url, auth: req.headers.authorization, ua: req.headers['user-agent'], body: b });
      if (forzar) { res.statusCode = forzar; return res.end('{}'); }
      const m = req.url.match(/^\/repos\/([^/]+\/[^/]+)\/contents\/(.*)$/); if (!m || m[1] !== 'Kuerb0/nothing-sync') { res.statusCode = 404; return res.end('{}'); }
      const n = decodeURIComponent(m[2]);
      if (!n) return res.end(JSON.stringify([...files].map(([name, f]) => ({ name, sha: f.sha, type: 'file' })).concat([{ name: 'carpeta', type: 'dir' }, { name: 'README.md', type: 'file' }])));
      if (req.method === 'PUT') { const j = JSON.parse(b), f = files.get(n); if (f && j.sha !== f.sha) { res.statusCode = 409; return res.end('{}'); } files.set(n, { sha: 's' + Date.now() + Math.random(), txt: Buffer.from(j.content, 'base64').toString() }); res.statusCode = f ? 200 : 201; return res.end('{}'); }
      const f = files.get(n); if (!f) { res.statusCode = 404; return res.end('{}'); }
      res.end(/raw/.test(req.headers.accept) ? f.txt : JSON.stringify({ sha: f.sha, content: Buffer.from(f.txt).toString('base64') }));
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const api = 'http://127.0.0.1:' + srv.address().port, base = { repo: 'Kuerb0/nothing-sync', token: 'github_pat_EJEMPLO', api };
  const v1 = o => JSON.stringify({ v: 1, ...o });
  files.set('nothing-movil.json', { sha: 'a', txt: v1({ tareas: [{ id: 'm', texto: 'x', mod: 2 }], notas: [] }) });
  files.set('nothing-roto.json', { sha: 'b', txt: '{' });
  files.set('nothing-PC.json', { sha: 'c', txt: v1({ tareas: [{ id: 'propio' }] }) });
  files.set('otra.json', { sha: 'd', txt: v1({ tareas: [{ id: 'no' }] }) });

  let r = await S.leerRemotosGitHub({ ...base, yo: 'PC' });
  assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.remotos.map(x => x.tareas.map(t => t.id)), [['m']], 'lee ajenos; ignora propio, roto y no-nothing');
  assert.ok(peticiones.every(p => p.auth === 'Bearer github_pat_EJEMPLO' && p.ua === 'Gestor-Alarma'));

  const d1 = { tareas: [{ id: 'a', texto: 't', mod: 1 }], tareas_borradas: [], notas: [], notas_borradas: [] };
  files.delete('nothing-PC.json');
  let w = await S.escribirGitHub({ ...base, d: d1, yo: 'PC' }); assert.deepStrictEqual(w, { ok: true, cambio: true }, 'crea sin sha');
  assert.strictEqual(JSON.parse(peticiones.at(-1).body).sha, undefined);
  w = await S.escribirGitHub({ ...base, d: d1, yo: 'PC' }); assert.strictEqual(w.cambio, false, 'solo cambió t: no escribe');
  w = await S.escribirGitHub({ ...base, d: { ...d1, notas: [{ id: 'n', texto: 'z', mod: 3 }] }, yo: 'PC' }); assert.strictEqual(w.cambio, true, 'actualiza');
  assert.ok(JSON.parse(peticiones.at(-1).body).sha, 'con sha');
  assert.strictEqual(JSON.parse(files.get('nothing-PC.json').txt).notas.length, 1);

  for (const [cod, txt] of [[401, 'Token no válido o sin permiso'], [403, 'Token no válido o sin permiso'], [404, 'Repo no encontrado']]) {
    forzar = cod; r = await S.leerRemotosGitHub({ ...base, yo: 'PC' }); assert.deepStrictEqual(r, { ok: false, estado: txt });
    w = await S.escribirGitHub({ ...base, d: d1, yo: 'PC' }); assert.strictEqual(w.estado, txt);
  }
  forzar = 0; w = await S.escribirGitHub({ ...base, repo: 'otro/repo', d: d1, yo: 'PC' }); assert.strictEqual(w.estado, 'Repo no encontrado');
  // 409 en el PUT: no reintenta, informa
  const fx = async (u, o) => o.method === 'PUT' ? { status: 409, text: async () => '{}' } : fetch(u, o);
  w = await S.escribirGitHub({ ...base, d: { ...d1, notas: [{ id: 'k', mod: 9 }] }, yo: 'PC', fetchFn: fx }); assert.deepStrictEqual(w, { ok: false, cambio: false, estado: 'Error HTTP 409' });
  srv.close();
  r = await S.leerRemotosGitHub({ ...base, yo: 'PC' }); assert.deepStrictEqual(r, { ok: false, estado: 'Sin conexión' });
  console.log('test_sync_movil OK');
})().catch(e => { console.error(e); process.exit(1); });
