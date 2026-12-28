// Tarjeta de aviso del tiempo de juego (ventana propia encima del juego: Windows calla sus notificaciones mientras se juega).
// ?que=limite → elegir las horas de cada día de la semana · ?que=dia → te has pasado del límite de hoy.
const que = new URLSearchParams(location.search).get('que') === 'dia' ? 'dia' : 'limite', el = document.getElementById('aj');
let j = null, plan = []; // minutos de lunes a domingo; 0 = sin límite
const hoy = () => j.dias.findIndex(d => d.hoy);
const boton = (a, t, extra = '') => `<button class="aj-b${extra}" data-a="${a}">${t}</button>`;
function pinta() {
  if (que === 'limite') return morph(el, `<h1>¿Cuántas horas al día vas a jugar?</h1><p>${j.jugando ? esc(j.jugando) + ' · hoy' : 'Hoy'} llevas ${durJuego(j.hoy)}</p><div class="jg-7">${DIAS_JG.map(([l, n], i) => `<div class="jg-d${i === hoy() ? ' hoy' : ''}"><small>${l}</small>${botonJuego(1, n, i)}<b>${cortoJuego(plan[i])}</b>${botonJuego(-1, n, i)}</div>`).join('')}</div><div class="aj-p">${boton('guardar', 'Guardar', ' si')}${boton('igual', 'Todos como hoy')}${boton('cerrar', 'Ahora no')}</div>`);
  morph(el, `<h1 class="mal">Te has pasado del límite</h1><p><b>Hoy</b> llevas ${durJuego(j.hoy)} de ${durJuego(j.limHoy * 6e4)}</p><div class="aj-p">${boton('cerrar', 'Entendido', ' si')}${boton('mas', '+30 min')}</div>`);
}
el.addEventListener('click', async e => {
  const p = e.target.closest('.jg-b'), b = e.target.closest('.aj-b');
  if (p || b) api.juegoSigue();
  if (p) { const i = +p.dataset.dia; plan[i] = pasoJuego(plan[i], +p.dataset.s); pinta(); return; }
  if (!b) return;
  if (b.dataset.a === 'igual') { plan = plan.map(() => plan[hoy()]); pinta(); return; }
  if (b.dataset.a === 'guardar') await api.juegoPlan(plan);
  else if (b.dataset.a === 'mas') await api.juegoLimite(pasoJuego(j.limHoy, 1));
  api.juegoCerrarAviso();
});
api.juegoLeer().then(r => { j = r; plan = r.dias.map((d, i) => r.plan ? r.plan[i] : r.limHoy ?? r.sugHoy); pinta(); });
