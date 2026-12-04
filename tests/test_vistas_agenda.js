// node tests/test_vistas_agenda.js  → debe acabar en "TEST OK"
const assert = require('assert');
const V = require('../vistas_agenda');
const loc = (d, h, m = 0) => { const x = new Date(2026, 10, d, h, m), p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:00`; };
const ev = (titulo, ini, fin, extra = {}) => ({ titulo, inicio: ini, fin, todoDia: false, lugar: '', categoria: '', ...extra });
const ahora = new Date(2026, 10, 18, 10, 0); // miércoles 18 nov 2026, 10:00
const r = { ok: true, agenda: [
  ev('Reunión', loc(18, 9, 30), loc(18, 10, 25), { lugar: 'Sala 2', categoria: 'Trabajo' }),
  ev('Dentista', loc(18, 17), loc(18, 18), { categoria: 'Salud' }),
  ev('Festivo', loc(18, 0), loc(19, 0), { todoDia: true, categoria: 'Salud' }),
  ev('Examen', loc(30, 9), loc(30, 11), { categoria: 'Trabajo' }),
  ev('Boda', loc(21, 12), loc(21, 23), { categoria: 'Familia' })] };

// importante y urgencia
assert.strictEqual(V.importante({ categoria: 'Trabajo' }, []), true, 'lista vacía = todos');
assert.strictEqual(V.importante({ categoria: '' }, null), true);
assert.strictEqual(V.importante({ categoria: 'TRABAJO' }, [{ nombre: 'trabajo' }]), true, 'sin distinguir mayúsculas');
assert.strictEqual(V.importante({ categoria: 'Ocio' }, [{ nombre: 'Trabajo' }]), false);
assert.strictEqual(V.urgencia(1), 'u-rojo'); assert.strictEqual(V.urgencia(2), 'u-naranja');
assert.strictEqual(V.urgencia(4), 'u-naranja'); assert.strictEqual(V.urgencia(5), 'u-amarillo');
assert.strictEqual(V.urgencia(9), 'u-amarillo'); assert.strictEqual(V.urgencia(10), 'u-verde');
assert.strictEqual(V.urgencia(14), 'u-verde'); assert.strictEqual(V.urgencia(15), 'u-azul');
assert.strictEqual(V.urgencia(29), 'u-azul'); assert.strictEqual(V.urgencia(30), '');

// Siguiente: el en curso cuenta; si no, el próximo con hora (el de todo el día no)
let h = V.htmlSiguiente(r, ahora);
assert.ok(h.includes('Reunión') && h.includes('termina en 25 min') && h.includes('Sala 2'), h);
h = V.htmlSiguiente(r, new Date(2026, 10, 18, 10, 30));
assert.ok(h.includes('Dentista') && h.includes('EN 6 h 30 min') && h.includes('17:00') && !h.includes('Festivo'), h);
assert.ok(V.htmlSiguiente({ ok: true, agenda: [] }, ahora).includes('Sin eventos'));

// Cuenta atrás / Cuentas atrás / Próximos
const et = [{ nombre: 'Trabajo' }, { nombre: 'Familia' }];
h = V.htmlCuentaAtras(r, et, ahora); // Reunión en curso (HOY, rojo)
assert.ok(h.includes('Reunión') && h.includes('HOY') && h.includes('u-rojo'), h);
h = V.htmlCuentaAtras(r, [{ nombre: 'Familia' }], ahora);
assert.ok(h.includes('Boda') && h.includes('3 DÍAS') && h.includes('u-naranja'), h);
assert.ok(V.htmlCuentaAtras(r, [{ nombre: 'Familia' }], new Date(2026, 10, 20, 9)).includes('MAÑANA'));
assert.ok(V.htmlCuentaAtras(r, [{ nombre: 'Nada' }], ahora).includes('Sin eventos'));
h = V.htmlCuentasAtras(r, et, ahora, 3);
assert.strictEqual((h.match(/va-card/g) || []).length, 3, 'tarjetas'); assert.ok(h.includes('12 DÍAS') && h.includes('u-verde'), h);
assert.strictEqual((V.htmlCuentasAtras(r, et, ahora, 2).match(/va-card/g) || []).length, 2);
h = V.htmlProximos(r, et, ahora, 5);
assert.ok(h.includes('>HOY<') && h.includes('>3D<') && h.includes('>12D<') && h.includes('Examen'), h);
assert.ok(!h.includes('Dentista'), 'solo importantes');

// Libre: dentro de un evento OCUPADO (hasta que acabe), fuera LIBRE (hasta el siguiente)
h = V.htmlLibre(r, ahora); assert.ok(h.includes('OCUPADO') && h.includes('hasta las 10:25') && h.includes('SIGUIENTE · 17:00'), h);
h = V.htmlLibre(r, new Date(2026, 10, 18, 12)); assert.ok(h.includes('LIBRE') && h.includes('hasta las 17:00'), h);
h = V.htmlLibre(r, new Date(2026, 10, 18, 19)); assert.ok(h.includes('LIBRE') && h.includes('el resto del día'), h);
assert.ok(!V.htmlLibre({ ok: true, agenda: [r.agenda[2]] }, ahora).includes('OCUPADO'), 'todo el día no ocupa');

// Reloj y Año
h = V.htmlReloj(r, new Date(2026, 10, 18, 10, 30)); assert.ok(h.includes('10:30') && h.includes('MIÉRCOLES') && h.includes('17:00 · Dentista'), h);
h = V.htmlAnio(new Date(2028, 2, 1)); assert.strictEqual((h.match(/<i /g) || []).length, 366, '2028 bisiesto'); assert.ok(h.includes('DÍA 61 DE 366'), h);
h = V.htmlAnio(new Date(2026, 0, 1)); assert.strictEqual((h.match(/<i /g) || []).length, 365); assert.strictEqual((h.match(/class="h"/g) || []).length, 1); assert.ok(h.includes('DÍA 1 DE 365'));

// Semana: 7 filas; hoy marcado; el festivo 2026-11-09 (Almudena) sale marcado
h = V.htmlSemana(r, ahora); assert.strictEqual((h.match(/va-sd/g) || []).length, 7); assert.ok(h.includes('va-sd hoy'), h);
h = V.htmlSemana(r, new Date(2026, 10, 7)); assert.ok(h.includes('fest') && h.includes('Almudena'), h);
// Mes: febrero de 2028 = 29 días y empieza en martes (1 hueco antes); el festivo del mes sale marcado
h = V.htmlMes(r, new Date(2028, 1, 10)); assert.strictEqual((h.match(/va-mc/g) || []).length, 29, 'feb 2028'); assert.strictEqual((h.match(/va-mv/g) || []).length, 1); assert.ok(h.includes('FEBRERO DE 2028'), h);
h = V.htmlMes(r, ahora); assert.strictEqual((h.match(/va-mc/g) || []).length, 30); assert.ok(/va-mc fest" title="Almudena"/.test(h) && h.includes('va-mc hoy'), h);
assert.ok(/<em>21<\/em><span class="va-pts"><i data-c/.test(V.htmlMes({ ok: true, agenda: [ev('B', loc(21, 12), loc(21, 13), { color: '#ff0000' })] }, ahora)), 'punto de color');
// Carga: dos eventos solapados (9-11 y 10-12) = 3 h, no 4
h = V.htmlCarga({ ok: true, agenda: [ev('A', loc(18, 9), loc(18, 11)), ev('B', loc(18, 10), loc(18, 12)), r.agenda[2]] }, ahora); assert.ok(h.includes('>3 h<') && !h.includes('>4 h<') && h.includes('>0 h<'), h);
// Etiquetas: agrupa sin distinguir mayúsculas; sin categoría = «Sin etiqueta»
h = V.htmlEtiquetas({ ok: true, categorias: [{ nombre: 'trabajo', color: '#112233' }], agenda: [ev('A', loc(19, 9), loc(19, 10), { categoria: 'Trabajo' }), ev('B', loc(20, 9), loc(20, 10), { categoria: 'TRABAJO' }), ev('C', loc(20, 12), loc(20, 13))] }, ahora);
assert.strictEqual((h.match(/va-er/g) || []).length, 2, h); assert.ok(h.includes('Sin etiqueta') && h.includes('>2<') && h.includes('data-c="#112233"'), h);
// Semana en horas y Días: columnas, bloque del evento y línea de ahora
h = V.htmlSemanaHoras(r, { h0: 8, h1: 20 }, ahora); assert.strictEqual((h.match(/va-hc/g) || []).length, 7); assert.ok(h.includes('Dentista') && h.includes('wh-ya'), h);
h = V.htmlDias(r, { ndias: 3, h0: 8, h1: 20 }, ahora); assert.strictEqual((h.match(/ va-hc/g) || []).length, 3); assert.ok(h.includes('HOY'));
assert.strictEqual((V.htmlDias(r, { ndias: 4 }, ahora).match(/ va-hc/g) || []).length, 4);
assert.ok(V.htmlAgendaModo(r, { modo: 'dias', ndias: 2 }, [], ahora).includes('va-n2'));

// Estilo del móvil: nº de días saneado (entero 1-7, por defecto 3), columnas con 1, 5 y 7 días, rango de la cabecera, duración y líneas por alto
assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map(V.nDias), [1, 2, 3, 4, 5, 6, 7]);
assert.deepStrictEqual([0, 8, -1, 2.5, '5', null, undefined, NaN].map(V.nDias), [3, 3, 3, 3, 3, 3, 3, 3]);
for (const n of [1, 5, 7]) { h = V.htmlDias(r, { ndias: n, h0: 8, h1: 20 }, ahora); assert.strictEqual((h.match(/ va-hc/g) || []).length, n, 'columnas ' + n); assert.ok(h.includes('va-n' + n) && h.includes('va-rg'), h); }
assert.strictEqual((V.htmlDias(r, { ndias: 9 }, ahora).match(/ va-hc/g) || []).length, 3, 'valor raro = 3');
assert.strictEqual(V.textoRango(+new Date(2026, 11, 2), 3), '2-4 DIC'); assert.strictEqual(V.textoRango(+new Date(2026, 10, 30), 3), '30 NOV-2 DIC');
assert.strictEqual(V.textoRango(+new Date(2026, 11, 2), 1), 'MIÉ 2 DIC'); assert.strictEqual(V.textoRango(+new Date(2026, 11, 28), 7), '28 DIC-3 ENE');
assert.strictEqual(V.rangoHorario(+new Date(2026, 11, 2, 7), +new Date(2026, 11, 2, 9)), '07:00-09:00');
assert.deepStrictEqual([45, 60, 120, 90, 1, 0].map(m => V.duracion(m * 6e4)), ['45 MIN', '1 H', '2 H', '1 H 30', '1 MIN', '']);
assert.deepStrictEqual([2, 4, 6, 9, 30].map(p => V.lineasBanda(p).join('')), ['t', 't', 'tr', 'trd', 'trd']); // con 576 px de columna: <34 px título, <48 px + rango, más + duración
assert.strictEqual(V.lineasBanda(12, 288).join(''), 'tr', 'el alto de la columna cuenta');
// bandas sólidas: color vivo + tinta, en curso con clase cur, pasado atenuado, sin color = gris; título, rango y duración
h = V.htmlDias({ ok: true, agenda: [ev('Largo', loc(18, 9), loc(18, 12), { color: '#3a86ff' }), ev('Sin color', loc(18, 14), loc(18, 15)), ev('Corto', loc(18, 15), loc(18, 15, 15), { color: '#ffd21a' })] }, { ndias: 3, h0: 8, h1: 20 }, ahora);
assert.ok(/class="wh-b cur" data-c="#[0-9a-f]{6}" data-k="#(fff|000)"/.test(h), h);
assert.ok(h.includes('data-c="#3a3a3a"') && h.includes('>09:00-12:00<') && h.includes('>3 H<') && h.includes('corto'), h);
h = V.htmlDias(r, { ndias: 3, dia: 99 }, ahora); assert.ok(h.includes('data-d="1" aria-label="Día siguiente" disabled'), 'flechas: tope'); assert.ok(h.includes('aria-label="Día anterior">'), 'flechas: hay día anterior');
assert.ok(V.htmlDias(r, { ndias: 3 }, ahora).includes('aria-label="Día anterior" disabled'));

// despacho
assert.ok(V.htmlAgendaModo(r, { modo: 'reloj' }, [], ahora).includes('va-reloj'));
assert.ok(V.htmlAgendaModo({ ok: false }, { modo: 'cuenta' }, [], ahora).includes('no disponible'));
global.htmlAgenda = () => 'CLASICO'; assert.strictEqual(V.htmlAgendaModo(r, { modo: 'horas' }, [], ahora), 'CLASICO');
console.log('TEST OK');
// Columnas por horas: los eventos de todo el día salen como chips sobre las horas; sin ninguno no hay fila
{ const rt = { ok: true, agenda: [ev('Cumple <b>', loc(18, 0), loc(19, 0), { todoDia: true })] }, d18 = new Date(2026, 10, 18, 9);
  const a = V.htmlDias(rt, { ndias: 3, h0: 8, h1: 20 }, d18), b = V.htmlDias({ ok: true, agenda: [] }, { ndias: 3, h0: 8, h1: 20 }, d18);
  assert.ok(a.includes('va-td') && a.includes('Cumple &lt;b&gt;') && (a.match(/va-tdc/g) || []).length === 3 && !b.includes('va-td'), 'todo el día en columnas'); }
