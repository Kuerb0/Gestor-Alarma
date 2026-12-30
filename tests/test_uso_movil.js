// node tests/test_uso_movil.js  → debe acabar en "TEST OK"
// Uso de apps del móvil (uso-movil.json) y sus límites: saneado, resumen de hoy, opciones del selector y sección «Móvil» del widget Juego. Datos inventados.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const U = require('../uso_movil');
const M = 6e4, en = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(); // 21-12-2026 = lunes
const ap = (p, m, extra = {}) => ({ p: 'inv.' + p, d: p.toUpperCase(), m, ...extra });
const PLAN = [10, 20, 30, 40, 50, 60, 0];

{ // sanear: solo v1 con forma; fuera fechas y minutos malos; tope 1440 y textos recortados
  for (const j of [null, 'x', {}, { v: 2, t: 1, dias: {} }, { v: 1, dias: {} }, { v: 1, t: 1 }, { v: 1, t: 1, dias: [] }]) assert.strictEqual(U.sanear(j), null, JSON.stringify(j));
  const s = U.sanear({ v: 1, t: 5, dias: { '2026-12-23': [ap('a', 12), ap('b', 9999, { j: true }), ap('c', -1), ap('d', 'x'), { d: 'sin paquete', m: 1 }, null, { p: 'inv.e', m: 2.4, d: 'n'.repeat(500), j: 'sí' }], '2026-02-30': [ap('a', 1)], 'ayer': [ap('a', 1)], '2026-12-22': 'roto' } });
  assert.deepStrictEqual(Object.keys(s.dias), ['2026-12-23']); assert.strictEqual(s.t, 5);
  assert.deepStrictEqual(s.dias['2026-12-23'].map(x => [x.p, x.m, !!x.j]), [['inv.a', 12, false], ['inv.b', 1440, true], ['inv.e', 2, false]]);
  assert.strictEqual(s.dias['2026-12-23'][2].d.length, 80);
  assert.strictEqual(U.sanear({ v: 1, t: 1, dias: { '2026-12-23': [{ p: 'p'.repeat(257), m: 1 }] } }).dias['2026-12-23'].length, 0, 'su id no cabría en 260');
}
{ // límites
  assert.deepStrictEqual(U.limpiaLimite({ id: 'juegos', nombre: 'Juegos del móvil', plan: PLAN, mod: 7, otra: 1 }), { id: 'juegos', nombre: 'Juegos del móvil', plan: PLAN, mod: 7 });
  assert.deepStrictEqual(U.limpiaLimite({ id: 'app:inv.a', plan: PLAN }), { id: 'app:inv.a', nombre: 'app:inv.a', plan: PLAN }, 'sin nombre usa el id; sin mod no lo inventa');
  assert.strictEqual(U.limpiaLimite({ id: 'app:' + 'x'.repeat(256), plan: PLAN }).nombre.length, 80);
  for (const x of [null, {}, { id: 'otro', plan: PLAN }, { id: 'app:', plan: PLAN }, { id: 'app:' + 'x'.repeat(257), plan: PLAN }, { id: 'juegos', plan: [1, 2] }, { id: 'juegos', plan: [1, 2, 3, 4, 5, 6, -1] }, { id: 'juegos', plan: [1, 2, 3, 4, 5, 6, 1441] }, { id: 'juegos', plan: [1, 2, 3, 4, 5, 6, 1.5] }, { id: 'juegos', plan: [1, 2, 3, 4, 5, 6, '7'] }]) assert.strictEqual(U.limpiaLimite(x), null, JSON.stringify(x));
}
const HOY = '2026-12-23'; // miércoles: plan[2] = 30
const datos = U.sanear({ v: 1, t: en(23, 11, 50), dias: {
  [HOY]: [ap('a', 5), ap('b', 25, { j: true }), ap('c', 10, { j: true }), ap('d', 8), ap('e', 7), ap('f', 1)],
  '2026-12-17': [ap('g', 600)], '2026-12-16': [ap('viejo', 900)], '2026-12-24': [ap('futuro', 900)] } });
const limites = [{ id: 'app:inv.a', nombre: 'A', plan: PLAN }, { id: 'juegos', nombre: 'Juegos del móvil', plan: PLAN }, { id: 'app:inv.z', nombre: 'Zeta', plan: [0, 0, 0, 0, 0, 0, 5] }];
{ // resumen de hoy
  assert.strictEqual(U.resumen(null, [], en(23, 12)), null);
  const r = U.resumen(datos, limites, en(23, 12));
  assert.deepStrictEqual([r.t, r.viejo, r.hayHoy], [en(23, 11, 50), false, true]);
  assert.deepStrictEqual(r.juegos, { min: 35, lim: 30 });
  assert.deepStrictEqual(r.apps, [{ id: 'app:inv.a', p: 'inv.a', d: 'A', min: 5, lim: 30 }, { id: 'app:inv.z', p: 'inv.z', d: 'Zeta', min: 0, lim: null }]);
  assert.deepStrictEqual(r.top.map(x => [x.p, x.min, x.j]), [['inv.b', 25, true], ['inv.c', 10, true], ['inv.d', 8, false], ['inv.e', 7, false], ['inv.a', 5, false]]);
  // selector: juegos, los límites, Instagram y las 5 más usadas de 7 días (ni la de hace 7 días ni la futura), sin repetir
  assert.deepStrictEqual(r.opciones.map(x => x.id), ['juegos', 'app:inv.a', 'app:inv.z', 'app:com.instagram.android', 'app:inv.g', 'app:inv.b', 'app:inv.c', 'app:inv.d', 'app:inv.e']);
  assert.deepStrictEqual(r.opciones[0], { id: 'juegos', nombre: 'Juegos del móvil', plan: PLAN, min: 35 });
  assert.deepStrictEqual(r.opciones[3], { id: 'app:com.instagram.android', nombre: 'Instagram', plan: null, min: 0 });
}
{ // sin datos de hoy las cifras son null, nunca 0; viejo a partir de 90 min (el móvil quieto solo renueva la hora cada 60)
  for (const ahora of [en(24, 9), en(23, 11, 30)]) { // ayer; medición 20 min en el futuro
    const r = U.resumen(datos, limites, ahora);
    assert.strictEqual(r.hayHoy, false); assert.strictEqual(r.juegos.min, null); assert.deepStrictEqual(r.apps.map(x => x.min), [null, null]); assert.deepStrictEqual(r.top, []); assert(r.opciones.every(o => o.min === null));
  }
  assert.strictEqual(U.resumen(datos, [], en(23, 11, 45)).hayHoy, true, '5 min en el futuro se admite');
  assert.strictEqual(U.resumen(datos, [], en(23, 13, 20)).viejo, false); assert.strictEqual(U.resumen(datos, [], en(23, 13, 21)).viejo, true); assert.strictEqual(U.resumen(datos, [], en(23, 11, 30)).viejo, true, 'reloj del móvil adelantado');
  const s = U.resumen(null, limites, en(23, 12)); assert.deepStrictEqual([s.t, s.hayHoy, s.juegos.min], [null, false, null]);
}
{ // sección «Móvil» del widget Juego (graficos.js)
  const c = { module: { exports: {} } }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + ';this.h = htmlJuego; this.p = pasoJuego;', c);
  const j = movil => ({ hoy: 0, limHoy: null, dias: Array.from({ length: 7 }, () => ({ ms: 0, lim: null })), juegos: [], jugando: null, movil });
  const h = (movil, o, ahora = en(23, 12)) => c.h(j(movil), o, ahora);
  const t = h(U.resumen(datos, limites, en(23, 12)));
  for (const x of ['MÓVIL', 'hace 10 min', '35 min / 30 min', '5 min de más', 'Quedan 25 min', 'Zeta', 'Más usadas']) assert(t.includes(x), x);
  assert(!h(U.resumen(datos, limites, en(23, 12)), { movil: false }).includes('MÓVIL'));
  assert(!h(null).includes('MÓVIL')); assert(!h(U.resumen(null, limites, en(23, 12))).includes('MÓVIL'), 'sin datos nunca: nada');
  const v = h(U.resumen(datos, limites, en(24, 9)), {}, en(24, 9));
  assert(v.includes('Sin datos de hoy · último: ') && v.includes('23/12 11:50') && v.includes('hace 21 h') && v.includes('viejo') && !v.includes('Más usadas'));
  const malo = U.sanear({ v: 1, t: en(23, 11, 50), dias: { [HOY]: [{ p: 'x', d: '<img src=x>', m: 3 }] } });
  assert(!h(U.resumen(malo, [{ id: 'app:x', nombre: '<b>', plan: PLAN }], en(23, 12))).includes('<img'), 'los nombres vienen de fuera: escapados');
  assert.deepStrictEqual([c.p(0, 1, 15), c.p(20, -1, 15), c.p(20, 1), c.p(0, -1, 15)], [15, 15, 30, 0]);
}
console.log('TEST OK');
