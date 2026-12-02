let MAX = 5, NOMBRE_MAX = 11; // ajustes de las burbujas (por defecto, como siempre); MAXQ más abajo
const lista = document.getElementById('lista'), mas = document.getElementById('mas'), els = new Map();
let datos = [], ultimoPitido = 0, ctx, formato = 'adaptativo';
const SIN_SONIDO = new URLSearchParams(location.search).has('humo'); // la prueba de humo (npm run humo) no pita nunca
let silencioHasta = 0; // «No molestar» de la bandeja: hasta esa hora (ms) no pita; las tarjetas siguen viéndose
if (window.alarmas) {
  alarmas.silencioHasta().then(h => { silencioHasta = h || 0; });
  alarmas.alSilencio(h => { silencioHasta = h || 0; });
}

function pitido() { // dos tonos; Web Audio, sin ficheros
  try {
    ctx = ctx || new AudioContext(); ctx.resume();
    [[880, 0], [660, .25]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + d;
      o.type = 'square'; o.frequency.value = f; g.gain.value = .07; o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .18);
    });
  } catch {}
}

// ---- texto por caracteres; solo el que cambia hace un leve fundido/desplazamiento (barato)
function dibujar(cont, texto) {
  const t = [...texto];
  t.forEach((c, i) => {
    let e = cont.children[i];
    if (!e) { e = document.createElement('span'); e.textContent = c; cont.append(e); return; }
    if (e.textContent !== c) { e.textContent = c; if (cont.classList.contains('hora')) { e.classList.remove('c'); void e.offsetWidth; e.classList.add('c'); } }
  });
  while (cont.children.length > t.length) cont.lastChild.remove();
}
if (window.api) window.api.on('tema', t => {
  if (t && /^#[0-9a-f]{6}$/i.test(t.acento)) { document.documentElement.style.setProperty('--acento', t.acento); pintar(); }
});
const urgencia = ms => ms < 36e5 ? '#d71921' : ms < 108e5 ? '#ff7a1a' : ms < 432e5 ? '#ffd21a' : ms < 864e5 ? '#2fbf71' : '#3d8bff'; // chip de color por lo que falta, como los días de «Próximos»
const tinta = h => (.299 * parseInt(h.slice(1, 3), 16) + .587 * parseInt(h.slice(3, 5), 16) + .114 * parseInt(h.slice(5, 7), 16)) > 150 ? '#000' : '#fff'; // texto sobre el color de urgencia
const hm = t => new Date(t).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');

function pintar() {
  const ahora = Date.now();
  const ord = Tiempo.ordenar(datos.filter(a => Tiempo.fase(a, ahora).fase !== 'fin'), ahora), vis = ord.slice(0, MAX);
  for (const [id, e] of els) if (!vis.some(a => a.id === id)) { e.remove(); els.delete(id); }
  let suena = false; const todos = []; // alarmas y eventos juntos, ordenados por lo que falta
  vis.forEach(a => {
    let e = els.get(a.id);
    if (!e) {
      e = document.createElement('div');
      e.innerHTML = '<div class="nom"></div><div class="hora"></div><div class="fec"></div>';
      els.set(a.id, e);
    }
    const f = Tiempo.fase(a, ahora);
    const col = a.color || colorAgenda(a), hayCol = COL.test(col);
    // eventos de Outlook (ATENCIÓN…): tarjeta como «Cuentas atrás» de Nothing Agenda: rellena con el color de urgencia por días, cifra, título y fecha
    const cu = a.origen === 'outlook' && f.fase === 'activa', dias = cu ? Tiempo.diasHasta(a.objetivo, ahora) : 0, uc = cu ? Tiempo.urgenciaDias(dias) || '#cfcfcf' : null;
    const cls = 'tarjeta ' + (f.fase === 'sonando' ? 'sonando' : f.fase === 'perdida' ? 'perdida' : '') + (cu ? ' cu' : hayCol ? ' c' : '');
    if (cu) { e.style.setProperty('--cu', uc); e.style.setProperty('--ink', tinta(uc)); } else { e.style.removeProperty('--cu'); e.style.removeProperty('--ink'); }
    e.querySelector('.fec').textContent = cu ? new Date(a.objetivo).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') + ' · ' + new Date(a.objetivo).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '';
    if (hayCol && e.style.getPropertyValue('--nc') !== col) e.style.setProperty('--nc', col); // borde y nombre con el color de su etiqueta
    if (e.className !== cls) e.className = cls;
    dibujar(e.querySelector('.nom'), a.nombre.toUpperCase().slice(0, cu ? NOMBRE_MAX * 2 : NOMBRE_MAX));
    dibujar(e.querySelector('.hora'), cu && dias >= 1 ? (dias === 1 ? 'MAÑANA' : dias + ' DÍAS') : f.fase === 'perdida' ? 'PERDIDA' : f.fase === 'sonando' && f.ms === undefined ? '00:00' : Tiempo.formatear(f.ms, a.tipo === 'crono', formato)); // hoy: la cuenta atrás en vivo
    // cifras: blanco > 1 h → rojo a 0 (el cronómetro, blanco); sonando y perdida las colorea el CSS
    if (f.fase === 'activa') { const c = Tiempo.color(a.tipo === 'crono' ? Infinity : f.ms); if (e.style.getPropertyValue('--th') !== c) e.style.setProperty('--th', c); }
    else e.style.removeProperty('--th');
    if (cu) { e.style.removeProperty('--th'); e.style.removeProperty('--u'); } else if (f.fase === 'activa' && a.tipo !== 'crono') e.style.setProperty('--u', urgencia(f.ms)); else e.style.removeProperty('--u');
    e.title = a.nombre + (a.tipo === 'crono' ? '' : ' · ' + hm(a.objetivo));
    if (f.suena && !a.silencioso) suena = true; // las de Post-It solo se ven: ya suenan en Post-It
    todos.push({ e, p: f.fase === 'sonando' ? 0 : f.fase === 'perdida' ? 1 : a.tipo === 'crono' ? 3 : 2, v: f.fase === 'activa' ? (a.tipo === 'crono' ? -a.inicio : f.ms) : a.objetivo });
  });
  const resto = ord.length - vis.length;
  mas.style.display = resto ? 'block' : 'none'; mas.textContent = '+' + resto + ' más';
  todos.push(...pintarAgenda(ahora));
  todos.sort((x, y) => x.p - y.p || x.v - y.v).forEach((x, n) => { if (lista.children[n] !== x.e) lista.insertBefore(x.e, lista.children[n] || null); });
  if (suena && !SIN_SONIDO && ahora >= silencioHasta && ahora - ultimoPitido >= 1000) { ultimoPitido = ahora; pitido(); }
}
// Color de una alarma sin color propio (las de Outlook y las creadas aquí): el del evento de la agenda con su nombre y hora; si no, el de otro evento del mismo nombre ese día
const COL = /^#[0-9a-f]{6}$/i, norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function colorAgenda(a) {
  const mismo = agenda.filter(e => COL.test(e.color) && norm(e.titulo.trim().slice(0, 60)) === norm(a.nombre)), dia = new Date(a.objetivo).toDateString();
  const e = mismo.find(x => +new Date(x.inicio) === a.objetivo) || mismo.find(x => new Date(x.inicio).toDateString() === dia);
  return e ? e.color : null;
}
// ---- agenda: cuadrado con borde del color de la etiqueta para el evento en curso (cuenta atrás hasta su fin, «−12:34») y, la hora anterior, hasta su inicio (borde discontinuo)
let MAXQ = 6;
const elsQ = new Map();
let agenda = [];
function pintarAgenda(ahora) {
  const en = agenda.filter(e => e.cuadro !== false && (e.fin || e.todoDia) && (!e.todoDia || e.listada)).map(e => ({ ...e, i: +new Date(e.inicio), f: +new Date(e.fin || +new Date(e.inicio) + 864e5), k: e.titulo + '|' + e.inicio })).filter(e => e.i - (e.antes ?? 60) * 6e4 <= ahora && ahora < e.f && !(e.i > ahora && datos.some(a => a.tipo === 'fecha' && (!a.origen || a.origen === 'outlook') && norm(a.nombre) === norm(e.titulo) && Math.abs(a.objetivo - e.i) < 6e4))) // antes de empezar, si ya hay alarma de ese evento, no se duplica la ficha
    .sort((a, b) => (a.i > ahora) - (b.i > ahora) || (a.i > ahora ? a.i - b.i : a.f - b.f)).slice(0, MAXQ); // primero los en curso (el que acaba antes), luego los próximos; el orden final con las alarmas lo da pintar()
  for (const [k, e] of elsQ) if (!en.some(x => x.k === k)) { e.remove(); elsQ.delete(k); }
  return en.map(ev => {
    let e = elsQ.get(ev.k);
    if (!e) { e = document.createElement('div'); e.className = 'cuadro'; e.innerHTML = '<div class="nom"></div><div class="hora"></div>'; elsQ.set(ev.k, e); }
    if (/^#[0-9a-f]{6}$/i.test(ev.color)) e.style.setProperty('--bc', ev.color); else e.style.removeProperty('--bc');
    dibujar(e.querySelector('.nom'), ev.titulo.toUpperCase().slice(0, 16));
    const pronto = ev.i > ahora; e.classList.toggle('pronto', pronto);
    dibujar(e.querySelector('.hora'), (pronto ? '' : '−') + Tiempo.formatear((pronto ? ev.i : ev.f) - ahora, false, formato));
    e.title = ev.titulo + (pronto ? ' · empieza a las ' : ' · hasta ') + new Date(pronto ? ev.i : ev.f).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return { e, p: 2, v: (pronto ? ev.i : ev.f) - ahora };
  });
}
function aplicarBurbujas(b) { // forma, tamaño y esquina como clases del body; cuántas fichas, cuántos cuadros y letras del nombre como variables
  if (!b) return;
  MAX = b.maxFichas; MAXQ = b.maxCuadros; NOMBRE_MAX = b.nombre;
  document.body.className = ['f-' + b.forma, 't-' + b.tamano, b.esquina.startsWith('abajo') ? 'ab' : '', b.esquina.endsWith('izq') ? 'iz' : '', b.orientacion === 'horizontal' ? 'h' : ''].filter(Boolean).join(' ');
  pintar();
}
alarmas.burbujas().then(aplicarBurbujas);
alarmas.alBurbujas(aplicarBurbujas);
alarmas.agenda().then(l => { agenda = l; });
alarmas.alAgenda(l => { agenda = l; });
alarmas.lista().then(l => { datos = l; pintar(); });
alarmas.alCambiar(l => { datos = l; pintar(); });
alarmas.formato().then(f => { formato = f; pintar(); });
alarmas.alFormato(f => { formato = f; pintar(); });
setInterval(pintar, 250);
