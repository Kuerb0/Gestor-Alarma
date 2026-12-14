// visiblesAlarmas (motor, lo usa la pestaña Inicio) y el widget Alarmas = eventos de Outlook con etiqueta (graficos.js no es un módulo: se evalúa en un contexto aparte, con el global Tiempo; el widget vive en vistas_agenda.js)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const Tiempo = require('../tiempo');
const { visiblesAlarmas, htmlSistema, htmlAgenda } = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ visiblesAlarmas, htmlSistema, htmlAgenda })', { Tiempo });
const V = require('../vistas_agenda');
const ah = 1e12, m = 6e4;
const l = [
  { id: 'a', tipo: 'cuenta', nombre: 'Pizza <b>', objetivo: ah + 25 * m },
  { id: 'b', tipo: 'cuenta', nombre: 'Sonando', objetivo: ah - 3e3 },
  { id: 'c', tipo: 'fecha', nombre: 'Cita', objetivo: ah + 3 * 36e5, origen: 'outlook' },
  { id: 'd', tipo: 'crono', nombre: 'Estudio', inicio: ah - 5 * m },
  { id: 'e', tipo: 'fecha', nombre: 'Hecha', objetivo: ah - 10 * 60 * m, avisada: true },
];
// motor (pestaña Inicio): lo que suena primero, sin terminadas; n inválido = 5; búsqueda sin tildes
assert.deepStrictEqual(visiblesAlarmas(l, { n: 3 }, ah).vis.map(x => x.id)[0], 'b', 'lo que suena, primero');
assert.strictEqual(visiblesAlarmas(l, { n: 99 }, ah).vis.length, 4, 'n inválido = 5; 4 activas');
assert.strictEqual(visiblesAlarmas(l, { externas: false }, ah).vis.some(x => x.origen), false, 'sin externas');
assert.deepStrictEqual(visiblesAlarmas(l, { q: 'ESTUDIÓ' }, ah).vis.map(x => x.id), ['d'], 'búsqueda sin tildes ni mayúsculas');
// cifra protagonista del estilo nothing (Sistema: CPU; Agenda: hora del próximo evento)
assert(htmlSistema({ cpu: 37.4, ramUsada: 1, ramTotal: 2, discoTotal: 2, discoLibre: 1, dispositivos: [] }, null).includes('<div class="cifra puntos">37%</div>'), 'cifra CPU');
const d9 = new Date(2030, 0, 1, 9, 0), ag = { ok: true, agenda: [{ titulo: 'Cita', inicio: new Date(2030, 0, 1, 10, 30).toISOString() }] };
assert(htmlAgenda(ag, {}, d9).includes('<div class="cifra puntos">10:30</div>') && !htmlAgenda({ ok: true, agenda: [] }, {}, d9).includes('cifra'), 'cifra Agenda');


// ---- Widget Alarmas: solo eventos de Outlook con etiqueta alarma/atención (como Store.kt isImportant del móvil)
const ahora = new Date(2026, 11, 2, 10, 0), now = +ahora, h = 36e5, d = 864e5;
const E = (titulo, ini, fin, cat, extra = {}) => ({ titulo, inicio: new Date(ini).toISOString(), fin: new Date(fin ?? ini + h).toISOString(), categoria: cat, todoDia: false, ...extra });
assert.deepStrictEqual(V.ETIQUETAS_IMPORTANTES, ['alarma', 'atencion']);
const imp = c => V.esImportanteEtiqueta({ categoria: c });
assert(imp('Alarma') && imp('ATENCIÓN') && imp('atencion') && imp('Atención urgente') && imp('Trabajo, Alarma'), 'etiquetas que cuentan');
assert(!imp('Largo plazo') && !imp('') && !imp(undefined) && !V.esImportanteEtiqueta({}) && !V.esImportanteEtiqueta(null), 'etiquetas que no');
assert(V.esImportanteEtiqueta({ categorias: ['Clase', 'alarma'] }), 'lista de categorías');
const rr = { ok: true, agenda: [
  E('Lejos', now + 20 * d, null, 'Atención'), E('Cerca', now + 5 * h, null, 'Alarma'), E('Sin etiqueta', now + 2 * h, null, ''), E('Clase', now + 3 * h, null, 'Clase'),
  E('Terminado', now - 5 * h, now - 4 * h, 'Alarma'), E('En curso', now - h, now + h, 'Atención urgente'), E('Hoy tarde', now + 9 * h, null, 'alarma'),
  E('Muy lejos', now + 400 * d, null, 'Alarma'), E('Mañana', now + d + h, null, 'Atención'), E('Todo hoy', new Date(2026, 11, 2).getTime(), new Date(2026, 11, 3).getTime(), 'Alarma', { todoDia: true })] };
const ev = V.eventosAlarmas(rr, ahora, { n: 8 }).map(e => e.titulo);
assert.deepStrictEqual(ev, ['Todo hoy', 'En curso', 'Cerca', 'Hoy tarde', 'Mañana', 'Lejos'], 'solo con etiqueta, ni terminados ni a más de 364 días, por inicio');
assert.strictEqual(V.eventosAlarmas(rr, ahora, { n: 3 }).length, 3, 'límite n'); assert.strictEqual(V.eventosAlarmas(rr, ahora, { n: 99 }).length, 5, 'n inválido = 5');
assert.strictEqual(V.eventosAlarmas(rr, ahora, { n: 8, dias: 10 }).length, 5, 'horizonte'); assert.strictEqual(V.eventosAlarmas(null, ahora).length, 0);
assert.deepStrictEqual(V.eventosAlarmas(rr, ahora, { n: 8, solo: 'atencion' }).map(e => e.titulo), ['En curso', 'Mañana', 'Lejos'], 'solo Atención: sin Alarma ni sociales');
const Tj = (e) => V.tarjetaAlarma({ i: e.i, f: e.f ?? e.i + h, todoDia: false, ...e }, ahora);
assert.deepStrictEqual([Tj({ i: now - h, f: now + h }).grande, Tj({ i: now - h, f: now + h }).etiq, Tj({ i: now - h, f: now + h }).col], ['AHORA', '', '#d71921'], 'en curso');
assert(/[0-9]/.test(Tj({ i: now + 5 * h }).grande) && Tj({ i: now + 5 * h }).etiq === '' && Tj({ i: now + 5 * h }).corto, 'menos de 24 h: cuenta atrás en vivo');
assert.deepStrictEqual([Tj({ i: now + d + h }).grande, Tj({ i: now + d + h }).etiq], ['MAÑANA', ''], 'mañana');
assert.deepStrictEqual([Tj({ i: now + 7 * d }).grande, Tj({ i: now + 7 * d }).etiq, Tj({ i: now + 7 * d }).col, Tj({ i: now + 7 * d }).ink], ['7', 'DÍAS', '#ffd21a', '#000'], '7 DÍAS');
assert.strictEqual(Tj({ i: now + 50 * d }).col, '#cfcfcf', 'lejos: gris');
assert.strictEqual(Tj({ i: new Date(2026, 11, 9, 10).getTime() }).fecha, 'MIÉ 9 DIC', 'fecha corta');
assert.strictEqual(V.tarjetaAlarma({ i: new Date(2026, 11, 2).getTime(), f: new Date(2026, 11, 3).getTime(), todoDia: true }, ahora).grande, 'HOY', 'todo el día de hoy');
const hh = V.htmlAlarmasEv({ ok: true, agenda: [E('Cita <b>', now + 7 * d, null, 'Alarma'), E('Otra', now + 2 * d, null, 'Clase')] }, { n: 5 }, ahora);
assert(hh.includes('wa-lista') && (hh.match(/class="wa-f"/g) || []).length === 1 && hh.includes('Cita &lt;b&gt;') && !hh.includes('Otra') && !hh.includes('wa-x') && !hh.includes('wa-texto') && hh.includes('data-cu="#ffd21a"') && hh.includes('class="wa-pil"') && hh.includes('>Alarma<') && !hh.includes('wa-o'), 'fila con barra y píldora de etiqueta, sin ×, sin campo, título escapado, sin óvalos');
assert(Tj({ i: now + d + h }).tinte > Tj({ i: now + 7 * d }).tinte && Tj({ i: now + 7 * d }).tinte > Tj({ i: now + 50 * d }).tinte && Tj({ i: now - h, f: now + h }).tinte === Tj({ i: now + h }).tinte, 'el tinte de la fila crece al acercarse el evento');
assert(V.htmlAlarmasEv({ ok: true, agenda: [E('X', now + d, null, 'Clase')] }, {}, ahora).includes('Sin eventos con etiqueta alarma/atención'), 'vacío');
assert(V.htmlAlarmasEv(null, {}, ahora).includes('Cargando') && V.htmlAlarmasEv({ ok: false }, {}, ahora).includes('no disponible'), 'sin cargar / sin agenda');
const f1 = V.firmaAlarmasEv(rr, { n: 8 }, ahora), f2 = V.firmaAlarmasEv(rr, { n: 8 }, new Date(now + 6 * h));
assert(f1 !== f2 && V.firmaAlarmasEv(rr, { n: 8 }, ahora) === f1, 'la firma cambia al entrar en curso y es estable');
console.log('test_alarmas_widget (Outlook por etiqueta) OK');

// «Importante» (modos Cuenta/Cuentas atrás) mira todas las etiquetas del evento, no solo la primera
assert(V.importante({ categoria: 'Clase', categorias: ['Clase', 'Atención'] }, [{ nombre: 'Atención' }]), 'segunda etiqueta');
assert(!V.importante({ categoria: 'Clase', categorias: ['Clase'] }, [{ nombre: 'Atención' }]), 'sin la etiqueta');
assert(V.importante({ categoria: 'ATENCIÓN', categorias: ['ATENCIÓN', 'Social'] }, [{ nombre: 'Trabajo' }]), 'atención sin añadir nombres');
assert(!V.importante({ categoria: 'Personal' }, [{ nombre: 'Trabajo' }]), 'sin etiqueta importante');

assert.strictEqual(V.eventosAlarmas({ agenda: Array.from({ length: 12 }, (_, k) => ({ titulo: 'e' + k, inicio: new Date(Date.now() + (k + 1) * 36e5).toISOString(), categoria: 'Alarma' })) }, new Date(), { n: 3, todos: true }).length, 12, 'todos: sin límite de n (scroll)');
// numEventos: única fuente de «cuántos eventos» (3/5/8; lo demás, 5)
assert.deepStrictEqual(V.NUM_EVENTOS, [3, 5, 8]);
assert([3, 5, 8].every(n => V.numEventos(n) === n) && [undefined, 4, 99, '3'].every(n => V.numEventos(n) === 5), 'numEventos');
assert.strictEqual(V.eventosAlarmas({ agenda: Array.from({ length: 10 }, (_, k) => ({ titulo: 'e' + k, inicio: new Date(Date.now() + (k + 1) * 36e5).toISOString(), categoria: 'Alarma' })) }, new Date(), { n: 4 }).length, 5, 'n inválido = 5');

// social + todo el día (cumpleaños): entra al widget y se dibuja como una fila más; social con hora o todo el día de otra etiqueta, no
const cumple = E('Cumple <i>', new Date(2026, 11, 10).getTime(), new Date(2026, 11, 11).getTime(), 'Social', { todoDia: true });
assert(V.esSocialTodoDia(cumple) && !V.esSocialTodoDia(E('Cena', now + d, null, 'Social')) && !V.esSocialTodoDia({ ...cumple, categoria: 'Clase' }), 'esSocialTodoDia');
const hs = V.htmlAlarmasEv({ ok: true, agenda: [cumple, E('Cena', now + d, null, 'Social'), E('Cita', now + 2 * d, null, 'Alarma')] }, {}, ahora);
assert.strictEqual((hs.match(/class="wa-f"/g) || []).length, 2, 'dos filas: cumpleaños y cita'); assert(hs.includes('Cumple &lt;i&gt;') && !hs.includes('Cena'), 'título escapado; social con hora fuera');
console.log('test_alarmas_widget (social todo el día) OK');
