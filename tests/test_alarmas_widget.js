// htmlAlarmas (graficos.js no es un módulo: se evalúa en un contexto aparte, con el global Tiempo)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const Tiempo = require('../tiempo');
const { htmlAlarmas, htmlFilasAlarmas, visiblesAlarmas, htmlSistema, htmlAgenda, tarjetaAl, fechaCortaAl, esTarjetaAl } = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ htmlAlarmas, htmlFilasAlarmas, visiblesAlarmas, htmlSistema, htmlAgenda, tarjetaAl, fechaCortaAl, esTarjetaAl })', { Tiempo });
const ah = 1e12, m = 6e4;
const l = [
  { id: 'a', tipo: 'cuenta', nombre: 'Pizza <b>', objetivo: ah + 25 * m },
  { id: 'b', tipo: 'cuenta', nombre: 'Sonando', objetivo: ah - 3e3 },
  { id: 'c', tipo: 'fecha', nombre: 'Cita', objetivo: ah + 3 * 36e5, origen: 'outlook' },
  { id: 'd', tipo: 'crono', nombre: 'Estudio', inicio: ah - 5 * m },
  { id: 'e', tipo: 'fecha', nombre: 'Hecha', objetivo: ah - 10 * 60 * m, avisada: true },
];
let h = htmlAlarmas(l, {}, ah);
assert(h.includes('id="wa-texto"') && h.includes('id="wa-vista"') && h.includes('Pizza &lt;b&gt;') && !h.includes('<b>'), 'campo y escapado');
assert(!h.includes('Hecha'), 'las terminadas no salen');
assert(h.indexOf('>Sonando<') < h.indexOf('>Pizza &lt;b'), 'lo que suena, primero');
assert(h.includes('sonando') && h.includes('data-col="rgb(') && h.includes('wa-c'), 'fase, color y tarjeta de Outlook');
assert((h.match(/class="wa-x"/g) || []).length === 3, 'una × por alarma propia y ninguna en las externas (' + (h.match(/class="wa-x"/g) || []).length + ')');
assert(!htmlAlarmas(l, { crear: false }, ah).includes('wa-texto'), 'sin campo con crear:false');
assert(!htmlAlarmas(l, { uid: 'v1' }, ah).includes('id="wa-texto"') && htmlAlarmas(l, { uid: 'v1' }, ah).includes('disabled'), 'campo desactivado en la galería');
assert(!htmlAlarmas(l, { externas: false }, ah).includes('Cita'), 'sin externas');
h = htmlAlarmas(l, { n: 3 }, ah);
assert((h.match(/class="wa-[fc][ "]/g) || []).length === 3 && h.includes('+1 más'), 'n = 3 y «+N más»');
assert.strictEqual(visiblesAlarmas(l, { n: 99 }, ah).vis.length, 4, 'n inválido = 5; 4 activas');
assert(htmlAlarmas([], {}, ah).includes('Sin alarmas') && htmlAlarmas(null, {}, ah).includes('Cargando'), 'vacía / sin cargar');
// búsqueda: por nombre, sin mayúsculas ni tildes; con q se enseñan hasta 20 (ignora n)
assert.deepStrictEqual(visiblesAlarmas(l, { q: 'ESTUDIÓ' }, ah).vis.map(x => x.id), ['d'], 'búsqueda sin tildes ni mayúsculas');
assert.strictEqual(visiblesAlarmas(l, { q: 'zzz' }, ah).vis.length, 0, 'búsqueda sin resultados');
assert(htmlAlarmas(l, { buscar: true, q: 'zzz' }, ah).includes('Sin resultados') && !htmlAlarmas(l, { buscar: true, q: 'zzz' }, ah).includes('id="wa-vista"'), 'sin resultados y sin vista previa al buscar');
assert(htmlAlarmas(l, {}, ah).includes('id="wa-buscar"') && htmlAlarmas(l, { buscar: true, q: 'Es' }, ah).includes('value="Es"'), 'lupa y valor de la búsqueda');
console.log('test_alarmas_widget OK');
// cifra protagonista del estilo nothing (Sistema: CPU; Agenda: hora del próximo evento)
assert(htmlSistema({ cpu: 37.4, ramUsada: 1, ramTotal: 2, discoTotal: 2, discoLibre: 1, dispositivos: [] }, null).includes('<div class="cifra puntos">37%</div>'), 'cifra CPU');
const d9 = new Date(2030, 0, 1, 9, 0), ag = { ok: true, agenda: [{ titulo: 'Cita', inicio: new Date(2030, 0, 1, 10, 30).toISOString() }] };
assert(htmlAgenda(ag, {}, d9).includes('<div class="cifra puntos">10:30</div>') && !htmlAgenda({ ok: true, agenda: [] }, {}, d9).includes('cifra'), 'cifra Agenda');

// tarjetas «Cuentas atrás» (eventos de Outlook activos)
const dia = n => ah + n * 864e5, ev = (id, n, extra = {}) => ({ id, tipo: 'fecha', nombre: 'Evento ' + id, objetivo: n, origen: 'outlook', ...extra });
const T = (a, ahora = ah) => tarjetaAl(a, Tiempo.fase(a, ahora), ahora, 'adaptativo');
const col = n => T(ev('x', dia(n))).col;
assert.deepStrictEqual([1, 3, 7, 12, 20, 60].map(col), ['#d71921', '#ff7a1a', '#ffd21a', '#2fbf71', '#3d8bff', '#cfcfcf'], 'color por días');
assert.deepStrictEqual([T(ev('x', dia(7))).grande, T(ev('x', dia(7))).etiq], ['7', 'DÍAS'], '«7 DÍAS»');
assert.deepStrictEqual([T(ev('x', dia(1))).grande, T(ev('x', dia(1))).etiq], ['MAÑANA', ''], '«MAÑANA»');
assert(T(ev('x', ah + 3 * 36e5)).etiq === '' && /[0-9]/.test(T(ev('x', ah + 3 * 36e5)).grande) && T(ev('x', ah + 3 * 36e5)).grande !== 'MAÑANA', 'con menos de 24 h, la cuenta atrás');
assert.strictEqual(T(ev('x', dia(7))).ink, '#000', 'negro sobre amarillo'); assert.strictEqual(T(ev('x', dia(1))).ink, '#fff', 'blanco sobre rojo');
assert.strictEqual(fechaCortaAl(new Date(2026, 11, 9, 10).getTime()), 'MIÉ 9 DIC', 'fecha «MIÉ 9 DIC»');
assert(esTarjetaAl(ev('x', dia(3)), { fase: 'activa' }) && esTarjetaAl({ origen: 'postit' }, { fase: 'activa' }) && esTarjetaAl({ tipo: 'cuenta' }, { fase: 'activa' }) && !esTarjetaAl(ev('x', dia(3)), { fase: 'sonando' }) && !esTarjetaAl(ev('x', dia(3)), { fase: 'perdida' }) && !esTarjetaAl({ tipo: 'crono' }, { fase: 'activa' }), 'activas no crono');
const prop = (id, n, extra = {}) => ({ id, tipo: 'fecha', nombre: 'Propia ' + id, objetivo: n, ...extra });
const hc = htmlAlarmas([ev('lejos', dia(9)), ev('cerca', dia(2)), prop('p', dia(7)), { id: 's', tipo: 'cuenta', nombre: 'Suena', objetivo: ah - 3e3 }], {}, ah);
assert(hc.includes('class="wa-rej"') && hc.indexOf('>Evento cerca<') < hc.indexOf('>Evento lejos<') && hc.indexOf('>Suena<') < hc.indexOf('wa-rej'), 'rejilla ordenada por lo que falta, filas antes');
assert((hc.match(/class="wa-c"/g) || []).length === 3 && (hc.match(/class="wa-x"/g) || []).length === 2, 'tres tarjetas; × en la propia y en la fila sonando, no en Outlook');
const cp = htmlAlarmas([prop('p', dia(7))], {}, ah), cp2 = cp.slice(cp.indexOf('class="wa-c"'));
assert(cp2.includes('class="wa-x" data-id="p"') && cp2.includes('--cu:#ffd21a') && cp2.includes('>7<') && cp2.includes('DÍAS'), 'propia de varios días: tarjeta con ×, color y cifra');
const cv = htmlAlarmas([prop('v', ah + 3 * 36e5)], {}, ah);
assert(cv.includes('class="wa-c"') && cv.includes('class="wa-x"') && /wa-cg corto">\d/.test(cv) && !cv.includes('MAÑANA'), 'propia de menos de 24 h: tarjeta con cuenta atrás');
const cf = htmlAlarmas([{ id: 'k', tipo: 'crono', nombre: 'Crono', inicio: ah - 5 * m }, { id: 's', tipo: 'cuenta', nombre: 'Suena', objetivo: ah - 3e3 }, { id: 'x', tipo: 'fecha', nombre: 'Perdida', objetivo: ah - 2 * 36e5 }], {}, ah);
assert(!cf.includes('wa-c"') && (cf.match(/class="wa-f/g) || []).length === 3, 'crono, sonando y perdida: filas');
for (const o of ['postit', 'outlook']) assert(htmlAlarmas([prop('o', dia(3), { origen: o })], {}, ah).includes('class="wa-c"') && !htmlAlarmas([prop('o', dia(3), { origen: o })], {}, ah).includes('wa-x'), o + ': tarjeta sin ×');
assert(!htmlAlarmas([ev('s', ah - 3e3)], {}, ah).includes('wa-c"'), 'sonando no es tarjeta');
