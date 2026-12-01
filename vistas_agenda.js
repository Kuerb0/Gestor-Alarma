// Vistas del widget Agenda al estilo de «Nothing Agenda» (móvil): Siguiente, Cuenta atrás, Cuentas atrás, Próximos, Libre, Reloj y Año.
// Funciones puras: reciben la agenda (r.agenda del canal «correo») y `ahora` (Date) y devuelven HTML. Sin colores en línea (CSP): todo va en clases (u-rojo…).
(raiz => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const p2 = n => String(n).padStart(2, '0'), hhmm = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const MODOS = [['eventos', 'Eventos'], ['horas', 'Horas'], ['siguiente', 'Siguiente'], ['cuenta', 'Cuenta atrás'], ['cuentas', 'Cuentas atrás'], ['proximos', 'Próximos'], ['libre', 'Libre'], ['reloj', 'Reloj'], ['anio', 'Año'], ['semana', 'Semana'], ['mes', 'Mes'], ['carga', 'Carga'], ['etiquetas', 'Etiquetas'], ['semanah', 'Semana en horas'], ['dias', 'Días']];
  const norm = s => String(s || '').trim().toLowerCase();
  // «Importante» = su categoría está entre las etiquetas marcadas en Alarmas; sin lista (o vacía) cuentan todos
  const importante = (ev, etiquetas) => !Array.isArray(etiquetas) || !etiquetas.length || etiquetas.some(t => norm(t && t.nombre !== undefined ? t.nombre : t) === norm(ev && ev.categoria));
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
  function htmlLibre(r, ahora = new Date()) {
    const l = lista(r).filter(e => !e.todoDia), now = +ahora, fin = dia0(now) + 864e5, en = l.filter(e => e.i <= now && e.f > now);
    let hasta = fin;
    if (en.length) { hasta = Math.max(...en.map(e => e.f)); for (let m = true; m;) { m = false; l.forEach(e => { if (e.i <= hasta && e.f > hasta) { hasta = e.f; m = true; } }); } } // fin de los eventos seguidos o solapados
    const sig = l.find(e => e.i > now && e.i >= (en.length ? hasta : 0)), lim = !en.length && sig && sig.i < fin ? sig.i : 0;
    const txt = en.length ? 'hasta las ' + hhmm(hasta) : lim ? 'hasta las ' + hhmm(lim) : 'el resto del día';
    return `<div class="va"><div class="va-et">AHORA</div><div class="va-big puntos${en.length ? ' va-ocupado' : ''}">${en.length ? 'OCUPADO' : 'LIBRE'}</div><div class="va-t">${txt}</div>${sig ? `<div class="va-s">SIGUIENTE · ${hhmm(sig.i)} · ${esc(sig.titulo)}</div>` : ''}</div>`;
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
  // n columnas de día con las horas h0–h1: reutiliza .wh/.wh-b del modo «horas» (colorea() les pone las posiciones); los solapados se reparten en columnas dentro del día
  function htmlColumnas(r, ahora, n, o) {
    const l = lista(r), [h0, h1] = rango(o), nh = h1 - h0, pc = h => ((h - h0) / nh * 100).toFixed(3), now = +ahora;
    const rej = Array.from({ length: nh }, (_, k) => `<div class="wh-l" data-y="${pc(h0 + k)}"></div>`).join('');
    const etiq = Array.from({ length: nh }, (_, k) => `<div class="wh-l" data-y="${pc(h0 + k)}"><span class="wh-h">${p2(h0 + k)}</span></div>`).join('');
    let cab = '<span></span>', cols = `<div class="wh va-hl" data-nh="${nh}">${etiq}</div>`;
    for (let k = 0; k < n; k++) {
      const D = diaK(ahora, k), f = FESTIVOS[clave(D)], con = delDia(l, D).filter(e => !e.todoDia).map(e => ({ ...e, s: Math.max(h0, (e.i - D) / 36e5), t: Math.min(h1, (e.f - D) / 36e5) })).filter(e => e.t > e.s);
      let fin = -1, col = [], grupo = []; const grupos = [];
      con.forEach(e => { if (e.s >= fin) { grupos.push(grupo); grupo = []; col = []; fin = -1; } let c = col.findIndex(x => x <= e.s); if (c < 0) c = col.length; col[c] = e.t; e.c = c; grupo.push(e); fin = Math.max(fin, e.t); });
      grupos.push(grupo); grupos.forEach(g => { const m = Math.max(1, ...g.map(e => e.c + 1)); g.forEach(e => e.m = m); });
      const bl = con.map(e => `<div class="wh-b${e.f < now ? ' pas' : ''}${HEX.test(e.color) ? '' : ' sc'}"${cd(e)} data-y="${pc(e.s)}" data-h="${((e.t - e.s) / nh * 100).toFixed(3)}" data-x="${(e.c / e.m * 100).toFixed(3)}" data-w="${(100 / e.m).toFixed(3)}" title="${esc(hhmm(e.i) + '–' + hhmm(e.f) + ' · ' + e.titulo)}"><div class="wh-in"><span class="tt">${esc(e.titulo)}</span></div></div>`).join('');
      const nowH = (now - D) / 36e5, ya = !k && nowH >= h0 && nowH <= h1 ? `<div class="wh-ya" data-y="${pc(nowH)}"></div>` : '';
      cab += `<span class="va-ch${k ? '' : ' hoy'}${f ? ' fest' : ''}"${f ? ` title="${esc(f)}"` : ''}>${!k && n < 7 ? 'HOY' : abrev(D)} <b>${new Date(D).getDate()}</b></span>`;
      cols += `<div class="wh va-hc${k ? '' : ' hoy'}" data-nh="${nh}" role="img" aria-label="${esc(fechaL(D))}, de ${h0} a ${h1} h">${rej}${bl}${ya}</div>`;
    }
    return `<div class="va-hg va-n${n}">${cab}${cols}</div>`;
  }
  const htmlSemanaHoras = (r, o, ahora = new Date()) => htmlColumnas(r, ahora, 7, o);
  const htmlDias = (r, o, ahora = new Date()) => htmlColumnas(r, ahora, [2, 3, 4].includes(o.ndias) ? o.ndias : 3, o);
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
  const API = { MODOS, importante, urgencia, htmlSiguiente, htmlCuentaAtras, htmlCuentasAtras, htmlProximos, htmlLibre, htmlReloj, htmlAnio, htmlSemana, htmlMes, htmlCarga, htmlEtiquetas, htmlSemanaHoras, htmlDias, FESTIVOS, htmlAgendaModo };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.VistasAg = API;
})(typeof window !== 'undefined' ? window : globalThis);
