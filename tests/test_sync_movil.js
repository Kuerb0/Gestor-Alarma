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

// notas anidadas (campos opcionales padre/titulo/orden): viajan intactos y gana el mod más reciente (un movimiento remoto posterior se impone)
{
  const loc = [{ id: 'h', texto: 'x', creada: 'c', mod: 5, padre: 'a' }];
  const f = S.fusionar(loc, [], [{ items: [{ id: 'h', texto: 'x', creada: 'c', mod: 9, padre: 'b', titulo: 'T', orden: 'alfa-asc' }], borrados: [] }]);
  assert.deepStrictEqual(f.lista, [{ id: 'h', texto: 'x', creada: 'c', mod: 9, padre: 'b', titulo: 'T', orden: 'alfa-asc' }]);
  const g = S.registrar([{ id: 'h', texto: 'x', creada: 'c', mod: 5, padre: 'a' }], [{ id: 'h', texto: 'x', creada: 'c', padre: 'b' }], []);
  assert(g.lista[0].mod > 5 && g.lista[0].padre === 'b', 'mover cambia el mod');
}
// carpeta compartida por Syncthing: se ignoran las copias en conflicto, los .tmp, los nombres raros y el propio
{
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const v1 = o => JSON.stringify({ v: 1, ...o });
  fs.writeFileSync(path.join(d, 'nothing-movil.json'), v1({ tareas: [{ id: 'm', texto: 'x', mod: 2 }] }));
  fs.writeFileSync(path.join(d, 'nothing-movil.sync-conflict-20261207-101010-ABCDEFG.json'), v1({ tareas: [{ id: 'conflicto' }] }));
  fs.writeFileSync(path.join(d, 'nothing-otro.json.tmp'), v1({ tareas: [{ id: 'tmp' }] }));
  fs.writeFileSync(path.join(d, '~syncthing~nothing-otro.json.tmp'), v1({ tareas: [{ id: 'st' }] }));
  fs.writeFileSync(path.join(d, 'nothing-PC.json'), v1({ tareas: [{ id: 'propio' }] }));
  fs.writeFileSync(path.join(d, 'otra.json'), v1({ tareas: [{ id: 'no' }] }));
  fs.mkdirSync(path.join(d, '.stfolder'));
  const L = S.leerRemotos(d, 'PC'); assert.deepStrictEqual(L.map(x => x.tareas.map(t => t.id)), [['m']], 'solo nothing-<equipo>.json ajenos');
  assert.strictEqual(S.esAjeno('nothing-Portatil_Mario.json', 'PC'), true);
  assert.strictEqual(S.esAjeno('nothing-PC.json', 'PC'), false);
  assert.strictEqual(S.esAjeno('nothing-movil.sync-conflict-1.json', 'PC'), false);
  // el móvil cambia su fichero → el PC lo lee en el siguiente ciclo; solo cambia `t` → no se reescribe
  const d1 = { tareas: [{ id: 'a', texto: 't', mod: 1 }], tareas_borradas: [], notas: [], notas_borradas: [] };
  assert.strictEqual(S.escribir(d, d1, 'PC'), true);
  assert.strictEqual(S.escribir(d, d1, 'PC'), false, 'solo cambió t: no escribe');
  assert.ok(!fs.existsSync(path.join(d, 'nothing-PC.json.tmp')), 'no deja el .tmp');
  fs.rmSync(d, { recursive: true });
}
// hábitos (campos opcionales v1): sanearRemoto los devuelve (vacíos si faltan), fusionar/registrar los tratan como cualquier lista con id
{
  const sin = S.sanearRemoto({ v: 1, tareas: [] });
  assert.deepStrictEqual([sin.habitos, sin.habitos_borradas, sin.habitos_marcas, sin.habitos_marcas_borradas], [[], [], [], []], 'v1 antiguo sin hábitos → vacíos');
  const con = S.sanearRemoto({ v: 1, habitos: [{ id: 'h1', nombre: 'Leer' }, { nombre: 'sin id' }], habitos_borradas: [{ id: 'h0', mod: 3 }], habitos_marcas: [{ id: 'h1|2026-12-16', e: 'ok' }, { id: 'x'.repeat(81) }], habitos_marcas_borradas: 'roto' });
  assert.deepStrictEqual(con.habitos.map(x => x.id), ['h1']); assert.deepStrictEqual(con.habitos_borradas, [{ id: 'h0', mod: 3 }]);
  assert.deepStrictEqual(con.habitos_marcas.map(x => x.id), ['h1|2026-12-16']); assert.deepStrictEqual(con.habitos_marcas_borradas, []);
  // (b) dos equipos: gana el mod más reciente y el archivado viaja
  const loc = [{ id: 'h1', nombre: 'Leer', periodo: { tipo: 'diaria' }, creada: '2026-12-01', mod: 10 }];
  const rem = [{ items: [{ id: 'h1', nombre: 'Leer', periodo: { tipo: 'diaria' }, creada: '2026-12-01', mod: 20, archivado: true }, { id: 'h2', nombre: 'Correr', periodo: { tipo: 'cada', n: 2 }, creada: '2026-12-02', mod: 1 }], borrados: [] }];
  let f = S.fusionar(loc, [], rem);
  assert.deepStrictEqual(f.lista.map(x => [x.id, !!x.archivado]), [['h1', true], ['h2', false]]);
  f = S.fusionar([{ ...loc[0], nombre: 'Leer más', mod: 30 }], [], rem); assert.strictEqual(f.lista[0].nombre, 'Leer más'); assert.strictEqual(f.lista[0].archivado, undefined, 'el local más nuevo gana también al archivado');
  // (c) marcas: ok vs skip del mismo h|d gana el mod nuevo; quitar = borrado con mod
  const mk = (e, mod) => ({ id: 'h1|2026-12-17', h: 'h1', d: '2026-12-17', e, mod });
  f = S.fusionar([mk('ok', 5)], [], [{ items: [mk('skip', 9)], borrados: [] }]); assert.deepStrictEqual(f.lista.map(x => x.e), ['skip']);
  f = S.fusionar([mk('ok', 9)], [], [{ items: [mk('skip', 5)], borrados: [] }]); assert.deepStrictEqual(f.lista.map(x => x.e), ['ok']);
  f = S.fusionar([mk('ok', 5)], [], [{ items: [], borrados: [{ id: 'h1|2026-12-17', mod: 8 }] }]); assert.deepStrictEqual([f.lista, f.borrados], [[], [{ id: 'h1|2026-12-17', mod: 8 }]], 'quitar gana a la marca vieja');
  f = S.fusionar([mk('ok', 12)], [], [{ items: [], borrados: [{ id: 'h1|2026-12-17', mod: 8 }] }]); assert.strictEqual(f.lista.length, 1, 'una marca posterior gana al borrado');
  // (d) registrar anota como borrada una marca desaparecida
  const g = S.registrar([mk('ok', 5), { id: 'h1|2026-12-18', h: 'h1', d: '2026-12-18', e: 'ok', mod: 5 }], [{ id: 'h1|2026-12-18', h: 'h1', d: '2026-12-18', e: 'ok' }], [], 700);
  assert.deepStrictEqual(g.borrados, [{ id: 'h1|2026-12-17', mod: 700 }]); assert.strictEqual(g.lista[0].mod, 5);
  // escribir acepta los campos nuevos y los lee leerRemotos
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  assert.strictEqual(S.escribir(d, { tareas: [], habitos: loc, habitos_marcas: [mk('ok', 5)] }, 'PC2'), true);
  const L = S.leerRemotos(d, 'otro'); assert.strictEqual(L[0].habitos[0].id, 'h1'); assert.strictEqual(L[0].habitos_marcas[0].e, 'ok');
  fs.rmSync(d, { recursive: true });
}
// marcas con cantidad: `parcial` y `c` viajan por saneado, fusión y escritura/lectura sin perderse
{
  const Hb = require('../habitos');
  const p = { id: 'hq|2026-12-17', h: 'hq', d: '2026-12-17', e: 'parcial', c: 2, mod: 7 }, o = { id: 'hq|2026-12-18', h: 'hq', d: '2026-12-18', e: 'ok', c: 3, mod: 8 };
  const san = S.sanearRemoto({ v: 1, habitos_marcas: [p, o] });
  assert.deepStrictEqual(san.habitos_marcas, [p, o], 'sanearRemoto conserva c, parcial y mod');
  assert.deepStrictEqual(san.habitos_marcas.map(Hb.limpiaMarca), [p, o], 'limpiaMarca los deja igual');
  const f = S.fusionar([], [], [{ items: [p, o], borrados: [] }]);
  assert.deepStrictEqual(f.lista, [p, o], 'fusionar conserva c y mod');
  const gana = S.fusionar([{ ...p, c: 1, mod: 3 }], [], [{ items: [p], borrados: [] }]); assert.deepStrictEqual(gana.lista, [p], 'gana el mod nuevo con su c');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  assert.strictEqual(S.escribir(d, { tareas: [], habitos_marcas: [p, o] }, 'PC3'), true);
  assert.deepStrictEqual(S.leerRemotos(d, 'otro')[0].habitos_marcas, [p, o], 'escribir/leer conserva c y mod');
  fs.rmSync(d, { recursive: true });
  const g = S.registrar([p], [{ ...p, c: 3 }], [], 700); assert.deepStrictEqual([g.lista[0].c, g.lista[0].mod], [3, 700], 'cambiar solo c cuenta como cambio (mod nuevo)');
  assert.strictEqual(S.registrar([p], [{ ...p }], [], 700).lista[0].mod, 7, 'sin cambios conserva el mod');
}
assert.strictEqual(S.leerRemotosGitHub, undefined, 'sin transporte GitHub');

// revisión: el tope de la fusión es un parámetro (las marcas de hábitos no deben recortarse a 500) y los ids de marca largos viajan
{
  const muchas = Array.from({ length: 501 }, (_, i) => ({ id: 'h|' + i, mod: 1 }));
  assert.strictEqual(S.fusionar(muchas, [], []).lista.length, 500, 'tope por defecto 500');
  assert.strictEqual(S.fusionar(muchas, [], [], 20000).lista.length, 501, 'con tope mayor no se pierde la última');
  const largo = 'x'.repeat(64) + '|2026-12-16';
  assert.strictEqual(S.sanearRemoto({ v: 1, habitos_marcas: [{ id: largo }], habitos: [{ id: largo }] }).habitos_marcas.length, 1, 'marca con h de 64 caracteres');
  assert.strictEqual(S.sanearRemoto({ v: 1, habitos: [{ id: largo }] }).habitos.length, 0, 'un hábito sigue limitado a 64');
}
// reloj adelantado en otro equipo: editar algo con `mod` del futuro lo deja justo por encima, así gana al fusionar
{
  const ahora = 1e12, fut = ahora + 30 * 86400000;
  const r = S.registrar([{ id: 'a', texto: 'x', mod: fut }, { id: 'b', mod: fut }], [{ id: 'a', texto: 'y' }], [], ahora);
  assert.strictEqual(r.lista[0].mod, fut + 1, 'edición tras mod futuro');
  assert.strictEqual(r.borrados[0].mod, fut + 1, 'borrado tras mod futuro');
  assert.strictEqual(S.fusionar(r.lista, r.borrados, [{ items: [{ id: 'a', texto: 'x', mod: fut }, { id: 'b', mod: fut }], borrados: [] }]).lista.map(x => x.texto).join(), 'y');
  assert.strictEqual(S.registrar([{ id: 'c', texto: 'x', mod: 5 }], [{ id: 'c', texto: 'z' }], [], ahora).lista[0].mod, ahora, 'sin futuro: ahora');
}
// límites del móvil: ids de hasta 260, gana el mod más reciente, borrado y remotos antiguos sin los campos
{
  const sin = S.sanearRemoto({ v: 1 }); assert.deepStrictEqual([sin.limites_movil, sin.limites_movil_borradas], [[], []]);
  const id = 'app:' + 'x'.repeat(256), l = (nombre, mod, i = id) => ({ id: i, nombre, plan: [1, 0, 0, 0, 0, 0, 0], mod });
  const san = S.sanearRemoto({ v: 1, limites_movil: [l('a', 9), l('no', 9, id + 'x')], limites_movil_borradas: [{ id, mod: 3 }, { id: id + 'x', mod: 3 }] });
  assert.deepStrictEqual([san.limites_movil, san.limites_movil_borradas], [[l('a', 9)], [{ id, mod: 3 }]]);
  let f = S.fusionar([l('pc', 5)], [], [{ items: san.limites_movil, borrados: [] }]); assert.deepStrictEqual(f.lista, [l('a', 9)]);
  f = S.fusionar([l('pc', 12)], [], [{ items: san.limites_movil, borrados: [] }]); assert.deepStrictEqual(f.lista, [l('pc', 12)]);
  f = S.fusionar([l('pc', 5)], [], [{ items: [], borrados: [{ id, mod: 8 }] }]); assert.deepStrictEqual([f.lista, f.borrados], [[], [{ id, mod: 8 }]]);
  // borrado en un móvil con el reloj adelantado y vuelto a poner en el PC: no lo mata el borrado viejo
  const futuro = [{ id, mod: 900 }], rr = S.registrar([], [l('pc', 0)], futuro, 100); assert.strictEqual(rr.lista[0].mod, 901);
  assert.strictEqual(S.fusionar(rr.lista, rr.borrados, [{ items: [], borrados: futuro }]).lista.length, 1);
}
// límites sueltos de un día (`dias`): viajan por escritura, saneado y fusión; en empate de `mod` un remoto de una app antigua no los borra
{
  const U = require('../uso_movil'), id = 'app:com.instagram.android';
  const l = (mod, dias) => ({ id, nombre: 'Instagram', plan: [1, 2, 3, 4, 5, 6, 7], mod, ...(dias ? { dias } : {}) });
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  assert.strictEqual(S.escribir(d, { limites_movil: [l(9, { '2026-12-23': 0 })] }, 'PC4'), true);
  assert.strictEqual(S.escribir(d, { limites_movil: [l(9, { '2026-12-23': 15 })] }, 'PC4'), true, 'cambiar solo dias reescribe');
  const rem = S.leerRemotos(d, 'otro')[0].limites_movil; fs.rmSync(d, { recursive: true });
  assert.deepStrictEqual(rem.map(U.limpiaLimite), [l(9, { '2026-12-23': 15 })]);
  const f = (loc, r) => S.fusionar([loc], [], [{ items: r, borrados: [] }]).lista;
  assert.deepStrictEqual(f(l(5, { '2026-12-22': 1 }), rem), rem, 'remoto más nuevo gana entero');
  assert.deepStrictEqual(f(l(5, { '2026-12-22': 1 }), [l(6)]), [l(6)], 'también si no trae dias');
  assert.deepStrictEqual(f(l(9, { '2026-12-23': 15 }), [l(9)]), [l(9, { '2026-12-23': 15 })], 'empate: se quedan los locales');
  assert.strictEqual(S.registrar([l(9)], [U.conHoy(l(9), 20, new Date(2026, 11, 23, 12).getTime())], [], 100).lista[0].mod, 100, 'poner el de hoy cuenta como cambio');
}
console.log('test_sync_movil OK');
