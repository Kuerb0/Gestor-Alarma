// Tiempo de juego: cuánto se ha jugado hoy y cada día de esta semana, límite de cada día y cuándo avisar. Puro: sin electron ni fs; recibe «ahora» en ms.
// Estado (juego.json): { plan: null | [7 minutos, lunes a domingo], limites: { 'dAAAA-MM-DD': min }, avisado: { misma clave: límite con el que ya se avisó }, preguntado: día, ultDia }.
// El límite de un día es el suyo propio (`limites`, un cambio solo para ese día) o, si no tiene, el del plan, que se repite cada semana. 0 = sin límite; null = sin decidir.
const { SIN } = require('./categorias_uso');
const LANZADORES = ['steam.exe', 'steamwebhelper.exe', 'epicgameslauncher.exe'], MAX = 1440, SUG = 120, MIN = 6e4;
const p2 = n => String(n).padStart(2, '0'), dia = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const inicioDia = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
const inicioSemana = ms => { const d = inicioDia(ms); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
const claves = ahora => ({ d: dia(inicioDia(ahora)), s: dia(inicioSemana(ahora)) });
const minutos = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(MAX, Math.round(x)) : null;
const limpiaPlan = p => Array.isArray(p) && p.length === 7 && p.every(x => minutos(x) !== null) ? p.map(minutos) : null;

// `cat` = categoría del tramo (categorias_uso.clasificar): manda la regla del usuario; sin regla vale lo que detectó el vigía (tr.j)
const esJuego = (tr, cat) => !!tr && tr.n === 'a' && !LANZADORES.includes(tr.exe) && (cat === 'Juegos' || (cat === SIN && !!tr.j));

function sanear(e) {
  e = e && typeof e === 'object' ? e : {};
  const mapa = m => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => /^d\d{4}-\d{2}-\d{2}$/.test(k) && minutos(v) !== null));
  return { plan: limpiaPlan(e.plan), limites: mapa(e.limites), avisado: mapa(e.avisado), preguntado: typeof e.preguntado === 'string' ? e.preguntado : '', ultDia: minutos(e.ultDia) || SUG };
}
// `tramos` = solo los de juego; `abierto` = tramo de juego en marcha ahora (ya incluido en `tramos`) o nada
function resumen(tramos, est, ahora, abierto) {
  const e = sanear(est), k = claves(ahora), por = new Map(), dias = [];
  for (let n = 0; n < 7; n++) { // los días se cuentan con setDate: el de cambio de hora no dura 24 h
    const a = inicioSemana(ahora), b = inicioSemana(ahora); a.setDate(a.getDate() + n); b.setDate(b.getDate() + n + 1);
    const c = 'd' + dia(a), hoy = c === 'd' + k.d; let ms = 0;
    for (const t of tramos) {
      const h = Math.max(0, Math.min(t.f, ahora, b.getTime()) - Math.max(t.i, a.getTime())); if (!h) continue;
      ms += h; if (hoy) { const j = t.j || t.d || t.exe; por.set(j, (por.get(j) || 0) + h); }
    }
    dias.push({ ms, lim: c in e.limites ? e.limites[c] : e.plan ? e.plan[n] : null, hoy });
  }
  const h = dias.find(x => x.hoy);
  return { hoy: h.ms, limHoy: h.lim, dias, semana: dias.reduce((s, x) => s + x.ms, 0), plan: e.plan, sugHoy: e.ultDia, jugando: abierto ? abierto.j || abierto.d || abierto.exe : null,
    juegos: [...por].map(([d, ms]) => ({ d, ms })).sort((a, b) => b.ms - a.ms) };
}
function ponLimite(est, min, ahora) { // solo para hoy; un valor no válido no cambia nada. Se quedan los límites propios de esta semana
  const v = minutos(min); if (v === null) return est;
  const e = sanear(est), k = claves(ahora), deja = m => Object.fromEntries(Object.entries(m).filter(([c]) => c.slice(1) >= k.s));
  return { ...e, limites: { ...deja(e.limites), ['d' + k.d]: v }, avisado: deja(e.avisado), ultDia: v || e.ultDia };
}
function ponPlan(est, plan, ahora) { // lunes a domingo; desde hoy manda el plan (se quitan los cambios sueltos de hoy en adelante)
  const p = limpiaPlan(plan); if (!p) return est;
  const e = sanear(est), k = claves(ahora);
  return { ...e, plan: p, limites: Object.fromEntries(Object.entries(e.limites).filter(([c]) => c.slice(1) >= k.s && c.slice(1) < k.d)), preguntado: k.d };
}
// Qué avisar ahora, solo mientras se juega: 'limite' (elegir las horas de cada día: la primera vez que se juega cada semana, o cada día si no hay nada puesto)
// y 'dia' (te has pasado del límite de hoy; otra vez solo si se amplía y se vuelve a pasar).
function revisar(r, est, ahora) {
  const e = sanear(est), k = claves(ahora), c = 'd' + k.d, avisos = []; if (!r.jugando) return { avisos, est: e };
  if (r.hoy >= MIN && (e.plan ? e.preguntado < k.s : r.limHoy === null && e.preguntado !== k.d)) { avisos.push('limite'); e.preguntado = k.d; }
  if (r.limHoy && r.hoy >= r.limHoy * MIN && !(e.avisado[c] >= r.limHoy)) { avisos.push('dia'); e.avisado[c] = r.limHoy; }
  return { avisos, est: e };
}
module.exports = { claves, esJuego, sanear, resumen, ponLimite, ponPlan, revisar };
