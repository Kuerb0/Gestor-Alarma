// Pestaña Hábitos: rejilla de 7 días (hoy + 6), clic izquierdo = hecho, clic derecho = saltar; formulario para crear y editar.
// La lógica de días, estados y racha está en habitos.js (global `Habitos`); el disco y la sincronización, en main.js (api.habitos*).
(() => {
  const $ = id => document.getElementById(id), api = window.api, H = window.Habitos;
  if (!api || !H || !$('hb-lista')) return;
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }, esc = s => String(s).replace(/[&<>"]/g, c => ESC[c]);
  const LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'], LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const SEM = [[0, 'L'], [1, 'M'], [2, 'X'], [3, 'J'], [4, 'V'], [5, 'S'], [6, 'D']]; // 0 = lunes, como en habitos.js
  const ESTADO = { ok: 'completado', skip: 'saltado', pendiente: 'pendiente', notoca: 'no toca' };
  const SVG_LAPIZ = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>';
  let datos = null, hoy = '', editId = null, verArch = false, borrando = null, tBorrar = 0, tMsg = 0;

  const dia = d => { const f = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 12)); return { l: LETRA[f.getUTCDay()], largo: LARGO[f.getUTCDay()], n: +d.slice(8, 10) }; };
  const periodoTxt = p => p.tipo === 'diaria' ? 'cada día' : p.tipo === 'cada' ? 'cada ' + p.n + ' días' : SEM.filter(([i]) => p.dias.includes(i)).map(x => x[1]).join(' ');

  function html() {
    const activos = datos.habitos.filter(h => !h.archivado), arch = datos.habitos.filter(h => h.archivado);
    let s = activos.length ? '' : '<div class="vacio">Aún no hay hábitos. Crea el primero con «+ Nuevo hábito».</div>';
    for (const h of activos) {
      const r = H.racha(h, datos.marcas, hoy);
      s += `<div class="hb-fila tarjeta" data-h="${esc(h.id)}"><div class="hb-cab"><span class="hb-nom" title="${esc(h.nombre)} (${esc(periodoTxt(h.periodo))})">${esc(h.nombre)}</span><span class="hb-racha">${r ? 'Racha ' + r : ''}</span><button class="hb-ed" data-h="${esc(h.id)}" aria-label="Editar hábito: ${esc(h.nombre)}" title="Editar">${SVG_LAPIZ}</button></div><div class="hb-dias">`;
      for (const x of H.siete(h, datos.marcas, hoy)) {
        const d = dia(x.dia), esHoy = x.dia === hoy;
        s += `<button class="hb-d hb-${x.estado}${esHoy ? ' hb-hoy' : ''}" data-h="${esc(h.id)}" data-d="${x.dia}" aria-label="${d.largo[0].toUpperCase() + d.largo.slice(1)} ${d.n}${esHoy ? ' (hoy)' : ''}: ${ESTADO[x.estado]}" aria-pressed="${x.estado === 'ok'}"><small>${d.l}</small><b>${d.n}</b></button>`;
      }
      s += '</div></div>';
    }
    if (arch.length) {
      s += `<button class="btn-sec hb-verarch" aria-expanded="${verArch}">Archivados (${arch.length}) ${verArch ? '▴' : '▾'}</button>`;
      if (verArch) for (const h of arch) s += `<div class="hb-arch"><span class="hb-nom">${esc(h.nombre)}</span><button class="hb-ed" data-h="${esc(h.id)}" aria-label="Editar hábito archivado: ${esc(h.nombre)}" title="Editar">${SVG_LAPIZ}</button></div>`;
    }
    return s;
  }
  const pinta = () => { if (datos) morph($('hb-lista'), html()); };
  function msg(t) { const m = $('hb-msg'); m.textContent = t || ''; clearTimeout(tMsg); if (t) tMsg = setTimeout(() => { m.textContent = ''; }, 4000); }
  function aplica(d) { if (!d) return; datos = { habitos: d.habitos || [], marcas: d.marcas || [] }; if (d.hoy) hoy = d.hoy; pinta(); }
  async function carga() { try { aplica(await api.habitosLeer()); } catch { msg('No se pudieron leer los hábitos'); } }

  // ---- clic izquierdo = hecho, derecho = saltar (el mismo clic otra vez lo quita); lo que no vale lo dice main.js
  async function marcar(b, e) {
    if (!b || !b.dataset.d || b.classList.contains('hb-notoca')) return;
    const r = await api.habitosMarcar(b.dataset.h, b.dataset.d, e);
    if (r && r.ok === false) msg(r.motivo); else msg('');
  }
  $('hb-lista').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('hb-d')) return marcar(b, 'ok');
    if (b.classList.contains('hb-ed')) return abreForm(b.dataset.h);
    if (b.classList.contains('hb-verarch')) { verArch = !verArch; pinta(); }
  });
  $('hb-lista').addEventListener('contextmenu', e => { const b = e.target.closest('.hb-d'); if (!b) return; e.preventDefault(); marcar(b, 'skip'); });

  // ---- formulario (crear y editar)
  SEM.forEach(([v, l]) => { const lab = document.createElement('label'), i = document.createElement('input'), sp = document.createElement('span'); lab.className = 'dia'; i.type = 'checkbox'; i.value = v; sp.textContent = l; lab.append(i, sp); $('hb-dias').append(lab); });
  const tipoUI = () => { const t = $('hb-tipo').value; $('hb-dias').hidden = t !== 'semana'; $('hb-cadan').hidden = t !== 'cada'; };
  $('hb-tipo').addEventListener('change', tipoUI);
  function cierraForm() { editId = null; borrando = null; clearTimeout(tBorrar); $('hb-form').hidden = true; $('hb-nuevo').hidden = false; }
  function abreForm(id) {
    const h = id && datos.habitos.find(x => x.id === id);
    editId = h ? h.id : null; borrando = null; $('hb-form').hidden = false; $('hb-nuevo').hidden = true;
    $('hb-nombre').value = h ? h.nombre : ''; $('hb-tipo').value = h ? h.periodo.tipo : 'diaria';
    $('hb-dias').querySelectorAll('input').forEach(i => { i.checked = !!h && h.periodo.tipo === 'semana' && h.periodo.dias.includes(+i.value); });
    $('hb-n').value = h && h.periodo.tipo === 'cada' ? h.periodo.n : 3; tipoUI();
    $('hb-titulo').textContent = h ? 'Editar hábito' : 'Nuevo hábito';
    for (const k of ['hb-archivar', 'hb-borrar']) $(k).hidden = !h;
    $('hb-archivar').textContent = h && h.archivado ? 'Restaurar' : 'Archivar'; $('hb-borrar').textContent = 'Borrar';
    $('hb-nombre').focus();
  }
  $('hb-nuevo').onclick = () => abreForm(null);
  $('hb-cancelar').onclick = cierraForm;
  const periodoForm = () => {
    const t = $('hb-tipo').value;
    if (t === 'semana') return { tipo: 'semana', dias: [...$('hb-dias').querySelectorAll('input:checked')].map(i => +i.value) };
    if (t === 'cada') return { tipo: 'cada', n: Math.round(+$('hb-n').value) };
    return { tipo: 'diaria' };
  };
  async function guarda(extra) {
    const nombre = $('hb-nombre').value.trim(); if (!nombre) { msg('Pon un nombre'); return false; }
    const p = periodoForm();
    if (p.tipo === 'semana' && !p.dias.length) { msg('Elige al menos un día de la semana'); return false; }
    if (p.tipo === 'cada' && !(p.n >= 2 && p.n <= 365)) { msg('«Cada N días» va de 2 a 365'); return false; }
    const r = await api.habitosGuardar({ ...(editId ? { id: editId } : {}), nombre, periodo: p, ...extra });
    if (r && r.ok === false) { msg(r.motivo); return false; }
    msg(''); cierraForm(); return true;
  }
  $('hb-guardar').onclick = () => guarda({});
  $('hb-nombre').addEventListener('keydown', e => { if (e.key === 'Enter') guarda({}); });
  $('hb-archivar').onclick = () => { const h = datos.habitos.find(x => x.id === editId); if (h) guarda({ archivado: !h.archivado }); };
  $('hb-borrar').onclick = async () => { // dos pulsaciones: la primera pide confirmación durante 3 s
    if (!editId) return;
    if (borrando !== editId) { borrando = editId; $('hb-borrar').textContent = '¿Borrar con su historial?'; clearTimeout(tBorrar); tBorrar = setTimeout(() => { borrando = null; $('hb-borrar').textContent = 'Borrar'; }, 3000); return; }
    const r = await api.habitosBorrar(editId); if (r && r.ok === false) msg(r.motivo); else cierraForm();
  };

  api.on('habitos', d => aplica(d && { ...d, hoy: undefined }));
  window.habitosCargar = carga; // el panel la llama al abrir la pestaña (recalcula «hoy» si pasó la medianoche)
  carga();
  const hoyLocal = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const revisaDia = () => { if (hoy && hoy !== hoyLocal()) carga(); }; // el panel está siempre abierto: pasada la medianoche «hoy» cambia
  setInterval(revisaDia, 6e4); window.addEventListener('focus', revisaDia);
})();
