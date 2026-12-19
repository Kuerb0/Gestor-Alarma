// Hábitos: lógica pura de la pestaña «Hábitos» (sin Electron ni disco; «hoy» y «ahora» llegan siempre como parámetro).
// Hábito: { id, nombre, periodo, creada:'AAAA-MM-DD…', mod, archivado? }
//   periodo: { tipo:'diaria' } | { tipo:'semana', dias:[0..6] } (0 = lunes) | { tipo:'cada', n:2..365 } (cuenta desde `creada`).
// Marca: { id:'<h>|<d>', h, d:'AAAA-MM-DD', e:'ok'|'skip', mod }. Quitar una marca = dejar de estar en la lista (el borrado con `mod` lo anota sync_movil.registrar).
// Las fechas se tratan como días civiles en UTC (mediodía), así el cambio de hora no desplaza nada.
(function (raiz) { // envuelto para que, cargado como <script> en el panel, no ensucie el ámbito global
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RACHA = 400;

const ms = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12);
const esDia = d => typeof d === 'string' && RE_DIA.test(d) && new Date(ms(d)).toISOString().slice(0, 10) === d;
const suma = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
const idMarca = (h, d) => h + '|' + d;

function toca(h, dia) {
  const p = h && h.periodo;
  if (!p || !esDia(dia)) return false;
  if (p.tipo === 'diaria') return true;
  if (p.tipo === 'semana') return Array.isArray(p.dias) && p.dias.includes((new Date(ms(dia)).getUTCDay() + 6) % 7);
  if (p.tipo === 'cada') {
    const c = typeof h.creada === 'string' ? h.creada.slice(0, 10) : '';
    if (!esDia(c) || !(p.n >= 2)) return false;
    const dif = entre(c, dia);
    return dif >= 0 && dif % p.n === 0;
  }
  return false;
}

const marcaDe = (marcas, h, d) => (marcas || []).find(x => x && x.h === h.id && x.d === d);

function siete(h, marcas, hoy, desde = hoy, n = 7) { // ventana de `n` días (7 por defecto; el widget usa 9: ayer + hoy + 7) desde `desde` (por defecto hoy)
  // estados: ok | skip (marca) · fallo = tocaba, ya pasó y no hay marca (desde que se creó) · pendiente = toca hoy o después · notoca
  const c = h && typeof h.creada === 'string' ? h.creada.slice(0, 10) : '';
  return Array.from({ length: Number.isInteger(n) && n > 0 && n <= 31 ? n : 7 }, (_, i) => {
    const dia = suma(desde, i), mk = marcaDe(marcas, h, dia);
    if (mk && (mk.e === 'ok' || mk.e === 'skip')) return { dia, estado: mk.e };
    if (!toca(h, dia) || (dia < hoy && esDia(c) && dia < c)) return { dia, estado: 'notoca' };
    return { dia, estado: dia < hoy ? 'fallo' : 'pendiente' };
  });
}

function alternar(marcas, h, dia, e, hoy, ahora) {
  if (!h || h.archivado) return { ok: false, motivo: 'hábito archivado' };
  if (!esDia(dia) || !esDia(hoy)) return { ok: false, motivo: 'fecha no válida' };
  if (e !== 'ok' && e !== 'skip') return { ok: false, motivo: 'estado no válido' };
  if (e === 'ok' && dia > hoy) return { ok: false, motivo: 'no se puede completar un día futuro' };
  if (e === 'skip' && dia < hoy) return { ok: false, motivo: 'no se puede saltar un día pasado' };
  const id = idMarca(h.id, dia), actual = (marcas || []).find(x => x.id === id);
  const resto = (marcas || []).filter(x => x.id !== id);
  if (actual && actual.e === e) return { ok: true, marcas: resto };
  return { ok: true, marcas: [...resto, { id, h: h.id, d: dia, e, mod: ahora }] };
}

function racha(h, marcas, hoy) {
  const c = h && typeof h.creada === 'string' ? h.creada.slice(0, 10) : '';
  let n = 0;
  for (let i = 0; i < MAX_RACHA; i++) {
    const dia = suma(hoy, -i);
    if (esDia(c) && dia < c) break;
    const mk = marcaDe(marcas, h, dia);
    if (mk && mk.e === 'ok') n++;
    else if (mk && mk.e === 'skip') continue;
    else if (toca(h, dia) && i > 0) break; // hoy pendiente no rompe
  }
  return n;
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
  return null;
}

function limpiaHabito(x) {
  if (!x || typeof x !== 'object' || !idOk(x.id) || typeof x.nombre !== 'string') return null;
  const nombre = x.nombre.trim().slice(0, 60).trim(), periodo = limpiaPeriodo(x.periodo);
  if (!nombre || !periodo) return null;
  const o = { id: x.id, nombre, periodo, creada: typeof x.creada === 'string' ? x.creada.slice(0, 40) : '', ...modOk(x) };
  if (x.archivado === true) o.archivado = true;
  return o;
}

function limpiaMarca(x) {
  if (!x || typeof x !== 'object' || !idOk(x.h) || !esDia(x.d) || (x.e !== 'ok' && x.e !== 'skip')) return null;
  return { id: idMarca(x.h, x.d), h: x.h, d: x.d, e: x.e, ...modOk(x) };
}

const API = { sumaDias: suma, toca, siete, alternar, racha, limpiaHabito, limpiaMarca, idMarca };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.Habitos = API;
})(typeof window !== 'undefined' ? window : globalThis);
