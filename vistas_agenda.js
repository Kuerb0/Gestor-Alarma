// Vistas del widget Agenda al estilo de «Nothing Agenda» (móvil): Siguiente, Cuenta atrás, Cuentas atrás, Próximos, Libre, Reloj y Año.
// Funciones puras: reciben la agenda (r.agenda del canal «correo») y `ahora` (Date) y devuelven HTML. Sin colores en línea (CSP): todo va en clases (u-rojo…).
(raiz => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const p2 = n => String(n).padStart(2, '0'), hhmm = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const MODOS = [['eventos', 'Eventos'], ['horas', 'Horas'], ['siguiente', 'Siguiente'], ['cuenta', 'Cuenta atrás'], ['cuentas', 'Cuentas atrás'], ['proximos', 'Próximos'], ['libre', 'Libre'], ['reloj', 'Reloj'], ['anio', 'Año'], ['semana', 'Semana'], ['mes', 'Mes'], ['carga', 'Carga'], ['etiquetas', 'Etiquetas'], ['semanah', 'Semana en horas'], ['dias', 'Días']];
  const norm = s => String(s || '').trim().toLowerCase();
  // «Importante» = su categoría está entre las etiquetas marcadas en Alarmas; sin lista (o vacía) cuentan todos
  const importante = (ev, etiquetas) => !Array.isArray(etiquetas) || !etiquetas.length || esImportanteEtiqueta(ev) || ( etiquetas.some(t => [].concat((ev && ev.categorias && ev.categorias.length ? ev.categorias : ev && ev.categoria) || []).some(c => norm(c) === norm(t && t.nombre !== undefined ? t.nombre : t)))); // por etiqueta: cualquiera que CONTENGA alarma/atención (sin añadir nombres) o alguna marcada en Alarmas; sin lista cuentan todos
  const urgencia = dias => dias < 2 ? 'u-rojo' : dias < 5 ? 'u-naranja' : dias < 10 ? 'u-amarillo' : dias < 15 ? 'u-verde' : dias < 30 ? 'u-azul' : '';
  const lista = r => ((r && r.agenda) || []).map(e => ({ ...e, i: +new Date(e.inicio), f: +new Date(e.fin || e.inicio) })).filter(e => Number.isFinite(e.i)).map(e => ({ ...e, f: Math.max(e.f, e.i + 1) })).sort((a, b) => a.i - b.i);
  const dia0 = ms => { const d = new Date(ms); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const diasHasta = (e, ahora) => Math.max(0, Math.round((dia0(e.i) - dia0(+ahora)) / 864e5)); // días de calendario (HOY = 0)
  const dur = ms => { const m = Math.max(1, Math.ceil(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60; return d ? d + ' d' + (h ? ' ' + h + ' h' : '') : h ? h + ' h' + (mi ? ' ' + mi + ' min' : '') : mi + ' min'; };
  const fechaL = ms => new Date(ms).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  const vacio = t => `<div class="vacio">${t}</div>`;
  const sigue = (r, ahora) => lista(r).filter(e => !e.todoDia && e.f > +ahora); // con hora y sin terminar (el primero puede estar en curso)
  const futuros = (r, etiquetas, ahora) => lista(r).filter(e => e.f > +ahora && importante(e, etiquetas));
  const cifraDias = d => d === 0 ? 'HOY' : d === 1 ? 'MAÑANA' : d + ' DÍAS';
  const cuando = e => e.todoDia ? fechaL(e.i) + ' · todo el día' : fechaL(e.i) + ' · ' + hhmm(e.i);

  function htmlSiguiente(r, ahora = new Date()) {
    const e = sigue(r, ahora)[0]; if (!e) return vacio('Sin eventos próximos');
    const en = e.i <= +ahora, et = en ? 'AHORA · termina en ' + dur(e.f - +ahora) : 'EN ' + dur(e.i - +ahora);
    return `<div class="va"><div class="va-et">${esc(et)}</div><div class="va-big puntos">${hhmm(e.i)}</div><div class="va-t">${esc(e.titulo)}</div>${e.lugar ? `<div class="va-s">${esc(e.lugar)}</div>` : ''}</div>`;
  }
  function htmlCuentaAtras(r, etiquetas, ahora = new Date()) {
    const e = futuros(r, etiquetas, ahora)[0]; if (!e) return vacio('Sin eventos importantes');
    const d = diasHasta(e, ahora);
    return `<div class="va va-card ${urgencia(d)}"><div class="va-et">PRÓXIMO IMPORTANTE</div><div class="va-big puntos">${cifraDias(d)}</div><div class="va-t">${esc(e.titulo)}</div><div class="va-s">${esc(cuando(e))}</div></div>`;
  }
  function htmlCuentasAtras(r, etiquetas, ahora = new Date(), n = 3) {
    const l = futuros(r, etiquetas, ahora).slice(0, n); if (!l.length) return vacio('Sin eventos importantes');
    return l.map(e => { const d = diasHasta(e, ahora); return `<div class="va va-card va-mini ${urgencia(d)}"><div class="va-big puntos">${cifraDias(d)}</div><div class="va-t">${esc(e.titulo)}</div><div class="va-s">${esc(cuando(e))}</div></div>`; }).join('');
  }
  function htmlProximos(r, etiquetas, ahora = new Date(), n = 5) {
    const l = futuros(r, etiquetas, ahora).slice(0, n); if (!l.length) return vacio('Sin eventos importantes');
    return `<div class="va-lista">${l.map(e => { const d = diasHasta(e, ahora); return `<div class="va-p"><span class="va-d ${urgencia(d)}">${d === 0 ? 'HOY' : d === 1 ? 'MAÑ' : d + 'D'}</span><span class="va-h">${e.todoDia ? 'TODO' : hhmm(e.i)}</span><span class="va-t">${esc(e.titulo)}</span></div>`; }).join('')}</div>`;
  }
  function libreDe(r, ahora) { // estado libre/ocupado ahora: { en: ocupado, hasta: fin del bloque ocupado, sig: siguiente evento, lim: inicio del siguiente si es hoy }
    const l = lista(r).filter(e => !e.todoDia), now = +ahora, fin = dia0(now) + 864e5, en = l.filter(e => e.i <= now && e.f > now);
    let hasta = fin;
    if (en.length) { hasta = Math.max(...en.map(e => e.f)); for (let m = true; m;) { m = false; l.forEach(e => { if (e.i <= hasta && e.f > hasta) { hasta = e.f; m = true; } }); } } // fin de los eventos seguidos o solapados
    const sig = l.find(e => e.i > now && e.i >= (en.length ? hasta : 0));
    return { en: en.length > 0, hasta, sig, lim: !en.length && sig && sig.i < fin ? sig.i : 0 };
  }
  function htmlLibre(r, ahora = new Date()) {
    const { en, hasta, sig, lim } = libreDe(r, ahora), txt = en ? 'hasta las ' + hhmm(hasta) : lim ? 'hasta las ' + hhmm(lim) : 'el resto del día';
    return `<div class="va"><div class="va-et">AHORA</div><div class="va-big puntos${en ? ' va-ocupado' : ''}">${en ? 'OCUPADO' : 'LIBRE'}</div><div class="va-t">${txt}</div>${sig ? `<div class="va-s">SIGUIENTE · ${hhmm(sig.i)} · ${esc(sig.titulo)}</div>` : ''}</div>`;
  }
  function htmlReloj(r, ahora = new Date()) {
    const e = sigue(r, ahora)[0], f = ahora.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
    return `<div class="va"><div class="va-big va-reloj puntos">${p2(ahora.getHours())}:${p2(ahora.getMinutes())}</div><div class="va-et">${esc(f)}</div>${e ? `<div class="va-s">${e.i <= +ahora ? 'AHORA' : hhmm(e.i)} · ${esc(e.titulo)}</div>` : ''}</div>`;
  }
  function htmlAnio(ahora = new Date()) {
    const a = ahora.getFullYear(), n = Math.round((+new Date(a + 1, 0, 1) - +new Date(a, 0, 1)) / 864e5), hoy = Math.round((dia0(+ahora) - +new Date(a, 0, 1)) / 864e5) + 1;
    const pts = Array.from({ length: n }, (_, k) => `<i class="${k + 1 < hoy ? 'p' : k + 1 === hoy ? 'h' : 'f'}"></i>`).join('');
    return `<div class="va"><div class="va-big puntos">${Math.floor(hoy / n * 100)}%</div><div class="va-anio" role="img" aria-label="Día ${hoy} de ${n}">${pts}</div><div class="va-et">DÍA ${hoy} DE ${n} · ${a}</div></div>`;
  }
  // ---- Semana, Mes, Carga, Etiquetas, Semana en horas y Días (de «Nothing Agenda»). Festivos de Madrid (Holidays.kt) 2026-2027; las 2 locales de 2027 aún no se han publicado
  const FESTIVOS = {
    '2026-01-01': 'Año Nuevo', '2026-01-06': 'Reyes', '2026-04-02': 'Jueves Santo', '2026-04-03': 'Viernes Santo', '2026-05-01': 'Día del Trabajo', '2026-05-02': 'Comunidad de Madrid', '2026-05-15': 'San Isidro',
    '2026-08-15': 'Asunción', '2026-10-12': 'Fiesta Nacional', '2026-11-02': 'Todos los Santos', '2026-11-09': 'Almudena', '2026-12-07': 'Constitución', '2026-12-08': 'Inmaculada', '2026-12-25': 'Navidad',
    '2027-01-01': 'Año Nuevo', '2027-01-06': 'Reyes', '2027-03-19': 'San José', '2027-03-25': 'Jueves Santo', '2027-03-26': 'Viernes Santo', '2027-05-01': 'Día del Trabajo', '2027-08-16': 'Asunción',
    '2027-10-12': 'Fiesta Nacional', '2027-11-01': 'Todos los Santos', '2027-12-06': 'Constitución', '2027-12-08': 'Inmaculada', '2027-12-25': 'Navidad' };
  const HEX = /^#[0-9a-f]{6}$/i, cd = e => HEX.test(e.color) ? ` data-c="${e.color}"` : '', clave = ms => { const d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const diaK = (ahora, k) => +new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + k), sigDia = D => dia0(D + 30 * 36e5); // +30 h cae siempre en el día siguiente (cambios de hora)
  const delDia = (l, D) => l.filter(e => e.i < sigDia(D) && e.f > D);
  const abrev = ms => new Date(ms).toLocaleDateString('es-ES', { weekday: 'short' }).replace(/\./g, '').toUpperCase();
  const puntos = (l, max) => l.slice(0, max).map(e => `<i${cd(e)}></i>`).join('') + (l.length > max ? '<b>+</b>' : '');
  const celdas = (n, tot, cl = '') => Array.from({ length: tot }, (_, k) => `<i class="${k < n ? 'on' + cl : ''}"></i>`).join('');
  const rango = o => { const h0 = Number.isInteger(o.h0) ? Math.min(Math.max(o.h0, 0), 22) : 8, h1 = Number.isInteger(o.h1) ? Math.min(Math.max(o.h1, h0 + 2), 24) : 20; return [h0, h1]; };
  function htmlSemana(r, ahora = new Date()) {
    const l = lista(r), filas = Array.from({ length: 7 }, (_, k) => { const D = diaK(ahora, k), ev = delDia(l, D), f = FESTIVOS[clave(D)];
      return `<div class="va-sd${k ? '' : ' hoy'}${f ? ' fest' : ''}"${f ? ` title="${esc(f)}"` : ''}><span class="va-dn">${abrev(D)}</span><span class="va-dd puntos">${new Date(D).getDate()}</span><span class="va-pts">${puntos(ev, 6)}</span><span class="va-n">${ev.length || ''}</span></div>`; });
    return `<div class="va-sem">${filas.join('')}</div>`;
  }
  function htmlMes(r, ahora = new Date()) {
    const l = lista(r), y = ahora.getFullYear(), m = ahora.getMonth(), n = new Date(y, m + 1, 0).getDate(), off = (new Date(y, m, 1).getDay() + 6) % 7, hoy = ahora.getDate();
    const cab = 'LMXJVSD'.split('').map(c => `<b class="va-ms">${c}</b>`).join(''), vac = '<span class="va-mv"></span>'.repeat(off);
    const dias = Array.from({ length: n }, (_, k) => { const D = +new Date(y, m, k + 1), ev = delDia(l, D), f = FESTIVOS[clave(D)];
      return `<span class="va-mc${k + 1 === hoy ? ' hoy' : ''}${f ? ' fest' : ''}"${f ? ` title="${esc(f)}"` : ''}><em>${k + 1}</em><span class="va-pts">${puntos(ev, 3)}</span></span>`; }).join('');
    const nom = new Date(y, m, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).toUpperCase();
    return `<div class="va"><div class="va-et">${esc(nom)}</div><div class="va-mes">${cab}${vac}${dias}</div></div>`;
  }
  const horasOcupadas = (ev, D) => { let t = 0, fin = D; ev.filter(e => !e.todoDia).map(e => [Math.max(e.i, D), Math.min(e.f, sigDia(D))]).sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { a = Math.max(a, fin); if (b > a) { t += b - a; fin = b; } }); return t / 36e5; }; // los solapes no se cuentan dos veces
  function htmlCarga(r, ahora = new Date()) {
    const l = lista(r), filas = Array.from({ length: 7 }, (_, k) => { const D = diaK(ahora, k), h = horasOcupadas(delDia(l, D), D);
      return `<div class="va-cr${k ? '' : ' hoy'}"><span class="va-dn">${abrev(D)}</span><span class="va-bar">${celdas(h > 0 ? Math.min(12, Math.max(1, Math.round(h))) : 0, 12, h > 8 ? ' mucho' : '')}</span><span class="va-n">${String(Math.round(h * 10) / 10).replace('.', ',')} h</span></div>`; });
    return `<div class="va"><div class="va-et">HORAS OCUPADAS · 7 DÍAS</div><div class="va-car">${filas.join('')}</div></div>`;
  }
  function htmlEtiquetas(r, ahora = new Date()) {
    const D = diaK(ahora, 0), l = lista(r).filter(e => e.f > D && e.i < diaK(ahora, 30)), g = new Map(), cats = (r && r.categorias) || [];
    l.forEach(e => { const k = norm(e.categoria), x = g.get(k) || { nombre: String(e.categoria || '').trim() || 'Sin etiqueta', n: 0, color: null }; x.n++; x.color = x.color || (HEX.test(e.color) ? e.color : (cats.find(c => norm(c.nombre) === k) || {}).color || null); g.set(k, x); });
    if (!g.size) return vacio('Sin eventos en 30 días');
    const v = [...g.values()].sort((a, b) => b.n - a.n), max = v[0].n;
    return `<div class="va"><div class="va-et">EVENTOS POR ETIQUETA · 30 DÍAS</div><div class="va-etq">${v.map(x => `<div class="va-er"><span class="va-en"><i class="va-pt"${HEX.test(x.color) ? ` data-c="${x.color}"` : ''}></i>${esc(x.nombre)}</span><span class="va-bar">${celdas(Math.max(1, Math.round(x.n / max * 10)), 10)}</span><span class="va-n">${x.n}</span></div>`).join('')}</div></div>`;
  }
  // ---- Agenda por columnas (estilo «Nothing Agenda» del móvil). Funciones puras de texto:
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const nDias = n => Number.isInteger(n) && n >= 1 && n <= 7 ? n : 3; // nº de días de la agenda: entero 1-7 (por defecto 3); lo usan main.js (cfgWidget), el selector y las vistas
  const textoRango = (D, n) => { const a = new Date(D), z = new Date(D + (n - 1) * 864e5 + 12 * 36e5); // «2-4 DIC», «30 NOV-2 DIC» y, de un solo día, «MIÉ 2 DIC» (+12 h: a salvo de los cambios de hora)
    return n <= 1 ? abrev(D) + ' ' + a.getDate() + ' ' + MES[a.getMonth()] : a.getMonth() === z.getMonth() ? a.getDate() + '-' + z.getDate() + ' ' + MES[z.getMonth()] : a.getDate() + ' ' + MES[a.getMonth()] + '-' + z.getDate() + ' ' + MES[z.getMonth()]; };
  const rangoHorario = (i, f) => hhmm(i) + '-' + hhmm(f);
  const duracion = ms => { const m = Math.round(ms / 6e4); return m <= 0 ? '' : m < 60 ? m + ' MIN' : m % 60 ? Math.floor(m / 60) + ' H ' + m % 60 : m / 60 + ' H'; }; // «45 MIN», «2 H», «1 H 30»
  // qué líneas lleva una banda según su alto en % de la columna (una hora mide 48 px por defecto): 't' título, 'r' rango horario, 'd' duración; menos de 20 px = solo título
  const lineasBanda = (hPct, altoPx = 576) => { const px = hPct / 100 * altoPx; return px < 34 ? ['t'] : px < 48 ? ['t', 'r'] : ['t', 'r', 'd']; };
  const textoBanda = (e, hPct, altoPx) => { const L = lineasBanda(hPct, altoPx); return `<span class="tt">${esc(e.titulo)}</span>` + (L.includes('r') ? `<span class="s r">${rangoHorario(e.i, e.f)}</span>` : '') + (L.includes('d') && duracion(e.f - e.i) ? `<span class="s d">${duracion(e.f - e.i)}</span>` : ''); };
  const vivoDe = e => { const T = raiz.Tiempo || (typeof require !== 'undefined' ? require('./tiempo') : null); const c = HEX.test(e.color) ? T.vivo(e.color) : '#3a3a3a'; return { c, k: T.tinta(c) }; }; // color sólido de la banda (como el móvil; sin color, gris) y su tinta
  // n columnas de día con las horas h0–h1, desde el día `o.dia` (flechas): reutiliza .wh/.wh-b del modo «horas» (colorea() les pone las posiciones); los solapados se reparten en columnas dentro del día
  function htmlColumnas(r, ahora, n, o) {
    const l = lista(r), [h0, h1] = rango(o), nh = h1 - h0, pc = h => ((h - h0) / nh * 100).toFixed(3), now = +ahora;
    const tope = Math.max(0, ((r && r.dias) || 14) - n), sel = Math.min(Math.max(Number.isInteger(o.dia) ? o.dia : 0, 0), tope);
    const rej = Array.from({ length: nh }, (_, k) => `<div class="wh-l" data-y="${pc(h0 + k)}"></div>`).join('');
    const etiq = Array.from({ length: nh }, (_, k) => `<div class="wh-l" data-y="${pc(h0 + k)}"><span class="wh-h">${p2(h0 + k)}</span></div>`).join('');
    let cab = '<span></span>', td = '<span></span>', hayTd = false, cols = `<div class="wh va-hl" data-nh="${nh}">${etiq}</div>`;
    for (let k = 0; k < n; k++) {
      const D = diaK(ahora, sel + k), hoy = sel + k === 0, f = FESTIVOS[clave(D)], con = delDia(l, D).filter(e => !e.todoDia).map(e => ({ ...e, s: Math.max(h0, (e.i - D) / 36e5), t: Math.min(h1, (e.f - D) / 36e5) })).filter(e => e.t > e.s);
      let fin = -1, col = [], grupo = []; const grupos = [];
      con.forEach(e => { if (e.s >= fin) { grupos.push(grupo); grupo = []; col = []; fin = -1; } let c = col.findIndex(x => x <= e.s); if (c < 0) c = col.length; col[c] = e.t; e.c = c; grupo.push(e); fin = Math.max(fin, e.t); });
      grupos.push(grupo); grupos.forEach(g => { const m = Math.max(1, ...g.map(e => e.c + 1)); g.forEach(e => e.m = m); });
      const bl = con.map(e => { const v = vivoDe(e), hp = (e.t - e.s) / nh * 100, enCurso = e.i <= now && e.f > now;
        return `<div class="wh-b${e.f < now ? ' pas' : ''}${enCurso ? ' cur' : ''}${hp < 4.2 ? ' corto' : ''}" data-c="${v.c}" data-k="${v.k}" data-y="${pc(e.s)}" data-h="${hp.toFixed(3)}" data-x="${(e.c / e.m * 100).toFixed(3)}" data-w="${(100 / e.m).toFixed(3)}" title="${esc(rangoHorario(e.i, e.f) + ' · ' + e.titulo)}"><div class="wh-in">${textoBanda(e, hp, nh * 48)}</div></div>`; }).join('');
      const dia = delDia(l, D).filter(e => e.todoDia).map(e => { const v = vivoDe(e); return `<div class="va-td" data-c="${v.c}" data-k="${v.k}" title="${esc(e.titulo)}">${esc(e.titulo)}</div>`; }).join(''); hayTd = hayTd || !!dia; td += `<div class="va-tdc">${dia}</div>`; // eventos de todo el día: fila de chips entre la cabecera y las horas
      const nowH = (now - D) / 36e5, ya = hoy && nowH >= h0 && nowH <= h1 ? `<div class="wh-ya" data-y="${pc(nowH)}"></div>` : '';
      cab += `<span class="va-ch${hoy ? ' hoy' : ''}${f ? ' fest' : ''}"${f ? ` title="${esc(f)}"` : ''}>${hoy ? 'HOY' : abrev(D)} <b>${new Date(D).getDate()}</b></span>`;
      cols += `<div class="wh va-hc${hoy ? ' hoy' : ''}" data-nh="${nh}" role="img" aria-label="${esc(fechaL(D))}, de ${h0} a ${h1} h">${rej}${bl}${ya}</div>`;
    }
    const nav = `<span class="va-nv"><button class="fr-b" data-d="-1" aria-label="Día anterior"${sel ? '' : ' disabled'}>‹</button><button class="fr-b" data-d="1" aria-label="Día siguiente"${sel < tope ? '' : ' disabled'}>›</button></span>`;
    return `<div class="va-cab"><span class="va-rg${n < 2 ? ' va-rg1' : ''}" aria-live="polite">${textoRango(diaK(ahora, sel), n)}</span>${nav}</div><div class="va-hg va-n${n}">${cab}${hayTd ? td : ''}${cols}</div>`;
  }
  const htmlSemanaHoras = (r, o, ahora = new Date()) => htmlColumnas(r, ahora, 7, o);
  const htmlDias = (r, o, ahora = new Date()) => htmlColumnas(r, ahora, nDias(o.ndias), o);
  // ---- Widget Alarmas: copia de «Nothing Agenda» (Store.kt isImportant). Su ÚNICA fuente es la agenda de Outlook: cuenta todo evento cuya etiqueta (minúsculas, sin tildes) CONTIENE «alarma» o «atencion».
  const ETIQUETAS_IMPORTANTES = ['alarma', 'atencion'], NUM_EVENTOS = [3, 5, 8], numEventos = n => NUM_EVENTOS.includes(n) ? n : 5; // cuántos eventos enseña el widget Alarmas
  const sinTildes = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esImportanteEtiqueta = ev => [].concat((ev && ev.categorias) || (ev && ev.categoria) || []).some(c => ETIQUETAS_IMPORTANTES.some(k => sinTildes(c).includes(k)));
  const esSocialTodoDia = ev => !!(ev && ev.todoDia) && [].concat(ev.categorias || ev.categoria || []).some(c => sinTildes(c).includes('social')); // cumpleaños y similares: entran al widget y se dibujan redondos
  // próximos eventos con etiqueta (o sociales de todo el día): sin terminar (los de hoy y los en curso entran), por inicio, hasta o.dias días (364) y como mucho o.n (3/5/8)
  function eventosAlarmas(r, ahora = new Date(), o = {}) {
    const now = +ahora, n = o.todos ? 30 : numEventos(o.n), lim = now + (o.dias > 0 ? o.dias : 364) * 864e5;
    const solo = o.solo === 'atencion' ? e => [].concat(e.categorias || e.categoria || []).some(c => sinTildes(c).includes('atencion')) : e => esImportanteEtiqueta(e) || esSocialTodoDia(e); // «solo Atención»: nada de Alarma ni sociales
    return lista(r).filter(e => e.f > now && e.i < lim && solo(e)).slice(0, n);
  }
  // tarjeta «Cuentas atrás»: color por días, cifra («7» + DÍAS, MAÑANA, HOY), cuenta atrás en vivo con menos de 24 h y AHORA si está en curso; el de todo el día no cuenta horas
  function tarjetaAlarma(e, ahora = new Date()) {
    const T = raiz.Tiempo || require('./tiempo'), now = +ahora, d = diasHasta(e, ahora), curso = !e.todoDia && e.i <= now, vivo = !e.todoDia && !curso && e.i - now < 864e5, col = curso ? '#d71921' : T.urgenciaDias(d) || '#cfcfcf';
    const grande = curso ? 'AHORA' : vivo ? T.formatear(e.i - now, false, 'adaptativo') : d === 0 ? 'HOY' : d === 1 ? 'MAÑANA' : String(d), corto = curso || vivo || d <= 1;
    const tinte = curso || d < 2 ? 26 : d < 5 ? 20 : d < 10 ? 14 : d < 15 ? 10 : 6; // % de color de urgencia en el fondo de la fila: más rojo cuanto más cerca
    return { col, ink: T.tinta(col), grande, etiq: corto ? '' : 'DÍAS', corto, fecha: textoRango(dia0(e.i), 1), tinte };
  }
  const firmaAlarmasEv = (r, o, ahora = new Date()) => (r ? eventosAlarmas(r, ahora, o).map(e => e.i + '|' + e.titulo + (e.i <= +ahora ? 'a' : '')).join() : '') + '|' + !r; // cambia si cambian los eventos visibles o uno entra en curso
  function htmlAlarmasEv(r, o = {}, ahora = new Date()) {
    if (!r) return '<div class="vacio esq">Cargando…<i></i><i></i><i></i></div>'; if (!r.ok) return vacio('Agenda no disponible');
    const l = eventosAlarmas(r, ahora, o); if (!l.length) return vacio(o.solo === 'atencion' ? 'Sin eventos con etiqueta Atención' : 'Sin eventos con etiqueta alarma/atención');
    return `<div class="wa-lista">${l.map(e => { const t = tarjetaAlarma(e, ahora), v = vivoDe(e), cat = [].concat(e.categorias || e.categoria || [])[0] || ''; // barra y píldora llevan el color de la etiqueta; la fila, el tinte de la urgencia
      return `<div class="wa-f" data-cu="${t.col}" data-ti="${t.tinte}" data-c="${v.c}" data-k="${v.k}" title="${esc(e.titulo)}"><span class="wa-n"><span class="wa-cn">${esc(e.titulo)}</span><span class="wa-s">${cat ? `<span class="wa-pil">${esc(cat)}</span>` : ''}<span class="wa-cf">${t.fecha}</span></span></span><span class="wa-d"><span class="wa-cg${t.corto ? ' corto' : ''}">${esc(t.grande)}</span><span class="wa-cl">${t.etiq}</span></span></div>`; }).join('')}</div>`;
  }
  function ticAlarmasEv(el, r, o, ahora = new Date()) { // actualiza en su sitio cifra, etiqueta y color (el orden y el nº ya los vigila firmaAlarmasEv)
    const l = r ? eventosAlarmas(r, ahora, o) : [];
    el.querySelectorAll('.wa-f').forEach((c, k) => {
      if (!l[k]) return; const t = tarjetaAlarma(l[k], ahora), g = c.querySelector('.wa-cg'), b = c.querySelector('.wa-cl');
      if (g.textContent !== t.grande) g.textContent = t.grande; g.classList.toggle('corto', t.corto); if (b.textContent !== t.etiq) b.textContent = t.etiq;
      c.style.setProperty('--cu', t.col); c.style.setProperty('--ti', t.tinte + '%');
    });
  }
  // ---- Widgets mini (cuadrados, una cifra protagonista) de «Nothing Agenda». datos = { correo, meteo, ciudad, tareas, etiquetas, leido (ms de la última lectura de agenda), abre (campo de «+» abierto) }
  const MINIS = [['siguiente2', 'Mini siguiente (2×1)'], ['dias', 'Mini días'], ['min', 'Siguiente (min)'], ['hoy', 'Eventos de hoy'], ['libre', 'Libre / Ocupado'], ['dia', 'Día de hoy'], ['carga', 'Carga de hoy'],
    ['festivo', 'Próximo festivo'], ['semana', 'Semana del año'], ['sync', 'Sincronizar'], ['tareas', 'Tareas pendientes'], ['tarea', 'Tarea suelta'], ['temp', 'Temperatura'], ['paraguas', '¿Paraguas?']];
  const semanaISO = d => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7)); return Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); }; // el jueves de la semana decide el año
  const fechaK = k => +new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
  const proxFestivo = ahora => { const D = dia0(+ahora), k = Object.keys(FESTIVOS).sort().find(k => fechaK(k) >= D); return k ? { d: Math.round((fechaK(k) - D) / 864e5), nombre: FESTIVOS[k] } : null; };
  const lluviaEn = (m, desde, hasta) => { // máx. % de lluvia por horas entre dos instantes de hoy (con su hora); mx -1 = sin datos
    const D = dia0(desde); let mx = -1, pico = 0;
    ((m && m.horas) || []).forEach(h => { const t = D + (parseInt(h.hora, 10) || 0) * 36e5; if (t + 36e5 > desde && t < Math.max(hasta, desde + 1) && h.lluvia > mx) { mx = h.lluvia; pico = Math.max(t, desde); } });
    return { mx, pico };
  };
  const ciudadMeteo = d => { const l = (d.meteo && d.meteo.lista) || [], e = l.find(x => x.clave === d.ciudad) || l[0]; return e && e.r && e.r.ok ? e.r : null; };
  function infoParaguas(l, m, ahora) { // SÍ si la lluvia llega al 40 % en las horas de los eventos que quedan hoy (sin eventos, hasta las 22 h)
    const now = +ahora, D = dia0(now), fin = D + 864e5, ev = l.filter(e => !e.todoDia && e.f > now && e.i < fin);
    if (!m) return { s: 'x', pct: -1 };
    if (!ev.length) { const o = lluviaEn(m, now, Math.max(D + 22 * 36e5, now + 36e5)); return o.mx < 0 ? { s: 'x', pct: -1 } : { s: o.mx >= 40 ? 'si' : 'no', pct: o.mx, al: o.pico, hoy: true }; }
    let w = null; ev.forEach(e => { const o = lluviaEn(m, Math.max(e.i, now), Math.min(e.f, fin)); if (o.mx >= 0 && (!w || o.mx > w.pct)) w = { pct: o.mx, e }; });
    return w ? { s: w.pct >= 40 ? 'si' : 'no', pct: w.pct, e: w.e } : { s: 'x', pct: -1 };
  }
  function htmlMini(que, d = {}, ahora = new Date()) {
    const r = d.correo, ok = !!(r && r.ok), now = +ahora, D = dia0(now), l = ok ? lista(r) : [];
    const M = (et, big, sub = '', cls = '', extra = '') => `<div class="mini mini-${que}${cls ? ' ' + cls : ''}"><div class="mini-et">${esc(et)}</div><div class="mini-big puntos${String(big).length > 5 || /^[A-ZÁÉÍÓÚÑ]{5}$/.test(big) ? ' mini-l' : ''}">${esc(big)}</div><div class="mini-s">${esc(sub)}</div>${extra}</div>`;
    const sin = (et, sub = 'Sin datos') => M(et, '—', sub), pg = n => `<progress class="mini-pg" max="100" value="${Math.round(n)}"></progress>`;
    const sg = l.filter(e => !e.todoDia && e.f > now)[0], coma = n => String(Math.round(n * 10) / 10).replace('.', ',');
    if (que === 'siguiente2') return !ok ? sin('SIGUIENTE') : !sg ? sin('SIGUIENTE', 'Sin eventos') : M(sg.i <= now ? 'AHORA' : 'SIGUIENTE', hhmm(sg.i), sg.titulo);
    if (que === 'dias') { const e = ok && futuros(r, d.etiquetas, ahora)[0]; if (!e) return sin('PRÓXIMO IMPORTANTE', ok ? 'Sin eventos' : undefined); const n = diasHasta(e, ahora); return M('PRÓXIMO IMPORTANTE', n === 0 ? 'HOY' : n, (n ? 'días · ' : '') + e.titulo, urgencia(n)); }
    if (que === 'min') {
      if (!ok || !sg) return sin('SIGUIENTE', ok ? 'Nada' : undefined);
      if (sg.i <= now) return M('SIGUIENTE', 'AHORA', 'hasta las ' + hhmm(sg.f), 'mini-rojo');
      const m = Math.ceil((sg.i - now) / 6e4);
      return M('SIGUIENTE', m < 60 ? m + "'" : diasHasta(sg, ahora) < 1 ? Math.floor(m / 60) + 'H' + (m % 60 ? p2(m % 60) : '') : abrev(sg.i), hhmm(sg.i) + ' · ' + sg.titulo, m <= 10 ? 'mini-rojo' : '');
    }
    if (que === 'hoy') { if (!ok) return sin('HOY'); const ev = delDia(l, D).filter(e => !e.todoDia), q = ev.filter(e => e.f > now).length; return M('HOY', q, q ? 'quedan de ' + ev.length : ev.length ? 'libre el resto del día' : 'sin eventos'); }
    if (que === 'libre') { if (!ok) return sin('AHORA'); const { en, hasta, lim } = libreDe(r, ahora); return M('AHORA', en ? 'OCUPADO' : 'LIBRE', en ? 'hasta las ' + hhmm(hasta) : lim ? 'hasta las ' + hhmm(lim) : 'resto del día', en ? 'mini-rojo' : 'mini-verde'); }
    if (que === 'dia') { const f = FESTIVOS[clave(now)], pc = (now - D) / (sigDia(D) - D) * 100; return M(abrev(now) + ' · ' + ahora.toLocaleDateString('es-ES', { month: 'long' }).toUpperCase(), ahora.getDate(), f || Math.floor(pc) + '% del día', ahora.getDay() === 0 || f ? 'mini-rojo' : '', pg(pc)); }
    if (que === 'carga') return !ok ? sin('CARGA DE HOY') : M('CARGA DE HOY', coma(horasOcupadas(delDia(l, D), D)), 'horas ocupadas');
    if (que === 'festivo') { const f = proxFestivo(ahora); return f ? M('PRÓXIMO FESTIVO', f.d === 0 ? 'HOY' : f.d, (f.d ? 'días · ' : '') + f.nombre) : sin('PRÓXIMO FESTIVO'); }
    if (que === 'semana') { const a = ahora.getFullYear(), n = Math.round((+new Date(a + 1, 0, 1) - +new Date(a, 0, 1)) / 864e5), h = Math.round((D - +new Date(a, 0, 1)) / 864e5) + 1; return M('SEMANA', semanaISO(ahora), Math.floor(h / n * 100) + '% del año ' + a, '', pg(h / n * 100)); }
    if (que === 'sync') {
      if (!Number.isFinite(d.leido)) return sin('SINCRONIZAR', 'clic: actualizar');
      const m = Math.max(0, Math.floor((now - d.leido) / 6e4)), hace = m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h' : Math.floor(m / 1440) + ' d';
      return M('SINCRONIZADO', m < 1 ? 'AHORA' : m < 60 ? m + "'" : m < 1440 ? Math.floor(m / 60) + 'H' : Math.floor(m / 1440) + 'D', (m < 1 ? '' : 'hace ' + hace + ' · ') + 'clic: actualizar', 'mini-clic');
    }
    const pend = Array.isArray(d.tareas) ? d.tareas.filter(t => !t.hecha).sort((a, b) => (a.fecha ? (b.fecha ? String(a.fecha).localeCompare(b.fecha) : -1) : b.fecha ? 1 : 0) || String(a.creada).localeCompare(String(b.creada))) : null;
    if (que === 'tareas') return !pend ? sin('TAREAS') : M('TAREAS', pend.length, 'pendientes', '', d.abre ? '<input id="mini-texto" class="campo" maxlength="200" aria-label="Nueva tarea" placeholder="Nueva tarea…" autocomplete="off">' : '<button class="mini-mas" aria-label="Añadir tarea">+</button>');
    if (que === 'tarea') return !pend ? sin('TAREA') : !pend.length ? sin('TAREA', 'Sin pendientes') : `<div class="mini mini-tarea"><div class="mini-et">TAREA${pend.length > 1 ? ' · +' + (pend.length - 1) : ''}</div><div class="wt-f mini-tf" data-id="${esc(pend[0].id)}"><button class="wt-c" aria-pressed="false" aria-label="Marcar como hecha"></button><span class="mini-tx">${esc(pend[0].texto)}</span></div></div>`;
    const m = ciudadMeteo(d);
    if (que === 'temp') { if (!m) return sin('TEMPERATURA'); const h = (m.horas || []).find(x => parseInt(x.hora, 10) === ahora.getHours()); return M((m.lugar && m.lugar.nombre || 'TEMPERATURA').toUpperCase(), Math.round(m.actual.temp) + '°', 'lluvia ' + Math.round(h ? h.lluvia : (m.dias[0] && m.dias[0].lluvia) || 0) + '%'); }
    if (que === 'paraguas') {
      const u = infoParaguas(l, m, ahora); if (u.s === 'x') return sin('¿PARAGUAS?');
      const cuando = u.e ? (u.e.i <= now ? 'ahora' : 'a las ' + hhmm(u.e.i)) : u.al <= now ? 'ahora' : 'a las ' + hhmm(u.al);
      return M('¿PARAGUAS?', u.s === 'si' ? 'SÍ' : 'NO', u.s === 'si' ? u.pct + '% ' + cuando : 'máx ' + u.pct + '%' + (u.hoy ? ' hasta las 22' : ' en tus eventos'), u.s === 'si' ? 'mini-azul' : '');
    }
    return sin(String(que).toUpperCase());
  }
  // Despacho común del widget y de la galería: los modos nuevos van aquí; 'eventos' y 'horas' siguen en graficos.js (htmlAgenda)
  function htmlAgendaModo(r, o = {}, etiquetas, ahora = new Date()) {
    const m = o.modo, n = o.n === 3 ? 3 : 5;
    if (m === 'reloj') return htmlReloj(r, ahora);
    if (m === 'anio') return htmlAnio(ahora);
    if (!['siguiente', 'cuenta', 'cuentas', 'proximos', 'libre', 'semana', 'mes', 'carga', 'etiquetas', 'semanah', 'dias'].includes(m)) return htmlAgenda(r, o, ahora);
    if (!r || !r.ok) return vacio('Agenda no disponible');
    if (m === 'semana') return htmlSemana(r, ahora); if (m === 'mes') return htmlMes(r, ahora); if (m === 'carga') return htmlCarga(r, ahora); if (m === 'etiquetas') return htmlEtiquetas(r, ahora);
    if (m === 'semanah') return htmlSemanaHoras(r, o, ahora); if (m === 'dias') return htmlDias(r, o, ahora);
    return m === 'siguiente' ? htmlSiguiente(r, ahora) : m === 'cuenta' ? htmlCuentaAtras(r, etiquetas, ahora) : m === 'cuentas' ? htmlCuentasAtras(r, etiquetas, ahora, n) : m === 'proximos' ? htmlProximos(r, etiquetas, ahora, n) : htmlLibre(r, ahora);
  }
  const API = { ETIQUETAS_IMPORTANTES, NUM_EVENTOS, numEventos, esImportanteEtiqueta, esSocialTodoDia, eventosAlarmas, tarjetaAlarma, firmaAlarmasEv, htmlAlarmasEv, ticAlarmasEv, MINIS, htmlMini, semanaISO, proxFestivo, infoParaguas, MODOS, importante, urgencia, htmlSiguiente, htmlCuentaAtras, htmlCuentasAtras, htmlProximos, htmlLibre, htmlReloj, htmlAnio, htmlSemana, htmlMes, htmlCarga, htmlEtiquetas, htmlSemanaHoras, htmlDias, nDias, textoRango, rangoHorario, duracion, lineasBanda, textoBanda, vivoDe, FESTIVOS, htmlAgendaModo };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.VistasAg = API;
})(typeof window !== 'undefined' ? window : globalThis);
