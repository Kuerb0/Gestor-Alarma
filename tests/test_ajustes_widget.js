// ajustes_widget.js: limpiaVisual y migrar (datos inventados)
const assert = require('assert'), A = require('../ajustes_widget');
const { limpiaVisual: v, migrar } = A;

assert.strictEqual(A.ACENTOS.length, 8);
assert.deepStrictEqual([A.OPAC_DEF, A.LETRA_MIN, A.LETRA_MAX, A.LETRA_PASO], [85, 70, 200, 5]);
// letra
assert.strictEqual(v({ letra: 100 }).letra, 100);
assert.strictEqual(v({ letra: 70 }).letra, 70);
assert.strictEqual(v({ letra: 200 }).letra, 200);
for (const x of [65, 205, 101, 100.5, '100', NaN, null, true, {}]) assert.strictEqual(v({ letra: x }).letra, null, 'letra ' + String(x));
assert.strictEqual(v({}).letra, null);
// opac
assert.strictEqual(v({ opac: 60 }).opac, 60);
assert.strictEqual(v({ opac: 10 }).opac, 30);
assert.strictEqual(v({ opac: 500 }).opac, 100);
assert.strictEqual(v({ opac: 'x' }).opac, 85);
assert.strictEqual(v({}).opac, 85);
assert.strictEqual(v({ opac: NaN }).opac, 85);
// acento
assert.strictEqual(v({ acento: '#3b82f6' }).acento, '#3b82f6');
assert.strictEqual(v({ acento: '#3B82F6' }).acento, '#3b82f6');
for (const x of ['#123456', 'rojo', 5, null, '']) assert.strictEqual(v({ acento: x }).acento, null);
// entradas raras
assert.deepStrictEqual(v(null), { letra: null, opac: 85, acento: null });
assert.deepStrictEqual(v(7), { letra: null, opac: 85, acento: null });

// migrar
const viejo = { fijado: true, widgets: { a: { x: 10, y: 20, ancho: 300, alto: 150, tema: 'oscuro', estilo: 'nothing', abierto: true, cfg: { tam: 'g', dias: false } }, b: { x: 1, y: 2 }, c: { cfg: { opac: 50 } } } };
const copia = JSON.parse(JSON.stringify(viejo));
const r = migrar(viejo);
assert.deepStrictEqual(viejo, copia, 'no muta la entrada');
assert.strictEqual(r.cambiado, true); assert.strictEqual(r.desde, 1);
assert.strictEqual(r.ajustes.esquema, 2);
assert.deepStrictEqual(r.ajustes.widgets.a, { ...copia.widgets.a, cfg: { tam: 'g', dias: false, opac: 85 } });
assert.ok(!('letra' in r.ajustes.widgets.a.cfg) && !('acento' in r.ajustes.widgets.a.cfg));
assert.deepStrictEqual(r.ajustes.widgets.b, copia.widgets.b);
assert.strictEqual(r.ajustes.widgets.c.cfg.opac, 50, 'no pisa un opac existente');
assert.strictEqual(r.ajustes.fijado, true);
assert.notStrictEqual(r.ajustes, viejo);
// sin widgets
assert.deepStrictEqual(migrar({ fijado: false }).ajustes, { fijado: false, esquema: 2 });
// idempotente
const r2 = migrar(r.ajustes);
assert.strictEqual(r2.cambiado, false); assert.strictEqual(r2.ajustes, r.ajustes); assert.strictEqual(r2.desde, 2);
// entradas raras
for (const x of [null, undefined, 5, 'x', [1]]) { const m = migrar(x); assert.strictEqual(m.ajustes, x); assert.strictEqual(m.cambiado, false); }

console.log('TEST OK');
