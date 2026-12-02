// Widget del escritorio: la misma gráfica que una pestaña del panel (tipo = tiempo | sistema), en su propia ventana.
const $ = id => document.getElementById(id);
const tipo = ['sistema', 'agenda', 'notas', 'tareas', 'alarmas', 'mini'].includes(new URLSearchParams(location.search).get('tipo')) ? new URLSearchParams(location.search).get('tipo') : 'tiempo';
let etiq = null, ultH = '', tic = 0, buscaAl = false, qAl = '', notas = null, tareas = null, listaAl = null, formatoAl = 'adaptativo', firmaAl = '', correo = null, meteo = null, meteoT = 0, diaSel = 0, sis = null, bateria = null, ciudadSel = '', miniAbre = false;
try { ciudadSel = localStorage.getItem('wciudad') || ''; } catch {}
document.getElementById('w').classList.toggle('mini', tipo === 'mini'); document.getElementById('w').classList.add('t-' + tipo);
document.getElementById('w').classList.toggle('sis', tipo === 'sistema' || tipo === 'notas' || tipo === 'tareas' || tipo === 'alarmas');
function pinta() {
  if (tipo === 'tiempo') { const o = htmlCiudades(meteo, ciudadSel, diaSel, meteoT, false, cfg); diaSel = o.dia; ciudadSel = o.sel; $('w-c').innerHTML = o.html; }
  else if (tipo === 'agenda') { diaSel = clamp(diaSel, 0, Math.max(0, maxDiaAg(correo) - (cfg.modo === 'semanah' ? 6 : cfg.modo === 'dias' ? VistasAg.nDias(cfg.ndias) - 1 : 0))); const h = VistasAg.htmlAgendaModo(correo, { ...cfg, dia: diaSel, vivo: true }, etiq, new Date()); if (h !== ultH) { ultH = h; $('w-c').innerHTML = h; colorea($('w-c')); } } // sin repintar si no cambia nada (el reloj y la cuenta atrás se comprueban a menudo)
  else if (tipo === 'mini') { // cuadrado de una cifra; con el campo del «+» en uso no se repinta (conserva texto y foco)
    if ($('mini-texto')) return;
    const h = VistasAg.htmlMini(cfg.que, { correo, meteo, ciudad: cfg.ciudad || ciudadSel, tareas, etiquetas: etiq, leido: correo && correo.leido, abre: miniAbre }, new Date());
    if (h !== ultH) { ultH = h; $('w-c').innerHTML = h; if (miniAbre) { const t = $('mini-texto'); t && t.focus(); } }
  }
  else if (tipo === 'notas') pintaNotasW();
  else if (tipo === 'tareas') pintaTareasW();
  else if (tipo === 'alarmas') pintaAlarmasW();
  else $('w-c').innerHTML = sis || bateria ? htmlSistema(sis, bateria, cfg) : '<div class="vacio">Cargando…</div>';
}
function pintaNotasW() { // si se está escribiendo una nota, solo se repinta la lista (el cuadro conserva texto y foco)
  const t = $('wn-texto'), l = $('w-c').querySelector('.wn-lista');
  if (t && l && cfg.nueva !== false && (t.value || document.activeElement === t)) { const tmp = document.createElement('div'); tmp.innerHTML = htmlNotas(notas, cfg); l.replaceWith(tmp.querySelector('.wn-lista')); return; }
  $('w-c').innerHTML = htmlNotas(notas, cfg);
}
function pintaTareasW() { // como en Notas: con el campo en uso o una edición en línea, el campo no se toca (la lista tampoco mientras se edita)
  const t = $('wt-texto'), l = $('w-c').querySelector('.wt-lista'), ed = $('wt-edit');
  if (l && ((t && cfg.nueva !== false && (t.value || document.activeElement === t)) || ed)) {
    const tmp = document.createElement('div'); tmp.innerHTML = htmlTareas(tareas, cfg);
    $('w-c').querySelector('.wt-cab').replaceWith(tmp.querySelector('.wt-cab'));
    if (!ed) l.replaceWith(tmp.querySelector('.wt-lista')); return;
  }
  $('w-c').innerHTML = htmlTareas(tareas, cfg);
}
// Alarmas: el campo de crear conserva texto, foco y mensaje (solo se repinta la lista); cada segundo solo se actualizan los tiempos, salvo que cambien las filas visibles o su orden
const optsAl = () => ({ ...cfg, buscar: buscaAl && cfg.crear !== false, q: buscaAl ? qAl : '' }); // buscaAl: el campo busca entre las alarmas en vez de crear (lupa)
function pintaAlarmasW() {
  const l = $('w-c').querySelector('.wa-lista'), ahora = Date.now(), lupa = $('wa-buscar');
  firmaAl = firmaAlarmas(ahora);
  if (l && !!$('wa-texto') === (cfg.crear !== false) && (!lupa || (lupa.getAttribute('aria-pressed') === 'true') === optsAl().buscar)) { const tmp = document.createElement('div'); tmp.innerHTML = htmlAlarmas(listaAl, optsAl(), ahora, formatoAl); l.replaceWith(tmp.querySelector('.wa-lista')); }
  else $('w-c').innerHTML = htmlAlarmas(listaAl, optsAl(), ahora, formatoAl);
  colorea($('w-c'));
}
const firmaAlarmas = ahora => { const { vis, resto } = visiblesAlarmas(listaAl, optsAl(), ahora); return vis.map(a => a.id + (esTarjetaAl(a, Tiempo.fase(a, ahora)) ? 'c' : '')).join() + '|' + resto + '|' + (listaAl === null); };
function ticAl() { const ahora = Date.now(); if (firmaAlarmas(ahora) !== firmaAl) pintaAlarmasW(); else ticAlarmas($('w-c'), listaAl, formatoAl, ahora); }
const ETIQ_AL = { cuenta: 'cuenta atrás', fecha: 'alarma', crono: 'cronómetro', recurrente: 'repetición' }, p2 = n => String(n).padStart(2, '0');
function mensajeAl(txt, mal, negrita) { const v = $('wa-vista'); if (!v) return; v.className = mal ? 'mal' : ''; v.textContent = ''; if (negrita) { const b = document.createElement('b'); b.textContent = negrita; v.append(b, ' ' + txt); } else v.textContent = txt; }
function vistaAl() { // vista previa como en la pestaña Alarmas (Tiempo.parsear)
  const t = $('wa-texto').value; if (!t.trim()) return mensajeAl('');
  const r = Tiempo.parsear(t, Date.now()); if (!r.ok) return mensajeAl(r.error, true);
  const c = r.rec, rep = c.tipo === 'recurrente' ? ' ' + Tiempo.etiquetaDias(c.dias) + ' ' + p2(c.hh) + ':' + p2(c.mm) : '';
  mensajeAl('· ' + ETIQ_AL[c.tipo] + rep + (c.tipo === 'crono' ? '' : ' · ' + (c.tipo === 'recurrente' ? 'próxima en ' : '') + Tiempo.formatear(c.objetivo - Date.now(), false, formatoAl) + ' (' + new Date(c.objetivo).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') + ')'), false, c.nombre);
}
// ---- configuración: tamaño (pequeño/mediano/grande) y qué información se ve; se guarda en los ajustes y la ventana cambia de ancho sola
const SEC = tipo === 'alarmas' ? [['crear', 'Campo para crear'], ['externas', 'Post-It y Outlook']] : tipo === 'notas' ? [['fecha', 'Fecha'], ['nueva', 'Añadir']] : tipo === 'tareas' ? [['hechas', 'Hechas'], ['nueva', 'Añadir']] : tipo === 'agenda' ? [['todo', 'Todo el día'], ['lugar', 'Lugar']] : tipo === 'tiempo'
  ? [['ciu', 'Ciudades'], ['graf', 'Gráfico'], ['ico', 'Iconos'], ['lluvia', 'Lluvia'], ['tmp', 'Temp. cada 3 h'], ['res', 'Resumen'], ['det', 'Detalles'], ['dias', 'Próx. días']]
  : [['cpu', 'CPU'], ['ram', 'RAM'], ['disco', 'Disco'], ['disp', 'Dispositivos'], ['bat', 'Batería']];
const NIVELES = tipo === 'alarmas' ? { Mínimo: { crear: 0, externas: 0 }, Normal: { crear: 0, externas: 1 }, Completo: { crear: 1, externas: 1 } } : tipo === 'notas' ? { Mínimo: { fecha: 0, nueva: 0 }, Normal: { fecha: 1, nueva: 0 }, Completo: { fecha: 1, nueva: 1 } } : tipo === 'tareas' ? { Mínimo: { hechas: 0, nueva: 0 }, Normal: { hechas: 1, nueva: 0 }, Completo: { hechas: 1, nueva: 1 } } : tipo === 'agenda' ? { Mínimo: { todo: 0, lugar: 0 }, Normal: { todo: 1, lugar: 0 }, Completo: { todo: 1, lugar: 1 } } : tipo === 'tiempo' // atajos: de «solo lo básico» a «todo»
  ? { Mínimo: { ciu: 0, graf: 1, ico: 0, lluvia: 0, tmp: 0, res: 0, det: 0, dias: 0 }, Normal: { ciu: 1, graf: 1, ico: 1, lluvia: 1, tmp: 1, res: 1, det: 0, dias: 1 }, Completo: { ciu: 1, graf: 1, ico: 1, lluvia: 1, tmp: 1, res: 1, det: 1, dias: 1 } }
  : { Mínimo: { cpu: 1, ram: 1, disco: 0, disp: 0, bat: 0 }, Normal: { cpu: 1, ram: 1, disco: 1, disp: 0, bat: 1 }, Completo: { cpu: 1, ram: 1, disco: 1, disp: 1, bat: 1 } };
let cfg = { tam: 'm', que: 'hoy', n: 5, ndias: tipo === 'agenda' ? 3 : 5, modo: 'eventos', h0: tipo === 'agenda' ? 8 : 0, h1: tipo === 'agenda' ? 20 : 24 }; try { cfg = { ...cfg, ...JSON.parse(new URLSearchParams(location.search).get('cfg')) }; } catch {}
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
aplicaTema();
api.on('widget:tema', t => { if (!t) return; if (TEMAS.some(([k]) => k === t.tema)) tema = t.tema; if (TEMAS_EF.includes(t.efectivo)) temaEf = t.efectivo; aplicaTema(); if (!$('w-cfg').hidden) pintaCfg(); });
const guardaCfg = () => { api.widgetCfg(cfg); pinta(); pintaCfg(); };
function pintaCfg() {
  const tam = [['p', 'Pequeño'], ['m', 'Mediano'], ['g', 'Grande']].map(([k, n]) => `<button class="cfg-b" data-tam="${k}" aria-pressed="${cfg.tam === k}">${n}</button>`).join('');
  const niv = Object.keys(NIVELES).map(n => `<button class="cfg-b" data-niv="${n}">${n}</button>`).join('');
  const sw = SEC.map(([k, n]) => `<label class="cfg-c"><input type="checkbox" data-k="${k}"${cfg[k] !== false ? ' checked' : ''}> ${n}</label>`).join('');
  const na = tipo === 'alarmas' ? `<div class="cfg-f"><span>Alarmas</span>${[3, 5, 8].map(n => `<button class="cfg-b" data-na="${n}" aria-pressed="${cfg.n === n}">${n}</button>`).join('')}</div>` : '';
  const nd = tipo === 'tiempo' ? `<div class="cfg-f"><span>Próx. días</span>${[3, 5, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : '';
  const hop = (de, a, v) => Array.from({ length: a - de + 1 }, (_, k) => de + k).map(h => `<option value="${h}"${h === v ? ' selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join(''); // rango de horas editable (mín. 2 h entre Desde y Hasta)
  const selHoras = `<div class="cfg-f"><span>Horas</span><select class="cfg-s" data-hh="h0" aria-label="Hora inicial">${hop(0, 22, cfg.h0)}</select><span>a</span><select class="cfg-s" data-hh="h1" aria-label="Hora final">${hop(Math.min(cfg.h0 + 2, 24), 24, cfg.h1)}</select></div>`;
  const clasico = tipo !== 'mini' && (tipo !== 'agenda' || cfg.modo === 'eventos' || cfg.modo === 'horas'); // en los modos nuevos no aplican Detalle ni Todo el día / Lugar
  const nn = ['cuentas', 'proximos'].includes(cfg.modo) ? `<div class="cfg-f"><span>Cuántos</span>${[3, 5].map(n => `<button class="cfg-b" data-na="${n}" aria-pressed="${cfg.n === n}">${n}</button>`).join('')}</div>` : '';
  const ag = tipo !== 'agenda' ? '' : `<div class="cfg-f"><span>Ver</span><select class="cfg-s" id="w-modo" aria-label="Qué enseña la agenda">${VistasAg.MODOS.map(([k, n]) => `<option value="${k}"${k === cfg.modo ? ' selected' : ''}>${n}</option>`).join('')}</select></div>${['horas', 'semanah', 'dias'].includes(cfg.modo) ? selHoras + (cfg.modo === 'dias' ? `<div class="cfg-f"><span>Días</span>${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : '') : cfg.modo === 'eventos' ? `<div class="cfg-f"><span>Días</span>${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="cfg-b" data-nd="${n}" aria-pressed="${cfg.ndias === n}">${n}</button>`).join('')}</div>` : nn}`;
  const mi = tipo !== 'mini' ? '' : `<div class="cfg-f"><span>Mini</span><select class="cfg-s" id="w-que" aria-label="Qué enseña el mini">${VistasAg.MINIS.map(([k, n]) => `<option value="${k}"${k === cfg.que ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  const selTema = `<div class="cfg-f"><span>Tema</span><select class="cfg-s" id="w-tema" aria-label="Tema de contraste" title="${tema === 'auto' ? 'Automático: mide el fondo del escritorio (ahora: ' + nombreTema(temaEf).toLowerCase() + ')' : nombreTema(tema)}">${TEMAS.map(([k, n]) => `<option value="${k}"${k === tema ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  $('w-cfg').innerHTML = `${mi}${ag}${tipo === 'tiempo' && cfg.graf !== false ? selHoras : ''}<div class="cfg-f"><span>Tamaño</span>${tam}</div>${clasico ? `<div class="cfg-f"><span>Detalle</span>${niv}</div>` : ''}${selTema}${clasico ? `<div class="cfg-g">${sw}</div>` : ''}${nd}${na}`;
}
$('w-g').onclick = () => { const h = $('w-cfg').hidden; $('w-cfg').hidden = !h; $('w-g').setAttribute('aria-expanded', h); if (h) pintaCfg(); };
document.addEventListener('contextmenu', e => { // clic derecho: abre el panel de ajustes (con el rango de horas) y lo deja a la vista
  e.preventDefault(); if ($('w-cfg').hidden) { $('w-cfg').hidden = false; $('w-g').setAttribute('aria-expanded', true); pintaCfg(); }
  const s = $('w-cfg').querySelector('[data-hh]'); if (s) s.focus();
});
$('w-cfg').addEventListener('click', e => {
  const b = e.target.closest('.cfg-b'); if (!b) return;
  if (b.dataset.tam) { cfg.tam = b.dataset.tam; $('w').classList.remove('fijo'); } // elegir un tamaño vuelve al automático
  else if (b.dataset.nd) cfg.ndias = +b.dataset.nd;
  else if (b.dataset.na) cfg.n = +b.dataset.na;
  else if (b.dataset.niv) Object.entries(NIVELES[b.dataset.niv]).forEach(([k, v]) => cfg[k] = !!v);
  guardaCfg();
});
$('w-cfg').addEventListener('change', e => { // desplegables «Desde» / «Hasta»: siempre quedan al menos 2 h entre uno y otro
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
let alto = 0;
new ResizeObserver(() => { if ($('w').classList.contains('fijo')) return; const h = Math.ceil($('w').getBoundingClientRect().height) + 20; if (h !== alto) { alto = h; api.widgetAlto(h); } }).observe($('w'));
const ESTILOS = ['nothing', 'consumo', 'cristal', 'fino', 'flotante', 'liquido', 'solido'];
let estilo = new URLSearchParams(location.search).get('estilo'); if (!ESTILOS.includes(estilo)) estilo = 'nothing';
try { if (!localStorage.getItem('estilo-nothing-' + tipo)) { localStorage.setItem('estilo-nothing-' + tipo, '1'); if (estilo !== 'nothing') { estilo = 'nothing'; api.widgetEstilo(estilo); } } } catch {} // una vez: todos los widgets pasan al estilo Nothing
const aplicaEstilo = () => { $('w').dataset.estilo = estilo; $('w-e').title = 'Estilo: ' + estilo + ' (clic para cambiar)'; };
aplicaEstilo();
$('w-e').onclick = () => { estilo = ESTILOS[(ESTILOS.indexOf(estilo) + 1) % ESTILOS.length]; aplicaEstilo(); api.widgetEstilo(estilo); };
$('w-c').addEventListener('input', e => { if (e.target.id !== 'wa-texto') return; if (buscaAl) { qAl = e.target.value; pintaAlarmasW(); } else vistaAl(); });
$('w-c').addEventListener('keydown', async e => { // Alarmas: Intro crea, Esc vacía
  if (e.target.id !== 'wa-texto') return;
  if (e.key === 'Escape') { if (buscaAl) cambiaBusqueda(false); else { e.target.value = ''; mensajeAl(''); } return; }
  if (e.key !== 'Enter') return;
  e.preventDefault(); if (buscaAl) return; const r = Tiempo.parsear(e.target.value, Date.now()); if (!r.ok) return mensajeAl(r.error, true);
  const g = await window.alarmas.crear(r.rec); if (!g.ok) return mensajeAl(g.error, true);
  e.target.value = ''; mensajeAl('Añadida ✔');
});
$('w-c').addEventListener('keydown', e => { // Intro guarda la nota nueva; Mayús+Intro = salto de línea
  if (e.target.id !== 'wn-texto' || e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault(); const v = e.target.value.trim(); if (!v) return; e.target.value = ''; api.notasAnadir(v);
});
$('w-c').addEventListener('keydown', e => { // Tareas: Intro añade, Esc vacía; en la edición en línea Intro guarda y Esc cancela
  if (e.target.id === 'wt-texto') { if (e.key === 'Escape') e.target.value = ''; else if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); if (v) { e.target.value = ''; api.tareasAnadir(v); } } return; }
  if (e.target.id !== 'wt-edit') return;
  if (e.key === 'Escape') { e.target.id = ''; pinta(); }
  else if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(), id = e.target.closest('.wt-f').dataset.id; e.target.id = ''; if (v) api.tareasEditar(id, v); else pinta(); }
});
$('w-c').addEventListener('keydown', e => { // mini Tareas: Intro añade, Esc cierra el campo
  if (e.target.id !== 'mini-texto') return;
  if (e.key === 'Escape') { miniAbre = false; e.target.id = ''; pinta(); }
  else if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim(); miniAbre = false; e.target.id = ''; if (v) api.tareasAnadir(v); pinta(); }
});
$('w-c').addEventListener('click', e => {
  if (e.target.closest('.mini-mas')) { miniAbre = true; pinta(); return; }
  if (e.target.closest('.mini-sync')) { api.actualizar(); return; }
  const f = e.target.closest('.wt-f'), id = f && f.dataset.id;
  if (e.target.closest('.wt-c')) api.tareasAlternar(id); else if (e.target.closest('.wt-x')) api.tareasBorrar(id); else if (e.target.closest('.wt-lim')) api.tareasLimpiar();
});
$('w-c').addEventListener('dblclick', e => { // editar en línea: el texto pasa a ser un campo
  const s = e.target.closest('.wt-t'); if (!s) return;
  const i = document.createElement('input'); i.id = 'wt-edit'; i.className = 'campo wt-i'; i.maxLength = 200; i.value = s.textContent; i.setAttribute('aria-label', 'Editar tarea'); s.replaceWith(i); i.focus(); i.select();
});
// mover: arrastrando cualquier parte del cuadro que no sea un control (a mano, no con -webkit-app-region: así los botones reciben los clics en Windows)
$('w').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button, input, textarea, select, label, a, [data-d], .ciu-n')) return;
  const w = $('w'), x0 = e.screenX, y0 = e.screenY; let raf = 0, dx = 0, dy = 0, movido = false;
  w.setPointerCapture(e.pointerId);
  const mueve = ev => { dx = ev.screenX - x0; dy = ev.screenY - y0; if (!movido && Math.abs(dx) + Math.abs(dy) < 3) return; movido = true; w.classList.add('moviendo'); if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.widgetMover(dx, dy, false); }); };
  const fin = () => { ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach((t, i) => w.removeEventListener(t, i ? fin : mueve)); cancelAnimationFrame(raf); w.classList.remove('moviendo'); if (movido) api.widgetMover(dx, dy, true); };
  w.addEventListener('pointermove', mueve); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => w.addEventListener(t, fin));
});
$('w-x').onclick = () => api.widgetCerrar();
$('w-d').onclick = () => api.widgetDuplicar();
function cambiaBusqueda(v) { buscaAl = v; qAl = ''; pintaAlarmasW(); const t = $('wa-texto'); if (t) t.focus(); }
$('w-c').addEventListener('click', e => {
  if (e.target.closest('#wa-buscar')) { cambiaBusqueda(!buscaAl); return; }
  const x = e.target.closest('.wa-x'); if (x) { window.alarmas.borrar(x.dataset.id); return; } // Alarmas: × de las propias
  const b = e.target.closest('.fr-b'), c = e.target.closest('.ciu-n');
  if (b && !b.disabled) { diaSel += +b.dataset.d; pinta(); }
  else if (c) { ciudadSel = c.dataset.c; try { localStorage.setItem('wciudad', ciudadSel); } catch {} cfg.ciudad = ciudadSel; api.widgetCfg(cfg); pinta(); }
});
api.on('tema', t => t && /^#[0-9a-f]{6}$/i.test(t.acento) && document.documentElement.style.setProperty('--acento', t.acento));
if (tipo === 'tiempo') { api.on('meteo', r => { meteo = r; meteoT = Date.now(); pinta(); }); setInterval(pinta, 6e4); } // la rayita de ahora avanza sola
else if (tipo === 'notas') api.on('notas', l => { notas = l; pinta(); });
else if (tipo === 'tareas') api.on('tareas', l => { tareas = l; pinta(); });
else if (tipo === 'mini') { // recibe agenda, tiempo, tareas y etiquetas «importantes»; cada 15 s se mira si hay que repintar (pinta compara antes de tocar el DOM)
  api.on('correo', r => { correo = r; pinta(); }); api.on('meteo', r => { meteo = r; pinta(); }); api.on('tareas', l => { tareas = l; pinta(); }); api.tareasLeer().then(l => { tareas = l; pinta(); }).catch(() => {});
  window.alarmas.syncEstado().then(x => { etiq = x.etiquetas; pinta(); }); window.alarmas.alSync(x => { etiq = x.etiquetas; pinta(); });
  setInterval(() => { if (cfg.que === 'min' || ++tic % 2 === 0) pinta(); }, 15000);
}
else if (tipo === 'alarmas') { // datos del motor (alarmas.js): lista y formato por los mismos canales que el panel
  window.alarmas.lista().then(l => { listaAl = l; pinta(); }); window.alarmas.alCambiar(l => { listaAl = l; pinta(); });
  window.alarmas.formato().then(f => { formatoAl = f; ticAl(); }); window.alarmas.alFormato(f => { formatoAl = f; ticAl(); });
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
