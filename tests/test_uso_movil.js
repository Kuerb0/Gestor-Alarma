// node tests/test_uso_movil.js  → debe acabar en "TEST OK"
// Uso de apps del móvil (uso-movil.json) y sus límites: saneado, resumen de hoy, opciones del selector y bloque de Instagram del widget Juego. Datos inventados.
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
  // selector: juegos, los límites, Instagram y las 5 más usadas de 7 días (ni la de hace 7 días ni la futura), sin repetir
  assert.deepStrictEqual(r.opciones.map(x => x.id), ['juegos', 'app:inv.a', 'app:inv.z', 'app:com.instagram.android', 'app:inv.g', 'app:inv.b', 'app:inv.c', 'app:inv.d', 'app:inv.e']);
  assert.deepStrictEqual(r.opciones[0], { id: 'juegos', nombre: 'Juegos del móvil', plan: PLAN, min: 35 });
  assert.deepStrictEqual(r.opciones[3], { id: 'app:com.instagram.android', nombre: 'Instagram', plan: null, min: 0 });
}
{ // sin datos de hoy las cifras son null, nunca 0; viejo a partir de 90 min (el móvil quieto solo renueva la hora cada 60)
  for (const ahora of [en(24, 9), en(23, 11, 30)]) { // ayer; medición 20 min en el futuro
    const r = U.resumen(datos, limites, ahora);
    assert.strictEqual(r.hayHoy, false); assert.strictEqual(r.juegos.min, null); assert.deepStrictEqual(r.apps.map(x => x.min), [null, null]); assert(r.opciones.every(o => o.min === null));
  }
  assert.strictEqual(U.resumen(datos, [], en(23, 11, 45)).hayHoy, true, '5 min en el futuro se admite');
  assert.strictEqual(U.resumen(datos, [], en(23, 13, 20)).viejo, false); assert.strictEqual(U.resumen(datos, [], en(23, 13, 21)).viejo, true); assert.strictEqual(U.resumen(datos, [], en(23, 11, 30)).viejo, true, 'reloj del móvil adelantado');
  const s = U.resumen(null, limites, en(23, 12)); assert.deepStrictEqual([s.t, s.hayHoy, s.juegos.min], [null, false, null]);
}
{ // bloque INSTAGRAM del widget Juego (graficos.js): el mismo formato que JUEGO, debajo
  const c = { module: { exports: {} } }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + ';this.h = htmlJuego; this.p = pasoJuego;', c);
  const j = movil => ({ hoy: 0, limHoy: null, dias: Array.from({ length: 7 }, () => ({ ms: 0, lim: null })), juegos: [], jugando: null, movil });
  const h = (movil, o, ahora = en(23, 12)) => c.h(j(movil), o, ahora), veces = (s, x) => s.split(x).length - 1;
  const igl = (plan, dias) => ({ id: 'app:com.instagram.android', nombre: 'Instagram', plan, ...(dias ? { dias } : {}) });
  const t = h(U.resumen(datos, limites, en(23, 12)));
  assert(t.startsWith(h(null)), 'JUEGO no cambia; Instagram va detrás');
  for (const x of ['INSTAGRAM', 'hace 10 min', 'Límite sin poner', 'Juegos del móvil', '35 min / 30 min', '5 min de más', 'Quedan 25 min', 'aria-label="Instagram: subir el límite"', 'aria-label="Instagram: bajar el límite"']) assert(t.includes(x), x);
  for (const x of ['MÓVIL', 'Más usadas', 'Zeta']) assert(!t.includes(x), x + ' no sale (Zeta hoy no tiene límite)');
  assert.deepStrictEqual([veces(t, 'class="jg-big'), veces(t, 'class="jg-7"'), veces(t, 'Horas por día</button>'), veces(t, 'data-app="app:com.instagram.android"'), veces(t, '>·<')], [2, 2, 2, 3, 14]);
  const con = h(U.resumen(datos, [...limites, igl(PLAN)], en(23, 12)));
  assert(con.includes('0 min / 30 min') && !con.includes('>Instagram<'), 'Instagram no se repite en las líneas compactas');
  assert(h(U.resumen(datos, [igl([0, 0, 0, 0, 0, 0, 0])], en(23, 12))).includes('Sin límite'));
  const o = h(U.resumen(datos, limites, en(23, 12)), { ajustar: false, semana: false });
  assert(!o.includes('data-app') && !o.includes('jg-7') && o.includes('INSTAGRAM'));
  assert(!h(U.resumen(datos, limites, en(23, 12)), { movil: false }).includes('INSTAGRAM'));
  assert(!h(null).includes('INSTAGRAM')); assert(!h(U.resumen(null, limites, en(23, 12))).includes('INSTAGRAM'), 'sin datos nunca: nada');
  const v = h(U.resumen(datos, limites, en(24, 9)), {}, en(24, 9));
  assert(v.includes('Sin datos de hoy · último: mié 23/12 11:50') && v.includes('hace 21 h') && v.includes('jg-hace viejo'));
  assert.deepStrictEqual([veces(v, 'class="jg-big'), veces(v, 'class="jg-7"'), veces(v, 'Juegos del móvil')], [1, 2, 0], 'sin medición no hay cifra ni líneas; la semana sigue');
  const malo = U.sanear({ v: 1, t: en(23, 11, 50), dias: { [HOY]: [{ p: 'x', d: '<img src=x>', m: 3 }] } });
  const e = h(U.resumen(malo, [{ id: 'app:x', nombre: '<b>', plan: PLAN }], en(23, 12)));
  assert(e.includes('&lt;img') && !e.includes('<img'), 'los nombres vienen de fuera: escapados');
  assert.deepStrictEqual([c.p(0, 1, 15), c.p(20, -1, 15), c.p(20, 1), c.p(0, -1, 15)], [15, 15, 30, 0]);
}
const IG = 'app:com.instagram.android', ig = (m) => ({ p: 'com.instagram.android', d: 'Instagram', m });
const lim = (extra = {}) => ({ id: IG, nombre: 'Instagram', plan: PLAN, ...extra }), F = (d, h = 12) => new Date(en(d, h));
{ // límites sueltos de un día (`dias`): solo fechas y enteros válidos, las 7 más recientes; nunca invalidan el límite
  const base = { id: IG, nombre: 'Instagram', plan: PLAN };
  assert.deepStrictEqual(U.limpiaLimite(lim({ dias: { '2026-12-23': 0, '2026-12-24': 1440, '2026-02-30': 5, ayer: 5, '2026-12-25': -1, '2026-12-26': 1441, '2026-12-27': 1.5, '2026-12-28': '7' } })), { ...base, dias: { '2026-12-23': 0, '2026-12-24': 1440 } });
  for (const dias of [null, 'x', 5, [], [1], {}, { ayer: 1 }]) assert.deepStrictEqual(U.limpiaLimite(lim({ dias })), base, JSON.stringify(dias));
  const muchos = Object.fromEntries([9, 1, 2, 3, 4, 5, 6, 7, 8].map(n => ['2026-12-0' + n, n]));
  assert.deepStrictEqual(Object.keys(U.limpiaLimite(lim({ dias: muchos })).dias), [3, 4, 5, 6, 7, 8, 9].map(n => '2026-12-0' + n));
}
{ // limiteDia: el suelto manda (0 vale); si no, el plan del día (21 = lunes, 27 = domingo)
  const l = lim({ dias: { '2026-12-23': 0, '2026-12-27': 99 } });
  assert.deepStrictEqual([21, 22, 23, 27, 28].map(d => U.limiteDia(l, F(d))), [10, 20, 0, 99, 10]);
  assert.strictEqual(U.limiteDia(null, F(23)), null); assert.strictEqual(U.limiteDia(undefined, F(23)), null);
  const r = U.resumen(datos, [{ id: 'juegos', nombre: 'J', plan: PLAN, dias: { [HOY]: 45 } }, { id: 'app:inv.a', nombre: 'A', plan: PLAN, dias: { [HOY]: 0 } }], en(23, 12));
  assert.deepStrictEqual([r.juegos.lim, r.apps[0].lim], [45, null]);
}
{ // conHoy: límite de hoy, solo conserva los sueltos de la semana en curso; no toca el plan
  const l = lim({ mod: 3, dias: { '2026-12-20': 1, '2026-12-21': 2, '2026-12-27': 3, '2026-12-28': 4 } });
  assert.deepStrictEqual(U.conHoy(l, 50, en(23, 12)), { ...l, elegido: 3, dias: { '2026-12-21': 2, '2026-12-27': 3, '2026-12-23': 50 } }, 'anota cuándo se eligió el plan: el mod que tenía');
  assert.deepStrictEqual(U.conHoy(l, 0, en(27, 23, 59)).dias, { '2026-12-21': 2, '2026-12-27': 0 }, 'domingo');
  assert.deepStrictEqual(U.conHoy(l, 7, en(28, 0)).dias, { '2026-12-28': 7 }, 'lunes: semana nueva');
  assert.deepStrictEqual(U.conHoy(lim({ plan: [0, 0, 0, 0, 0, 0, 0] }), 15, en(23, 12)).dias, { [HOY]: 15 });
  for (const x of [-1, 1441, 1.5, '5', null, undefined, NaN]) assert.strictEqual(U.conHoy(l, x, en(23, 12)), l, String(x));
}
{ // conPlan: desde hoy manda el plan; se quedan los sueltos de esta semana anteriores a hoy
  const previo = lim({ mod: 3, dias: { '2026-12-20': 1, '2026-12-21': 2, '2026-12-23': 3, '2026-12-24': 4 } }), nuevo = { id: IG, nombre: 'Instagram', plan: [5, 5, 5, 5, 5, 5, 5] };
  assert.deepStrictEqual(U.conPlan(previo, nuevo, en(23, 12)), { ...nuevo, elegido: en(23, 12), dias: { '2026-12-21': 2 } });
  assert.deepStrictEqual(U.conPlan(previo, nuevo, en(21, 12)), { ...nuevo, elegido: en(21, 12) }, 'lunes: no queda ninguno');
  assert.deepStrictEqual(U.conPlan(previo, nuevo, en(27, 12)).dias, { '2026-12-21': 2, '2026-12-23': 3, '2026-12-24': 4 });
  assert.deepStrictEqual(U.conPlan(previo, nuevo, en(28, 12)), { ...nuevo, elegido: en(28, 12) });
  assert.deepStrictEqual(U.conPlan(null, nuevo, en(23, 12)), { ...nuevo, elegido: en(23, 12) });
  assert.strictEqual(U.conPlan(previo, { id: IG, plan: [1] }, en(23, 12)), null);
}
{ // resumen.instagram: semana de lunes a domingo; null sin datos, 0 si el día está y no sale
  const d = U.sanear({ v: 1, t: en(23, 11, 50), dias: { '2026-12-20': [ig(500)], '2026-12-21': [ig(12), ap('a', 3)], '2026-12-23': [ig(7)], '2026-12-24': [ig(900)] } });
  const l = lim({ dias: { '2026-12-22': 0 } }), r = U.resumen(d, [l], en(23, 12)).instagram;
  assert.deepStrictEqual([r.id, r.nombre, r.min, r.limHoy, r.plan], [IG, 'Instagram', 7, 30, PLAN]);
  assert.deepStrictEqual(r.dias.map(x => [x.min, x.lim, x.hoy]), [[12, 10, false], [null, 0, false], [7, 30, true], [null, 40, false], [null, 50, false], [null, 60, false], [null, 0, false]]);
  const s = U.resumen(datos, [], en(23, 12)).instagram;
  assert.deepStrictEqual([s.min, s.limHoy, s.plan, s.dias[2].min, s.dias[0].lim], [0, null, null, 0, null]);
  const ayer = U.resumen(d, [l], en(24, 9)).instagram; // la medición es de ayer: hoy null, ayer cuenta
  assert.deepStrictEqual([ayer.min, ayer.dias[2].min, ayer.dias[3].min], [null, 7, null]);
  assert.strictEqual(U.resumen(null, [l], en(23, 12)).instagram.min, null);
  const lunes = U.resumen(d, [], en(28, 9)).instagram; assert.deepStrictEqual(lunes.dias.map(x => x.min), Array(7).fill(null));
}
{ // semana con cambio de hora (29-3-2026): los siete días siguen siendo de lunes 23 a domingo 29
  const h = new Date(2026, 2, 29, 12).getTime(), dias = Object.fromEntries([23, 24, 25, 26, 27, 28, 29].map(n => ['2026-03-' + n, [ig(n)]]));
  const r = U.resumen(U.sanear({ v: 1, t: h, dias }), [], h).instagram;
  assert.deepStrictEqual(r.dias.map(x => x.min), [23, 24, 25, 26, 27, 28, 29]); assert.strictEqual(r.dias[6].hoy, true);
}
{ // revisarInstagram: un solo aviso cada vez, y queda marcado
  const res = (min, l, ahora, t = ahora) => U.resumen(U.sanear({ v: 1, t, dias: { [new Date(t).toLocaleDateString('sv')]: min ? [ig(min)] : [] } }), l ? [l] : [], ahora);
  const rev = (min, l, borr, est, ahora) => U.revisarInstagram(res(min, l, ahora), l, borr, est, ahora);
  const vacio = { preguntado: '', avisado: null }, mie = en(23, 12), nada = { aviso: null, est: vacio };
  for (const est of [null, 'x', {}, { preguntado: 5, avisado: 'x' }, { preguntado: 'ayer', avisado: { d: HOY, lim: 'x' } }]) assert.deepStrictEqual(U.revisarInstagram(null, null, null, est, mie), nada, JSON.stringify(est));
  assert.deepStrictEqual(U.revisarInstagram(res(5, null, mie, en(22, 23)), null, null, vacio, mie), nada, 'medición de ayer');
  assert.deepStrictEqual(U.revisarInstagram(res(5, null, mie, mie - 91 * M), null, null, vacio, mie), nada, 'vieja');
  assert.deepStrictEqual(rev(0, null, null, vacio, mie), nada, 'sin Instagram hoy');
  // sin decidir: una vez al día
  const a = rev(1, null, null, vacio, mie); assert.deepStrictEqual(a, { aviso: 'limite', est: { preguntado: HOY, avisado: null } });
  assert.strictEqual(rev(9, null, null, a.est, en(23, 20)).aviso, null); assert.strictEqual(rev(1, null, null, a.est, en(24, 9)).aviso, 'limite');
  // decidido (límite o borrado de semanas pasadas): solo la primera vez de cada semana
  const viejo = lim({ plan: [60, 60, 60, 60, 60, 60, 60], mod: en(20, 23, 59) });
  for (const [l, borr] of [[viejo, null], [null, en(20, 23, 59)]]) {
    assert.strictEqual(rev(5, l, borr, vacio, mie).aviso, 'limite');
    assert.strictEqual(rev(5, l, borr, { preguntado: '2026-12-20' }, mie).aviso, 'limite', 'preguntado el domingo anterior');
    assert.strictEqual(rev(5, l, borr, { preguntado: '2026-12-21' }, mie).aviso, null, 'ya preguntado el lunes');
    assert.strictEqual(rev(5, l, borr, { preguntado: '2026-12-21' }, en(27, 23)).aviso, null, 'domingo');
    assert.strictEqual(rev(5, l, borr, { preguntado: '2026-12-21' }, en(28, 9)).aviso, 'limite', 'semana nueva');
  }
  // contestado esta semana (aquí o en el móvil): no se pregunta
  assert.strictEqual(rev(5, { ...viejo, mod: en(21, 0) }, null, vacio, mie).aviso, null);
  assert.strictEqual(rev(5, viejo, en(22, 9), vacio, mie).aviso, null, 'manda el mod más reciente');
  assert.strictEqual(rev(5, null, en(22, 9), vacio, mie).aviso, null);
  // límite del día: después del aviso semanal; una vez al día, y otra si se amplía y se vuelve a pasar
  const l = lim({ mod: en(21, 9) }); // miércoles: 30
  assert.strictEqual(rev(29, l, null, vacio, mie).aviso, null);
  const b = rev(30, l, null, vacio, mie); assert.deepStrictEqual(b, { aviso: 'dia', est: { preguntado: '', avisado: { d: HOY, lim: 30 } } });
  assert.strictEqual(rev(50, l, null, b.est, mie).aviso, null);
  const amp = U.conHoy(l, 40, mie); assert.strictEqual(rev(35, amp, null, b.est, mie).aviso, null);
  const c = rev(40, amp, null, b.est, mie); assert.deepStrictEqual([c.aviso, c.est.avisado], ['dia', { d: HOY, lim: 40 }]);
  assert.strictEqual(rev(40, l, null, c.est, mie).aviso, null, 'reducir no repite');
  assert.strictEqual(rev(40, l, null, b.est, en(30, 12)).aviso, 'limite', 'primero el semanal');
  assert.strictEqual(rev(40, l, null, { preguntado: '2026-12-28', avisado: b.est.avisado }, en(30, 12)).aviso, 'dia', 'otro día');
  assert.strictEqual(rev(40, U.conHoy(l, 0, mie), null, vacio, mie).aviso, null, '0 = sin límite hoy');
  const d = rev(40, viejo, null, vacio, en(23, 12)); assert.deepStrictEqual([d.aviso, d.est.avisado], ['limite', null]);
}
{ // Instagram: un límite suelto de hoy sin plan (el botón + sin haber elegido) sigue preguntando una vez al día, aunque su `mod` sea de esta semana
  const ig = 'app:com.instagram.android', l = { ...U.conHoy({ id: ig, nombre: 'Instagram', plan: Array(7).fill(0) }, 60, en(23, 12)), mod: en(23, 12) };
  const r = U.resumen(U.sanear({ v: 1, t: en(23, 11, 50), dias: { [HOY]: [{ p: 'com.instagram.android', d: 'Instagram', m: 5 }] } }), [l], en(23, 12));
  const v = U.revisarInstagram(r, l, null, null, en(23, 12)); assert.strictEqual(v.aviso, 'limite');
  assert.strictEqual(U.revisarInstagram(r, l, null, v.est, en(23, 12)).aviso, null);
}
{ // `elegido` = cuándo se eligió el plan. Guardar el mismo cuenta como contestar; los botones de «solo hoy» no
  const { registrar } = require('../sync_movil'), siete = Array(7).fill(60), cero = Array(7).fill(0);
  const res = ahora => U.resumen(U.sanear({ v: 1, t: ahora, dias: { [new Date(ahora).toLocaleDateString('sv')]: [ig(5)] } }), [], ahora);
  const avisa = (l, borr, ahora, preguntado = '') => U.revisarInstagram(res(ahora), l, borr, { preguntado }, ahora).aviso;
  const viejo = lim({ plan: siete, mod: en(15, 9) });
  const igual = registrar([viejo], [U.conPlan(viejo, { id: IG, nombre: 'Instagram', plan: siete }, en(21, 9))], [], en(21, 9)).lista[0];
  assert.deepStrictEqual([igual.mod, igual.elegido], [en(21, 9), en(21, 9)]); assert.strictEqual(avisa(igual, null, en(23, 12)), null, 'guardar el mismo plan es contestar');
  const mas = { ...U.conHoy(viejo, 75, en(21, 9)), mod: en(21, 9) };
  assert.strictEqual(mas.elegido, en(15, 9)); assert.strictEqual(avisa(mas, null, en(21, 10)), 'limite', '+ antes de la tarjeta: la semana se pregunta igual');
  assert.strictEqual(U.conHoy(igual, 75, en(23, 9)).elegido, en(21, 9));
  // «sin límite» el lunes y + el martes: sigue decidido hasta el lunes siguiente
  const suelto = { ...U.conHoy({ id: IG, nombre: 'Instagram', plan: cero }, 60, en(22, 9), en(21, 9)), mod: en(22, 9) };
  assert.strictEqual(suelto.elegido, en(21, 9));
  assert.deepStrictEqual([avisa(suelto, null, en(22, 10)), avisa(suelto, null, en(24, 10)), avisa(suelto, null, en(28, 10))], [null, null, 'limite']);
  assert(!('elegido' in U.conHoy({ id: IG, nombre: 'Instagram', plan: cero }, 60, en(22, 9))), 'nunca decidido: no se inventa');
  assert.strictEqual(U.limpiaLimite(igual).elegido, en(21, 9)); for (const elegido of ['5', 0, -1, NaN, null]) assert(!('elegido' in U.limpiaLimite(lim({ elegido }))));
}
console.log('TEST OK');
