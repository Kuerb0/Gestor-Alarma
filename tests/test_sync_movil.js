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
assert.strictEqual(S.leerRemotosGitHub, undefined, 'sin transporte GitHub');
console.log('test_sync_movil OK');
