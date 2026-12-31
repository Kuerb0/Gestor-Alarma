// Gráficos compartidos: los usan el panel (pestañas Tiempo y Sistema) y los widgets del escritorio (widget.js). Solo devuelven HTML.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const W = 340, PX = 16, IY = 13, GT = 30, GB = 132, GH = 142; // ancho del gráfico (viewBox; se escala al ancho útil), margen lateral, y de los iconos, arriba y base del gráfico (35° y 0°), alto
// Pone `html` dentro de `el` tocando solo los nodos que cambian (no se pierde hover, foco ni scroll, las transiciones CSS continúan y no hay parpadeo al repintar).
// Lo que entra nuevo (filas, tarjetas, el contenido que sustituye al esqueleto de «Cargando…») sube 8 px y aparece, uno tras otro (55 ms entre bloques).
function morph(el, html) { const t = document.createElement('template'); t.innerHTML = html; nEntra = 0; morphHijos(el, t.content); }
const ESQ = '<div class="vacio esq">Cargando…<i></i><i></i><i></i></div>'; // esqueleto que late mientras llegan los datos (sin CSS se ve solo «Cargando…»)
let nEntra = 0;
const quieto = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function entra(n) {
  if (n.nodeType !== 1 || !n.animate || quieto() || window.__primerPintado || n.classList.contains('esq')) return;
  n.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 55 * Math.min(nEntra++, 8), easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
}
function morphHijos(a, b) {
  const A = [...a.childNodes], B = [...b.childNodes];
  B.forEach((nb, i) => {
    const na = A[i];
    if (!na) { a.appendChild(nb); entra(nb); }
    else if (na.nodeName !== nb.nodeName || (na.nodeType === 1 && na.classList.contains('esq'))) { a.replaceChild(nb, na); entra(nb); }
    else if (nb.nodeType === 1) {
      for (const at of [...na.attributes]) if (!nb.hasAttribute(at.name)) na.removeAttribute(at.name);
      for (const at of nb.attributes) if (na.getAttribute(at.name) !== at.value) na.setAttribute(at.name, at.value);
      morphHijos(na, nb);
    } else if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue;
  });
  A.slice(B.length).forEach(n => n.remove());
}
const clamp = (y, a, b) => Math.max(a, Math.min(b, y));
// Rango de horas editable (`o.h0`–`o.h1`, enteros 0–24, al menos 2 h): por defecto (a, b). El gráfico del Tiempo y la Agenda por horas lo usan.
const rangoH = (o, a, b) => { const h0 = Number.isInteger(o.h0) ? clamp(o.h0, 0, 22) : a; return [h0, clamp(Number.isInteger(o.h1) ? o.h1 : b, h0 + 2, 24)]; };
// Spline cúbico monótono (Fritsch–Carlson): pasa por todos los puntos y entre dos puntos nunca sube ni baja más que ellos
// (sin ondulaciones ni picos falsos), así que no hace falta alisar ni recortar nada.
function pendientes(p) {
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return m;
}
function curva(p, m = pendientes(p)) { // la curva como Béziers
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], dx = (b[0] - a[0]) / 3;
    d += `C${(a[0] + dx).toFixed(1)} ${(a[1] + m[i] * dx).toFixed(1)} ${(b[0] - dx).toFixed(1)} ${(b[1] - m[i + 1] * dx).toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }
  return d;
}
function sobreCurva(p, m, x) { // y de la curva en x (Hermite, la misma que dibuja `curva`)
  let i = 0; while (i < p.length - 2 && p[i + 1][0] < x) i++;
  const a = p[i], b = p[i + 1], h = b[0] - a[0], t = h > 0 ? clamp((x - a[0]) / h, 0, 1) : 0, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * m[i + 1];
}
// Gráfico del día (0–24 h, sin scroll). `ah` = hora decimal de ahora (-1: otro día, sin «ahora»); `ta` = temperatura actual;
// `ref` = horas de HOY, que en otro día se dibujan como una curva translúcida para comparar (misma escala).
// `horas` puede ser de horas en punto (hd = índice) o de puntos cada 15 min (hd = hora decimal, 14.25 = 14:15).
// Máxima granularidad y luego suavizado: la curva parte de los puntos de 15 min con decimales (0,1°) y se alisa con una media gaussiana
// (sigma = 3 puntos = 45 min; bordes en espejo, sin sesgo al principio ni al final del día). Los textos son los valores reales redondeados.
const SIGMA = 3;
function alisar(v, sigma) {
  if (sigma <= 0 || v.length < 3) return v.slice();
  const n = v.length, R = Math.ceil(sigma * 3), w = Array.from({ length: 2 * R + 1 }, (_, k) => Math.exp(-((k - R) ** 2) / (2 * sigma * sigma))), sw = w.reduce((a, b) => a + b, 0);
  const g = i => { i = Math.abs(i); if (i > n - 1) i = 2 * (n - 1) - i; return v[clamp(i, 0, n - 1)]; };
  return v.map((_, i) => w.reduce((s, wk, k) => s + wk * g(i + k - R), 0) / sw);
}
// Tramos de ropa (°C; umbrales para una persona de 1,80 m y 85 kg, que no es friolera): manga corta desde 19°, abrigo por debajo de 12°
const ROPA = { corta: 19, abrigo: 12 };
const bandaTemp = t => t >= ROPA.corta ? 'corta' : t < ROPA.abrigo ? 'abrigo' : 'larga';
// Eje Y fijo de 0 a 35° (mínimo y máximo habituales de Madrid) para comparar días a simple vista; solo crece, de 5 en 5, si el dato se sale
const rangoTemp = v => [Math.min(0, Math.floor(Math.min(...v) / 5) * 5), Math.max(35, Math.ceil(Math.max(...v) / 5) * 5)];
// Lluvia: 100 % de probabilidad = todo el alto del gráfico
const altoLluvia = (pct, alto) => clamp(pct || 0, 0, 100) / 100 * alto;
// Icono de línea (SVG, sin emoji) a partir del emoji de meteo.js; de noche (antes de las 7 o desde las 21) el sol es luna
function claveIcono(e, h) {
  e = String(e || '');
  if (/⛈/.test(e)) return 'tormenta';
  if (/🌨|❄/.test(e)) return 'nieve';
  if (/🌧|🌦/.test(e)) return 'lluvia';
  if (/🌫/.test(e)) return 'niebla';
  if (/☁/.test(e)) return 'nube';
  const noche = h < 7 || h >= 21;
  if (/⛅/.test(e)) return noche ? 'nube' : 'solnube';
  if (/☀|🌤/.test(e)) return noche ? 'luna' : 'sol';
  return 'nube';
}
const NUBE = 'M-4.6 4H4.2a3 3 0 0 0 .3-6A4.4 4.4 0 0 0-3.9-2.4A3.2 3.2 0 0 0-4.6 4Z', RAYOS = r => Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return `M${(c * r).toFixed(1)} ${(s * r).toFixed(1)}L${(c * (r + 1.8)).toFixed(1)} ${(s * (r + 1.8)).toFixed(1)}`; }).join('');
const ICONOS = { // dibujos en una caja de -8 a 8; `a` = parte ámbar (sol), `z` = parte azul (gotas)
  sol: `<circle class="a" r="3.2"/><path class="a" d="${RAYOS(5)}"/>`,
  luna: '<path d="M4.6 2.6A6 6 0 1 1-2.6-5.2A4.6 4.6 0 0 0 4.6 2.6Z"/>',
  nube: `<path d="${NUBE}"/>`,
  solnube: `<g transform="translate(-2.6 -2.8) scale(.62)"><circle class="a" r="3.2"/><path class="a" d="${RAYOS(5)}"/></g><path d="${NUBE}" transform="translate(1.6 1.6) scale(.85)"/>`,
  lluvia: `<path d="${NUBE}" transform="translate(0 -2.6)"/><path class="z" d="M-3 4l-1 3M0 4l-1 3M3 4l-1 3"/>`,
  nieve: `<path d="${NUBE}" transform="translate(0 -2.6)"/><path class="z" d="M-3 5.2h.01M0 6.4h.01M3 5.2h.01"/>`,
  tormenta: `<path d="${NUBE}" transform="translate(0 -2.6)"/><path class="a" d="M.6 2.6l-2 3h2.4l-1.4 2.8"/>`,
  niebla: '<path d="M-6-3h12M-7 0h14M-6 3h12M-4 6h8"/>',
};
const icono = (e, h) => { const k = claveIcono(e, h); return `<g class="ico ico-${k}">${ICONOS[k]}</g>`; };
const svgIcono = (e, h) => `<svg class="ico-s" viewBox="-8 -8 16 16" aria-hidden="true">${icono(e, h)}</svg>`; // suelto (resumen y próximos días)
function franja(horas, ah, ta, ref, nombre, o = {}) {
  const u = o.uid || ''; // sufijo para los id del SVG si hay varios gráficos a la vez en la página // `o`: ico/lluvia = false quitan los iconos o la lluvia
  const [A, B] = rangoH(o, 0, 24), xh = h => PX + (h - A) / (B - A) * (W - 2 * PX); // el eje va de A a B horas
  const HD0 = horas.map((h, i) => h.hd ?? i), S0 = alisar(horas.map(h => h.temp), horas.length > 30 ? SIGMA : 0); // se suaviza el día entero y luego se recorta al rango
  const vis = HD0.map((_, i) => i).filter(i => HD0[i] >= A && HD0[i] <= B);
  if (vis.length < 2) return '';
  const S = vis.map(i => S0[i]); horas = vis.map(i => horas[i]);
  const refV = ref ? ref.map((h, i) => [i, h.temp]).filter(([i]) => i >= A && i <= B) : [], SR = refV.map(([, t]) => t);
  const T = horas.map(h => Math.round(h.temp));
  const HD = vis.map(i => HD0[i]), enHora = i => Number.isInteger(HD[i]), paso = B - A > 12 ? 3 : B - A > 6 ? 2 : 1; // paso = cada cuántas horas hay iconos
  const dmx = Math.max(...T), dmn = Math.min(...T), hoy = ah >= 0, dentro = hoy && ah >= A && ah <= B;
  const [lo, hi] = rangoTemp([...horas.map(h => h.temp), ...SR]), yt = v => GB - (v - lo) / (hi - lo) * (GB - GT), f = v => v.toFixed(1);
  const X = HD.map(hd => xh(hd)), p = S.map((v, i) => [X[i], yt(v)]), m = pendientes(p), c = curva(p, m), xa = hoy ? clamp(xh(ah), PX, W - PX) : 0;
  const ya = dentro ? sobreCurva(p, m, xa) : 0; // el punto de «ahora» va sobre la curva
  const yC = yt(ROPA.corta), yA = yt(ROPA.abrigo), an = W - 2 * PX;
  const fondo = `<rect class="fr-bc" x="${PX}" y="${GT}" width="${an}" height="${f(yC - GT)}"/><rect class="fr-ba" x="${PX}" y="${f(yA)}" width="${an}" height="${f(GB - yA)}"/>`;
  const refCurva = SR.length > 1 ? `<path class="fr-hoy" d="${curva(refV.map(([i, v]) => [xh(i), yt(v)]))}"/>` : '';
  const trazo = `<path class="fr-halo" d="${c}"/><path class="fr-l corta" clip-path="url(#kc${u})" d="${c}"/><path class="fr-l larga" clip-path="url(#kl${u})" d="${c}"/><path class="fr-l abrigo" clip-path="url(#ka${u})" d="${c}"/>`;
  const grupo = cl => `<g clip-path="url(#${cl}${u})">${trazo}</g>`;
  const hw = an / (B - A); // ancho de una hora: las barras de lluvia la ocupan entera salvo un hueco
  const lluvia = horas.map((h, i) => { if (o.lluvia === false || !enHora(i) || !(h.lluvia > 0) || HD[i] >= B) return ''; const al = Math.max(1.5, altoLluvia(h.lluvia, GB - GT));
    return `<rect class="fr-ll${HD[i] < Math.floor(ah) ? ' pas' : ''}" x="${f(X[i] + 1)}" y="${f(GB - al)}" width="${f(Math.max(1, hw - 2))}" height="${f(al)}" rx="2" fill-opacity="${(.25 + clamp(h.lluvia, 0, 100) / 100 * .6).toFixed(2)}"/>`; }).join('');
  const iconos = horas.map((h, i) => o.ico === false || !enHora(i) || HD[i] % paso || !h.icono ? '' : `<g class="fr-i${HD[i] < ah ? ' pas' : ''}" transform="translate(${f(X[i])} ${IY}) scale(.8)">${icono(h.icono, HD[i])}</g>`).join('');
  const cada = B - A > 12 ? 6 : 3, marcas = Array.from({ length: 24 / cada - 1 }, (_, k) => (k + 1) * cada).filter(h => h > A && h < B).map(h => `<line class="fr-m" x1="${f(xh(h))}" y1="${GB}" x2="${f(xh(h))}" y2="${GB + 5}"/>`).join('');
  const ba = bandaTemp(ta);
  return `<div class="franja"><svg class="fr-g" viewBox="0 0 ${W} ${GH}" role="img" aria-label="Temperatura de ${esc(nombre)}, de ${dmn}° a ${dmx}°${hoy ? `, ahora ${Math.round(ta)}°` : ''}">
    <defs><clipPath id="cp${u}"><rect x="0" y="0" width="${f(xa)}" height="${GH}"/></clipPath><clipPath id="cf${u}"><rect x="${f(xa)}" y="0" width="${W}" height="${GH}"/></clipPath>
      <clipPath id="kc${u}"><rect x="0" y="0" width="${W}" height="${f(yC)}"/></clipPath><clipPath id="kl${u}"><rect x="0" y="${f(yC)}" width="${W}" height="${f(yA - yC)}"/></clipPath><clipPath id="ka${u}"><rect x="0" y="${f(yA)}" width="${W}" height="${f(GH - yA)}"/></clipPath></defs>
    ${fondo}${lluvia}${refCurva}<g class="pas">${grupo('cp')}</g>${grupo('cf')}<line class="fr-e" x1="${PX}" y1="${GB}" x2="${W - PX}" y2="${GB}"/>${marcas}${iconos}
    ${dentro ? `<line class="fr-ya" x1="${f(xa)}" y1="${IY + 9}" x2="${f(xa)}" y2="${GB}"/><circle class="fr-k ${ba}" cx="${f(xa)}" cy="${f(ya)}" r="5"/>
    <text class="fr-t k" x="${f(clamp(xa, 16, W - 16))}" y="${f(Math.max(IY + 20, ya - 11))}">${Math.round(ta)}°</text>` : ''}</svg></div>`;
}
// Resumen del día bajo el gráfico: máximos (viento, UV) o medias (humedad, sensación, presión, nubes) de sus horas
function detalles(hs, o = {}) {
  if (o.det === false) return '';
  const vals = k => hs.map(h => h[k]).filter(x => x != null);
  const media = k => { const v = vals(k); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const maximo = k => { const v = vals(k); return v.length ? Math.max(...v) : null; };
  const f = (nombre, v, u) => v == null ? '' : `<span>${nombre} <b>${Math.round(v)}${u}</b></span>`;
  const s = f('viento máx', maximo('viento'), ' km/h') + f('humedad', media('humedad'), '%') + f('sensación', media('sens'), '°') +
    f('UV máx', maximo('uv'), '') + f('presión', media('presion'), ' hPa') + f('nubes', media('nubes'), '%');
  return s ? `<div class="det">${s}</div>` : '';
}
// Galería de widgets (pestaña «Widgets»): cada variante = un tipo + su configuración completa. WANCHO = ancho real de la ventana (como en main.js).
const WANCHO = { tiempo: { p: 300, m: 380, g: 520 }, sistema: { p: 260, m: 320, g: 420 }, agenda: { p: 280, m: 340, g: 440 }, notas: { p: 260, m: 320, g: 420 }, tareas: { p: 260, m: 320, g: 420 }, habitos: { p: 260, m: 320, g: 420 }, juego: { p: 260, m: 320, g: 420 }, lectura: { p: 260, m: 320, g: 420 }, plan: { p: 260, m: 320, g: 420 }, alarmas: { p: 280, m: 340, g: 440 }, mini: { p: 130, m: 160, g: 200 } };
const WVARIANTES = [
  { tipo: 'tiempo', nombre: 'Tiempo · Gráfico', cfg: { tam: 'p', ciu: false, graf: true, ico: false, lluvia: false, tmp: true, res: false, det: false, dias: false, ndias: 5 } },
  { tipo: 'tiempo', nombre: 'Tiempo · Ahora y próximos días', cfg: { tam: 'p', ciu: false, graf: false, ico: true, lluvia: true, tmp: true, res: true, det: false, dias: true, ndias: 3 } },
  { tipo: 'tiempo', nombre: 'Tiempo · Normal', cfg: { tam: 'm', ciu: true, graf: true, ico: true, lluvia: true, tmp: true, res: true, det: false, dias: true, ndias: 5 } },
  { tipo: 'tiempo', nombre: 'Tiempo · Completo', cfg: { tam: 'g', ciu: true, graf: true, ico: true, lluvia: true, tmp: true, res: true, det: true, dias: true, ndias: 7 } },
  { tipo: 'sistema', nombre: 'Sistema · CPU y RAM', cfg: { tam: 'p', cpu: true, ram: true, disco: false, disp: false, bat: false } },
  { tipo: 'sistema', nombre: 'Sistema · Normal', cfg: { tam: 'm', cpu: true, ram: true, disco: true, disp: false, bat: true } },
  { tipo: 'sistema', nombre: 'Sistema · Completo', cfg: { tam: 'g', cpu: true, ram: true, disco: true, disp: true, bat: true } },
  { tipo: 'agenda', nombre: 'Agenda · Hoy por horas', cfg: { tam: 'm', modo: 'horas', nh: 10, todo: true, lugar: false, ndias: 3 } },
  { tipo: 'agenda', nombre: 'Agenda · Próximos eventos', cfg: { tam: 'm', modo: 'eventos', nh: 10, todo: true, lugar: true, ndias: 3 } },
  { tipo: 'agenda', nombre: 'Agenda · Próximos 7 días', cfg: { tam: 'g', modo: 'eventos', nh: 10, todo: true, lugar: true, ndias: 7 } },
  { tipo: 'agenda', nombre: 'Agenda · Siguiente', cfg: { tam: 'p', modo: 'siguiente' } },
  { tipo: 'agenda', nombre: 'Agenda · Cuenta atrás', cfg: { tam: 'p', modo: 'cuenta' } },
  { tipo: 'agenda', nombre: 'Agenda · Cuentas atrás', cfg: { tam: 'm', modo: 'cuentas', n: 3 } },
  { tipo: 'agenda', nombre: 'Agenda · Próximos', cfg: { tam: 'm', modo: 'proximos', n: 5 } },
  { tipo: 'agenda', nombre: 'Agenda · Libre', cfg: { tam: 'p', modo: 'libre' } },
  { tipo: 'agenda', nombre: 'Agenda · Reloj', cfg: { tam: 'm', modo: 'reloj' } },
  { tipo: 'agenda', nombre: 'Agenda · Año', cfg: { tam: 'm', modo: 'anio' } },
  { tipo: 'agenda', nombre: 'Agenda · Semana', cfg: { tam: 'm', modo: 'semana' } },
  { tipo: 'agenda', nombre: 'Agenda · Mes', cfg: { tam: 'g', modo: 'mes' } },
  { tipo: 'agenda', nombre: 'Agenda · Carga', cfg: { tam: 'm', modo: 'carga' } },
  { tipo: 'agenda', nombre: 'Agenda · Etiquetas', cfg: { tam: 'm', modo: 'etiquetas' } },
  { tipo: 'agenda', nombre: 'Agenda · Semana en horas', cfg: { tam: 'g', modo: 'semanah', h0: 8, h1: 20 } },
  { tipo: 'agenda', nombre: 'Agenda · Días', cfg: { tam: 'm', modo: 'dias', ndias: 3, h0: 8, h1: 20 } },
  { tipo: 'notas', nombre: 'Notas · Lista', cfg: { tam: 'm', fecha: true, nueva: false } },
  { tipo: 'notas', nombre: 'Notas · Con añadir', cfg: { tam: 'm', fecha: false, nueva: true } },
  { tipo: 'tareas', nombre: 'Tareas · Lista', cfg: { tam: 'm', hechas: true, nueva: false } },
  { tipo: 'tareas', nombre: 'Tareas · Con añadir', cfg: { tam: 'm', hechas: false, nueva: true } },
  { tipo: 'habitos', nombre: 'Hábitos · Normal', cfg: { tam: 'm', racha: true } },
  { tipo: 'habitos', nombre: 'Hábitos · Compacto', cfg: { tam: 'p', racha: false } },
  { tipo: 'juego', nombre: 'Juego · Normal', cfg: { tam: 'm', semana: true, juegos: true, ajustar: true, movil: true } },
  { tipo: 'juego', nombre: 'Juego · Solo hoy', cfg: { tam: 'p', semana: false, juegos: false, ajustar: false, movil: false } },
  { tipo: 'lectura', nombre: 'Lectura · Con apps', cfg: { tam: 'm', apps: true } },
  { tipo: 'lectura', nombre: 'Lectura · Solo botón', cfg: { tam: 'p', apps: false } },
  { tipo: 'plan', nombre: 'Plan · Con pasos', cfg: { tam: 'm', pasos: true, sig: true } },
  { tipo: 'plan', nombre: 'Plan · Solo hoy', cfg: { tam: 'p', pasos: false, sig: false } },
  { tipo: 'alarmas', nombre: 'Alarmas · Etiqueta alarma/atención', cfg: { tam: 'm', n: 5 } },
  { tipo: 'alarmas', nombre: 'Alarmas · Solo Atención', cfg: { tam: 'm', n: 5, solo: 'atencion' } },
  { tipo: 'mini', nombre: 'Mini · Siguiente (2×1)', cfg: { tam: 'm', que: 'siguiente2' } },
  { tipo: 'mini', nombre: 'Mini · Días', cfg: { tam: 'm', que: 'dias' } },
  { tipo: 'mini', nombre: 'Mini · Siguiente (min)', cfg: { tam: 'm', que: 'min' } },
  { tipo: 'mini', nombre: 'Mini · Eventos de hoy', cfg: { tam: 'm', que: 'hoy' } },
  { tipo: 'mini', nombre: 'Mini · Libre / Ocupado', cfg: { tam: 'm', que: 'libre' } },
  { tipo: 'mini', nombre: 'Mini · Día de hoy', cfg: { tam: 'm', que: 'dia' } },
  { tipo: 'mini', nombre: 'Mini · Carga de hoy', cfg: { tam: 'm', que: 'carga' } },
  { tipo: 'mini', nombre: 'Mini · Próximo festivo', cfg: { tam: 'm', que: 'festivo' } },
  { tipo: 'mini', nombre: 'Mini · Semana del año', cfg: { tam: 'm', que: 'semana' } },
  { tipo: 'mini', nombre: 'Mini · Sincronizar', cfg: { tam: 'm', que: 'sync' } },
  { tipo: 'mini', nombre: 'Mini · Tareas pendientes', cfg: { tam: 'm', que: 'tareas' } },
  { tipo: 'mini', nombre: 'Mini · Tarea suelta', cfg: { tam: 'm', que: 'tarea' } },
  { tipo: 'mini', nombre: 'Mini · Temperatura', cfg: { tam: 'm', que: 'temp' } },
  { tipo: 'mini', nombre: 'Mini · ¿Paraguas?', cfg: { tam: 'm', que: 'paraguas' } },
];
const NOM_DIA = ['Hoy', 'Mañana', 'Pasado mañana'];
// Todo el bloque del tiempo (flechas de día, gráfico, resumen, detalles y próximos días). `dia` = día elegido (0 = hoy), `t0` = cuándo llegó
// el dato (ms; la rayita de «ahora» avanza desde ahí). Devuelve { html, dia } con `dia` ya ajustado a los días que hay.
function htmlMeteo(r, dia, t0, o = {}) { // `o` (opcional, solo el widget): graf/res/det/dias = false ocultan esa parte; ndias = cuántos próximos días
  if (!r || !r.ok) return { html: '<div class="vacio">Tiempo no disponible</div>', dia };
  const horasDe = k => k === 0 ? (r.horas || []).slice(0, 24) : ((r.dias[k] && r.dias[k].horas) || []).slice(0, 24);
  let max = 0; while (max + 1 < r.dias.length && horasDe(max + 1).length > 1) max++;
  dia = clamp(dia, 0, max);
  const a = r.actual, hs = horasDe(dia), dsel = r.dias[dia], ah = dia ? -1 : clamp((Number.isFinite(r.ahora) ? r.ahora : new Date().getHours() + new Date().getMinutes() / 60) + (Date.now() - t0) / 36e5, 0, 24);
  const nombre = dia < 3 ? NOM_DIA[dia].toLowerCase() : String(dsel.nombre);
  const nav = max ? `<div class="fr-nav"><button class="fr-b" data-d="-1" aria-label="Día anterior"${dia ? '' : ' disabled'}>‹</button><span aria-live="polite">${esc(dia < 3 ? NOM_DIA[dia] : dsel.nombre)}</span><button class="fr-b" data-d="1" aria-label="Día siguiente"${dia < max ? '' : ' disabled'}>›</button></div>` : '';
  const resumen = dia ? `<div class="ahora"><div class="ic">${svgIcono(dsel.icono, 12)}</div><div class="t">${Math.round(dsel.max)}°</div>
    <div class="x"><b>${esc(dsel.texto)}</b><br>mín ${Math.round(dsel.min)}° · lluvia ${Math.round(dsel.lluvia || 0)}%</div></div>` : `<div class="ahora"><div class="ic">${svgIcono(a.icono, ah)}</div><div class="t">${Math.round(a.temp)}°</div>
    <div class="x"><b>${esc(a.texto)}</b><br>${esc(r.lugar.nombre)} · viento ${Math.round(a.viento)} km/h</div></div>`;
  const pts = (dia ? dsel.puntos : r.puntos) || [], serie = pts.length > 1 ? pts : hs; // cada 15 min si Open-Meteo los dio (se suavizan en `franja`); si no, por horas
  return { dia, html: nav + (serie.length > 1 && o.graf !== false ? franja(serie, ah, a.temp, dia ? horasDe(0) : null, nombre, o) : '') + (o.res === false ? '' : resumen) + detalles(hs, o) + (o.dias === false ? '' : `
    <div class="dias">${r.dias.slice(0, o.ndias || 5).map(d => `<div>${esc(String(d.nombre).slice(0, 3))}<span class="ic">${svgIcono(d.icono, 12)}</span><span>${Math.round(d.max)}° <small>${Math.round(d.min)}°</small></span><span class="ll">${Math.round(d.lluvia || 0)}%</span></div>`).join('')}</div>`) };
}
// Varias ciudades: pestañitas (si hay más de una) + el tiempo de la elegida. `m` = { lista: [{ clave, nombre, r }] }, `sel` = clave elegida;
// `editar` pone una × para quitar la elegida (solo en el panel). Devuelve { html, dia, sel } con `dia` y `sel` ya ajustados.
function htmlCiudades(m, sel, dia, t0, editar, o = {}) {
  const l = (m && m.lista) || [];
  if (!l.length) return { html: '<div class="vacio">Tiempo no disponible</div>', dia, sel };
  const e = l.find(x => x.clave === sel) || l[0], o2 = htmlMeteo(e.r, dia, t0, o);
  const chips = l.length > 1 && o.ciu !== false ? `<div class="ciudades">${l.map(x => `<span class="ciu${x === e ? ' on' : ''}"><button class="ciu-n" data-c="${esc(x.clave)}" aria-pressed="${x === e}">${esc(x.nombre)}</button>${editar && x === e ? `<button class="ciu-q" data-q="${esc(x.clave)}" aria-label="Quitar ${esc(x.nombre)}" title="Quitar esta ciudad">×</button>` : ''}</span>`).join('')}</div>` : '';
  return { html: chips + o2.html, dia: o2.dia, sel: e.clave };
}
// Barras de Sistema: CPU, RAM, disco C:, dispositivos con batería y la batería del equipo (`bateria` = BatteryManager o null)
const barra = (n, v, txt, inv) => `<div class="barra">${n} · ${txt}<progress max="100" value="${Math.min(100, Math.max(0, Math.round(v)))}" class="${(inv ? v < 15 : v > 85) ? 'alto' : ''}"></progress></div>`;
const iconoDisp = n => /mando|controller|gamepad|xbox|dualsense|dualshock|joy-?con/i.test(n) ? '🎮' : /mouse|rat[oó]n|mx master|m[x]? anywhere/i.test(n) ? '🖱️' : /keyboard|teclado|mx keys|k\d{2,3}/i.test(n) ? '⌨️' : /buds|airpods|head|auric|wh-|speaker|altavoz|earbud/i.test(n) ? '🎧' : '🔋';
function htmlSistema(sis, bateria, o = {}) { // `o` (opcional, solo el widget): cpu/ram/disco/disp/bat = false ocultan esa barra o sección
  let h = '';
  if (sis) {
    const gb = b => (b / 1e9).toFixed(1);
    if (o.cpu !== false) h += `<div class="cifra puntos">${Math.round(sis.cpu)}%</div>` + barra('CPU', sis.cpu, Math.round(sis.cpu) + '%');
    if (o.ram !== false) h += barra('RAM', sis.ramUsada / sis.ramTotal * 100, `${gb(sis.ramUsada)}/${gb(sis.ramTotal)} GB`);
    const u = sis.discoTotal - sis.discoLibre;
    if (o.disco !== false) h += barra('Disco C:', u / sis.discoTotal * 100, `${Math.round(sis.discoLibre / 1e9)} GB libres`);
    if (o.disp !== false) {
      h += '<h3 class="sub">Dispositivos</h3>';
      const ds = sis.dispositivos;
      if (!ds) h += '<div class="vacio">Buscando dispositivos…</div>';
      else if (!ds.length) h += '<div class="vacio">Ningún dispositivo con batería detectado. Los que usan receptor USB propio (2,4 GHz) no la comunican a Windows.</div>';
      else h += ds.map(d => barra(iconoDisp(d.nombre) + ' ' + esc(d.nombre), d.nivel, (d.aprox ? '≈ ' : '') + d.nivel + '%', true)).join('');
    }
  }
  if (bateria && o.bat !== false) h += barra('Batería' + (bateria.charging ? ' ⚡' : ''), bateria.level * 100, Math.round(bateria.level * 100) + '%', true);
  return '<div class="barras">' + h + '</div>';
}
// Agenda (widget y galería). `r` = resultado de «correo» ({ ok, agenda: [{ titulo, inicio, fin, todoDia, lugar, color }] }).
// modo 'eventos': lista por días (ndias) · modo 'horas': hoy en una línea de tiempo vertical de h0 a h1 horas (fijas, editables), con los eventos solapados en columnas.
// todo = false oculta los de todo el día; lugar = false oculta el lugar. Los colores van en data-c: después de poner el HTML se llama a colorea(raiz) (CSP: sin style inline).
const HEX = /^#[0-9a-f]{6}$/i, hhmm2 = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const colorea = raiz => { // CSP sin style inline: los colores (data-c), el nº de horas (data-nh) y las posiciones en % de la agenda por horas (data-y/h/x/w) se ponen aquí
  raiz.querySelectorAll('[data-c]').forEach(e => e.style.setProperty('--c', e.dataset.c));
  raiz.querySelectorAll('[data-k]').forEach(e => e.style.setProperty('--ink', e.dataset.k)); // tinta (negro/blanco) de las bandas de color sólido
  raiz.querySelectorAll('[data-col]').forEach(e => { e.style.color = e.dataset.col; }); // color de la cuenta atrás de Alarmas (Tiempo.color)
  raiz.querySelectorAll('[data-cu]').forEach(e => { e.style.setProperty('--cu', e.dataset.cu); e.style.setProperty('--ti', e.dataset.ti + '%'); }); // urgencia y tinte de las filas de Alarmas
  raiz.querySelectorAll('[data-nh]').forEach(e => e.style.setProperty('--nh', e.dataset.nh));
  raiz.querySelectorAll('.wh [data-y]').forEach(e => { const d = e.dataset, hz = !!e.closest('.wh.hz'); // horizontal: la hora (y/h) manda en left/width y las columnas de solapados (x/w) en top/height
    e.style[hz ? 'left' : 'top'] = d.y + '%'; if (d.h) e.style[hz ? 'width' : 'height'] = d.h + '%'; if (d.x) { e.style[hz ? 'top' : 'left'] = d.x + '%'; e.style[hz ? 'height' : 'width'] = d.w + '%'; } });
};
const maxDiaAg = r => clamp(((r && r.dias) || 14) - 1, 0, 13); // último día al que se puede ir con las flechas (el widget guarda el día elegido y lo ajusta con esto)
function htmlAgenda(r, o = {}, ahora = new Date()) {
  if (!r || !r.ok) return '<div class="vacio">Agenda no disponible</div>';
  const ev = (r.agenda || []).map(e => ({ ...e, i: +new Date(e.inicio), f: +new Date(e.fin || e.inicio) })).filter(e => Number.isFinite(e.i)).sort((a, b) => a.i - b.i);
  const d0 = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()), dia = k => +new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + k), now = +ahora;
  const prox = ev.find(e => !e.todoDia && e.i >= now), cifra = prox ? `<div class="cifra puntos">${hhmm2(new Date(prox.i))}</div>` : ''; // hora del próximo evento (solo el estilo nothing la enseña)
  const cdata = e => HEX.test(e.color) ? ` data-c="${e.color}"` : '';
  const sel = clamp(o.dia || 0, 0, maxDiaAg(r)); // día elegido con las flechas (0 = hoy)
  const delDia = k => ev.filter(e => e.i < dia(k + 1) && Math.max(e.f, e.i + 1) > dia(k) && (o.todo !== false || !e.todoDia));
  const nom = k => k === 0 ? 'Hoy' : k === 1 ? 'Mañana' : new Date(dia(k)).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }).replace(/^./, c => c.toUpperCase());
  const nav = o.nav === false ? '' : `<div class="fr-nav"><button class="fr-b" data-d="-1" aria-label="Día anterior"${sel ? '' : ' disabled'}>‹</button><span aria-live="polite">${esc(nom(sel))}</span><button class="fr-b" data-d="1" aria-label="Día siguiente"${sel < maxDiaAg(r) ? '' : ' disabled'}>›</button></div>`;
  if (o.modo === 'horas') { // HTML (no SVG): letra real como la lista; las posiciones van en % del alto (data-*, colorea las aplica) y el alto lo pone CSS con --nh
    const [h0, h1] = rangoH(o, 8, 20), nh = h1 - h0, nowH = (now - dia(sel)) / 36e5, pc = h => ((h - h0) / nh * 100).toFixed(3); // ventana fija de h0 a h1 (editable)
    const hoy = delDia(sel), todos = hoy.filter(e => e.todoDia), con = hoy.filter(e => !e.todoDia).map(e => ({ ...e, s: Math.max(h0, (e.i - dia(sel)) / 36e5), t: Math.min(h1, (e.f - dia(sel)) / 36e5) })).filter(e => e.t > e.s);
    let fin = -1, col = [], grupo = []; const grupos = []; // columnas: cada evento a la primera libre; el ancho lo da el máximo de columnas de su grupo de solapados
    con.forEach(e => { if (e.s >= fin) { grupos.push(grupo); grupo = []; col = []; fin = -1; } let c = col.findIndex(x => x <= e.s); if (c < 0) c = col.length; col[c] = e.t; e.c = c; grupo.push(e); fin = Math.max(fin, e.t); });
    grupos.push(grupo); grupos.forEach(g => { const n = Math.max(1, ...g.map(e => e.c + 1)); g.forEach(e => e.n = n); });
    const rej = Array.from({ length: nh }, (_, k) => `<div class="wh-l" data-y="${pc(h0 + k)}"><span class="wh-h">${String(h0 + k).padStart(2, '0')}:00</span></div>`).join('');
    const bloques = con.map(e => {
      const hora = hhmm2(new Date(e.i)) + '–' + hhmm2(new Date(e.f)), dur = e.t - e.s, lug = o.lugar !== false && e.lugar ? `<small>${esc(e.lugar)}</small>` : '';
      const V = o.vivo && !o.horiz && typeof VistasAg !== 'undefined' ? VistasAg.vivoDe(e) : null, hp = dur / nh * 100; // widget: banda sólida con el color vivo del móvil, título + rango + duración según el alto
      return `<div class="wh-b${e.f < now ? ' pas' : ''}${e.i <= now && e.f > now ? ' cur' : ''}${dur < .75 ? ' corto' : ''}${V || HEX.test(e.color) ? '' : ' sc'}"${V ? ` data-c="${V.c}" data-k="${V.k}"` : cdata(e)} data-y="${pc(e.s)}" data-h="${hp.toFixed(3)}" data-x="${(e.c / e.n * 100).toFixed(3)}" data-w="${(100 / e.n).toFixed(3)}" title="${esc(hora + ' · ' + e.titulo + (e.lugar ? ' · ' + e.lugar : ''))}">` +
        `<div class="wh-in">${V ? VistasAg.textoBanda(e, hp, nh * 48) : `<span class="tt">${esc(e.titulo)}</span><span class="s">${hora}</span>`}${lug}</div></div>`;
    }).join('');
    const ya = nowH >= h0 && nowH <= h1 ? `<div class="wh-ya" data-y="${pc(nowH)}"></div>` : '';
    const chips = o.todo !== false && todos.length ? `<div class="wtodo">${todos.map(e => `<span class="wchip"${cdata(e)}>${esc(e.titulo)}</span>`).join('')}</div>` : '';
    const cuadro = `<div class="wh${o.horiz ? ' hz' : ''}" data-nh="${nh}" role="img" aria-label="Agenda de ${esc(nom(sel).toLowerCase())}, de ${h0} a ${h1} h">${rej}<div class="wh-ev">${bloques}</div>${ya}</div>`;
    return nav + cifra + chips + (o.horiz ? `<div class="wh-sc">${cuadro}</div>` : cuadro); // horizontal: el eje de horas va de izquierda a derecha y, si no cabe, se desplaza de lado
  }
  const nd = Number.isInteger(o.ndias) && o.ndias >= 1 && o.ndias <= 7 ? o.ndias : 3;
  let h = '';
  for (let j = 0; j < nd; j++) { // desde el día elegido, `nd` días
    const k = sel + j, l = delDia(k).filter(e => k > 0 || e.todoDia || e.f > now);
    if (!l.length && j) continue;
    h += `<div class="wdia">${nom(k)}</div>` + (l.length ? l.map(e => `<div class="wev"${cdata(e)}><span class="h">${e.todoDia ? 'Todo el día' : hhmm2(new Date(e.i)) + (e.fin ? '–' + hhmm2(new Date(e.f)) : '')}</span><span class="tt">${esc(e.titulo)}${o.lugar !== false && e.lugar ? `<small>${esc(e.lugar)}</small>` : ''}</span></div>`).join('') : '<div class="vacio">Sin eventos</div>');
  }
  return nav + cifra + (h || '<div class="vacio">Sin eventos</div>');
}

// Notas rápidas (widget y galería). `lista` = [{ id, texto, creada }] (null = aún sin cargar). fecha = false oculta la fecha; nueva = false quita el cuadro de «nueva nota»
// (tampoco sale en la galería: `uid`). Los saltos de línea se conservan por CSS (.wn-t); el alto de la lista lo limita CSS según el tamaño (o.tam).
const fechaNotaW = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', ''); };
function htmlNotas(lista, o = {}) {
  const nueva = o.nueva !== false && !o.uid ? '<textarea id="wn-texto" class="campo" rows="2" maxlength="5000" aria-label="Nueva nota" placeholder="Nueva nota… (Intro para guardar)"></textarea>' : '';
  const fe = n => o.fecha !== false && fechaNotaW(n.creada) ? `<time>${esc(fechaNotaW(n.creada))}</time>` : '';
  let cuerpo;
  if (o.vista === 'arbol' && lista && lista.length && typeof NotasArbol !== 'undefined') { // árbol: cada fila lleva su sangría; clic = abrir la nota en su ventana
    cuerpo = NotasArbol.filas(lista).map(f => `<button class="wn-fila wn-nv${Math.min(f.nivel, 4)}" data-nota="${esc(f.nota.id)}">${f.hijos ? '<i class="wn-mas">▸</i>' : '<i class="wn-mas"></i>'}<span class="wn-t1">${esc(NotasArbol.titulo(f.nota))}</span></button>`).join('');
  } else if (o.vista === 'burbujas' && lista && lista.length && typeof NotasBurbujas !== 'undefined') { // burbujas: un círculo por nota con hijos (notas_burbujas.js); clic en una burbuja = editarla
    const d = NotasBurbujas.disponer(lista), f = v => Math.round(v * 10) / 10;
    cuerpo = `<svg class="wb" viewBox="0 0 ${d.ancho} ${d.alto}" role="img" aria-label="Notas en burbujas">` + d.grupos.map((g, i) => {
      const c = 'wb-c' + (i % 4);
      const grupo = g.solo ? '' : `<circle class="wb-g ${c}" data-nota="${esc(g.id)}" cx="${f(g.cx)}" cy="${f(g.cy)}" r="${f(g.r)}"/><text class="wb-gt" x="${f(g.cx)}" y="${f(g.cy + g.r + 12)}" text-anchor="middle">${esc(g.etiqueta)}</text>`;
      return grupo + g.burbujas.map(b => `<g class="wb-b ${c}${b.mas ? ' wb-mas' : ''}" data-nota="${esc(b.id)}"><title>${esc(b.titulo)}</title><circle cx="${f(b.cx)}" cy="${f(b.cy)}" r="${f(b.r)}"/>${b.lineas.map((l, k) => `<text x="${f(b.cx)}" y="${f(b.cy + (k - (b.lineas.length - 1) / 2) * 12)}" text-anchor="middle" dominant-baseline="central">${esc(l)}</text>`).join('')}</g>`).join('');
    }).join('') + '</svg>';
  } else if (o.vista === 'ultima' && lista && lista.length) { // la nota más reciente (por modificación o creación), entera
    const u = [...lista].sort((a, b) => (b.mod || 0) - (a.mod || 0) || String(b.creada).localeCompare(String(a.creada)))[0];
    cuerpo = `<article class="wn-nota wn-u" data-nota="${esc(u.id)}"><div class="wn-t">${esc(u.titulo ? u.titulo + (u.texto ? '\n' + u.texto : '') : u.texto)}</div>${fe(u)}</article>`;
  } else cuerpo = !lista ? ESQ : !lista.length ? '<div class="vacio">Sin notas todavía</div>'
    : lista.filter(n => !n.padre || !lista.some(m => m.id === n.padre)).map(n => `<article class="wn-nota" data-nota="${esc(n.id)}"><div class="wn-t">${esc(n.titulo ? n.titulo + (n.texto ? '\n' + n.texto : '') : n.texto)}</div>${fe(n)}</article>`).join('');
  const ed = o.edita && lista ? lista.find(n => n.id === o.edita) : null; // edición en el propio widget: un cuadro arriba con el texto de la nota
  const editor = ed ? `<textarea id="wn-edit" class="campo" rows="4" maxlength="5000" data-id="${esc(ed.id)}" aria-label="Editar nota">${esc(ed.texto)}</textarea>` : '';
  return nueva + editor + `<div class="wn-lista wn-${['p', 'm', 'g'].includes(o.tam) ? o.tam : 'm'}">${cuerpo}</div>`;
}

// Tareas (widget y galería). `lista` = [{ id, texto, hecha, creada }] (null = sin cargar). Pendientes primero (por creación), hechas al final tachadas; hechas = false las oculta;
// nueva = false quita el campo (tampoco sale en la galería: `uid`). La cabecera `.wt-cab` y la lista `.wt-lista` se repintan por separado (widget.js).
const porCreada = (a, b) => String(a.creada).localeCompare(String(b.creada));
// Pendientes: primero las que tienen fecha (la más cercana arriba), luego las demás por creación. `fecha` = 'AAAA-MM-DD' opcional, solo local/móvil (no va a Outlook).
const porTarea = (a, b) => (a.fecha ? (b.fecha ? String(a.fecha).localeCompare(b.fecha) : -1) : b.fecha ? 1 : 0) || porCreada(a, b);
const MESES_T = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function htmlTareas(lista, o = {}) {
  const pend = (lista || []).filter(t => !t.hecha).sort(porTarea), hechas = (lista || []).filter(t => t.hecha).sort(porTarea);
  const a = o.ahora || new Date(), hoy = a.getFullYear() + '-' + String(a.getMonth() + 1).padStart(2, '0') + '-' + String(a.getDate()).padStart(2, '0');
  const fe = t => { const f = /^\d{4}-\d{2}-\d{2}$/.test(t.fecha || '') ? t.fecha : '', est = !f || t.hecha ? '' : f < hoy ? ' vencida' : f === hoy ? ' hoy' : ''; return `<button class="wt-fe${est}" data-fecha="${f}" aria-label="${f ? 'Cambiar fecha' : 'Poner fecha'}">${f ? parseInt(f.slice(8), 10) + ' ' + MESES_T[+f.slice(5, 7) - 1] : 'fecha'}</button>`; };
  const fila = t => `<div class="wt-f${t.hecha ? ' hecha' : ''}" data-id="${esc(t.id)}"><button class="wt-c" aria-pressed="${!!t.hecha}" aria-label="${t.hecha ? 'Desmarcar' : 'Marcar como hecha'}"></button><span class="wt-t">${esc(t.texto)}</span>${fe(t)}<button class="wt-x" aria-label="Borrar tarea">×</button></div>`;
  const filas = o.hechas !== false ? [...pend, ...hechas] : pend;
  const cab = `<div class="wt-cab"><span class="wt-n puntos">${pend.length}</span><span class="wt-l">TAREAS</span>${hechas.length ? '<button class="wt-lim">LIMPIAR</button>' : ''}</div>`;
  const nueva = o.nueva !== false && !o.uid ? '<input id="wt-texto" class="campo" maxlength="200" aria-label="Nueva tarea" placeholder="Nueva tarea…" autocomplete="off">' : '';
  const cuerpo = !lista ? ESQ : !filas.length ? '<div class="vacio">Sin tareas</div>' : filas.map(fila).join('');
  return cab + nueva + `<div class="wt-lista wt-${['p', 'm', 'g'].includes(o.tam) ? o.tam : 'm'}">${cuerpo}</div>`;
}

// Hábitos (pestaña, widget y galería). Una fila por hábito: nombre, «Racha n» y 7 círculos (3 días atrás, hoy y 3 adelante) con el estado de habitos.js (global `Habitos`).
// Estados: ok = verde con ✓, skip = gris oscuro con –, fallo = rojo con ✕ (tocaba y pasó sin marca), pendiente = verde claro, notoca = blanco; hoy resaltado. Colores solo por clases (CSP). `datos` = { habitos, marcas } (null = sin cargar).
const HB_LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'], HB_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const HB_SEM = [[0, 'L'], [1, 'M'], [2, 'X'], [3, 'J'], [4, 'V'], [5, 'S'], [6, 'D']]; // 0 = lunes, como en habitos.js
const HB_ESTADO = { ok: 'completado', skip: 'saltado', fallo: 'no hecho', pendiente: 'pendiente', notoca: 'no toca', libre: 'sin marcar', parcial: 'en progreso' };
const HB_SIMB = { ok: '✓', skip: '–', fallo: '✕' }; // parcial = la cantidad (hbSimb), libre = sin símbolo // en el cuadrado del widget: el estado no depende solo del color
const HB_FUEGO = '<svg class="hb-fuego" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12.5 2c.4 3-1.2 4.6-2.7 6.3C8.3 10 7 11.6 7 14.2A5.2 5.2 0 0 0 12.2 20c3 0 5.3-2.2 5.3-5.2 0-1.8-.8-3-1.600-4-.2 1.200-.8 2-1.600 2.400.5-3.600-.5-8.200-2-11.200z"/></svg>';
const HB_LAPIZ = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>';
const hbDia = d => { const f = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12)); return { l: HB_LETRA[f.getUTCDay()], largo: HB_LARGO[f.getUTCDay()], n: +d.slice(8, 10) }; };
const HB_POS = { 1: 'primer', 2: 'segundo', 3: 'tercer', 4: 'cuarto', '-1': 'último' }, HB_DIA_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']; // 0 = lunes
const hbDiasTxt = d => Array.isArray(d) ? HB_SEM.filter(([i]) => d.includes(i)).map(x => x[1]).join(' ') : '';
function hbPeriodoTxt(p) { // texto corto de la periodicidad; nunca lanza (un periodo raro da cadena vacía)
  try {
    switch (p && p.tipo) {
      case 'diaria': return 'cada día';
      case 'cada': return Number.isFinite(p.n) ? 'cada ' + p.n + ' días' : '';
      case 'semana': return hbDiasTxt(p.dias);
      case 'cuota': return !Number.isFinite(p.n) ? '' : p.n + (p.n === 1 ? ' vez' : ' veces') + ' por semana';
      case 'mes': return !Number.isFinite(p.dia) ? '' : p.dia === -1 ? 'último día del mes' : 'día ' + p.dia + ' de cada mes';
      case 'mesdia': return HB_POS[p.pos] && HB_DIA_LARGO[p.dia] ? HB_POS[p.pos] + ' ' + HB_DIA_LARGO[p.dia] + ' del mes' : '';
      case 'semanas': return !Number.isFinite(p.n) ? '' : 'cada ' + p.n + ' semanas: ' + hbDiasTxt(p.dias);
    }
  } catch (e) { /* periodo raro */ }
  return '';
}
const hbCant = (h, marcas, x) => { const q = ['ok', 'parcial'].includes(x.estado) ? Habitos.cantidad(h, marcas, x.dia) : null; return q ? `${q.c} de ${q.meta}` : ''; }; // «2 de 4» solo si el hábito tiene objetivo y el día tiene marca
const hbAria = (d, esHoy, x, cant, pl) => `${d.largo[0].toUpperCase() + d.largo.slice(1)} ${d.n}${esHoy ? ' (hoy)' : ''}: ${HB_ESTADO[x.estado]}${cant ? ', ' + cant : ''}${pl ? ', ' + pl : ''}`;
const HB_ATRAS = 3; // la rejilla enseña 7 días: 3 atrás, hoy y 3 adelante
const hbPlazo = (h, marcas, x) => { const n = Habitos.plazo(h, marcas, x.dia); return !n ? '' : h.periodo.tipo === 'cuota' ? `se cumplen ${n} días` : `toca (${hbPeriodoTxt(h.periodo)})`; }; // texto del recuadro translúcido; '' = sin recuadro
const hbSemDe = (desde, hoy) => Math.round((Date.parse(desde) - Date.parse(hoy)) / 864e5 / 7) || 0; // semanas respecto a hoy (0 = la de ahora)
const hbNav = sem => `<span class="hb-nav"><button class="hb-fl" data-sem="-1" aria-label="Semana anterior" title="Semana anterior">‹</button>${sem ? `<button class="hb-fl hb-hoyb" data-sem="0" title="Volver a hoy">hoy</button>` : ''}<button class="hb-fl" data-sem="1" aria-label="Semana siguiente" title="Semana siguiente">›</button></span>`;
function hbUlt(h, marcas, hoy) { // «última vez» compacto
  const n = Habitos.ultimaVez(h, marcas, hoy), t = n === null || n === undefined ? 'sin marcar' : n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
  return `<span class="hb-ult" title="Última vez: ${t}">${t}</span>`;
}
function hbCuota(h, marcas, hoy) { // contador de la semana de un hábito de cuota; '' si no lo es
  const q = Habitos.progreso(h, marcas, hoy); if (!q) return '';
  const tt = `Esta semana: ${q.hecho} de ${q.meta}${q.perdonada ? ' (perdonada)' : ''}`;
  return `<span class="hb-cuota${q.perdonada ? ' hb-perdonada' : ''}" title="${tt}" aria-label="${tt}">${q.hecho}/${q.meta}</span>`;
}
function htmlHabitoFila(h, marcas, hoy, o = {}) { // o.editar = botón de editar (pestaña); o.tarjeta = fondo de tarjeta (pestaña); o.racha = false oculta la racha
  const r = o.racha === false ? 0 : Habitos.racha(h, marcas, hoy), id = esc(h.id);
  let s = `<div class="hb-fila${o.tarjeta ? ' tarjeta' : ''}" data-h="${id}"><div class="hb-cab"><span class="hb-nom" title="${esc(h.nombre)} (${esc(hbPeriodoTxt(h.periodo))})">${esc(h.nombre)}</span>${o.racha === false ? '' : `<span class="hb-racha"${r ? ` title="Racha ${r}" aria-label="Racha ${r}"` : ''}>${r ? HB_FUEGO + '<b>' + r + '</b>' : ''}</span>`}${hbCuota(h, marcas, hoy)}${o.editar ? `<button class="hb-ed" data-h="${id}" aria-label="Editar hábito: ${esc(h.nombre)}" title="Editar">${HB_LAPIZ}</button>` : ''}</div><div class="hb-ult-l">${hbUlt(h, marcas, hoy)}</div><div class="hb-dias">`;
  for (const x of Habitos.siete(h, marcas, hoy, o.desde || Habitos.sumaDias(hoy, -HB_ATRAS))) {
    const d = hbDia(x.dia), esHoy = x.dia === hoy, pl = hbPlazo(h, marcas, x);
    const q = ['ok', 'parcial'].includes(x.estado) ? Habitos.cantidad(h, marcas, x.dia) : null, cant = q ? `${q.c} de ${q.meta}` : '';
    s += `<button class="hb-d hb-${x.estado}${esHoy ? ' hb-hoy' : ''}${pl ? ' hb-plazo' : ''}" data-h="${id}" data-d="${x.dia}" title="${HB_ESTADO[x.estado]}${cant ? ': ' + cant : ''}${pl ? ' · ' + pl : ''}" aria-label="${hbAria(d, esHoy, x, cant, pl)}" aria-pressed="${x.estado === 'ok'}"><small>${d.l}</small><b>${d.n}</b>${q ? `<i class="hb-q">${q.c}/${q.meta}</i>` : ''}</button>`; // hb-q: «c/meta» pequeño solo en la pestaña (el widget ya muestra el número)
  }
  return s + '</div></div>';
}
function htmlHabitos(datos, hoy, o = {}) { // widget: cabecera «hechos hoy/que tocan» + tabla (hábitos a la izquierda, fechas arriba, un cuadrado por día); o.msg = motivo de rechazo del último clic; o.desde = primer día (por defecto 3 días atrás)
  const HB_N = 7; // 3 atrás + hoy + 3
  const act = datos ? datos.habitos.filter(h => !h.archivado) : [], desde = o.desde || Habitos.sumaDias(hoy, -HB_ATRAS);
  const hoyE = act.map(h => { const e = Habitos.siete(h, datos.marcas, hoy)[0].estado, q = Habitos.progreso(h, datos.marcas, hoy); return e === 'libre' && q && (q.hecho >= q.meta || q.perdonada) ? 'notoca' : e; }); // cuota ya cumplida o perdonada esta semana: hoy no «toca»
  const cab = `<div class="wt-cab hb-cabw"><span class="wt-n puntos">${hoyE.filter(e => e === 'ok').length}/${hoyE.filter(e => e !== 'notoca').length}</span><span class="wt-l">HÁBITOS</span>${hbNav(hbSemDe(desde, hoy))}</div>`;
  const aviso = o.msg ? `<div class="hb-aviso" role="status">${esc(o.msg)}</div>` : '';
  let cuerpo = !datos ? ESQ : !act.length ? '<div class="vacio">Sin hábitos · créalos en la pestaña Hábitos</div>' : '';
  if (act.length) {
    const dias = Habitos.siete(act[0], datos.marcas, hoy, desde, HB_N).map(x => x.dia);
    cuerpo = '<table class="hb-tb"><thead><tr><th class="hb-nm"></th>' + dias.map(d => { const x = hbDia(d); return `<th class="${d === hoy ? 'hb-th-hoy' : ''}"><small>${x.l}</small> ${x.n}</th>`; }).join('') + '</tr></thead><tbody>' +
      act.map(h => {
        const r = o.racha === false ? 0 : Habitos.racha(h, datos.marcas, hoy), id = esc(h.id);
        let t = `<tr class="hb-tr" data-h="${id}"><td class="hb-nm"><span class="hb-nom" title="${esc(h.nombre)} (${esc(hbPeriodoTxt(h.periodo))})">${esc(h.nombre)}</span>${r ? `<span class="hb-racha" title="Racha ${r}" aria-label="Racha ${r}">${HB_FUEGO}<b>${r}</b></span>` : ''}${hbCuota(h, datos.marcas, hoy)}<div class="hb-ult-l">${hbUlt(h, datos.marcas, hoy)}</div></td>`;
        for (const x of Habitos.siete(h, datos.marcas, hoy, desde, HB_N)) {
          const d = hbDia(x.dia), esHoy = x.dia === hoy, cant = hbCant(h, datos.marcas, x), pl = hbPlazo(h, datos.marcas, x);
          const simb = x.estado === 'parcial' ? esc(String(cant.split(' ')[0])) : HB_SIMB[x.estado] || '';
          t += `<td><button class="hb-d hb-${x.estado}${esHoy ? ' hb-hoy' : ''}${pl ? ' hb-plazo' : ''}" data-h="${id}" data-d="${x.dia}"${pl ? ` title="${pl[0].toUpperCase() + pl.slice(1)}"` : ''} aria-label="${hbAria(d, esHoy, x, cant, pl)}" aria-pressed="${x.estado === 'ok'}">${simb}</button></td>`;
        }
        return t + '</tr>';
      }).join('') + '</tbody></table>';
  }
  return cab + aviso + `<div class="wt-lista hb-lw wt-${['p', 'm', 'g'].includes(o.tam) ? o.tam : 'm'}">${cuerpo}</div>`;
}

// Tiempo de juego (widget, galería y tarjeta de aviso). `j` = resumen de juego.js: ms jugados y límites en minutos (null = sin decidir, 0 = sin límite)
const durJuego = ms => { const m = Math.floor(ms / 6e4), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; };
const cortoJuego = min => min === null ? '–' : !min ? '∞' : Math.floor(min / 60) + ':' + String(Math.floor(min % 60)).padStart(2, '0'); // para las columnas de los 7 días
const pasoJuego = (min, s, p = 30) => Math.max(0, Math.min(1440, s > 0 ? (Math.floor(min / p) + 1) * p : (Math.ceil(min / p) - 1) * p)); // de media en media hora (en el móvil, p = 15)
const DIAS_JG = [['L', 'Lunes'], ['M', 'Martes'], ['X', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']];
const botonJuego = (s, n, dia = '', app = '') => `<button class="jg-b" data-dia="${dia}" data-s="${s}"${app ? ` data-app="${esc(app)}"` : ''} aria-label="${n}: ${s > 0 ? 'subir' : 'bajar'} el límite" title="${s > 0 ? 'Subir' : 'Bajar'} el límite">${s > 0 ? '+' : '−'}</button>`;
// Una barra «jugado / límite» (PC: Hoy; móvil: juegos y cada app con límite). `nombre` ya escapado, `ms` llevados, `lim` en minutos (0 o null = sin barra), `txt` lo que falta, `pie` los botones
function barraJuego(nombre, ms, lim, txt, pie = '') {
  const max = lim * 6e4, pasado = lim > 0 && ms >= max;
  if (txt === undefined) txt = !lim ? '' : pasado ? (ms - max >= 6e4 ? durJuego(ms - max) + ' de más' : 'Límite alcanzado') : 'Quedan ' + durJuego(Math.ceil((max - ms) / 6e4) * 6e4);
  return `<div class="barra jg-f${pasado ? ' pasado' : ''}"><div class="jg-l"><span>${nombre}</span><b>${durJuego(ms)}${lim ? ' / ' + durJuego(max) : ''}</b></div>${lim ? `<progress max="100" value="${Math.min(100, Math.round(ms / max * 100))}"${pasado ? ' class="alto"' : ''} aria-label="${nombre}"></progress>` : ''}${txt || pie ? `<div class="jg-l"><small>${txt}</small>${pie}</div>` : ''}</div>`;
}
// Un bloque «título y estado · cifra grande · barra Hoy · semana»: el de JUEGO y el de INSTAGRAM. `ms` y `dias[].ms` son null si no se midió (nunca 0); `app` = id de la app, para distinguir sus botones
function bloqueJuego(o, { titulo, estado = '', ms, lim, dias, app = '', nombre = '', sinDatos = '' }) {
  const pasado = lim > 0 && ms >= lim * 6e4;
  const hoy = ms === null ? '' : barraJuego('Hoy', ms, lim, lim === null ? 'Límite sin poner' : !lim ? 'Sin límite' : undefined, o.ajustar === false ? '' : `<span class="jg-pm">${botonJuego(-1, nombre || 'Hoy', '', app)}${botonJuego(1, nombre || 'Hoy', '', app)}</span>`);
  const col = (d, i) => { const m = d.lim * 6e4, mal = d.lim > 0 && d.ms >= m, v = Math.round(d.ms / 6e4); return `<div class="jg-d${d.hoy ? ' hoy' : ''}${mal ? ' pasado' : ''}" title="${DIAS_JG[i][1]}: ${d.ms === null ? 'sin datos' : durJuego(d.ms)}${d.lim ? ' de ' + durJuego(m) : ''}"><small>${DIAS_JG[i][0]}</small><b>${v ? cortoJuego(v) : '·'}</b><progress max="100" value="${d.lim ? Math.min(100, Math.round(d.ms / m * 100)) : 0}"${mal ? ' class="alto"' : ''} aria-label="${DIAS_JG[i][1]}"></progress><small>${cortoJuego(d.lim)}</small></div>`; };
  const sem = o.semana === false ? '' : `<div class="barra jg-f jg-sem"><div class="jg-l"><span>Semana</span>${o.ajustar === false ? '' : `<button class="jg-plan"${app ? ` data-app="${esc(app)}" aria-label="${nombre}: horas por día"` : ''} title="Elegir las horas de cada día">Horas por día</button>`}</div><div class="jg-7">${dias.map(col).join('')}</div></div>`;
  return `<div class="wt-cab"><span class="wt-l">${titulo}</span>${estado}</div>` + (ms === null ? `<div class="jg-js">${sinDatos}</div>` : `<div class="jg-big puntos${pasado ? ' pasado' : ''}">${durJuego(ms)}</div>`) + `<div class="barras">${hoy}${sem}</div>`;
}
// Bloque INSTAGRAM (medido en el móvil) y, debajo, lo demás del móvil que hoy tiene límite. `m` = resumen de uso_movil.js (minutos); sin ninguna medición no se pinta. Los nombres vienen de fuera: siempre esc()
function htmlMovil(m, ahora, o) {
  if (!m || !m.t) return '';
  const d = new Date(m.t), hace = Math.max(0, Math.floor((ahora - m.t) / 6e4)), dos = n => String(n).padStart(2, '0'), ms = min => min === null ? null : min * 6e4, i = m.instagram;
  const resto = !m.hayHoy ? '' : [{ d: 'Juegos del móvil', ...m.juegos }, ...m.apps.filter(x => x.id !== i.id)].filter(x => x.lim).map(x => barraJuego(esc(x.d), ms(x.min), x.lim)).join('');
  return `<div class="jg-mv">` + bloqueJuego(o, { titulo: 'INSTAGRAM', estado: `<small class="jg-hace${m.viejo ? ' viejo' : ''}">hace ${hace < 60 ? hace + ' min' : Math.floor(hace / 60) + ' h'}</small>`, ms: ms(i.min), lim: i.limHoy, dias: i.dias.map(x => ({ ...x, ms: ms(x.min) })), app: i.id, nombre: 'Instagram', sinDatos: `Sin datos de hoy · último: ${DIAS_JG[(d.getDay() + 6) % 7][1].slice(0, 3).toLowerCase()} ${d.getDate()}/${d.getMonth() + 1} ${dos(d.getHours())}:${dos(d.getMinutes())}` }) +
    (resto ? `<div class="barras">${resto}</div>` : '') + '</div>';
}
function htmlJuego(j, o = {}, ahora = Date.now()) {
  if (!j) return ESQ;
  const estado = j.pausado ? 'Seguimiento en pausa' : j.jugando ? '● ' + esc(j.jugando) : '';
  return bloqueJuego(o, { titulo: 'JUEGO', estado: estado ? `<span class="jg-ya">${estado}</span>` : '', ms: j.hoy, lim: j.limHoy, dias: j.dias }) +
    (o.juegos === false || !j.juegos.length ? '' : `<div class="jg-js">${j.juegos.slice(0, 5).map(x => `<div class="jg-l"><span>${esc(x.d)}</span><b>${durJuego(x.ms)}</b></div>`).join('')}</div>`) + (o.movil === false ? '' : htmlMovil(j.movil, ahora, o));
}

// Modo lectura (widget y galería). `l` = { desde: ms | null }; `o.msg` = aviso de una app que no se pudo abrir
const APPS_LC = [['whatsapp', 'WhatsApp'], ['zapfast', 'ZapFast'], ['ytmusic', 'YouTube Music']];
function htmlLectura(l, o = {}, ahora = Date.now()) {
  const si = !!(l && l.desde);
  return `<div class="wt-cab"><span class="wt-l">LECTURA</span></div><button class="lc-b" aria-pressed="${si}"><b>${si ? 'Leyendo · ' + durJuego(ahora - l.desde) : 'Empezar a leer'}</b><small>${si ? 'Pulsa para terminar' : 'Minimiza todo menos las 3 apps'}</small></button>` +
    (o.apps === false ? '' : `<div class="lc-as">${APPS_LC.map(([k, n]) => `<button class="lc-a" data-app="${k}">${n}</button>`).join('')}</div>`) + (o.msg ? `<div class="lc-m" role="status">${esc(o.msg)}</div>` : '');
}

// Plan de estudio (widget y galería). `r` = resumen de plan_estudio.js; los textos salen de plan.json: siempre esc(). `o.pasos` y `o.sig` = ver los pasos y las siguientes sesiones
const diaPlan = (d, hoy) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'), n = Math.round((x - new Date(hoy + 'T12:00:00')) / 864e5); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][x.getDay()] + ' ' + x.getDate() + '/' + (x.getMonth() + 1); };
function htmlPlan(r, o = {}) {
  if (!r) return ESQ;
  if (r.estado === 'sin') return '<div class="wt-cab"><span class="wt-l">PLAN</span></div><div class="vacio">Aún no hay plan: falta plan.json en la carpeta de datos</div>';
  const s = r.sesion, b = (k, t, c = '', id = '') => `<button class="pl-b${c}" data-pl="${k}" data-id="${id}">${t}</button>`;
  const cab = `<div class="wt-cab"><span class="wt-l">${esc(r.titulo.toUpperCase())}</span><span class="pl-n">${r.hechas} de ${r.total}</span></div><div class="barra pl-pr"><progress max="${r.total}" value="${r.hechas}" aria-label="Sesiones hechas"></progress></div>`;
  if (r.estado === 'fin') return cab + `<div class="pl-e">Plan terminado</div>${r.deshacer ? `<div class="pl-bs">${b('deshacer', 'Deshacer', '', r.deshacer)}</div>` : ''}`;
  const cuando = diaPlan(s.dia, r.hoy), est = r.estado === 'hoy' ? 'Hoy' : (r.estado === 'hecho' ? 'Lo de hoy ya está' : r.salto ? 'Hoy no puedes' : r.pausa ? esc(r.pausa) : 'Hoy no toca') + (cuando ? ' · siguiente, ' + cuando : '');
  const bot = r.estado === 'hecho' ? b('deshacer', 'Deshacer', '', r.deshacer) : b('hecho', 'Hecho', ' si', s.id) + (r.estado === 'hoy' ? b('salto', 'Hoy no puedo') : r.salto ? b('salto', 'Sí puedo') : '');
  return cab + `<div class="pl-e">${est}</div><div class="pl-t">${esc(s.titulo)}</div><div class="pl-m">${[esc(s.bloque), s.min ? s.min + ' min' : ''].filter(Boolean).join(' · ')}</div>` +
    (o.pasos === false ? '' : (s.pasos.length ? `<ol class="pl-p">${s.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : '') + (s.hecho ? `<div class="pl-h"><b>Hecho cuando</b> ${esc(s.hecho)}</div>` : '')) +
    `<div class="pl-bs">${bot}${s.url ? b('abrir', 'Abrir', '', s.id) : ''}</div>` +
    (o.sig === false || !r.siguientes.length ? '' : `<div class="pl-s">${r.siguientes.slice(0, 3).map(x => `<div class="jg-l"><span>${esc(x.titulo)}</span><small>${diaPlan(x.dia, r.hoy)}</small></div>`).join('')}</div>`);
}

// Motor de alarmas para el panel (pestaña Inicio): `lista` = alarmas del motor, `ahora` en ms. El widget Alarmas ya no usa esto: pinta eventos de Outlook con etiqueta alarma/atención (vistas_agenda.js).
const normBusq = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function visiblesAlarmas(lista, o = {}, ahora = Date.now()) { // las que se enseñan, en orden (lo que suena primero) y cuántas quedan fuera. o.q = búsqueda por nombre (hasta 20 resultados)
  const q = normBusq(o.q), n = q ? 20 : [3, 5, 8].includes(o.n) ? o.n : 5;
  const ord = Tiempo.ordenar((lista || []).filter(a => (o.externas !== false || !a.origen) && Tiempo.fase(a, ahora).fase !== 'fin' && (!q || normBusq(a.nombre).includes(q))), ahora);
  return { vis: ord.slice(0, n), resto: Math.max(0, ord.length - n) };
}
const textoAl = (a, f, formato) => f.fase === 'perdida' ? 'PERDIDA' : f.fase === 'sonando' && f.ms === undefined ? '00:00' : Tiempo.formatear(f.ms, a.tipo === 'crono', formato);
