// Hábitos: lógica pura de la pestaña «Hábitos» (sin Electron ni disco; «hoy» y «ahora» llegan siempre como parámetro).
// Hábito: { id, nombre, periodo, creada:'AAAA-MM-DD…', mod, archivado? }
//   periodo: { tipo:'diaria' } | { tipo:'semana', dias:[0..6] } (0 = lunes) | { tipo:'cada', n:2..365 } (cuenta desde `creada`)
//     | { tipo:'cuota', n:1..7 } (n veces por semana natural lun–dom, cualquier día) | { tipo:'mes', dia:1..31|-1 } (-1 = último; si el mes es más corto toca su último día)
//     | { tipo:'mesdia', pos:1|2|3|4|-1, dia:0..6 } («primer lunes», «último domingo»…) | { tipo:'semanas', n:2..52, dias:[0..6] } (cada n semanas desde la semana de `creada`).
//   Opcional `objetivo` (entero 2..99): cantidad por día (p. ej. 8 vasos); sin él el hábito es de sí/no.
// Marca: { id:'<h>|<d>', h, d:'AAAA-MM-DD', e:'ok'|'skip'|'parcial', c?:1..99 (cantidad), mod }. `parcial` (exige c) = hecho a medias: nunca cuenta como hecho; en un hábito sin `objetivo` se ignora. Quitar una marca = dejar de estar en la lista (el borrado con `mod` lo anota sync_movil.registrar).
// Las fechas se tratan como días civiles en UTC (mediodía), así el cambio de hora no desplaza nada.
(function (raiz) { // envuelto para que, cargado como <script> en el panel, no ensucie el ámbito global
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RACHA = 400;
const MAX_RACHA_SEMANAS = 60; // tope de la racha de cuota

const ms = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12);
const esDia = d => typeof d === 'string' && RE_DIA.test(d) && new Date(ms(d)).toISOString().slice(0, 10) === d;
const suma = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
const idMarca = (h, d) => h + '|' + d;

const dsem = d => (new Date(ms(d)).getUTCDay() + 6) % 7; // 0 = lunes
const lunesDe = d => suma(d, -dsem(d));
const diasDelMes = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
const creadaDe = h => (h && typeof h.creada === 'string' ? h.creada.slice(0, 10) : '');

function toca(h, dia) {
  const p = h && h.periodo;
  if (!p || !esDia(dia)) return false;
  if (p.tipo === 'diaria') return true;
  if (p.tipo === 'semana') return Array.isArray(p.dias) && p.dias.includes(dsem(dia));
  if (p.tipo === 'cuota') return true; // día libre: la cuota se cumple con cualquier día de la semana
  if (p.tipo === 'mes') {
    const d = +dia.slice(8, 10), ult = diasDelMes(dia);
    return d === (p.dia === -1 ? ult : Math.min(p.dia, ult));
  }
  if (p.tipo === 'mesdia') {
    const d = +dia.slice(8, 10);
    if (dsem(dia) !== p.dia) return false;
    return p.pos === -1 ? d + 7 > diasDelMes(dia) : Math.ceil(d / 7) === p.pos;
  }
  if (p.tipo === 'semanas') {
    const c = creadaDe(h);
    if (!esDia(c) || !(p.n >= 2) || !Array.isArray(p.dias) || !p.dias.includes(dsem(dia))) return false;
    const sem = entre(lunesDe(c), lunesDe(dia)) / 7;
    return sem >= 0 && sem % p.n === 0;
  }
  if (p.tipo === 'cada') {
    const c = typeof h.creada === 'string' ? h.creada.slice(0, 10) : '';
    if (!esDia(c) || !(p.n >= 2)) return false;
    const dif = entre(c, dia);
    return dif >= 0 && dif % p.n === 0;
  }
  return false;
}

const marcaDe = (marcas, h, d) => (marcas || []).find(x => x && x.h === h.id && x.d === d);

const objetivoDe = h => (h && Number.isInteger(h.objetivo) && h.objetivo >= 2 && h.objetivo <= 99 ? h.objetivo : 0);
const cantOk = c => Number.isInteger(c) && c >= 1 && c <= 99;

function estadoMarca(h, mk) { // 'ok' | 'skip' | 'parcial' | null (sin marca, o parcial en un hábito sin objetivo: se ignora)
  if (!mk) return null;
  if (mk.e === 'skip') return 'skip';
  if (mk.e !== 'ok' && mk.e !== 'parcial') return null;
  const obj = objetivoDe(h);
  if (!obj) return mk.e === 'ok' ? 'ok' : null;
  const c = cantOk(mk.c) ? mk.c : (mk.e === 'ok' ? obj : 0);
  return c >= obj ? 'ok' : c > 0 ? 'parcial' : null;
}

function cuentaSemana(h, marcas, lunes) { // marcas ok y skip del hábito en la semana lun–dom que empieza en `lunes`
  let oks = 0, skips = 0;
  for (let i = 0; i < 7; i++) { const e = estadoMarca(h, marcaDe(marcas, h, suma(lunes, i))); if (e === 'ok') oks++; else if (e === 'skip') skips++; }
  return { oks, skips };
}

function siete(h, marcas, hoy, desde = hoy, n = 7) { // ventana de `n` días (7 por defecto) desde `desde` (por defecto hoy; la pestaña y el widget empiezan 3 días antes)
  // estados: ok | skip | parcial (marca; parcial = cantidad a medias de un hábito con objetivo) · fallo = tocaba, ya pasó y no hay marca (desde que se creó) · pendiente = toca hoy o después · notoca
  // cuota: sin marca el día es `libre` (marcable y neutro); solo falla el domingo de una semana pasada incumplida y sin skip (la semana de creación no falla)
  const c = creadaDe(h), cuota = h && h.periodo && h.periodo.tipo === 'cuota';
  return Array.from({ length: Number.isInteger(n) && n > 0 && n <= 31 ? n : 7 }, (_, i) => {
    const dia = suma(desde, i), mk = marcaDe(marcas, h, dia);
    const em = estadoMarca(h, mk);
    if (em) return { dia, estado: em };
    if (cuota) {
      if (!esDia(dia) || (dia < hoy && esDia(c) && dia < c)) return { dia, estado: 'notoca' };
      if (dia < hoy && dsem(dia) === 6 && !(esDia(c) && lunesDe(c) === lunesDe(dia))) {
        const { oks, skips } = cuentaSemana(h, marcas, lunesDe(dia));
        if (!skips && oks < h.periodo.n) return { dia, estado: 'fallo' };
      }
      return { dia, estado: 'libre' };
    }
    if (!toca(h, dia) || (dia < hoy && esDia(c) && dia < c)) return { dia, estado: 'notoca' };
    return { dia, estado: dia < hoy ? 'fallo' : 'pendiente' };
  });
}

function alternar(marcas, h, dia, e, hoy, ahora) {
  if (!h || h.archivado) return { ok: false, motivo: 'hábito archivado' };
  if (!esDia(dia) || !esDia(hoy)) return { ok: false, motivo: 'fecha no válida' };
  if (e !== 'ok' && e !== 'skip') return { ok: false, motivo: 'estado no válido' };
  if (e === 'ok' && dia > hoy) return { ok: false, motivo: 'no se puede completar un día futuro' };
  const id = idMarca(h.id, dia), actual = (marcas || []).find(x => x.id === id);
  const resto = (marcas || []).filter(x => x.id !== id);
  const obj = objetivoDe(h);
  if (e === 'ok' && obj) { // con objetivo cada pulsación sube la cantidad: 1, 2… hasta completar, y otra más lo quita
    if (estadoMarca(h, actual) === 'ok') return { ok: true, marcas: resto };
    const c = estadoMarca(h, actual) === 'parcial' ? (cantOk(actual.c) ? actual.c : 0) + 1 : 1;
    const nueva = c >= obj ? { id, h: h.id, d: dia, e: 'ok', c: obj, mod: ahora } : { id, h: h.id, d: dia, e: 'parcial', c, mod: ahora };
    return { ok: true, marcas: [...resto, nueva] };
  }
  if (actual && actual.e === e) return { ok: true, marcas: resto };
  return { ok: true, marcas: [...resto, { id, h: h.id, d: dia, e, mod: ahora }] };
}

// ¿Se cumple el plazo de un hábito «cada N» en `dia`? Es lo que la rejilla señala con un recuadro translúcido.
// cada N días / cada N semanas: los días que toca · cuota (veces por semana): cuando se cumplen 7 días desde la última vez hecho. Devuelve los días del plazo (0 = no).
function plazo(h, marcas, dia) {
  const p = h && h.periodo, c = creadaDe(h);
  if (!p || !esDia(dia)) return 0;
  if (p.tipo === 'cada' || p.tipo === 'semanas') return toca(h, dia) && !(esDia(c) && dia < c) ? p.n * (p.tipo === 'cada' ? 1 : 7) : 0;
  return p.tipo === 'cuota' && ultimaVez(h, marcas, suma(dia, -1)) === 6 ? 7 : 0;
}

function rachaCuota(h, marcas, hoy, c) { // semanas naturales seguidas cumplidas; la actual suma si ya cumple pero no rompe; skip en la semana = perdonada (si no cumple, neutra; si cumple, suma)
  let n = 0;
  const l0 = lunesDe(hoy);
  for (let i = 0; i < MAX_RACHA_SEMANAS; i++) {
    const lunes = suma(l0, -7 * i);
    if (esDia(c) && lunes < lunesDe(c)) break;
    const { oks, skips } = cuentaSemana(h, marcas, lunes);
    if (oks >= h.periodo.n) n++; // cumplida (con skip o sin él) suma
    else if (skips) continue; // perdonada sin cumplir: neutra
    else if (i > 0) break;
  }
  return n;
}

function racha(h, marcas, hoy) {
  const c = creadaDe(h);
  if (h && h.periodo && h.periodo.tipo === 'cuota') return rachaCuota(h, marcas, hoy, c);
  let n = 0;
  for (let i = 0; i < MAX_RACHA; i++) {
    const dia = suma(hoy, -i);
    if (esDia(c) && dia < c) break;
    const em = estadoMarca(h, marcaDe(marcas, h, dia));
    if (em === 'ok') n++;
    else if (em === 'skip') continue;
    else if (toca(h, dia) && i > 0) break; // hoy pendiente no rompe
  }
  return n;
}

function ultimaVez(h, marcas, hoy) { // días desde el último día hecho (estado ok) hasta hoy; 0 = hoy; null si nunca. Los días futuros no cuentan
  let mejor = null;
  for (const mk of marcas || []) {
    if (!mk || !h || mk.h !== h.id || !esDia(mk.d) || !esDia(hoy) || mk.d > hoy || estadoMarca(h, mk) !== 'ok') continue;
    if (mejor === null || mk.d > mejor) mejor = mk.d;
  }
  return mejor === null ? null : entre(mejor, hoy);
}

function progreso(h, marcas, hoy) { // solo cuota: semana lun–dom en curso
  if (!h || !h.periodo || h.periodo.tipo !== 'cuota' || !esDia(hoy)) return null;
  const { oks, skips } = cuentaSemana(h, marcas, lunesDe(hoy));
  return { hecho: oks, meta: h.periodo.n, perdonada: skips > 0 };
}

function cantidad(h, marcas, dia) { // { c, meta } del día para un hábito con objetivo; null si no lo tiene
  const meta = objetivoDe(h);
  if (!meta) return null;
  const mk = marcaDe(marcas, h, dia), e = estadoMarca(h, mk);
  if (e !== 'ok' && e !== 'parcial') return { c: 0, meta };
  return { c: Math.min(meta, cantOk(mk.c) ? mk.c : meta), meta };
}

const idOk = id => typeof id === 'string' && id.length > 0 && id.length <= 64;
const modOk = x => (typeof x.mod === 'number' && Number.isFinite(x.mod) ? { mod: x.mod } : {});

function limpiaPeriodo(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.tipo === 'diaria') return { tipo: 'diaria' };
  if (p.tipo === 'semana') {
    const dias = [...new Set((Array.isArray(p.dias) ? p.dias : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    return dias.length ? { tipo: 'semana', dias } : null;
  }
  if (p.tipo === 'cada') return Number.isInteger(p.n) && p.n >= 2 && p.n <= 365 ? { tipo: 'cada', n: p.n } : null;
  if (p.tipo === 'cuota') return Number.isInteger(p.n) && p.n >= 1 && p.n <= 7 ? { tipo: 'cuota', n: p.n } : null;
  if (p.tipo === 'mes') return Number.isInteger(p.dia) && ((p.dia >= 1 && p.dia <= 31) || p.dia === -1) ? { tipo: 'mes', dia: p.dia } : null;
  if (p.tipo === 'mesdia') return [1, 2, 3, 4, -1].includes(p.pos) && Number.isInteger(p.dia) && p.dia >= 0 && p.dia <= 6 ? { tipo: 'mesdia', pos: p.pos, dia: p.dia } : null;
  if (p.tipo === 'semanas') {
    const dias = [...new Set((Array.isArray(p.dias) ? p.dias : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    return Number.isInteger(p.n) && p.n >= 2 && p.n <= 52 && dias.length ? { tipo: 'semanas', n: p.n, dias } : null;
  }
  return null;
}

function limpiaHabito(x) {
  if (!x || typeof x !== 'object' || !idOk(x.id) || typeof x.nombre !== 'string') return null;
  const nombre = x.nombre.trim().slice(0, 60).trim(), periodo = limpiaPeriodo(x.periodo);
  if (!nombre || !periodo) return null;
  const o = { id: x.id, nombre, periodo, creada: typeof x.creada === 'string' ? x.creada.slice(0, 40) : '', ...modOk(x) };
  if (Number.isInteger(x.objetivo) && x.objetivo >= 2 && x.objetivo <= 99) o.objetivo = x.objetivo;
  if (x.archivado === true) o.archivado = true;
  return o;
}

function limpiaMarca(x) {
  if (!x || typeof x !== 'object' || !idOk(x.h) || !esDia(x.d) || (x.e !== 'ok' && x.e !== 'skip' && x.e !== 'parcial')) return null;
  if (x.e === 'parcial' && !cantOk(x.c)) return null;
  return { id: idMarca(x.h, x.d), h: x.h, d: x.d, e: x.e, ...(x.e !== 'skip' && cantOk(x.c) ? { c: x.c } : {}), ...modOk(x) };
}

const API = { sumaDias: suma, toca, siete, alternar, racha, ultimaVez, plazo, progreso, cantidad, limpiaHabito, limpiaMarca, idMarca };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.Habitos = API;
})(typeof window !== 'undefined' ? window : globalThis);
