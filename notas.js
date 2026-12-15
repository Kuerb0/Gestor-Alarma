// Ventana grande de Notas (notas.html): árbol a la izquierda, burbujas arriba a la derecha y editor debajo (título, texto y tablas, ver notas_tablas.js).
// Lee y guarda la lista entera como el panel (`notas:leer` / `notas:guardar`); main avisa de los cambios de otros por el canal `notas`. Se escribe con guardado automático (500 ms).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LS = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const LSset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let notas = [], cargado = false, sel = null, borr = null, pendiente = null, tGuardar = 0, tBorrar = 0, borrando = null, arrastre = null, foco = { b: 0, pos: 0 }, tAncho = 0;
const plegadas = new Set(LS('nt-plegadas', [])), visto = LS('nt-visto', {});
let ordenRaiz = LS('nt-orden', NotasArbol.ORDEN_DEF);

function guardar() { api.notasGuardar(notas).then(r => { if (!r || !r.ok) $('n-cuenta').textContent = '· no se pudo guardar'; }).catch(() => { $('n-cuenta').textContent = '· no se pudo guardar'; }); }
const tituloDe = n => NotasArbol.titulo(n);

// ---- árbol
function pintaOrden() {
  $('n-orden').innerHTML = [['crea', 'Creación'], ['mod', 'Modificación'], ['visto', 'Última vez abierta'], ['alfa', 'Alfabético']].map(([c, t]) => ['desc', 'asc'].map(d => {
    const p = NotasArbol.parseOrden(ordenRaiz); return `<option value="${c}-${d}"${p.c === c && p.d === d ? ' selected' : ''}>${t} ${d === 'asc' ? '↑' : '↓'}</option>`; }).join('')).join('');
}
function pintaArbol() {
  $('n-cuenta').textContent = notas.length ? '· ' + notas.length : '';
  if (!notas.length) { $('n-lista').innerHTML = '<div class="vacio">Sin notas todavía.<br>Pulsa «+ Nota».</div>'; return; }
  $('n-lista').innerHTML = NotasArbol.filas(notas, { plegadas, ordenRaiz, visto }).map(({ nota: n, nivel, hijos, plegada }) =>
    `<div class="fila n${Math.min(nivel, 8)}${n.id === sel ? ' sel' : ''}" data-id="${esc(n.id)}" draggable="true">${hijos ? `<button class="tg" data-act="plegar" aria-label="${plegada ? 'Desplegar' : 'Plegar'}" aria-expanded="${!plegada}">${plegada ? '▸' : '▾'}</button>` : '<span class="tg"></span>'}<button class="tit" data-act="sel">${esc(tituloDe(n))}</button>${hijos ? `<span class="cnt">${hijos}</span>` : ''}<button class="mas" data-act="sub" title="Añadir una nota dentro" aria-label="Añadir una nota dentro">+</button></div>`).join('');
}

// ---- burbujas (misma disposición que el widget, a mayor tamaño)
function pintaBurb() {
  if (!notas.length) { $('b-svg').innerHTML = '<div class="vacio">Aquí saldrán las burbujas de tus notas.</div>'; return; }
  const esc1 = 1.35, d = NotasBurbujas.disponer(notas, { ancho: Math.max(300, Math.round($('b-svg').clientWidth / esc1 - 8)), max: 12, ordenRaiz }), f = v => Math.round(v * 10) / 10;
  $('b-svg').innerHTML = `<svg class="wb" viewBox="0 0 ${d.ancho} ${d.alto}" role="img" aria-label="Notas en burbujas">` + d.grupos.map((g, i) => {
    const c = 'wb-c' + (i % 4);
    const grupo = g.solo ? '' : `<circle class="wb-g ${c}${g.id === sel ? ' sel' : ''}" data-id="${esc(g.id)}" cx="${f(g.cx)}" cy="${f(g.cy)}" r="${f(g.r)}"/><text class="wb-gt" x="${f(g.cx)}" y="${f(g.cy + g.r + 12)}" text-anchor="middle">${esc(g.etiqueta)}</text>`;
    return grupo + g.burbujas.map(b => `<g class="wb-b ${c}${b.mas ? ' wb-mas' : ''}${b.id === sel && !b.mas ? ' sel' : ''}" data-id="${esc(b.id)}"><title>${esc(b.titulo)}</title><circle cx="${f(b.cx)}" cy="${f(b.cy)}" r="${f(b.r)}"/>${b.lineas.map((l, k) => `<text x="${f(b.cx)}" y="${f(b.cy + (k - (b.lineas.length - 1) / 2) * 12)}" text-anchor="middle" dominant-baseline="central">${esc(l)}</text>`).join('')}</g>`).join('');
  }).join('') + '</svg>';
}

// ---- editor: título + bloques (texto y tablas)
const leeEdit = ed => ({ titulo: ed.querySelector('.nt-titulo').value, bloques: [...ed.querySelectorAll('.nt-bloques > [data-b]')].map(el => el.classList.contains('nt-tabla')
  ? { tipo: 'tabla', filas: [...el.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('input')].map(i => i.value)) } : { tipo: 'texto', texto: el.value }) });
function bloquesDe(n) { // siempre empieza y acaba en un cuadro de texto
  const b = borr && borr.id === n.id ? borr.bloques.map(x => ({ ...x })) : NotasTablas.dividir(n.texto);
  if (b[0].tipo === 'tabla') b.unshift({ tipo: 'texto', texto: '' });
  if (b[b.length - 1].tipo === 'tabla') b.push({ tipo: 'texto', texto: '' });
  return b;
}
const bloquesHtml = b => b.map((x, i) => x.tipo === 'tabla'
  ? `<div class="nt-tabla" data-b="${i}"><div class="nt-tscroll"><table>${x.filas.map((f, r) => `<tr>${f.map((c, k) => `<${r ? 'td' : 'th'}><input class="campo nt-cel" value="${esc(c)}" aria-label="Fila ${r + 1}, columna ${k + 1}"></${r ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table></div><div class="nt-tb"><button class="b" data-act="t-fila">+ Fila</button><button class="b" data-act="t-nfila">− Fila</button><button class="b" data-act="t-col">+ Col.</button><button class="b" data-act="t-ncol">− Col.</button><button class="b" data-act="t-quitar">Quitar tabla</button></div></div>`
  : `<textarea class="campo nt-bt" data-b="${i}" rows="${b.length === 1 ? 8 : 3}" maxlength="5000" aria-label="Texto de la nota" placeholder="Escribe aquí…">${esc(x.texto)}</textarea>`).join('');
function pintaEdit() {
  const n = notas.find(x => x.id === sel);
  if (!n) { $('edit').innerHTML = '<div class="vacio">Elige una nota en el árbol o en las burbujas, o crea una con «+ Nota».</div>'; return; }
  const desc = new Set(NotasArbol.descendientes(notas, n.id)), ef = NotasArbol.padres(notas), total = desc.size + 1, pel = borrando === n.id;
  const opciones = '<option value="">(Raíz)</option>' + NotasArbol.filas(notas, { ordenRaiz, visto }).filter(f => f.nota.id !== n.id && !desc.has(f.nota.id)).map(f => `<option value="${esc(f.nota.id)}"${ef.get(n.id) === f.nota.id ? ' selected' : ''}>${'· '.repeat(f.nivel)}${esc(tituloDe(f.nota))}</option>`).join('');
  const fe = new Date(n.creada), fecha = isNaN(fe) ? '' : fe.toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('edit').innerHTML = `<div class="ed" data-id="${esc(n.id)}"><input class="campo nt-titulo" maxlength="200" placeholder="Título (si lo dejas vacío, la primera línea)" value="${esc(borr && borr.id === n.id ? borr.titulo : n.titulo || '')}" aria-label="Título">
<div class="nt-bloques">${bloquesHtml(bloquesDe(n))}</div>
<div class="acciones"><button class="b" data-act="t-nueva">+ Tabla</button><button class="b" data-act="sub">+ Nota dentro</button><select class="campo mover" aria-label="Mover a">${opciones}</select><button class="b${pel ? ' pel' : ''}" data-act="borrar">${pel ? (total > 1 ? `¿Borrar ${total} notas?` : '¿Borrar?') : 'Borrar'}</button><span class="guardado" id="guardado"></span><time>${esc(fecha)}</time></div></div>`;
}

// guardado automático: lo que hay en el editor pasa a la nota (si título y texto quedan vacíos no se toca nada)
function aplica() {
  const ed = $('edit').querySelector('.ed'), n = ed && notas.find(x => x.id === ed.dataset.id); if (!n) return false;
  const l = leeEdit(ed), v = NotasTablas.unir(l.bloques).trim(), ti = l.titulo.trim();
  if ((!v && !ti) || (n.texto === v && (n.titulo || '') === ti)) return false;
  n.texto = v; if (ti) n.titulo = ti; else delete n.titulo; guardar(); return true;
}
function programa() {
  clearTimeout(tGuardar); const g = $('guardado'); if (g) g.textContent = 'Escribiendo…';
  tGuardar = setTimeout(() => { tGuardar = 0; const hubo = aplica(); const g2 = $('guardado'); if (g2) g2.textContent = hubo ? 'Guardado' : ''; if (hubo) { pintaArbol(); pintaBurb(); } }, 500);
}
function vuelca() { if (tGuardar) { clearTimeout(tGuardar); tGuardar = 0; if (aplica()) { pintaArbol(); pintaBurb(); } } }

// ---- acciones
const pintaTodo = () => { pintaArbol(); pintaBurb(); pintaEdit(); };
function desplegar(id) { const ef = NotasArbol.padres(notas); let p = ef.get(id); for (let k = 0; p && k < 200; k++, p = ef.get(p)) plegadas.delete(p); LSset('nt-plegadas', [...plegadas]); }
function seleccionar(id) {
  vuelca(); sel = id; borr = null; borrando = null;
  if (id) { desplegar(id); visto[id] = Date.now(); LSset('nt-visto', visto); }
  pintaTodo(); const f = document.querySelector('.fila.sel'); if (f) f.scrollIntoView({ block: 'nearest' });
}
function crear(padre) {
  vuelca(); const n = { id: crypto.randomUUID(), texto: '', creada: new Date().toISOString(), ...(padre ? { padre } : {}) };
  notas.unshift(n); guardar(); seleccionar(n.id); const t = $('edit').querySelector('.nt-titulo'); if (t) t.focus();
}
$('n-nueva').onclick = () => crear(null);
$('b-sub').onclick = () => crear(sel);
document.addEventListener('keydown', e => { if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); crear(null); } });
$('n-orden').addEventListener('change', e => { ordenRaiz = e.target.value; LSset('nt-orden', ordenRaiz); pintaArbol(); pintaBurb(); });

$('n-lista').addEventListener('click', e => {
  const fila = e.target.closest('.fila'); if (!fila) return; const id = fila.dataset.id, act = e.target.closest('button[data-act]')?.dataset.act;
  if (act === 'plegar') { plegadas.has(id) ? plegadas.delete(id) : plegadas.add(id); LSset('nt-plegadas', [...plegadas]); pintaArbol(); }
  else if (act === 'sub') crear(id);
  else seleccionar(id);
});
$('b-svg').addEventListener('click', e => { const g = e.target.closest('[data-id]'); if (g) seleccionar(g.dataset.id); });

// arrastrar en el árbol: soltar sobre una nota la mete dentro; soltar en el hueco la lleva a la raíz
function mover(id, destino) { const l = NotasArbol.mover(notas, id, destino); if (l === notas) return; notas = l; if (destino) plegadas.delete(destino); LSset('nt-plegadas', [...plegadas]); guardar(); pintaTodo(); }
$('n-lista').addEventListener('dragstart', e => { const f = e.target.closest('.fila'); if (!f) return; arrastre = f.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', arrastre); });
$('n-lista').addEventListener('dragover', e => { if (!arrastre) return; const f = e.target.closest('.fila'); if (NotasArbol.puedeMover(notas, arrastre, f ? f.dataset.id : null)) { e.preventDefault(); document.querySelectorAll('.fila.sobre').forEach(x => x.classList.remove('sobre')); if (f) f.classList.add('sobre'); } });
$('n-lista').addEventListener('drop', e => { if (!arrastre) return; e.preventDefault(); const f = e.target.closest('.fila'); const id = arrastre; arrastre = null; mover(id, f ? f.dataset.id : null); });
$('n-lista').addEventListener('dragend', () => { arrastre = null; document.querySelectorAll('.fila.sobre').forEach(x => x.classList.remove('sobre')); });

// editor
$('edit').addEventListener('input', e => { if (e.target.matches('.nt-titulo, .nt-bt, .nt-cel')) programa(); });
$('edit').addEventListener('focusout', e => { const t = e.target; if (t.classList && t.classList.contains('nt-bt')) foco = { b: +t.dataset.b, pos: t.selectionStart }; });
$('edit').addEventListener('change', e => { if (e.target.classList.contains('mover')) { vuelca(); mover(sel, e.target.value || null); } });
$('edit').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'), ed = $('edit').querySelector('.ed'); if (!b || !ed) return;
  const act = b.dataset.act, id = ed.dataset.id;
  if (act === 'sub') return crear(id);
  if (act === 'borrar') {
    if (borrando !== id) { borrando = id; clearTimeout(tBorrar); tBorrar = setTimeout(() => { borrando = null; pintaEdit(); }, 3000); pintaEdit(); return; }
    clearTimeout(tBorrar); borrando = null; if (tGuardar) { clearTimeout(tGuardar); tGuardar = 0; }
    const n = notas.find(x => x.id === id), padre = n && NotasArbol.padres(notas).get(id);
    notas = NotasArbol.borrar(notas, id).lista; guardar(); sel = padre || null; borr = null; pintaTodo(); return;
  }
  if (!act.startsWith('t-')) return;
  const lee = leeEdit(ed), bl = lee.bloques, tb = b.closest('.nt-tabla'), i = tb ? +tb.dataset.b : -1;
  if (act === 't-nueva') {
    const i0 = foco.b < bl.length && bl[foco.b].tipo === 'texto' ? foco.b : bl.length - 1, tx = bl[i0].texto, pos = Math.min(foco.pos, tx.length);
    bl.splice(i0, 1, { tipo: 'texto', texto: tx.slice(0, pos) }, NotasTablas.tablaNueva(2, 2), { tipo: 'texto', texto: tx.slice(pos) });
  } else if (act === 't-quitar') bl.splice(i, 1);
  else if (bl[i]) bl[i] = ({ 't-fila': NotasTablas.conFila, 't-nfila': NotasTablas.sinFila, 't-col': NotasTablas.conColumna, 't-ncol': NotasTablas.sinColumna })[act](bl[i]);
  borr = { id, ...lee, bloques: bl }; pintaEdit(); programa();
});

// ---- datos de fuera
function abrir(id) { if (id && notas.some(n => n.id === id)) seleccionar(id); }
api.on('nota-abrir', id => { if (cargado) abrir(id); else pendiente = id; });
api.on('notas', l => { // otro sitio (panel, widget, móvil) cambió las notas
  if (!Array.isArray(l)) return; notas = l; if (sel && !notas.some(n => n.id === sel)) { sel = null; borr = null; }
  pintaArbol(); pintaBurb(); if (!$('edit').contains(document.activeElement) && !tGuardar) pintaEdit();
});
window.addEventListener('resize', () => { clearTimeout(tAncho); tAncho = setTimeout(pintaBurb, 150); });
window.addEventListener('beforeunload', vuelca);
pintaOrden();
api.notasLeer().catch(() => []).then(l => { notas = Array.isArray(l) ? l : []; cargado = true; pintaTodo(); if (pendiente) { abrir(pendiente); pendiente = null; } });
