// Etiquetas de correo hechas a mano: fusión, pendientes, evaluación del clasificador y listas sugeridas (datos inventados)
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../etiquetas_correo.js');

const c = (id, de, email, asunto, extra = {}) => ({ id, de, email, asunto, fecha: '2026-01-0' + id.slice(-1) + 'T10:00:00', importancia: 1, bandera: false, paraMi: true, ...extra });

test('etiquetar guarda instantánea y no muta; null borra la etiqueta', () => {
  const e0 = {};
  const e1 = E.etiquetar(e0, c('m1', 'Ana', 'ana@ej.es', 'Hola'), true, 100);
  assert.deepEqual(e0, {});
  assert.equal(e1.m1.importante, true);
  assert.equal(e1.m1.mod, 100);
  assert.equal(e1.m1.email, 'ana@ej.es');
  assert.equal(e1.m1.asunto, 'Hola');
  const e2 = E.etiquetar(e1, c('m1', 'Ana', 'ana@ej.es', 'Hola'), false, 200);
  assert.equal(e2.m1.importante, false);
  assert.deepEqual(E.etiquetar(e2, { id: 'm1' }, null, 300), {});
  assert.deepEqual(E.etiquetar(e2, { id: '' }, true, 1), e2); // sin id no hace nada
});

test('limpiar tolera basura', () => {
  assert.deepEqual(E.limpiar(null), {});
  assert.deepEqual(E.limpiar({ a: 1, b: { importante: 'x' }, c: { importante: true, de: 'Z' } }), { c: { importante: true, de: 'Z', email: '', asunto: '', fecha: '', importancia: 1, bandera: false, paraMi: null, mod: 0 } });
});

test('pendientes: los no etiquetados, el más reciente primero', () => {
  const cs = [c('m1', 'A', 'a@x', 'u'), c('m3', 'B', 'b@x', 'v'), c('m2', 'C', 'c@x', 'w')];
  const et = E.etiquetar({}, cs[0], true, 1);
  assert.deepEqual(E.pendientes(cs, et).map(x => x.id), ['m3', 'm2']);
});

test('progreso cuenta etiquetadas, importantes y no', () => {
  let et = E.etiquetar({}, c('m1', 'A', 'a@x', 'u'), true, 1);
  et = E.etiquetar(et, c('m2', 'B', 'b@x', 'v'), false, 2);
  assert.deepEqual(E.progreso(et), { total: 2, importantes: 1, noImportantes: 1 });
});

test('evaluar compara el clasificador con tus etiquetas', () => {
  let et = {};
  et = E.etiquetar(et, c('m1', 'Jefe', 'jefe@x', 'URGENTE: factura'), true, 1); // acierta
  et = E.etiquetar(et, c('m2', 'Tienda', 'no-reply@t', 'Oferta'), false, 2); // acierta
  et = E.etiquetar(et, c('m3', 'Tienda', 'no-reply@t', 'Pedido'), true, 3); // fallo: lo daría por no importante
  et = E.etiquetar(et, c('m4', 'Pepe', 'pepe@x', 'urgente cita'), false, 4); // fallo: falso positivo
  const r = E.evaluar(et, {});
  assert.equal(r.total, 4);
  assert.equal(r.verdaderosPositivos, 1);
  assert.equal(r.falsosPositivos, 1);
  assert.equal(r.falsosNegativos, 1);
  assert.equal(r.verdaderosNegativos, 1);
  assert.equal(r.exactitud, 0.5);
  assert.equal(r.precision, 0.5);
  assert.equal(r.recall, 0.5);
  assert.deepEqual(r.fallos.map(f => f.id).sort(), ['m3', 'm4']);
  assert.ok(r.fallos.every(f => Array.isArray(f.motivos)));
});

test('evaluar sin etiquetas no divide por cero', () => {
  const r = E.evaluar({}, {});
  assert.equal(r.total, 0);
  assert.equal(r.exactitud, null);
  assert.equal(r.precision, null);
  assert.equal(r.recall, null);
});

test('sugerirListas: remitentes siempre importantes o siempre no, con al menos 3', () => {
  let et = {}, n = 0;
  const pon = (de, email, imp, k) => { for (let i = 0; i < k; i++) et = E.etiquetar(et, c('x' + (++n), de, email, 'a' + i), imp, n); };
  pon('Jefe', 'jefe@x', true, 3);
  pon('Spam', 'spam@x', false, 4);
  pon('Mixto', 'mixto@x', true, 2); pon('Mixto', 'mixto@x', false, 1);
  pon('Poco', 'poco@x', true, 2);
  const s = E.sugerirListas(et);
  assert.deepEqual(s.vip, ['jefe@x']);
  assert.deepEqual(s.silenciados, ['spam@x']);
  assert.deepEqual(E.sugerirListas(et, 2).vip.sort(), ['jefe@x', 'poco@x']);
});

test('sugerirListas usa el nombre si no hay correo', () => {
  let et = {};
  for (let i = 1; i <= 3; i++) et = E.etiquetar(et, c('y' + i, 'Banco Sur', '', 'aviso'), true, i);
  assert.deepEqual(E.sugerirListas(et).vip, ['banco sur']);
});

console.log('TEST OK');
