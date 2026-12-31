// node tests/test_plan_estudio.js  → debe acabar en "TEST OK"
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const P = require('../plan_estudio'), leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ses = n => Array.from({ length: n }, (_, i) => ({ id: 's' + (i + 1), bloque: 'a', min: 30, titulo: 'Tema ' + (i + 1), pasos: ['Uno', 'Dos'], hecho: 'Sale bien', url: 'https://ejemplo.test/' + (i + 1) }));
const base = { titulo: 'Plan de prueba', bloques: { a: 'Bloque A' }, dias: [1, 2, 3, 4], porSemana: 4, sesiones: ses(8) }, plan = P.sanearPlan(base), nada = P.sanearMarcas(null);
const J = '2026-12-31'; // jueves
// saneado
assert.strictEqual(P.sanearPlan(null), null); assert.strictEqual(P.sanearPlan({ sesiones: [{ id: 'x' }] }), null);
{ const p = P.sanearPlan({ sesiones: [{ id: 'a', titulo: 'T', url: 'http://ejemplo.test' }, { id: 'a', titulo: 'repetida' }, { id: 'b', titulo: 'U', url: 'javascript:alert(1)', min: -3, desde: '2027-02-31' }], dias: [0, 9], porSemana: 0, pausas: [{ desde: '2027-02-05', hasta: '2027-02-01' }] });
  assert.deepStrictEqual(p.sesiones.map(s => [s.id, s.url, s.min, s.desde]), [['a', '', 0, ''], ['b', '', 0, '']]); assert.deepStrictEqual([p.dias, p.porSemana, p.pausas], [[1, 2, 3, 4], 7, []]); }
assert.deepStrictEqual(P.sanearMarcas({ hechas: { s1: J, s2: 'ayer', __proto__: 1 }, salto: 3 }), { hechas: { s1: J }, salto: '' });
// reparto: una por día, de lunes a jueves
assert.deepStrictEqual(Object.values(P.repartir(plan, nada, J)), [J, '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-11', '2027-01-12', '2027-01-13']);
// lo que no se hizo pasa a hoy y empuja; hecho en viernes cuenta para el tope de su semana
assert.strictEqual(P.repartir(plan, nada, '2027-01-04').s1, '2027-01-04');
assert.strictEqual(P.repartir(plan, P.sanearMarcas({ hechas: { s1: '2027-01-04', s2: '2027-01-05', s3: '2027-01-08' } }), '2027-01-06').s5, '2027-01-11');
// pausa y «desde»
{ const p = P.sanearPlan({ ...base, pausas: [{ desde: '2027-01-04', hasta: '2027-01-10', motivo: 'Exámenes' }], sesiones: ses(3).map((s, i) => i === 2 ? { ...s, desde: '2027-02-15' } : s) });
  assert.deepStrictEqual(Object.values(P.repartir(p, nada, J)), [J, '2027-01-11', '2027-02-15']); assert.strictEqual(P.resumen(p, P.marcar(p, nada, 's1', J), '2027-01-05').pausa, 'Exámenes'); }
assert.deepStrictEqual(P.repartir(P.sanearPlan({ ...base, pausas: [{ desde: '2020-01-01', hasta: '9999-12-31' }] }), nada, J), {}, 'una pausa sin fin no cuelga');
// estados: hoy → hecho → deshacer; hoy no puedo; libre; fin; sin plan
{ let r = P.resumen(plan, nada, J); assert.deepStrictEqual([r.estado, r.sesion.id, r.sesion.bloque, r.siguientes.length, r.siguientes[0].dia, r.hechas, r.total, r.fin], ['hoy', 's1', 'Bloque A', 4, '2027-01-04', 0, 8, '2027-01-13']);
  const m = P.marcar(plan, nada, 's1', J); r = P.resumen(plan, m, J); assert.deepStrictEqual([r.estado, r.sesion.id, r.deshacer, r.hechas], ['hecho', 's2', 's1', 1]);
  assert.deepStrictEqual(P.deshacer(m, 's1', J), nada); assert.strictEqual(P.deshacer(m, 's1', '2027-01-01'), m, 'lo de otro día no se deshace'); assert.strictEqual(P.marcar(plan, nada, 'nada', J), nada); assert.strictEqual(P.marcar(plan, m, 's1', '2027-01-04'), m, 'marcar dos veces no cambia el día');
  r = P.resumen(plan, P.saltar(nada, J), J); assert.deepStrictEqual([r.estado, r.salto, r.sesion.dia], ['libre', true, '2027-01-04']); assert.deepStrictEqual(P.saltar(P.saltar(nada, J), J), nada);
  assert.strictEqual(P.resumen(plan, nada, '2027-01-01').estado, 'libre'); assert.strictEqual(P.resumen(null, nada, J).estado, 'sin');
  assert.strictEqual(P.resumen(plan, { hechas: Object.fromEntries(plan.sesiones.map(s => [s.id, J])), salto: '' }, J).estado, 'fin'); }
// constructor: escapa, sin style= ni on…=, y cada estado trae sus botones
{ const ctx = { console, window: {}, URL, setTimeout, Intl }; vm.createContext(ctx); for (const f of ['tiempo.js', 'notas_arbol.js', 'notas_burbujas.js', 'habitos.js', 'graficos.js']) vm.runInContext(leer(f), ctx);
  const { htmlPlan, WVARIANTES, WANCHO } = vm.runInContext('({ htmlPlan, WVARIANTES, WANCHO })', ctx), malo = P.sanearPlan({ ...base, sesiones: ses(2).map(s => ({ ...s, titulo: '<img src=x onerror=1>', pasos: ['<b>p</b>'] })) });
  const h = htmlPlan(P.resumen(malo, nada, J), {}); assert.ok(!/<img|<b>p|\sstyle=/.test(h) && h.includes('&lt;img')); assert.ok(h.includes('data-pl="hecho"') && h.includes('data-pl="salto"') && h.includes('data-pl="abrir"'));
  const m = P.marcar(plan, nada, 's1', J); assert.ok(htmlPlan(P.resumen(plan, m, J), {}).includes('data-pl="deshacer"')); assert.ok(!htmlPlan(P.resumen(plan, nada, J), { pasos: false, sig: false }).includes('class="pl-p"'));
  assert.ok(htmlPlan(null).includes('Cargando') && htmlPlan({ estado: 'sin' }).includes('plan.json'));
  assert.strictEqual(WVARIANTES.filter(v => v.tipo === 'plan').length, 2); assert.strictEqual(WANCHO.plan.m, 320); }
// cableado
{ const main = leer('main.js'); assert.ok(leer('app.json').includes('"plan_estudio.js"')); assert.ok(main.includes("plan: ['pasos', 'sig']") && /did-finish-load[^\n]*'plan'/.test(main) && leer('preload.js').includes("'plan'") && leer('panel.js').includes('htmlPlan(planW')); }
console.log('TEST OK');
