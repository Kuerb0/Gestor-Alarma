// Uso de apps del móvil (uso-movil.json, lo escribe SOLO la app Nothing Agenda; el PC solo lee) y sus límites. Puro: sin electron ni fs; recibe «ahora» en ms.
// Fichero: { v:1, t: ms de la medición, dias: { 'AAAA-MM-DD': [{ p: paquete, d: nombre, m: minutos, j?: true }] } }; `j` solo si es juego.
// Límite (limites_movil, viaja en nothing-<equipo>.json): { id: 'juegos' | 'app:<paquete>', nombre, plan: [7 minutos, lunes a domingo; 0 = sin límite], mod, dias?, elegido? }.
// `dias` = { 'AAAA-MM-DD': minutos }: límites sueltos de un día, mandan sobre el plan (0 = sin límite ese día); como mucho 7.
// `elegido` = ms en que se eligió el plan (en `mod` cuenta cualquier cambio, también los de «solo hoy»); si falta, vale `mod`.
// Instagram tiene además su propio resumen (semana lunes a domingo) y sus avisos (revisarInstagram).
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
const lunes = ahora => { const d = new Date(ahora); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
const esMs = t => Number.isFinite(t) && t > 0;
const esMin = m => Number.isInteger(m) && m >= 0 && m <= 1440;
const filtraDias = (dias, vale) => Object.fromEntries(Object.entries(objeto(dias) ? dias : {}).filter(([k, m]) => vale(k) && esMin(m)));
function limpiaLimite(x) {
  const id = x && typeof x.id === 'string' && x.id.length <= 260 && /^(juegos$|app:.)/.test(x.id) ? x.id : '';
  if (!id || !Array.isArray(x.plan) || x.plan.length !== 7 || !x.plan.every(esMin)) return null;
  const dias = Object.entries(filtraDias(x.dias, esFecha)).sort().slice(-7);
  return { id, nombre: texto(x.nombre, 80) || id.slice(0, 80), plan: [...x.plan], ...(Number.isFinite(x.mod) ? { mod: x.mod } : {}), ...(esMs(x.elegido) ? { elegido: x.elegido } : {}), ...(dias.length ? { dias: Object.fromEntries(dias) } : {}) };
}
function limiteDia(l, fecha) { // el suelto de esa fecha o, si no hay, el del plan; null sin límite puesto
  if (!l) return null;
  const k = clave(fecha); return l.dias && k in l.dias ? l.dias[k] : l.plan[(fecha.getDay() + 6) % 7];
}
function conHoy(l, min, ahora, modBorrado) { // cambia el límite solo para hoy; se quedan los sueltos de esta semana. `modBorrado`: cuándo se eligió «sin límite», si no había límite
  if (!l || !esMin(min)) return l;
  const fin = lunes(ahora); fin.setDate(fin.getDate() + 6);
  const de = clave(lunes(ahora)), a = clave(fin);
  const elegido = l.elegido || (l.plan.some(m => m > 0) ? l.mod : modBorrado);
  return { ...l, ...(esMs(elegido) ? { elegido } : {}), dias: { ...filtraDias(l.dias, k => k >= de && k <= a), [clave(new Date(ahora))]: min } };
}
function conPlan(previo, nuevo, ahora) { // desde hoy manda el plan nuevo
  const { id, nombre, plan } = nuevo || {}, de = clave(lunes(ahora)), hoy = clave(new Date(ahora));
  return limpiaLimite({ id, nombre, plan, elegido: ahora, dias: filtraDias(previo && previo.dias, k => k >= de && k < hoy) });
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
  const lim = l => limiteDia(l, a) || null;
  const deJuegos = ls.find(l => l.id === 'juegos'), deApps = ls.filter(l => l.id !== 'juegos');
  const opciones = new Map(), opcion = (id, nombre) => { if (opciones.has(id)) return; const l = ls.find(x => x.id === id); opciones.set(id, { id, nombre, plan: l ? l.plan : null, min: id === 'juegos' ? minJuegos : minApp(id.slice(4)) }); };
  opcion('juegos', 'Juegos del móvil');
  deApps.forEach(l => opcion(l.id, l.nombre));
  opcion(INSTAGRAM, 'Instagram');
  semana.slice(0, 5).forEach(x => opcion('app:' + x.p, x.d));
  const li = ls.find(l => l.id === INSTAGRAM) || null, pkg = INSTAGRAM.slice(4);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = lunes(ahora); d.setDate(d.getDate() + i); const k = clave(d), esHoy = k === hoy;
    const min = esHoy ? minApp(pkg) : k < hoy && datos && datos.dias[k] ? juntar([k]).reduce((s, x) => s + (x.p === pkg ? x.min : 0), 0) : null;
    return { min, lim: limiteDia(li, d), hoy: esHoy };
  });
  const instagram = { id: INSTAGRAM, nombre: li ? li.nombre : 'Instagram', min: minApp(pkg), limHoy: limiteDia(li, a), plan: li ? li.plan : null, dias };
  return { instagram, t, viejo: !datos || ahora - t > VIEJO || t > ahora + FUTURO, hayHoy, juegos: { min: minJuegos, lim: lim(deJuegos) },
    apps: deApps.map(l => { const p = l.id.slice(4); return { id: l.id, p, d: por.has(p) ? por.get(p).d : l.nombre, min: minApp(p), lim: lim(l) }; }),
    opciones: [...opciones.values()] };
}
// Qué avisar de Instagram (uno solo cada vez): 'limite' (elegirlo: cada día mientras no se haya decidido nunca; después, la primera vez de cada semana
// salvo que ya se contestara esta semana, aquí o en el móvil) o 'dia' (pasado el límite de hoy; otra vez solo si se amplía). `est` es el estado de este PC.
function revisarInstagram(r, limite, modBorrado, est, ahora) {
  const v = objeto(est) ? est : {}, av = objeto(v.avisado) && esFecha(v.avisado.d) && esMin(v.avisado.lim) ? { d: v.avisado.d, lim: v.avisado.lim } : null;
  const e = { preguntado: typeof v.preguntado === 'string' && esFecha(v.preguntado) ? v.preguntado : '', avisado: av };
  const nada = { aviso: null, est: e }, i = r && r.instagram; if (!i || !r.hayHoy || r.viejo || !(i.min >= 1)) return nada;
  const hoy = clave(new Date(ahora)), semana = lunes(ahora), conPlanPuesto = !!limite && limite.plan.some(m => m > 0);
  const elegido = Math.max((limite && (limite.elegido || (conPlanPuesto && limite.mod))) || 0, modBorrado || 0), decidido = conPlanPuesto || elegido > 0; // un suelto de hoy sin plan (el botón + sin haber elegido) no es haber decidido
  const pregunta = decidido ? e.preguntado < clave(semana) && elegido < semana.getTime() : e.preguntado !== hoy;
  if (pregunta) return { aviso: 'limite', est: { ...e, preguntado: hoy } };
  if (i.limHoy > 0 && i.min >= i.limHoy && !(av && av.d === hoy && av.lim >= i.limHoy)) return { aviso: 'dia', est: { ...e, avisado: { d: hoy, lim: i.limHoy } } };
  return nada;
}
module.exports = { INSTAGRAM, sanear, limpiaLimite, limiteDia, conHoy, conPlan, resumen, revisarInstagram };
