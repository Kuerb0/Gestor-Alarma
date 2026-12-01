// node tests/test_minis.js  → debe acabar en "TEST OK"
const assert = require('assert');
const V = require('../vistas_agenda');
const loc = (d, h, m = 0, mes = 10) => { const x = new Date(2026, mes, d, h, m), p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:00`; };
const ev = (titulo, ini, fin, extra = {}) => ({ titulo, inicio: ini, fin, todoDia: false, lugar: '', categoria: '', ...extra });
const ahora = new Date(2026, 10, 18, 10, 0); // miércoles 18 nov 2026, 10:00
const horas = ll => Array.from({ length: 24 }, (_, h) => ({ hora: String(h).padStart(2, '0') + ':00', lluvia: ll[h] || 0 }));
const meteo = ll => ({ lista: [{ clave: 'A', nombre: 'Madrid', r: { ok: true, lugar: { nombre: 'Madrid' }, actual: { temp: 14.4 }, horas: horas(ll), dias: [{ lluvia: 50 }] } }] });
const txt = h => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

// semana ISO
assert.strictEqual(V.semanaISO(new Date(2027, 0, 1)), 53, '1 ene 2027 = semana 53 de 2026');
assert.strictEqual(V.semanaISO(new Date(2027, 0, 4)), 1, '4 ene 2027 = semana 1');
assert.ok(txt(V.htmlMini('semana', {}, new Date(2027, 0, 1))).includes('|53|'));

// próximo festivo (Madrid): desde el 18 nov 2026 es Constitución, 19 días; el mismo día cuenta como HOY
assert.deepStrictEqual(V.proxFestivo(ahora), { d: 19, nombre: 'Constitución' });
assert.strictEqual(V.proxFestivo(new Date(2026, 11, 7, 23)).d, 0);
assert.ok(V.htmlMini('festivo', {}, ahora).includes('Constitución') && V.htmlMini('festivo', {}, ahora).includes('>19<'));
assert.strictEqual(V.proxFestivo(new Date(2028, 0, 1)), null);

// min: en curso = AHORA; si no, minutos / horas
const r = { ok: true, agenda: [
  ev('Reunión', loc(18, 9, 30), loc(18, 10, 25)), ev('Dentista', loc(18, 17), loc(18, 18)), ev('Pasado', loc(18, 8), loc(18, 9)), ev('Festivo', loc(18, 0), loc(19, 0), { todoDia: true })] };
let h = V.htmlMini('min', { correo: r }, ahora);
assert.ok(h.includes('AHORA') && h.includes('10:25'), h);
h = V.htmlMini('min', { correo: r }, new Date(2026, 10, 18, 10, 30));
assert.ok(h.includes('>6H30<') && h.includes('Dentista'), h);
h = V.htmlMini('min', { correo: r }, new Date(2026, 10, 18, 16, 40));
assert.ok(h.includes(">20'<"), h);
assert.ok(V.htmlMini('min', { correo: null }, ahora).includes('—'), 'sin datos');

// hoy: solo cuenta los que quedan (ni los terminados ni los de todo el día)
assert.ok(txt(V.htmlMini('hoy', { correo: r }, ahora)).includes('|2|') && V.htmlMini('hoy', { correo: r }, ahora).includes('quedan de 3'), 'a las 10:00 quedan Reunión y Dentista de 3');
assert.ok(V.htmlMini('hoy', { correo: r }, new Date(2026, 10, 18, 19)).includes('>0<'));

// paraguas: según la lluvia en las horas de los eventos que quedan; sin eventos, hasta las 22
const mojado = (ll, agenda) => V.infoParaguas(V.htmlMini ? agenda.map(e => ({ ...e, i: +new Date(e.inicio), f: +new Date(e.fin) })) : [], meteo(ll).lista[0].r, ahora);
assert.strictEqual(mojado({ 17: 60 }, r.agenda.filter(e => e.titulo === 'Dentista')).s, 'si', 'lluvia 60 % a las 17 y hay evento a esa hora');
assert.strictEqual(mojado({ 17: 39 }, r.agenda.filter(e => e.titulo === 'Dentista')).s, 'no', '39 % no llega al umbral');
assert.strictEqual(mojado({ 17: 40 }, r.agenda.filter(e => e.titulo === 'Dentista')).s, 'si', '40 % entra');
assert.strictEqual(mojado({ 12: 90 }, r.agenda.filter(e => e.titulo === 'Dentista')).s, 'no', 'llueve, pero no durante ningún evento');
assert.strictEqual(mojado({ 8: 90 }, r.agenda.filter(e => e.titulo === 'Pasado')).s, 'no', 'un evento ya terminado no cuenta (se mira hasta las 22 y a las 8 ya pasó)');
h = V.htmlMini('paraguas', { correo: { ok: true, agenda: [] }, meteo: meteo({ 15: 70 }), ciudad: 'A' }, ahora);
assert.ok(h.includes('SÍ') && h.includes('70% a las 15:00'), 'sin eventos: mira hasta las 22 → ' + h);
h = V.htmlMini('paraguas', { correo: { ok: true, agenda: [] }, meteo: meteo({ 23: 90, 9: 90 }), ciudad: 'A' }, ahora);
assert.ok(h.includes('NO') && h.includes('hasta las 22'), 'después de las 22 (o ya pasado) no cuenta → ' + h);
h = V.htmlMini('paraguas', { correo: r, meteo: meteo({ 10: 80 }), ciudad: 'A' }, ahora);
assert.ok(h.includes('SÍ') && h.includes('ahora'), 'evento en curso con lluvia → ahora');
assert.ok(V.htmlMini('paraguas', { correo: r, meteo: null }, ahora).includes('—'), 'sin tiempo');

// dias: días de calendario hasta el próximo importante, con color de urgencia
h = V.htmlMini('dias', { correo: { ok: true, agenda: [ev('Boda', loc(21, 12), loc(21, 23), { categoria: 'Familia' })] }, etiquetas: [] }, ahora);
assert.ok(h.includes('u-naranja') && h.includes('>3<'), h);

// libre / carga / temp / tareas
assert.ok(V.htmlMini('libre', { correo: r }, new Date(2026, 10, 18, 10, 10)).includes('OCUPADO'));
assert.ok(V.htmlMini('carga', { correo: { ok: true, agenda: [ev('A', loc(18, 9), loc(18, 11)), ev('B', loc(18, 10), loc(18, 12))] } }, ahora).includes('>3<'), 'solapes una vez: 9-12 = 3 h');
assert.ok(V.htmlMini('temp', { meteo: meteo({ 10: 35 }), ciudad: 'A' }, ahora).includes('14°') && V.htmlMini('temp', { meteo: meteo({ 10: 35 }), ciudad: 'A' }, ahora).includes('lluvia 35%'));
const ts = [{ id: 'a', texto: 'Segunda', hecha: false, creada: '2' }, { id: 'b', texto: 'Primera', hecha: false, creada: '1' }, { id: 'c', texto: 'Hecha', hecha: true, creada: '0' }];
assert.ok(txt(V.htmlMini('tareas', { tareas: ts }, ahora)).includes('|2|') && V.htmlMini('tareas', { tareas: ts, abre: true }, ahora).includes('mini-texto'));
h = V.htmlMini('tarea', { tareas: ts }, ahora);
assert.ok(h.includes('Primera') && h.includes('data-id="b"') && h.includes('+ 1') === false && h.includes('· +1'), h);
assert.ok(V.htmlMini('sync', { leido: +ahora - 5 * 6e4 }, ahora).includes("5'"));
assert.strictEqual(V.MINIS.length, 14);
console.log('TEST OK');
