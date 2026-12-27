// Tarjeta de aviso del tiempo de juego (ventana propia encima del juego: Windows calla sus notificaciones mientras se juega).
// ?que=limite → elegir el límite de hoy y de la semana · ?que=dia | semana | dia,semana → te has pasado.
const que = (new URLSearchParams(location.search).get('que') || 'limite').split(','), el = document.getElementById('aj');
let j = null, dia = 0, semana = 0; // minutos elegidos; 0 = sin límite
const boton = (a, t, extra = '') => `<button class="aj-b${extra}" data-a="${a}">${t}</button>`;
const linea = (k, n, v) => `<div class="jg-l"><span>${n}</span><b>${v ? durJuego(v * 6e4) : 'sin límite'}</b><span class="jg-pm">${pasosJuego(k, n)}</span></div>`;
function pinta() {
  if (que[0] === 'limite') return morph(el, `<h1>¿Cuánto vas a jugar?</h1><p>${j.jugando ? esc(j.jugando) + ' · hoy' : 'Hoy'} llevas ${durJuego(j.hoy)}</p>${linea('dia', 'Hoy', dia)}${linea('semana', 'Esta semana', semana)}<div class="aj-p">${boton('guardar', 'Guardar', ' si')}${boton('cerrar', 'Ahora no')}</div>`);
  const fila = k => k === 'dia' ? `<p><b>Hoy</b> llevas ${durJuego(j.hoy)} de ${durJuego(j.limHoy * 6e4)}</p>` : `<p><b>Esta semana</b> llevas ${durJuego(j.semana)} de ${durJuego(j.limSem * 6e4)}</p>`;
  morph(el, `<h1 class="mal">Te has pasado del límite</h1>${que.map(fila).join('')}<div class="aj-p">${boton('cerrar', 'Entendido', ' si')}${que.length === 1 ? boton('mas', que[0] === 'dia' ? '+30 min' : '+1 h') : ''}</div>`);
}
el.addEventListener('click', async e => {
  const p = e.target.closest('.jg-b'), b = e.target.closest('.aj-b');
  if (p) { const v = pasoJuego(p.dataset.que, p.dataset.que === 'dia' ? dia : semana, +p.dataset.s); if (p.dataset.que === 'dia') dia = v; else semana = v; pinta(); return; }
  if (!b) return;
  if (b.dataset.a === 'guardar') { await api.juegoLimite('dia', dia); await api.juegoLimite('semana', semana); }
  else if (b.dataset.a === 'mas') await api.juegoLimite(que[0], pasoJuego(que[0], que[0] === 'dia' ? j.limHoy : j.limSem, 1));
  api.juegoCerrarAviso();
});
api.juegoLeer().then(r => { j = r; dia = r.limHoy ?? r.sugHoy; semana = r.limSem ?? r.sugSem; pinta(); });
