// Tarjeta de aviso del tiempo de juego (ventana propia encima del juego: Windows calla sus notificaciones mientras se juega).
// ?que=limite → elegir las horas de cada día de la semana (del PC o, si hay datos, de los juegos o una app del móvil) · ?que=dia → te has pasado del límite de hoy.
const que = new URLSearchParams(location.search).get('que') === 'dia' ? 'dia' : 'limite', el = document.getElementById('aj');
let j = null, plan = [], ops = null, sel = 0; // minutos de lunes a domingo; 0 = sin límite. `ops` = qué se puede limitar (la 0 es el PC; null sin datos del móvil)
const tocados = new Map(); // sel → plan editado, para no perderlo al pasar a otra opción
const planPC = () => j.dias.map((d, i) => j.plan ? j.plan[i] : j.limHoy ?? j.sugHoy), movil = () => sel ? ops[sel] : null;
const hoy = () => j.dias.findIndex(d => d.hoy);
const boton = (a, t, extra = '') => `<button class="aj-b${extra}" data-a="${a}">${t}</button>`;
function pinta() {
  const m = movil(), titulo = !m ? '¿Cuántas horas al día vas a jugar?' : `¿Cuánto tiempo al día en ${m.id === 'juegos' ? 'los juegos del móvil' : esc(m.nombre)}?`;
  const llevas = !m ? `${j.jugando ? esc(j.jugando) + ' · hoy' : 'Hoy'} llevas ${durJuego(j.hoy)}` : m.min === null ? 'Sin datos de hoy' : `Hoy llevas ${durJuego(m.min * 6e4)}`;
  const selector = !ops ? '' : `<div class="aj-sel"><button class="aj-n" data-p="-1" aria-label="Anterior">‹</button><span>${esc(ops[sel].nombre)}</span><button class="aj-n" data-p="1" aria-label="Siguiente">›</button></div>`;
  if (que === 'limite') return morph(el, `<h1>${titulo}</h1>${selector}<p>${llevas}</p><div class="jg-7">${DIAS_JG.map(([l, n], i) => `<div class="jg-d${i === hoy() ? ' hoy' : ''}"><small>${l}</small>${botonJuego(1, n, i)}<b>${cortoJuego(plan[i])}</b>${botonJuego(-1, n, i)}</div>`).join('')}</div><div class="aj-p">${boton('guardar', 'Guardar', ' si')}${boton('igual', 'Todos como hoy')}${boton('cerrar', 'Ahora no')}</div>`);
  morph(el, `<h1 class="mal">Te has pasado del límite</h1><p><b>Hoy</b> llevas ${durJuego(j.hoy)} de ${durJuego(j.limHoy * 6e4)}</p><div class="aj-p">${boton('cerrar', 'Entendido', ' si')}${boton('mas', '+30 min')}</div>`);
}
el.addEventListener('click', async e => {
  const p = e.target.closest('.jg-b'), b = e.target.closest('.aj-b');
  const n = e.target.closest('.aj-n');
  if (p || b || n) api.juegoSigue();
  if (n) { sel = (sel + +n.dataset.p + ops.length) % ops.length; const m = movil(); plan = tocados.get(sel) || (!m ? planPC() : m.plan ? [...m.plan] : Array(7).fill(0)); pinta(); return; }
  if (p) { const i = +p.dataset.dia; plan[i] = pasoJuego(plan[i], +p.dataset.s, sel ? 15 : 30); tocados.set(sel, plan); pinta(); return; }
  if (!b) return;
  if (b.dataset.a === 'igual') { plan = plan.map(() => plan[hoy()]); tocados.set(sel, plan); pinta(); return; }
  if (b.dataset.a === 'guardar') { tocados.set(sel, plan); for (const [i, p] of tocados) await (i ? api.juegoPlanMovil(ops[i].id, ops[i].nombre, p) : api.juegoPlan(p)); } // la visible y todas las editadas
  else if (b.dataset.a === 'mas') await api.juegoLimite(pasoJuego(j.limHoy, 1));
  api.juegoCerrarAviso();
});
api.juegoLeer().then(r => { j = r; plan = planPC(); ops = r.movil ? [{ nombre: 'PC' }, ...r.movil.opciones] : null; pinta(); });
