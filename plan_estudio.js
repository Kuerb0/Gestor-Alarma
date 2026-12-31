// Plan de estudio por sesiones (widget Plan). Puro: recibe el plan (plan.json, lo escribe el usuario), las marcas (plan_marcas.json) y el día de hoy 'AAAA-MM-DD'; no toca disco.
const DIA = /^\d{4}-\d{2}-\d{2}$/, ID = /^[\w-]{1,40}$/, obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const aFecha = d => new Date(d + 'T12:00:00Z'), esDia = d => typeof d === 'string' && DIA.test(d) && !isNaN(aFecha(d)) && aFecha(d).toISOString().slice(0, 10) === d;
const mas = (d, n) => { const x = aFecha(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dow = d => (aFecha(d).getUTCDay() + 6) % 7 + 1; // 1 = lunes … 7 = domingo
const lunes = d => mas(d, 1 - dow(d));
const txt = (s, n) => typeof s === 'string' ? s.trim().slice(0, n) : '';
const enlace = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.href : ''; } catch { return ''; } };

function sanearPlan(p) { // null = no hay plan que enseñar
  p = obj(p); const vistos = new Set(), bl = obj(p.bloques);
  const sesiones = (Array.isArray(p.sesiones) ? p.sesiones : []).slice(0, 500).map(s => {
    s = obj(s); const id = String(s.id ?? ''), titulo = txt(s.titulo, 200);
    if (!ID.test(id) || vistos.has(id) || !titulo) return null; vistos.add(id);
    return { id, titulo, bloque: Object.hasOwn(bl, s.bloque) ? txt(bl[s.bloque], 60) : '', min: Number.isFinite(s.min) && s.min > 0 ? Math.min(600, Math.round(s.min)) : 0, pasos: (Array.isArray(s.pasos) ? s.pasos : []).map(x => txt(x, 400)).filter(Boolean).slice(0, 8), hecho: txt(s.hecho, 400), url: enlace(s.url), desde: esDia(s.desde) ? s.desde : '' };
  }).filter(Boolean);
  if (!sesiones.length) return null;
  const dias = [...new Set((Array.isArray(p.dias) ? p.dias : []).filter(n => Number.isInteger(n) && n >= 1 && n <= 7))];
  const pausas = (Array.isArray(p.pausas) ? p.pausas : []).map(obj).filter(x => esDia(x.desde) && esDia(x.hasta) && x.desde <= x.hasta).slice(0, 50).map(x => ({ desde: x.desde, hasta: x.hasta, motivo: txt(x.motivo, 60) }));
  return { titulo: txt(p.titulo, 60) || 'Plan', dias: dias.length ? dias : [1, 2, 3, 4], porSemana: Number.isInteger(p.porSemana) && p.porSemana >= 1 && p.porSemana <= 7 ? p.porSemana : 7, pausas, sesiones };
}
function sanearMarcas(m) {
  m = obj(m); const hechas = {};
  for (const [id, d] of Object.entries(obj(m.hechas))) if (ID.test(id) && esDia(d)) hechas[id] = d;
  return { hechas, salto: esDia(m.salto) ? m.salto : '' };
}
// Día de cada sesión: las hechas, el suyo; las demás, en orden, una por día desde hoy (días elegidos, tope semanal, sin pausas). Lo que se retrasa empuja al resto
function repartir(plan, m, hoy) {
  const en = {}, sem = {}, ocup = new Set(), pon = (id, d) => { en[id] = d; ocup.add(d); sem[lunes(d)] = (sem[lunes(d)] || 0) + 1; };
  plan.sesiones.forEach(s => m.hechas[s.id] && pon(s.id, m.hechas[s.id]));
  let d = hoy; const tope = mas(hoy, 3650); // tope: una pausa disparatada no deja el bucle sin fin
  for (const s of plan.sesiones) {
    if (en[s.id]) continue;
    if (s.desde > d) d = s.desde;
    while (d < tope && (ocup.has(d) || d === m.salto || !plan.dias.includes(dow(d)) || (sem[lunes(d)] || 0) >= plan.porSemana || plan.pausas.some(p => d >= p.desde && d <= p.hasta))) d = mas(d, 1);
    if (d >= tope) break; pon(s.id, d);
  }
  return en;
}
// Lo que pinta el widget. estado: 'sin' (no hay plan) | 'hoy' | 'hecho' (la de hoy ya está) | 'libre' (hoy no toca) | 'fin'
function resumen(plan, m, hoy) {
  if (!plan) return { estado: 'sin' };
  const en = repartir(plan, m, hoy), pend = plan.sesiones.filter(s => !m.hechas[s.id]).map(s => ({ ...s, dia: en[s.id] || '' })), ult = plan.sesiones.filter(s => m.hechas[s.id] === hoy).pop();
  const total = plan.sesiones.length, pausa = plan.pausas.find(p => hoy >= p.desde && hoy <= p.hasta);
  return { estado: !pend.length ? 'fin' : ult ? 'hecho' : pend[0].dia === hoy ? 'hoy' : 'libre', titulo: plan.titulo, hoy, sesion: pend[0] || null, siguientes: pend.slice(1, 5).map(({ id, titulo, bloque, dia }) => ({ id, titulo, bloque, dia })),
    hechas: total - pend.length, total, fin: pend.length ? pend[pend.length - 1].dia : '', deshacer: ult ? ult.id : '', salto: m.salto === hoy, pausa: pausa ? pausa.motivo || 'Pausa' : '' };
}
const marcar = (plan, m, id, hoy) => plan && plan.sesiones.some(s => s.id === id) && !m.hechas[id] ? { ...m, hechas: { ...m.hechas, [id]: hoy } } : m;
const deshacer = (m, id, hoy) => { if (m.hechas[id] !== hoy) return m; const hechas = { ...m.hechas }; delete hechas[id]; return { ...m, hechas }; }; // solo lo marcado hoy
const saltar = (m, hoy) => ({ ...m, salto: m.salto === hoy ? '' : hoy });

module.exports = { sanearPlan, sanearMarcas, repartir, resumen, marcar, deshacer, saltar };
