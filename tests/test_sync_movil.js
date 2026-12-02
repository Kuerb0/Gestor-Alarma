const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('../sync_movil');

// registrar: nuevo y cambiado = ahora; igual conserva mod; desaparecido = borrado con ahora
let r = S.registrar([{ id: 'a', texto: 'x', mod: 5 }, { id: 'b', texto: 'y', mod: 6 }, { id: 'c', texto: 'z', mod: 7 }], [{ id: 'a', texto: 'x' }, { id: 'b', texto: 'Y' }, { id: 'd', texto: 'n' }], [], 100);
assert.deepStrictEqual(r.lista.map(x => [x.id, x.mod]), [['a', 5], ['b', 100], ['d', 100]]);
assert.deepStrictEqual(r.borrados, [{ id: 'c', mod: 100 }]);
r = S.registrar([], [{ id: 'c', texto: 'z' }], [{ id: 'c', mod: 100 }], 200); assert.deepStrictEqual(r.borrados, [], 'un id que reaparece deja de estar borrado');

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
console.log('test_sync_movil OK');
