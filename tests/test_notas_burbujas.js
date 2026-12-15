// Disposición de la vista «Burbujas» del widget Notas (notas_burbujas.js, pura). Datos inventados.
const assert = require('assert');
const B = require('../notas_burbujas');

const n = (id, texto, extra = {}) => ({ id, texto, creada: '2026-01-0' + id.length + 'T10:00:00', ...extra });

// vacío
assert.deepStrictEqual(B.disponer([]).grupos, [], 'sin notas, sin grupos');

// una raíz con hijos = un grupo con una burbuja por descendiente (también nietos), en orden de árbol
const notas = [
  n('casa', 'Casa'), n('compras', 'Compras', { padre: 'casa' }), n('leche', 'Leche', { padre: 'compras' }), n('grifo', 'Grifo cocina', { padre: 'casa' }),
  n('suelta', 'Llamar al dentista'),
];
const d = B.disponer(notas, { ancho: 340 });
const casa = d.grupos.find(g => g.id === 'casa');
assert.strictEqual(casa.burbujas.length, 3, 'casa: compras, leche y grifo');
assert.deepStrictEqual(casa.burbujas.map(b => b.id).sort(), ['compras', 'grifo', 'leche']);
assert.ok(casa.r > 30 && casa.titulo === 'Casa', 'el grupo envuelve a sus burbujas y lleva su título');
// una raíz sin hijos = grupo suelto de una sola burbuja con su propio id
const suelta = d.grupos.find(g => g.id === 'suelta');
assert.ok(suelta.solo && suelta.burbujas.length === 1 && suelta.burbujas[0].id === 'suelta', 'nota suelta = una burbuja');

// geometría: cada burbuja cae dentro de su grupo, ningún grupo se sale del ancho y los grupos no se pisan
for (const g of d.grupos) {
  for (const b of g.burbujas) assert.ok(Math.hypot(b.cx - g.cx, b.cy - g.cy) + b.r <= g.r + 0.01, `burbuja ${b.id} dentro de ${g.id}`);
  assert.ok(g.cx - g.r >= -0.01 && g.cx + g.r <= d.ancho + 0.01, `grupo ${g.id} dentro del ancho`);
  assert.ok(g.cy - g.r >= -0.01 && g.cy + g.r <= d.alto + 0.01, `grupo ${g.id} dentro del alto`);
}
for (let i = 0; i < d.grupos.length; i++) for (let j = i + 1; j < d.grupos.length; j++) {
  const a = d.grupos[i], b = d.grupos[j];
  assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) >= a.r + b.r - 0.01, `${a.id} y ${b.id} no se pisan`);
}

// muchas hijas: se muestran `max` y la última burbuja es «+N» (no clicable en una nota concreta: lleva el id de la raíz)
const muchas = [n('p', 'Proyecto')];
for (let i = 0; i < 12; i++) muchas.push(n('h' + i, 'Hija ' + i, { padre: 'p' }));
const g = B.disponer(muchas, { max: 8 }).grupos[0];
assert.strictEqual(g.burbujas.length, 8, 'tope de burbujas');
const mas = g.burbujas[g.burbujas.length - 1];
assert.ok(mas.mas === 5 && mas.id === 'p' && mas.lineas.join(' ') === '+5 más', 'la última resume el resto (12 - 7 mostradas)');

// etiquetas: dos líneas como mucho, partidas por el espacio más cercano al medio, y recortadas con «…»
assert.deepStrictEqual(B.lineas('Leche'), ['Leche']);
assert.deepStrictEqual(B.lineas('Reunión lunes'), ['Reunión', 'lunes']);
assert.deepStrictEqual(B.lineas('Correr 3 veces'), ['Correr 3', 'veces']);
const larga = B.lineas('Supercalifragilisticoespialidoso otra palabra enorme sin fin');
assert.ok(larga.length <= 2 && larga.every(l => l.length <= 10) && larga[larga.length - 1].endsWith('…'), 'recorta largo con …');

// un ciclo o un padre inexistente no rompen nada (reutiliza NotasArbol.padres)
const raro = [n('a', 'A', { padre: 'b' }), n('b', 'B', { padre: 'a' }), n('c', 'C', { padre: 'no-existe' })];
assert.strictEqual(B.disponer(raro).grupos.reduce((s, x) => s + (x.solo ? 1 : 1 + x.burbujas.length), 0), 3, 'las 3 notas salen, ninguna se pierde');

console.log('TEST OK');
