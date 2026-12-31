// Tarjeta de aviso del tiempo de juego (ventana propia encima del juego: Windows calla sus notificaciones mientras se juega).
// ?que=limite → elegir las horas de cada día de la semana (del PC o, si hay datos, de los juegos o una app del móvil) · ?que=dia → te has pasado del límite de hoy.
// &app=<id> → esa app del móvil (hoy, Instagram): el plan se abre en ella y el aviso de pasado es el suyo.
const q = new URLSearchParams(location.search), app = q.get('app'), que = q.get('que') === 'dia' ? 'dia' : 'limite', el = document.getElementById('aj');
let j = null, plan = [], ops = null, sel = 0; // minutos de lunes a domingo; 0 = sin límite. `ops` = qué se puede limitar (la 0 es el PC; null sin datos del móvil)
const tocados = new Map(); // sel → plan editado, para no perderlo al pasar a otra opción
const planPC = () => j.dias.map((d, i) => j.plan ? j.plan[i] : j.limHoy ?? j.sugHoy), movil = () => sel ? ops[sel] : null;
const hoy = () => j.dias.findIndex(d => d.hoy), ig = () => j.movil && j.movil.instagram;
const planDe = () => { const m = movil(); if (!m) return planPC(); if (m.plan && m.plan.some(x => x)) return [...m.plan]; return Array(7).fill(m.id === ig().id ? 60 : 0); }; // Instagram sin plan: propone 1 h
const pasada = () => app && ig() && app === ig().id ? ig() : null; // la app del aviso de pasado
const boton = (a, t, extra = '') => `<button class="aj-b${extra}" data-a="${a}">${t}</button>`;
function pinta() {
  const m = movil(), titulo = !m ? '¿Cuántas horas al día vas a jugar?' : `¿Cuánto tiempo al día en ${m.id === 'juegos' ? 'los juegos del móvil' : esc(m.nombre)}?`;
  const llevas = !m ? `${j.jugando ? esc(j.jugando) + ' · hoy' : 'Hoy'} llevas ${durJuego(j.hoy)}` : m.min === null ? 'Sin datos de hoy' : `Hoy llevas ${durJuego(m.min * 6e4)}`;
  const selector = !ops ? '' : `<div class="aj-sel"><button class="aj-n" data-p="-1" aria-label="Anterior">‹</button><span>${esc(ops[sel].nombre)}</span><button class="aj-n" data-p="1" aria-label="Siguiente">›</button></div>`;
  if (que === 'limite') return morph(el, `<h1>${titulo}</h1>${selector}<p>${llevas}</p><div class="jg-7">${DIAS_JG.map(([l, n], i) => `<div class="jg-d${i === hoy() ? ' hoy' : ''}"><small>${l}</small>${botonJuego(1, n, i)}<b>${cortoJuego(plan[i])}</b>${botonJuego(-1, n, i)}</div>`).join('')}</div><div class="aj-p">${boton('guardar', 'Guardar', ' si')}${boton('igual', 'Todos como hoy')}${boton('cerrar', 'Ahora no')}</div>`);
  const a = pasada(), cifras = a ? `<b>${esc(a.nombre)}</b> · hoy llevas ${a.min === null ? '–' : durJuego(a.min * 6e4)} de ${durJuego(a.limHoy * 6e4)}` : `<b>Hoy</b> llevas ${durJuego(j.hoy)} de ${durJuego(j.limHoy * 6e4)}`;
  morph(el, `<h1 class="mal">Te has pasado del límite</h1><p>${cifras}</p><div class="aj-p">${boton('cerrar', 'Entendido', ' si')}${boton('mas', '+30 min')}</div>`);
}
el.addEventListener('click', async e => {
  const p = e.target.closest('.jg-b'), b = e.target.closest('.aj-b');
  const n = e.target.closest('.aj-n');
  if (p || b || n) api.juegoSigue();
  if (n) { sel = (sel + +n.dataset.p + ops.length) % ops.length; plan = tocados.get(sel) || planDe(); pinta(); return; }
  if (p) { const i = +p.dataset.dia; plan[i] = pasoJuego(plan[i], +p.dataset.s, sel ? 15 : 30); tocados.set(sel, plan); pinta(); return; }
  if (!b) return;
  if (b.dataset.a === 'igual') { plan = plan.map(() => plan[hoy()]); tocados.set(sel, plan); pinta(); return; }
  if (b.dataset.a === 'guardar') { tocados.set(sel, plan); for (const [i, p] of tocados) await (i ? api.juegoPlanMovil(ops[i].id, ops[i].nombre, p) : api.juegoPlan(p)); } // la visible y todas las editadas
  else if (b.dataset.a === 'mas') { // en el móvil, 30 min desde lo usado: su cifra llega a saltos
    const a = pasada(); await (a ? api.juegoLimiteMovil(a.id, a.nombre, Math.min(1440, Math.max(a.limHoy, a.min || 0) + 30)) : api.juegoLimite(pasoJuego(j.limHoy, 1))); }
  api.juegoCerrarAviso();
});
api.juegoLeer().then(r => { j = r; ops = r.movil ? [{ nombre: 'PC' }, ...r.movil.opciones] : null; sel = ops ? Math.max(0, ops.findIndex(o => o.id === app)) : 0; plan = planDe(); pinta(); });
