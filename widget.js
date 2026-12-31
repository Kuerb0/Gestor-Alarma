// Widget del escritorio: la misma gráfica que una pestaña del panel (tipo = tiempo | sistema), en su propia ventana.
const $ = id => document.getElementById(id);
const tipo = ['sistema', 'agenda', 'notas', 'tareas', 'habitos', 'alarmas', 'mini', 'juego', 'lectura', 'plan'].includes(new URLSearchParams(location.search).get('tipo')) ? new URLSearchParams(location.search).get('tipo') : 'tiempo';
let etiq = null, ultH = '', tic = 0, notas = null, tareas = null, habitos = null, juego = null, lectura = null, lcMsg = '', plan = null, hbMsg = '', hbT = 0, hbSem = 0, firmaAl = '', correo = null, meteo = null, meteoT = 0, diaSel = 0, sis = null, bateria = null, ciudadSel = '', miniAbre = false;
try { ciudadSel = localStorage.getItem('wciudad') || ''; } catch {}
document.getElementById('w').classList.toggle('mini', tipo === 'mini'); document.getElementById('w').classList.add('t-' + tipo);
document.getElementById('w').classList.toggle('sis', tipo === 'sistema' || tipo === 'notas' || tipo === 'tareas' || tipo === 'habitos' || tipo === 'juego' || tipo === 'lectura' || tipo === 'plan' || tipo === 'alarmas');
// Agenda por horas en horizontal: la primera vez (y al cambiar de día) deja a la vista la línea de «ahora» (o el primer evento); después respeta el desplazamiento del usuario
let scClave = '';
function centraAhora() {
  const sc = $('w-c').querySelector('.wh-sc'); if (!sc) { scClave = ''; return; }
  const k = diaSel + '|' + (cfg.h0 || '') + '|' + (cfg.h1 || ''); if (k === scClave) return; scClave = k;
  const m = sc.querySelector('.wh-ya') || sc.querySelector('.wh-b:not(.pas)') || sc.querySelector('.wh-b'); if (!m) return;
  sc.scrollLeft = Math.max(0, m.offsetLeft - sc.clientWidth / 3);
}
window.__primerPintado = true; // hasta que el widget pinta datos reales por primera vez, graficos.js no anima la entrada
function pinta() { // pinta y, la primera vez que hay contenido real (no el esqueleto), avisa a main para que muestre la ventana ya hecha
  pintaVista();
  if (!window.__primerPintado) return;
  const c = $('w-c'); if (!c.firstChild || c.querySelector('.esq')) return;
  window.__primerPintado = false; api.widgetListo();
}
function pintaVista() {
  if (tipo === 'tiempo') { const o = htmlCiudades(meteo, ciudadSel, diaSel, meteoT, false, cfg); diaSel = o.dia; ciudadSel = o.sel; morph($('w-c'), o.html); }
  else if (tipo === 'agenda') { diaSel = clamp(diaSel, 0, Math.max(0, maxDiaAg(correo) - (cfg.modo === 'semanah' ? 6 : cfg.modo === 'dias' ? VistasAg.nDias(cfg.ndias) - 1 : 0))); const h = VistasAg.htmlAgendaModo(correo, { ...cfg, dia: diaSel, vivo: true }, etiq, new Date()); if (h !== ultH) { ultH = h; morph($('w-c'), h); colorea($('w-c')); } centraAhora(); } // sin repintar si no cambia nada (el reloj y la cuenta atrás se comprueban a menudo)
  else if (tipo === 'mini') { // cuadrado de una cifra; con el campo del «+» en uso no se repinta (conserva texto y foco)
    if ($('mini-texto')) return;
    const h = VistasAg.htmlMini(cfg.que, { correo, meteo, ciudad: cfg.ciudad || ciudadSel, tareas, etiquetas: etiq, leido: correo && correo.leido, abre: miniAbre }, new Date());
    if (h !== ultH) { ultH = h; morph($('w-c'), h); if (miniAbre) { const t = $('mini-texto'); t && t.focus(); } }
  }
  else if (tipo === 'notas') pintaNotasW();
  else if (tipo === 'tareas') pintaTareasW();
  else if (tipo === 'habitos') morph($('w-c'), htmlHabitos(habitos, hoyLocal(), { ...cfg, msg: hbMsg, desde: Habitos.sumaDias(hoyLocal(), 7 * hbSem - HB_ATRAS) })); // «hoy» se recalcula en cada pintado (cada 60 s y al recuperar el foco)
  else if (tipo === 'juego') morph($('w-c'), htmlJuego(juego, cfg));
  else if (tipo === 'lectura') morph($('w-c'), htmlLectura(lectura, { ...cfg, msg: lcMsg }));
  else if (tipo === 'plan') morph($('w-c'), htmlPlan(plan, cfg));
  else if (tipo === 'alarmas') pintaAlarmasW();
  else morph($('w-c'), sis || bateria ? htmlSistema(sis, bateria, cfg) : ESQ);
}
const hoyLocal = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let notaEd = null; // id de la nota que se edita en el widget
function cierraNotaEd(guardar) { const t = $('wn-edit'); if (!t || !notaEd) return; const id = notaEd; notaEd = null; if (guardar && t.value !== t.defaultValue) api.notasEditar(id, t.value); t.id = ''; pintaNotasW(); }
$('w-c').addEventListener('click', e => { const f = e.target.closest('[data-nota]'); if (!f || e.target.closest('#wn-edit')) return; if (cfg.vista === 'burbujas') return; if (notaEd) cierraNotaEd(true); notaEd = f.dataset.nota; pintaNotasW(); const t = $('wn-edit'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } });
// Burbujas: el clic abre la nota en el panel. Se hace con pointerdown/pointerup (no `click`): el arrastre del widget captura el puntero y el clic llega al contenedor, no a la burbuja.
let notaDown = null;
$('w-c').addEventListener('pointerdown', e => { const f = e.button === 0 && e.target.closest('[data-nota]'); notaDown = f ? { id: f.dataset.nota, x: e.screenX, y: e.screenY } : null; });
$('w').addEventListener('pointerup', e => { const d = notaDown; notaDown = null; if (d && cfg.vista === 'burbujas' && Math.abs(e.screenX - d.x) + Math.abs(e.screenY - d.y) < 4) api.notasAbrir(d.id); });
$('w-c').addEventListener('focusout', e => { if (e.target.id === 'wn-edit') setTimeout(() => cierraNotaEd(true), 0); });
function pintaNotasW() { // si se está escribiendo una nota, solo se repinta la lista (el cuadro conserva texto y foco)
  const t = $('wn-texto'), l = $('w-c').querySelector('.wn-lista');
  if (t && l && cfg.nueva !== false && (t.value || document.activeElement === t)) { const tmp = document.createElement('div'); tmp.innerHTML = htmlNotas(notas, cfg); l.replaceWith(tmp.querySelector('.wn-lista')); return; }
  if (document.activeElement && document.activeElement.id === 'wn-edit') return; // no se pisa lo que se está escribiendo
  morph($('w-c'), htmlNotas(notas, { ...cfg, edita: notaEd }));
}
function pintaTareasW() { // como en Notas: con el campo en uso o una edición en línea, el campo no se toca (la lista tampoco mientras se edita)
  const t = $('wt-texto'), l = $('w-c').querySelector('.wt-lista'), ed = $('wt-edit');
  if (l && ((t && cfg.nueva !== false && (t.value || document.activeElement === t)) || ed)) {
    const tmp = document.createElement('div'); tmp.innerHTML = htmlTareas(tareas, cfg);
    $('w-c').querySelector('.wt-cab').replaceWith(tmp.querySelector('.wt-cab'));
    if (!ed) l.replaceWith(tmp.querySelector('.wt-lista')); return;
  }
  morph($('w-c'), htmlTareas(tareas, cfg));
}
// Alarmas = eventos de Outlook con etiqueta alarma/atención (como el móvil): tarjetas «Cuentas atrás»; el reloj repinta solo si cambian los eventos visibles y, si no, actualiza cifra y color en su sitio
const optsAl = () => ({ n: cfg.n, solo: cfg.solo, todos: $('w').classList.contains('fijo') }); // con alto a mano se pintan hasta 30 y se desplaza (rueda); en automático, solo n
function pintaAlarmasW() {
  const ahora = new Date(); firmaAl = VistasAg.firmaAlarmasEv(correo, optsAl(), ahora);
  morph($('w-c'), VistasAg.htmlAlarmasEv(correo, optsAl(), ahora)); colorea($('w-c'));
}
function ticAl() { const ahora = new Date(); if (VistasAg.firmaAlarmasEv(correo, optsAl(), ahora) !== firmaAl) pintaAlarmasW(); else VistasAg.ticAlarmasEv($('w-c'), correo, optsAl(), ahora); }
// ---- configuración: tamaño (pequeño/mediano/grande) y qué información se ve; se guarda en los ajustes y la ventana cambia de ancho sola
const SEC = tipo === 'notas' ? [['fecha', 'Fecha'], ['nueva', 'Añadir']] : tipo === 'tareas' ? [['hechas', 'Hechas'], ['nueva', 'Añadir']] : tipo === 'habitos' ? [['racha', 'Racha']] : tipo === 'juego' ? [['semana', 'Semana'], ['juegos', 'Juegos de hoy'], ['ajustar', 'Botones de límite'], ['movil', 'Instagram']] : tipo === 'lectura' ? [['apps', 'Botones de apps']] : tipo === 'plan' ? [['pasos', 'Pasos'], ['sig', 'Siguientes']] : tipo === 'agenda' ? [['todo', 'Todo el día'], ['lugar', 'Lugar']] : tipo === 'tiempo'
  ? [['ciu', 'Ciudades'], ['graf', 'Gráfico'], ['ico', 'Iconos'], ['lluvia', 'Lluvia'], ['tmp', 'Temp. cada 3 h'], ['res', 'Resumen'], ['det', 'Detalles'], ['dias', 'Próx. días']]
  : [['cpu', 'CPU'], ['ram', 'RAM'], ['disco', 'Disco'], ['disp', 'Dispositivos'], ['bat', 'Batería']];
const NIVELES = tipo === 'notas' ? { Mínimo: { fecha: 0, nueva: 0 }, Normal: { fecha: 1, nueva: 0 }, Completo: { fecha: 1, nueva: 1 } } : tipo === 'tareas' ? { Mínimo: { hechas: 0, nueva: 0 }, Normal: { hechas: 1, nueva: 0 }, Completo: { hechas: 1, nueva: 1 } } : tipo === 'habitos' ? { Mínimo: { racha: 0 }, Normal: { racha: 1 } } : tipo === 'juego' ? { Mínimo: { semana: 0, juegos: 0, ajustar: 0, movil: 0 }, Normal: { semana: 1, juegos: 0, ajustar: 1, movil: 1 }, Completo: { semana: 1, juegos: 1, ajustar: 1, movil: 1 } } : tipo === 'lectura' ? { Mínimo: { apps: 0 }, Normal: { apps: 1 } } : tipo === 'plan' ? { Mínimo: { pasos: 0, sig: 0 }, Normal: { pasos: 1, sig: 0 }, Completo: { pasos: 1, sig: 1 } } : tipo === 'agenda' ? { Mínimo: { todo: 0, lugar: 0 }, Normal: { todo: 1, lugar: 0 }, Completo: { todo: 1, lugar: 1 } } : tipo === 'tiempo' // atajos: de «solo lo básico» a «todo»
  ? { Mínimo: { ciu: 0, graf: 1, ico: 0, lluvia: 0, tmp: 0, res: 0, det: 0, dias: 0 }, Normal: { ciu: 1, graf: 1, ico: 1, lluvia: 1, tmp: 1, res: 1, det: 0, dias: 1 }, Completo: { ciu: 1, graf: 1, ico: 1, lluvia: 1, tmp: 1, res: 1, det: 1, dias: 1 } }
  : { Mínimo: { cpu: 1, ram: 1, disco: 0, disp: 0, bat: 0 }, Normal: { cpu: 1, ram: 1, disco: 1, disp: 0, bat: 1 }, Completo: { cpu: 1, ram: 1, disco: 1, disp: 1, bat: 1 } };
let cfg = { tam: 'm', que: 'hoy', n: 5, ndias: tipo === 'agenda' ? 3 : 5, modo: 'eventos', h0: tipo === 'agenda' ? 8 : 0, h1: tipo === 'agenda' ? 20 : 24 }; try { cfg = { ...cfg, ...JSON.parse(new URLSearchParams(location.search).get('cfg')) }; } catch {}
// ---- controles visuales: letra (zoom fijo), opacidad (solo el fondo, variable --wop) y acento propio (null = el del panel)
const ACENTOS = [['rojo', '#e5322d', 'Rojo'], ['naranja', '#f08a24', 'Naranja'], ['amarillo', '#f2c230', 'Amarillo'], ['verde', '#2fb36b', 'Verde'], ['azul', '#3b82f6', 'Azul'], ['violeta', '#8b5cf6', 'Violeta'], ['rosa', '#ec4899', 'Rosa'], ['blanco', '#f2f2f2', 'Blanco']]; // = ACENTOS de ajustes_widget.js (una prueba lo vigila)
const CON_LETRA = ['sistema', 'agenda', 'notas', 'tareas', 'habitos', 'juego', 'lectura', 'plan', 'alarmas'].includes(tipo), LETRA_MIN = 70, LETRA_MAX = 200, LETRA_PASO = 5;
let acentoPanel = '';
const letraFija = () => CON_LETRA && Number.isInteger(cfg.letra) && cfg.letra >= LETRA_MIN && cfg.letra <= LETRA_MAX;
const opacCfg = () => Number.isFinite(cfg.opac) ? Math.max(30, Math.min(100, cfg.opac)) : 85;
function aplicaVisual() {
  const r = document.documentElement.style, propio = ACENTOS.some(x => x[1] === cfg.acento) && !(cfg.acento === '#f2f2f2' && $('w').dataset.tema === 'oscuro'), a = propio ? cfg.acento : acentoPanel; // el blanco no se ve sobre fondo claro
  if (a) r.setProperty('--acento', a); else r.removeProperty('--acento');
  $('w').style.setProperty('--wop', String(opacCfg() / 100)); $('w').classList.toggle('letra-f', letraFija());
}
if (cfg.ciudad) ciudadSel = cfg.ciudad; // cada widget del Tiempo guarda su ciudad (dos widgets pueden enseñar ciudades distintas)
// ---- tema de contraste: automático (main.js mide el fondo del escritorio y manda el tema efectivo) o elegido a mano. data-tema en #w; los colores de cada tema están en panel.css
const TEMAS = [['auto', 'Automático'], ['claro', 'Claro (fondo oscuro)'], ['oscuro', 'Oscuro (fondo claro)'], ['claroscuro', 'Claroscuro (fondo mixto)'], ['velado', 'Velado'], ['contraste', 'Alto contraste']];
const TEMAS_EF = ['claro', 'oscuro', 'claroscuro', 'velado', 'contraste'], qs = new URLSearchParams(location.search);
let tema = TEMAS.some(([k]) => k === qs.get('tema')) ? qs.get('tema') : 'auto', temaEf = TEMAS_EF.includes(qs.get('ef')) ? qs.get('ef') : 'claroscuro';
const nombreTema = k => (TEMAS.find(([c]) => c === k) || TEMAS[0])[1].replace(/ \(.*\)$/, '');
function aplicaTema() {
  const ef = tema === 'auto' ? temaEf : tema; $('w').dataset.tema = ef;
  $('w-g').title = 'Tamaño, contenido y tema · Tema: ' + (tema === 'auto' ? 'Automático (' + nombreTema(ef).toLowerCase() + ')' : nombreTema(tema));
}
aplicaTema(); aplicaVisual();
api.on('widget:tema', t => { if (!t) return; if (TEMAS.some(([k]) => k === t.tema)) tema = t.tema; if (TEMAS_EF.includes(t.efectivo)) temaEf = t.efectivo; aplicaTema(); aplicaVisual(); if (!$('w-cfg').hidden && document.activeElement?.id !== 'w-opac') pintaCfg(); });
const guardaCfg = () => { api.widgetCfg(cfg); aplicaVisual(); pinta(); pintaCfg(); if (typeof escala === 'function') { escala(); setTimeout(escala, 300); } }; // tras cambiar de tamaño, la ventana tarda en ajustarse
function pintaCfg() {
  const tam = [['p', 'Pequeño'], ['m', 'Mediano'], ['g', 'Grande']].map(([k, n]) => `<button class="cfg-b" data-tam="${k}" aria-pressed="${cfg.tam === k}">${n}</button>`).join('');
  const niv = Object.keys(NIVELES).map(n => `<button class="cfg-b" data-niv="${n}">${n}</button>`).join('');
  const sw = SEC.map(([k, n]) => `<label class="cfg-c"><input type="checkbox" data-k="${k}"${cfg[k] !== false ? ' checked' : ''}> ${n}</label>`).join('');
  const na = tipo === 'alarmas' ? `<div class="cfg-f"><span>Eventos</span>${VistasAg.NUM_EVENTOS.map(n => `<button class="cfg-b" data-na="${n}" aria-pressed="${cfg.n === n}">${n}</button>`).join('')}</div><div class="cfg-f"><span>Etiqueta</span><button class="cfg-b" data-solo="" aria-pressed="${cfg.solo !== 'atencion'}">Alarma + Atención</button><button class="cfg-b" data-solo="atencion" aria-pressed="${cfg.solo === 'atencion'}">Solo Atención</button></div>` : '';
  const nv = tipo === 'notas' ? `<div class="cfg-f"><span>Vista</span>${[['lista', 'Lista'], ['arbol', 'Árbol'], ['burbujas', 'Burbujas'], ['ultima', 'Última']].map(([k, n]) => `<button class="cfg-b" data-vista="${k}" aria-pressed="${(cfg.vista || 'lista') === k}">${n}</button>`).join('')}</div>` : '';
  const nd = tipo === 'tiempo' ? `<div class="cfg-f"><span>Próx. días</span>${[3, 5, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : '';
  const hop = (de, a, v) => Array.from({ length: a - de + 1 }, (_, k) => de + k).map(h => `<option value="${h}"${h === v ? ' selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join(''); // rango de horas editable (mín. 2 h entre Desde y Hasta)
  const selHoras = `<div class="cfg-f"><span>Horas</span><select class="cfg-s" data-hh="h0" aria-label="Hora inicial">${hop(0, 22, cfg.h0)}</select><span>a</span><select class="cfg-s" data-hh="h1" aria-label="Hora final">${hop(Math.min(cfg.h0 + 2, 24), 24, cfg.h1)}</select></div>`;
  const clasico = tipo !== 'mini' && tipo !== 'alarmas' && (tipo !== 'agenda' || cfg.modo === 'eventos' || cfg.modo === 'horas'); // en los modos nuevos no aplican Detalle ni Todo el día / Lugar
  const nn = ['cuentas', 'proximos'].includes(cfg.modo) ? `<div class="cfg-f"><span>Cuántos</span>${[3, 5].map(n => `<button class="cfg-b" data-na="${n}" aria-pressed="${cfg.n === n}">${n}</button>`).join('')}</div>` : '';
  const ag = tipo !== 'agenda' ? '' : `<div class="cfg-f"><span>Ver</span><select class="cfg-s" id="w-modo" aria-label="Qué enseña la agenda">${VistasAg.MODOS.map(([k, n]) => `<option value="${k}"${k === cfg.modo ? ' selected' : ''}>${n}</option>`).join('')}</select></div>${cfg.modo === 'horas' ? `<div class="cfg-f"><span>Horario</span><button class="cfg-b" data-hz="0" aria-pressed="${!cfg.horiz}">Vertical</button><button class="cfg-b" data-hz="1" aria-pressed="${!!cfg.horiz}">Horizontal</button></div>` : ''}${['horas', 'semanah', 'dias'].includes(cfg.modo) ? selHoras + (cfg.modo === 'dias' ? `<div class="cfg-f"><span>Días</span>${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : '') : cfg.modo === 'eventos' ? `<div class="cfg-f"><span>Días</span>${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : nn}`;
  const mi = tipo !== 'mini' ? '' : `<div class="cfg-f"><span>Mini</span><select class="cfg-s" id="w-que" aria-label="Qué enseña el mini">${VistasAg.MINIS.map(([k, n]) => `<option value="${k}"${k === cfg.que ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  const selTema = `<div class="cfg-f"><span>Tema</span><select class="cfg-s" id="w-tema" aria-label="Tema de contraste" title="${tema === 'auto' ? 'Automático: mide el fondo del escritorio (ahora: ' + nombreTema(temaEf).toLowerCase() + ')' : nombreTema(tema)}">${TEMAS.map(([k, n]) => `<option value="${k}"${k === tema ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  const lt = letraFija() ? cfg.letra + ' %' : 'Auto';
  const letra = !CON_LETRA ? '' : `<div class="cfg-f"><span>Letra</span><button class="cfg-b" data-letra="auto" aria-pressed="${!letraFija()}">Auto</button><button class="cfg-b" data-letra="-" aria-label="Letra más pequeña">−</button><output class="cfg-v">${lt}</output><button class="cfg-b" data-letra="+" aria-label="Letra más grande">+</button></div>`;
  const sinFondo = ['consumo', 'flotante'].includes(estilo) || ['velado', 'contraste'].includes($('w').dataset.tema); // ahí el fondo no usa --wop: el control no haría nada
  const opac = sinFondo ? '' : `<div class="cfg-f"><span>Opacidad</span><input type="range" class="cfg-r" id="w-opac" min="30" max="100" step="5" value="${opacCfg()}" aria-label="Opacidad del fondo"><output class="cfg-v" id="w-opac-v">${opacCfg()} %</output></div>`;
  const acento = `<div class="cfg-f cfg-fa"><span>Acento</span>${ACENTOS.map(([k, c, n]) => `<button class="cfg-ac ac-${k}" data-ac="${c}" aria-pressed="${cfg.acento === c}" aria-label="${n}" title="${n}"></button>`).join('')}<button class="cfg-b" data-ac="" aria-pressed="${!ACENTOS.some(x => x[1] === cfg.acento)}">General</button></div>`;
  $('w-cfg').innerHTML = `${mi}${nv}${ag}${tipo === 'tiempo' && cfg.graf !== false ? selHoras : ''}<div class="cfg-f"><span>Tamaño</span>${tam}</div>${clasico ? `<div class="cfg-f"><span>Detalle</span>${niv}</div>` : ''}${selTema}${letra}${opac}${acento}${clasico ? `<div class="cfg-g">${sw}</div>` : ''}${nd}${na}`;
}
$('w-g').onclick = () => { const h = $('w-cfg').hidden; $('w-cfg').hidden = !h; $('w-g').setAttribute('aria-expanded', h); if (h) pintaCfg(); };
document.addEventListener('contextmenu', e => { // clic derecho: abre el panel de ajustes (con el rango de horas) y lo deja a la vista
  e.preventDefault(); if ($('w-cfg').hidden) { $('w-cfg').hidden = false; $('w-g').setAttribute('aria-expanded', true); pintaCfg(); }
  const s = $('w-cfg').querySelector('[data-hh]'); if (s) s.focus();
});
$('w-cfg').addEventListener('click', e => {
  const b = e.target.closest('.cfg-b, .cfg-ac'); if (!b) return;
  if (b.dataset.tam) { cfg.tam = b.dataset.tam; $('w').classList.remove('fijo'); } // elegir un tamaño vuelve al automático
  else if (b.dataset.letra) {
    const z = Math.round(parseFloat($('w-c').style.zoom || 1) * 100 / LETRA_PASO) * LETRA_PASO, ya = letraFija() ? cfg.letra : Math.max(LETRA_MIN, Math.min(LETRA_MAX, z));
    cfg.letra = b.dataset.letra === 'auto' ? null : Math.max(LETRA_MIN, Math.min(LETRA_MAX, ya + (b.dataset.letra === '+' ? LETRA_PASO : -LETRA_PASO)));
  }
  else if (b.dataset.ac !== undefined) cfg.acento = b.dataset.ac || null;
  else if (b.dataset.hz) cfg.horiz = b.dataset.hz === '1';
  else if (b.dataset.nd) cfg.ndias = +b.dataset.nd;
  else if (b.dataset.vista) cfg.vista = b.dataset.vista;
  else if (b.dataset.na) cfg.n = +b.dataset.na;
  else if (b.dataset.solo !== undefined) cfg.solo = b.dataset.solo;
  else if (b.dataset.niv) Object.entries(NIVELES[b.dataset.niv]).forEach(([k, v]) => cfg[k] = !!v);
  guardaCfg();
});
$('w-cfg').addEventListener('input', e => { // opacidad en vivo mientras se arrastra (solo el fondo); se guarda al soltar (change)
  if (e.target.id !== 'w-opac') return; $('w').style.setProperty('--wop', String(+e.target.value / 100)); $('w-opac-v').textContent = e.target.value + ' %';
});
$('w-cfg').addEventListener('change', e => {
  if (e.target.id === 'w-opac') { cfg.opac = +e.target.value; api.widgetCfg(cfg); return; } // sin repintar el engranaje: el deslizador conserva el foco // desplegables «Desde» / «Hasta»: siempre quedan al menos 2 h entre uno y otro
  if (e.target.id === 'w-que') { cfg.que = e.target.value; miniAbre = false; ultH = ''; guardaCfg(); return; }
  if (e.target.id === 'w-modo') { cfg.modo = e.target.value; guardaCfg(); return; }
  if (e.target.id === 'w-tema') { tema = TEMAS.some(([k]) => k === e.target.value) ? e.target.value : 'auto'; aplicaTema(); api.widgetTema(tema); pintaCfg(); return; } // el tema no es parte de cfg: va por su propio canal
  const hh = e.target.dataset.hh;
  if (hh) { const v = +e.target.value; if (hh === 'h0') { cfg.h0 = v; cfg.h1 = Math.max(cfg.h1, v + 2); } else { cfg.h1 = v; cfg.h0 = Math.min(cfg.h0, v - 2); } guardaCfg(); return; }
  const k = e.target.dataset.k; if (!k) return; cfg[k] = e.target.checked; guardaCfg(); });
// tamaño a mano: cualquier borde o esquina (franjas en el margen) y la esquina visible de abajo a la derecha. Arrastrar fija ancho y alto;
// desde arriba o la izquierda el borde contrario se queda quieto. Doble clic: vuelve al automático (el alto se ajusta otra vez al contenido)
if (new URLSearchParams(location.search).get('fijo')) $('w').classList.add('fijo');
['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].forEach(d => { const h = document.createElement('div'); h.className = 'w-h'; h.dataset.d = d; h.title = 'Arrastra para cambiar el tamaño · doble clic: tamaño automático'; document.body.append(h); });
document.querySelectorAll('[data-d]').forEach(g => {
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('activo');
    const d = g.dataset.d, x0 = e.screenX, y0 = e.screenY; let movido = false, raf = 0, dx = 0, dy = 0; // se manda cuánto se ha movido el ratón; el proceso principal lo aplica a los límites de la ventana
    const calc = ev => { dx = ev.screenX - x0; dy = ev.screenY - y0; };
    const mueve = ev => { calc(ev); if (!movido) { movido = true; $('w').classList.add('fijo'); } if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.widgetTam(dx, dy, false, d); }); };
    const fin = ev => { g.removeEventListener('pointermove', mueve); g.removeEventListener('pointerup', fin); g.removeEventListener('pointercancel', fin); g.removeEventListener('lostpointercapture', fin); g.classList.remove('activo'); cancelAnimationFrame(raf); if (movido) { calc(ev); api.widgetTam(dx, dy, true, d); } };
    g.addEventListener('pointermove', mueve); g.addEventListener('pointerup', fin); g.addEventListener('pointercancel', fin); g.addEventListener('lostpointercapture', fin); // si Windows quita la captura, el arrastre termina igual
  });
  g.addEventListener('dblclick', () => { $('w').classList.remove('fijo'); api.widgetTam(null); });
});
// Escala con el ancho: el contenido (barras, cifras, agenda, filas…) crece o encoge según lo ancha que esté la ventana respecto a su ancho de serie (main.js, WIDGETS.ancho). El Tiempo y el mini ya se escalan solos (viewBox / cqmin).
const ANCHO_BASE = (() => { const b = { p: 260, m: 320, g: 420 }; return { sistema: b, agenda: b, notas: b, tareas: b, habitos: b, juego: b, lectura: b, plan: b, alarmas: b }; })(); // misma base para todos: a igual ancho, igual zoom y mismo tamaño de letra
function escala() {
  const b = ANCHO_BASE[tipo]; if (!b) return;
  const c = $('w-c'), MIN = .75, MAX = 1.6, // mismo tope para todos: así el texto de unos widgets no se dispara frente al de otros
     paso = x => Math.round(Math.min(MAX, Math.max(MIN, x)) * 50) / 50; // pasos de 0,02: sin repintados por un píxel
  if (letraFija()) { const f = cfg.letra / 100; if (String(c.style.zoom || 1) !== String(f)) c.style.zoom = f; return; } // letra a mano: zoom fijo, no sigue al ancho ni al alto (lo que no cabe se desplaza)
  let z = paso(window.innerWidth / (b[cfg.tam] || b.m));
  if ($('w').classList.contains('fijo')) { // alto a mano: se busca el mayor zoom con el que todo el contenido cabe también en vertical (si ni al mínimo cabe, se desplaza)
    const cabe = x => { c.style.zoom = x; return c.scrollHeight <= c.clientHeight + 1; };
    let lo = MIN, hi = Math.min(MAX, z * 1.4); // el alto solo agranda hasta un 40 % más que el ancho: con pocas filas no se vuelve un cartel
    if (hi < lo) hi = lo; if (!cabe(lo)) hi = lo; else for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
    z = paso(lo); if (!cabe(z) && z > MIN) z = paso(z - .02); // el redondeo puede pasarse un poco
  }
  if (String(c.style.zoom || 1) !== String(z)) c.style.zoom = z;
}
let rafEsc = 0; const pideEscala = () => { cancelAnimationFrame(rafEsc); rafEsc = requestAnimationFrame(escala); };
window.addEventListener('resize', pideEscala); escala(); setInterval(() => { if ($('w').classList.contains('fijo')) escala(); }, 1500); // el contenido cambia solo (reloj, eventos): se reajusta
let alto = 0;
new ResizeObserver(() => { if ($('w').classList.contains('fijo')) return; const h = Math.ceil($('w').getBoundingClientRect().height) + 20; if (h !== alto) { alto = h; api.widgetAlto(h); } }).observe($('w'));
const ESTILOS = ['nothing', 'consumo', 'cristal', 'fino', 'flotante', 'liquido', 'solido'];
let estilo = new URLSearchParams(location.search).get('estilo'); if (!ESTILOS.includes(estilo)) estilo = 'nothing';
try { if (!localStorage.getItem('estilo-nothing-' + tipo)) { localStorage.setItem('estilo-nothing-' + tipo, '1'); if (estilo !== 'nothing') { estilo = 'nothing'; api.widgetEstilo(estilo); } } } catch {} // una vez: todos los widgets pasan al estilo Nothing
const aplicaEstilo = () => { $('w').dataset.estilo = estilo; $('w-e').title = 'Estilo: ' + estilo + ' (clic para cambiar)'; };
aplicaEstilo();
$('w-e').onclick = () => { estilo = ESTILOS[(ESTILOS.indexOf(estilo) + 1) % ESTILOS.length]; aplicaEstilo(); api.widgetEstilo(estilo); };
$('w-c').addEventListener('keydown', e => { // Intro guarda la nota nueva; Mayús+Intro = salto de línea
  if (e.target.id === 'wn-edit') { if (e.key === 'Escape') { e.preventDefault(); e.target.value = e.target.defaultValue; cierraNotaEd(false); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); cierraNotaEd(true); } return; }
  if (e.target.id !== 'wn-texto' || e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault(); const v = e.target.value.trim(); if (!v) return; e.target.value = ''; api.notasAnadir(v);
});
$('w-c').addEventListener('keydown', e => { // Tareas: Intro añade, Esc vacía; en la edición en línea Intro guarda y Esc cancela
  if (e.target.id === 'wt-texto') { if (e.key === 'Escape') e.target.value = ''; else if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); if (v) { e.target.value = ''; api.tareasAnadir(v); } } return; }
  const ed = e.target.closest('.wt-ed'); if (!ed) return;
  if (e.key === 'Escape') { e.preventDefault(); cierraEdicion(ed, false); }
  else if (e.key === 'Enter') { e.preventDefault(); cierraEdicion(ed, true); }
});
// Editar una tarea: clic en su texto abre en la fila un campo de nombre y uno de fecha. Intro o ✓ guarda, Esc o × cancela; clicar fuera guarda.
async function cierraEdicion(ed, guardar) {
  if (ed.dataset.cerrado) return; ed.dataset.cerrado = '1';
  const id = ed.closest('.wt-f').dataset.id, t = (tareas || []).find(x => x.id === id), v = ed.querySelector('#wt-edit').value.trim(), f = ed.querySelector('.wt-edf').value || null;
  ed.querySelector('#wt-edit').id = ''; // sin #wt-edit la lista vuelve a repintarse
  if (guardar && t) {
    if (v && v !== t.texto) await api.tareasEditar(id, v);
    if (f !== (t.fecha || null)) await api.tareasFecha(id, f);
  }
  pinta();
}
function abreEdicion(f) {
  const t = (tareas || []).find(x => x.id === f.dataset.id); if (!t || $('wt-edit')) return;
  const ed = document.createElement('div'); ed.className = 'wt-ed';
  const i = document.createElement('input'); i.id = 'wt-edit'; i.className = 'campo wt-i'; i.maxLength = 200; i.value = t.texto; i.setAttribute('aria-label', 'Nombre de la tarea'); i.autocomplete = 'off';
  const d = document.createElement('input'); d.type = 'date'; d.className = 'campo wt-edf'; d.value = /^\d{4}-\d{2}-\d{2}$/.test(t.fecha || '') ? t.fecha : ''; d.setAttribute('aria-label', 'Fecha de la tarea (vacía: sin fecha)');
  const ok = document.createElement('button'); ok.className = 'wt-ok'; ok.textContent = '✓'; ok.setAttribute('aria-label', 'Guardar cambios');
  const no = document.createElement('button'); no.className = 'wt-no'; no.textContent = '×'; no.setAttribute('aria-label', 'Cancelar');
  ed.append(i, d, ok, no); f.classList.add('editando'); f.querySelector('.wt-t').replaceWith(ed);
  ed.addEventListener('focusout', e => { if (!ed.contains(e.relatedTarget)) setTimeout(() => { if (!ed.contains(document.activeElement)) cierraEdicion(ed, true); }, 150); });
  i.focus(); i.select();
}
$('w-c').addEventListener('keydown', e => { // mini Tareas: Intro añade, Esc cierra el campo
  if (e.target.id !== 'mini-texto') return;
  if (e.key === 'Escape') { miniAbre = false; e.target.id = ''; pinta(); }
  else if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); miniAbre = false; e.target.id = ''; if (v) api.tareasAnadir(v); pinta(); }
});
$('w-c').addEventListener('click', e => {
  if (e.target.closest('.mini-mas')) { miniAbre = true; pinta(); return; }
  if (e.target.closest('.mini-sync')) { api.actualizar(); return; }
  const f = e.target.closest('.wt-f'), id = f && f.dataset.id;
  const ed = e.target.closest('.wt-ed');
  if (ed) { if (e.target.closest('.wt-ok')) cierraEdicion(ed, true); else if (e.target.closest('.wt-no')) cierraEdicion(ed, false); return; }
  if (e.target.closest('.wt-t')) { abreEdicion(f); return; }
  const fb = e.target.closest('.wt-fe');
  if (fb) { // fecha: un selector de día suelto junto al botón; vaciarlo quita la fecha
    const i = document.createElement('input'); i.type = 'date'; i.className = 'wt-fi'; i.value = fb.dataset.fecha; i.setAttribute('aria-label', 'Fecha de la tarea');
    i.onchange = () => { api.tareasFecha(id, i.value || null); i.remove(); }; i.onblur = () => setTimeout(() => i.remove(), 200);
    fb.after(i); i.focus(); try { i.showPicker(); } catch {} return;
  }
  if (e.target.closest('.wt-c')) api.tareasAlternar(id); else if (e.target.closest('.wt-x')) api.tareasBorrar(id); else if (e.target.closest('.wt-lim')) api.tareasLimpiar();
});
// mover: arrastrando cualquier parte del cuadro que no sea un control (a mano, no con -webkit-app-region: así los botones reciben los clics en Windows)
$('w').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button, input, textarea, select, label, a, [data-d], .ciu-n, .wt-t, .wt-ed')) return;
  const w = $('w'), x0 = e.screenX, y0 = e.screenY; let raf = 0, dx = 0, dy = 0, movido = false;
  w.setPointerCapture(e.pointerId);
  const mueve = ev => { dx = ev.screenX - x0; dy = ev.screenY - y0; if (!movido && Math.abs(dx) + Math.abs(dy) < 3) return; movido = true; w.classList.add('moviendo'); if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.widgetMover(dx, dy, false); }); };
  const fin = () => { ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach((t, i) => w.removeEventListener(t, i ? fin : mueve)); cancelAnimationFrame(raf); w.classList.remove('moviendo'); if (movido) api.widgetMover(dx, dy, true); };
  w.addEventListener('pointermove', mueve); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => w.addEventListener(t, fin));
});
$('w-x').onclick = () => api.widgetCerrar();
$('w-d').onclick = () => api.widgetDuplicar();
$('w-c').addEventListener('click', e => {
  const b = e.target.closest('.fr-b'), c = e.target.closest('.ciu-n');
  if (b && !b.disabled) { diaSel += +b.dataset.d; pinta(); }
  else if (c) { ciudadSel = c.dataset.c; try { localStorage.setItem('wciudad', ciudadSel); } catch {} cfg.ciudad = ciudadSel; api.widgetCfg(cfg); pinta(); }
});
api.on('tema', t => { if (t && /^#[0-9a-f]{6}$/i.test(t.acento)) { acentoPanel = t.acento; aplicaVisual(); } }); // con acento propio, el del panel no lo pisa (aplicaVisual)
if (tipo === 'tiempo') { api.on('meteo', r => { meteo = r; meteoT = Date.now(); pinta(); }); setInterval(pinta, 6e4); } // la rayita de ahora avanza sola
else if (tipo === 'notas') api.on('notas', l => { notas = l; pinta(); });
else if (tipo === 'tareas') api.on('tareas', l => { tareas = l; pinta(); });
else if (tipo === 'habitos') { // canal habitos = { habitos, marcas } (como el panel); clic izquierdo = hecho, derecho = saltado, repetir lo quita (lo rechazado lo explica main.js)
  const pon = d => { if (d) { habitos = { habitos: d.habitos || [], marcas: d.marcas || [] }; pinta(); } };
  api.on('habitos', pon); api.habitosLeer().then(pon).catch(() => {});
  const marcar = async (b, e) => {
    if (!b || !b.dataset.d || (b.classList.contains('hb-notoca') && b.dataset.d > hoyLocal())) return; // un día pasado se corrige siempre, aunque no tocara
    const r = await api.habitosMarcar(b.dataset.h, b.dataset.d, e); hbMsg = r && r.ok === false ? r.motivo : ''; clearTimeout(hbT);
    if (hbMsg) hbT = setTimeout(() => { hbMsg = ''; pinta(); }, 4000); pinta();
  };
  $('w-c').addEventListener('click', e => { const f = e.target.closest('.hb-fl'); if (f) { hbSem = f.dataset.sem === '0' ? 0 : hbSem + +f.dataset.sem; pinta(); return; } const b = e.target.closest('.hb-d'); if (b) marcar(b, 'ok'); });
  $('w-c').addEventListener('contextmenu', e => { const b = e.target.closest('.hb-d'); if (!b) return; e.preventDefault(); e.stopPropagation(); marcar(b, 'skip'); }); // sobre un círculo no abre los ajustes del widget
  setInterval(pinta, 6e4); window.addEventListener('focus', pinta); // pasada la medianoche «hoy» cambia
}
else if (tipo === 'juego') { // main.js manda el resumen cada 15 s; − y + cambian solo el límite de hoy (sin límite todavía: el primer toque pone el último que se usó) y «Horas por día» abre la tarjeta del plan. Los de Instagram llevan data-app (de 15 en 15 min)
  api.on('juego', r => { juego = r; pinta(); }); api.juegoLeer().then(r => { juego = r; pinta(); }).catch(() => {});
  $('w-c').addEventListener('click', async e => {
    const p = e.target.closest('.jg-plan'); if (p) { api.juegoElegir(p.dataset.app); return; }
    const b = e.target.closest('.jg-b'); if (!b || !juego) return;
    if (b.dataset.app) { const i = juego.movil.instagram; juego = await api.juegoLimiteMovil(i.id, i.nombre, i.limHoy === null ? 60 : pasoJuego(i.limHoy, +b.dataset.s, 15)); }
    else juego = await api.juegoLimite(juego.limHoy === null ? juego.sugHoy : pasoJuego(juego.limHoy, +b.dataset.s));
    pinta();
  });
}
else if (tipo === 'lectura') { // el modo vive en main.js (canal lectura = { desde }); aquí solo el botón, los minutos y abrir las 3 apps
  api.on('lectura', l => { lectura = l; pinta(); }); setInterval(pinta, 15e3);
  $('w-c').addEventListener('click', async e => {
    if (e.target.closest('.lc-b')) { api.lecturaPoner(!(lectura && lectura.desde)); return; }
    const a = e.target.closest('.lc-a'); if (!a) return;
    lcMsg = await api.lecturaAbrir(a.dataset.app); pinta(); if (lcMsg) setTimeout(() => { lcMsg = ''; pinta(); }, 5000);
  });
}
else if (tipo === 'plan') { // canal plan = resumen de plan_estudio.js; main.js reparte, guarda y abre el enlace
  api.on('plan', r => { plan = r; pinta(); });
  $('w-c').addEventListener('click', e => { const b = e.target.closest('.pl-b'); if (b) api.planAccion(b.dataset.pl, b.dataset.id); });
}
else if (tipo === 'mini') { // recibe agenda, tiempo, tareas y etiquetas «importantes»; cada 15 s se mira si hay que repintar (pinta compara antes de tocar el DOM)
  api.on('correo', r => { correo = r; pinta(); }); api.on('meteo', r => { meteo = r; pinta(); }); api.on('tareas', l => { tareas = l; pinta(); }); api.tareasLeer().then(l => { tareas = l; pinta(); }).catch(() => {});
  window.alarmas.syncEstado().then(x => { etiq = x.etiquetas; pinta(); }); window.alarmas.alSync(x => { etiq = x.etiquetas; pinta(); });
  setInterval(() => { if (cfg.que === 'min' || ++tic % 2 === 0) pinta(); }, 15000);
}
else if (tipo === 'alarmas') { // solo la agenda de Outlook (canal correo); cada segundo se actualizan las cuentas atrás
  api.on('correo', r => { correo = r; pinta(); }); pinta();
  setInterval(ticAl, 1000);
}
else if (tipo === 'agenda') { // «importante» = etiquetas de la pestaña Alarmas (mismo canal que el panel; main.js manda 'sync' también a los widgets de Agenda)
  api.on('correo', r => { correo = r; pinta(); });
  window.alarmas.syncEstado().then(s => { etiq = s.etiquetas; pinta(); }); window.alarmas.alSync(s => { etiq = s.etiquetas; pinta(); });
  setInterval(() => { if (cfg.modo === 'reloj' || ++tic % 30 === 0) pinta(); }, 1000); // la línea de «ahora» y las cuentas atrás avanzan solas (el reloj cada segundo; el resto cada 30 s)
}
else {
  api.on('sistema', s => { sis = s; pinta(); });
  if (navigator.getBattery) navigator.getBattery().then(b => { bateria = b; b.onlevelchange = b.onchargingchange = pinta; pinta(); }).catch(() => {});
}
pinta();
