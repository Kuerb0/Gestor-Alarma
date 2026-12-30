// Uso de apps del móvil (uso-movil.json, lo escribe SOLO la app Nothing Agenda; el PC solo lee) y sus límites. Puro: sin electron ni fs; recibe «ahora» en ms.
// Fichero: { v:1, t: ms de la medición, dias: { 'AAAA-MM-DD': [{ p: paquete, d: nombre, m: minutos, j?: true }] } }; `j` solo si es juego.
// Límite (limites_movil, viaja en nothing-<equipo>.json): { id: 'juegos' | 'app:<paquete>', nombre, plan: [7 minutos, lunes a domingo; 0 = sin límite], mod }.
const MIN = 6e4, FUTURO = 10 * MIN, VIEJO = 90 * MIN, INSTAGRAM = 'app:com.instagram.android';
const p2 = n => String(n).padStart(2, '0'), clave = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const esFecha = k => /^\d{4}-\d{2}-\d{2}$/.test(k) && clave(new Date(k + 'T12:00')) === k;
const texto = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : '';
const objeto = x => !!x && typeof x === 'object' && !Array.isArray(x);

function sanear(j) { // → { t, dias } limpio, o null si no es v1 o no tiene forma
  if (!objeto(j) || j.v !== 1 || !(Number.isFinite(j.t) && j.t > 0) || !objeto(j.dias)) return null;
  const app = x => {
    const p = x && typeof x.p === 'string' && x.p.length <= 256 ? x.p : ''; // 'app:' + p cabe en un id (260)
    return p && Number.isFinite(x.m) && x.m >= 0 ? { p, d: texto(x.d, 80) || p.slice(0, 80), m: Math.min(1440, Math.round(x.m)), ...(x.j === true ? { j: true } : {}) } : null;
  };
  return { t: j.t, dias: Object.fromEntries(Object.entries(j.dias).filter(([k, v]) => esFecha(k) && Array.isArray(v)).sort().slice(-60).map(([k, v]) => [k, v.slice(0, 500).map(app).filter(Boolean)])) };
}
function limpiaLimite(x) {
  const id = x && typeof x.id === 'string' && x.id.length <= 260 && /^(juegos$|app:.)/.test(x.id) ? x.id : '';
  if (!id || !Array.isArray(x.plan) || x.plan.length !== 7 || !x.plan.every(m => Number.isInteger(m) && m >= 0 && m <= 1440)) return null;
  return { id, nombre: texto(x.nombre, 80) || id.slice(0, 80), plan: [...x.plan], ...(Number.isFinite(x.mod) ? { mod: x.mod } : {}) };
}
// Lo que enseñan el widget Juego y la tarjeta. Las cifras de hoy son null (nunca 0) si la medición no es de hoy; las fechas futuras no cuentan.
function resumen(datos, limites, ahora) {
  const ls = limites || []; if (!datos && !ls.length) return null;
  const a = new Date(ahora), hoy = clave(a), t = datos ? datos.t : null;
  const hayHoy = !!datos && clave(new Date(t)) === hoy && t <= ahora + FUTURO;
  const juntar = dias => { // suma por paquete
    const m = new Map();
    for (const k of dias) for (const x of (datos && datos.dias[k]) || []) { const y = m.get(x.p) || { p: x.p, d: x.d, min: 0, j: false }; y.d = x.d; y.min += x.m; y.j = y.j || !!x.j; m.set(x.p, y); }
    return [...m.values()].sort((x, y) => y.min - x.min);
  };
  const deHoy = hayHoy ? juntar([hoy]) : [], por = new Map(deHoy.map(x => [x.p, x]));
  const semana = juntar(Array.from({ length: 7 }, (_, i) => { const d = new Date(a); d.setDate(d.getDate() - 6 + i); return clave(d); }));
  const minJuegos = hayHoy ? deHoy.reduce((s, x) => s + (x.j ? x.min : 0), 0) : null, minApp = p => hayHoy ? (por.has(p) ? por.get(p).min : 0) : null;
  const lim = l => (l && l.plan[(a.getDay() + 6) % 7]) || null;
  const deJuegos = ls.find(l => l.id === 'juegos'), deApps = ls.filter(l => l.id !== 'juegos');
  const opciones = new Map(), opcion = (id, nombre) => { if (opciones.has(id)) return; const l = ls.find(x => x.id === id); opciones.set(id, { id, nombre, plan: l ? l.plan : null, min: id === 'juegos' ? minJuegos : minApp(id.slice(4)) }); };
  opcion('juegos', 'Juegos del móvil');
  deApps.forEach(l => opcion(l.id, l.nombre));
  opcion(INSTAGRAM, 'Instagram');
  semana.slice(0, 5).forEach(x => opcion('app:' + x.p, x.d));
  return { t, viejo: !datos || ahora - t > VIEJO || t > ahora + FUTURO, hayHoy, juegos: { min: minJuegos, lim: lim(deJuegos) },
    apps: deApps.map(l => { const p = l.id.slice(4); return { id: l.id, p, d: por.has(p) ? por.get(p).d : l.nombre, min: minApp(p), lim: lim(l) }; }),
    top: deHoy.slice(0, 5).map(({ p, d, min, j }) => ({ p, d, min, j })), opciones: [...opciones.values()] };
}
module.exports = { sanear, limpiaLimite, resumen };
