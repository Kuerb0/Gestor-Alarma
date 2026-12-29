// Pestaña Hábitos: rejilla de 7 días (3 atrás, hoy y 3 adelante; ‹ › cambia de semana), clic izquierdo = hecho, clic derecho = saltar; formulario para crear y editar.
// La lógica de días, estados y racha está en habitos.js (global `Habitos`); el disco y la sincronización, en main.js (api.habitos*).
(() => {
  const $ = id => document.getElementById(id), api = window.api, H = window.Habitos;
  if (!api || !H || !$('hb-lista')) return;
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }, esc = s => String(s).replace(/[&<>"]/g, c => ESC[c]);
  const SEM = HB_SEM;
  let datos = null, hoy = '', editId = null, verArch = false, borrando = null, tBorrar = 0, tMsg = 0, sem = 0;

  function html() {
    const activos = datos.habitos.filter(h => !h.archivado), arch = datos.habitos.filter(h => h.archivado);
    let s = activos.length ? hbNav(sem) : '<div class="vacio">Aún no hay hábitos. Crea el primero con «+ Nuevo hábito».</div>';
    const desde = H.sumaDias(hoy, 7 * sem - HB_ATRAS);
    for (const h of activos) {
      s += htmlHabitoFila(h, datos.marcas, hoy, { editar: true, tarjeta: true, desde }); // el constructor de la fila es el mismo que usa el widget (graficos.js)
    }
    if (arch.length) {
      s += `<button class="btn-sec hb-verarch" aria-expanded="${verArch}">Archivados (${arch.length}) ${verArch ? '▴' : '▾'}</button>`;
      if (verArch) for (const h of arch) s += `<div class="hb-arch"><span class="hb-nom">${esc(h.nombre)}</span><button class="hb-ed" data-h="${esc(h.id)}" aria-label="Editar hábito archivado: ${esc(h.nombre)}" title="Editar">${HB_LAPIZ}</button></div>`;
    }
    return s;
  }
  const pinta = () => { if (datos) morph($('hb-lista'), html()); };
  function msg(t) { const m = $('hb-msg'); m.textContent = t || ''; clearTimeout(tMsg); if (t) tMsg = setTimeout(() => { m.textContent = ''; }, 4000); }
  function aplica(d) { if (!d) return; datos = { habitos: d.habitos || [], marcas: d.marcas || [] }; if (d.hoy) hoy = d.hoy; pinta(); }
  async function carga() { try { aplica(await api.habitosLeer()); } catch { msg('No se pudieron leer los hábitos'); } }

  // ---- clic izquierdo = hecho, derecho = saltar (el mismo clic otra vez lo quita); lo que no vale lo dice main.js
  async function marcar(b, e) {
    if (!b || !b.dataset.d || (b.classList.contains('hb-notoca') && b.dataset.d > hoy)) return; // un día pasado se corrige siempre, aunque no tocara
    const r = await api.habitosMarcar(b.dataset.h, b.dataset.d, e);
    if (r && r.ok === false) msg(r.motivo); else msg('');
  }
  $('hb-lista').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('hb-fl')) { sem = b.dataset.sem === '0' ? 0 : sem + +b.dataset.sem; return pinta(); }
    if (b.classList.contains('hb-d')) return marcar(b, 'ok');
    if (b.classList.contains('hb-ed')) return abreForm(b.dataset.h);
    if (b.classList.contains('hb-verarch')) { verArch = !verArch; pinta(); }
  });
  $('hb-lista').addEventListener('contextmenu', e => { const b = e.target.closest('.hb-d'); if (!b) return; e.preventDefault(); marcar(b, 'skip'); });

  // ---- formulario (crear y editar)
  SEM.forEach(([v, l]) => { const lab = document.createElement('label'), i = document.createElement('input'), sp = document.createElement('span'); lab.className = 'dia'; i.type = 'checkbox'; i.value = v; sp.textContent = l; lab.append(i, sp); $('hb-dias').append(lab); });
  const tipoUI = () => {
    const t = $('hb-tipo').value;
    $('hb-dias').hidden = t !== 'semana' && t !== 'semanas'; $('hb-cadan').hidden = t !== 'cada'; $('hb-cuotan').hidden = t !== 'cuota';
    $('hb-mes').hidden = t !== 'mes'; $('hb-mesd').hidden = t !== 'mesdia'; $('hb-semn').hidden = t !== 'semanas';
    $('hb-mesdia').disabled = $('hb-ultimo').checked;
  };
  $('hb-ultimo').addEventListener('change', tipoUI);
  $('hb-tipo').addEventListener('change', tipoUI);
  function cierraForm() { editId = null; borrando = null; clearTimeout(tBorrar); $('hb-form').hidden = true; $('hb-nuevo').hidden = false; }
  function abreForm(id) {
    const h = id && datos.habitos.find(x => x.id === id);
    editId = h ? h.id : null; borrando = null; $('hb-form').hidden = false; $('hb-nuevo').hidden = true;
    $('hb-nombre').value = h ? h.nombre : ''; $('hb-tipo').value = h ? h.periodo.tipo : 'diaria';
    const p = h ? h.periodo : {}, es = t => p.tipo === t;
    $('hb-dias').querySelectorAll('input').forEach(i => { i.checked = (es('semana') || es('semanas')) && p.dias.includes(+i.value); });
    $('hb-n').value = es('cada') ? p.n : 3; $('hb-cuota').value = es('cuota') ? p.n : 3;
    $('hb-ultimo').checked = es('mes') && p.dia === -1; $('hb-mesdia').value = es('mes') && p.dia > 0 ? p.dia : 1;
    $('hb-pos').value = es('mesdia') ? p.pos : 1; $('hb-diasem').value = es('mesdia') ? p.dia : 0;
    $('hb-ns').value = es('semanas') ? p.n : 2; $('hb-obj').value = h && h.objetivo ? h.objetivo : ''; tipoUI();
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
    if (t === 'cuota') return { tipo: 'cuota', n: Math.round(+$('hb-cuota').value) };
    if (t === 'mes') return { tipo: 'mes', dia: $('hb-ultimo').checked ? -1 : Math.round(+$('hb-mesdia').value) };
    if (t === 'mesdia') return { tipo: 'mesdia', pos: +$('hb-pos').value, dia: +$('hb-diasem').value };
    if (t === 'semanas') return { tipo: 'semanas', n: Math.round(+$('hb-ns').value), dias: [...$('hb-dias').querySelectorAll('input:checked')].map(i => +i.value) };
    return { tipo: 'diaria' };
  };
  async function guarda(extra) {
    const nombre = $('hb-nombre').value.trim(); if (!nombre) { msg('Pon un nombre'); return false; }
    const p = periodoForm();
    if ((p.tipo === 'semana' || p.tipo === 'semanas') && !p.dias.length) { msg('Elige al menos un día de la semana'); return false; }
    if (p.tipo === 'cada' && !(p.n >= 2 && p.n <= 365)) { msg('«Cada N días» va de 2 a 365'); return false; }
    if (p.tipo === 'cuota' && !(p.n >= 1 && p.n <= 7)) { msg('«Veces por semana» va de 1 a 7'); return false; }
    if (p.tipo === 'mes' && p.dia !== -1 && !(p.dia >= 1 && p.dia <= 31)) { msg('«Día del mes» va de 1 a 31'); return false; }
    if (p.tipo === 'semanas' && !(p.n >= 2 && p.n <= 52)) { msg('«Cada N semanas» va de 2 a 52'); return false; }
    const ob = $('hb-obj').value.trim(), objetivo = ob === '' ? null : Number(ob);
    if (objetivo !== null && !(Number.isInteger(objetivo) && objetivo >= 2 && objetivo <= 99)) { msg('La cantidad al día va de 2 a 99 (vacío = sí/no)'); return false; }
    const r = await api.habitosGuardar({ ...(editId ? { id: editId } : {}), nombre, periodo: p, objetivo, ...extra });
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
