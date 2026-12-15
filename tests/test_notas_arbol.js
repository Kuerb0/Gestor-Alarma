const assert = require('assert');
const A = require('../notas_arbol');
const n = (id, o = {}) => ({ id, texto: 't' + id, creada: '2026-01-0' + (o.c || 1), mod: o.m || 0, ...o.x });

// título: propio, primera línea no vacía, o «Sin título»
assert.strictEqual(A.titulo({ titulo: ' Casa ', texto: 'x' }), 'Casa');
assert.strictEqual(A.titulo({ texto: '\n\nHola\nmás' }), 'Hola');
assert.strictEqual(A.titulo({ texto: '  ' }), 'Sin título');
// una tabla no es título: se salta su línea; si solo hay tabla, «Tabla»
assert.strictEqual(A.titulo({ texto: '| a | b |\n| --- | --- |\n| 1 | 2 |\nDespués' }), 'Después');
assert.strictEqual(A.titulo({ texto: '| a | b |\n| --- | --- |' }), 'Tabla');
assert.strictEqual(A.titulo({ texto: 'x'.repeat(200) }).length, 80);

// orden: parse con valor por defecto
assert.deepStrictEqual(A.parseOrden('alfa-asc'), { c: 'alfa', d: 'asc' });
assert.deepStrictEqual(A.parseOrden('basura'), { c: 'crea', d: 'desc' });

// árbol: carpeta → nota → subnota; la raíz usa el orden dado y cada carpeta el suyo
const L = [
  n('a', { c: 1 }), n('b', { c: 2 }),
  n('a1', { c: 1, x: { padre: 'a', titulo: 'Zeta' } }), n('a2', { c: 2, x: { padre: 'a', titulo: 'Alfa' } }),
  n('a2x', { c: 1, x: { padre: 'a2' } }),
];
let f = A.filas(L, {}); // raíz crea-desc: b, a; a sin orden → crea-desc: a2, a1
assert.deepStrictEqual(f.map(x => x.nota.id + ':' + x.nivel), ['b:0', 'a:0', 'a2:1', 'a2x:2', 'a1:1']);
assert.strictEqual(f.find(x => x.nota.id === 'a').hijos, 2);
const L2 = L.map(x => x.id === 'a' ? { ...x, orden: 'alfa-asc' } : x);
assert.deepStrictEqual(A.filas(L2, { ordenRaiz: 'crea-asc' }).map(x => x.nota.id), ['a', 'a2', 'a2x', 'a1', 'b'], 'orden por carpeta (alfabético: Alfa antes que Zeta)');
f = A.filas(L, { plegadas: new Set(['a']) });
assert.deepStrictEqual(f.map(x => x.nota.id), ['b', 'a'], 'plegada oculta hijos');
assert.strictEqual(f[1].plegada, true);

// criterios mod y visto
const M = [n('x', { m: 5 }), n('y', { m: 9 })];
assert.deepStrictEqual(A.ordenar(M, 'mod-desc').map(x => x.id), ['y', 'x']);
assert.deepStrictEqual(A.ordenar(M, 'visto-desc', { x: 100 }).map(x => x.id), ['x', 'y']);

// huérfanas suben a la raíz
const H = [n('p'), n('h', { x: { padre: 'no-existe' } })];
assert.strictEqual(A.padres(H).get('h'), null);
assert.deepStrictEqual(A.filas(H, {}).map(x => x.nivel), [0, 0]);

// ciclos: se cortan en el id menor; nadie desaparece y el resultado no depende del orden
const C = [n('b', { x: { padre: 'c' } }), n('c', { x: { padre: 'a' } }), n('a', { x: { padre: 'b' } }), n('s', { x: { padre: 'a' } })];
for (const l of [C, [...C].reverse()]) {
  const p = A.padres(l);
  assert.strictEqual(p.get('a'), null); assert.strictEqual(p.get('b'), 'c'); assert.strictEqual(p.get('c'), 'a'); assert.strictEqual(p.get('s'), 'a');
  assert.strictEqual(A.filas(l, {}).length, 4);
}
assert.strictEqual(A.padres([n('z', { x: { padre: 'z' } })]).get('z'), null, 'padre = ella misma');

// mover
assert(A.puedeMover(L, 'a1', 'b') && A.puedeMover(L, 'a1', null));
assert(!A.puedeMover(L, 'a', 'a') && !A.puedeMover(L, 'a', 'a2x') && !A.puedeMover(L, 'a1', 'zz') && !A.puedeMover(L, 'zz', null));
let m = A.mover(L, 'a1', 'b'); assert.strictEqual(m.find(x => x.id === 'a1').padre, 'b'); assert.strictEqual(L.find(x => x.id === 'a1').padre, 'a', 'no muta');
m = A.mover(L, 'a1', null); assert(!('padre' in m.find(x => x.id === 'a1')));
assert.strictEqual(A.mover(L, 'a', 'a2x'), L, 'mover a un descendiente no hace nada');

// borrar el subárbol
assert.deepStrictEqual(A.descendientes(L, 'a').sort(), ['a1', 'a2', 'a2x']);
const b = A.borrar(L, 'a'); assert.deepStrictEqual(b.lista.map(x => x.id), ['b']); assert.strictEqual(b.ids.length, 4);
assert.deepStrictEqual(A.borrar(L, 'a2x').lista.length, 4);
console.log('TEST OK');
