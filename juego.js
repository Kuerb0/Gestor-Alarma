// Tiempo de juego: cuánto se ha jugado hoy y esta semana, límites de ese día / esa semana y cuándo avisar. Puro: sin electron ni fs; recibe «ahora» en ms.
// Estado (juego.json): { limites: { clave: min }, avisado: { misma clave: límite con el que ya se avisó }, preguntado: día, ultDia, ultSem }.
// Claves de `limites`: 'd' + día o 's' + lunes de la semana. 0 = sin límite; sin clave = no se ha decidido.
const { SIN } = require('./categorias_uso');
const LANZADORES = ['steam.exe', 'steamwebhelper.exe', 'epicgameslauncher.exe'], MAX = { dia: 1440, semana: 10080 }, SUG = { dia: 120, semana: 600 }, MIN = 6e4;
const p2 = n => String(n).padStart(2, '0'), dia = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const inicioDia = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
const inicioSemana = ms => { const d = inicioDia(ms); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
const claves = ahora => ({ d: dia(inicioDia(ahora)), s: dia(inicioSemana(ahora)) });
const minutos = (x, max) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x)) : null;

// `cat` = categoría del tramo (categorias_uso.clasificar): manda la regla del usuario; sin regla vale lo que detectó el vigía (tr.j)
const esJuego = (tr, cat) => !!tr && tr.n === 'a' && !LANZADORES.includes(tr.exe) && (cat === 'Juegos' || (cat === SIN && !!tr.j));

function sanear(e) {
  e = e && typeof e === 'object' ? e : {};
  const mapa = m => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => /^[ds]\d{4}-\d{2}-\d{2}$/.test(k) && minutos(v, MAX.semana) !== null));
  return { limites: mapa(e.limites), avisado: mapa(e.avisado), preguntado: typeof e.preguntado === 'string' ? e.preguntado : '', ultDia: minutos(e.ultDia, MAX.dia) || SUG.dia, ultSem: minutos(e.ultSem, MAX.semana) || SUG.semana };
}
// `tramos` = solo los de juego; `abierto` = tramo de juego en marcha ahora (ya incluido en `tramos`) o nada
function resumen(tramos, est, ahora, abierto) {
  const e = sanear(est), k = claves(ahora), d0 = inicioDia(ahora).getTime(), s0 = inicioSemana(ahora).getTime(), por = new Map();
  let hoy = 0, semana = 0;
  for (const t of tramos) {
    semana += Math.max(0, Math.min(t.f, ahora) - Math.max(t.i, s0));
    const h = Math.max(0, Math.min(t.f, ahora) - Math.max(t.i, d0)), n = t.j || t.d || t.exe;
    if (h) { hoy += h; por.set(n, (por.get(n) || 0) + h); }
  }
  const lim = c => c in e.limites ? e.limites[c] : null;
  return { hoy, semana, limHoy: lim('d' + k.d), limSem: lim('s' + k.s), sugHoy: e.ultDia, sugSem: e.ultSem, jugando: abierto ? abierto.j || abierto.d || abierto.exe : null,
    juegos: [...por].map(([d, ms]) => ({ d, ms })).sort((a, b) => b.ms - a.ms) };
}
function ponLimite(est, que, min, ahora) { // que = 'dia' | 'semana'; un valor no válido no cambia nada. Se quedan solo los límites de hoy y de esta semana
  const v = MAX[que] ? minutos(min, MAX[que]) : null; if (v === null) return est;
  const e = sanear(est), k = claves(ahora), vivas = ['d' + k.d, 's' + k.s], deja = m => Object.fromEntries(Object.entries(m).filter(([c]) => vivas.includes(c)));
  return { ...e, limites: { ...deja(e.limites), [vivas[que === 'dia' ? 0 : 1]]: v }, avisado: deja(e.avisado), ...(v ? { [que === 'dia' ? 'ultDia' : 'ultSem']: v } : {}) };
}
// Qué avisar ahora: 'limite' (elegir el de hoy, una vez al día), 'dia' y 'semana' (te has pasado; otra vez solo si se amplía el límite y se vuelve a pasar). Solo mientras se juega.
function revisar(r, est, ahora) {
  const e = sanear(est), k = claves(ahora), avisos = []; if (!r.jugando) return { avisos, est: e };
  if (r.limHoy === null && e.preguntado !== k.d && r.hoy >= MIN) { avisos.push('limite'); e.preguntado = k.d; }
  for (const [que, c, ms, lim] of [['dia', 'd' + k.d, r.hoy, r.limHoy], ['semana', 's' + k.s, r.semana, r.limSem]])
    if (lim && ms >= lim * MIN && !(e.avisado[c] >= lim)) { avisos.push(que); e.avisado[c] = lim; }
  return { avisos, est: e };
}
module.exports = { claves, esJuego, sanear, resumen, ponLimite, revisar };
