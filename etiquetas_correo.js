// Etiquetas de correo puestas a mano (importante / no) y lo que se saca de ellas. Puro: sin disco ni Outlook.
// Cada etiqueta guarda una instantánea del correo para poder evaluar las reglas sin abrir Outlook.
const { clasificar } = require('./clasificador_correo.js');

const CAMPOS = ['de', 'email', 'asunto', 'fecha'];
const s = v => (typeof v === 'string' ? v : '');

function instantanea(c, importante, mod) {
  const o = { importante, mod };
  CAMPOS.forEach(k => { o[k] = s(c[k]); });
  o.importancia = [0, 1, 2].includes(c.importancia) ? c.importancia : 1;
  o.bandera = c.bandera === true;
  o.paraMi = typeof c.paraMi === 'boolean' ? c.paraMi : null;
  return o;
}

// Mapa id → etiqueta. Descarta lo que no sea una etiqueta válida.
function limpiar(m) {
  const r = {};
  if (!m || typeof m !== 'object') return r;
  for (const [id, e] of Object.entries(m)) {
    if (e && typeof e.importante === 'boolean') r[id] = instantanea(e, e.importante, Number.isFinite(e.mod) ? e.mod : 0);
  }
  return r;
}

// Devuelve un mapa nuevo con el correo etiquetado (true/false); null quita la etiqueta.
function etiquetar(etiquetas, correo, importante, ahora) {
  const r = { ...limpiar(etiquetas) };
  if (!correo || !correo.id) return r;
  if (importante === null) delete r[correo.id];
  else r[correo.id] = instantanea(correo, importante === true, ahora);
  return r;
}

// Correos aún sin etiquetar, el más reciente primero
function pendientes(correos, etiquetas) {
  const e = limpiar(etiquetas);
  return (Array.isArray(correos) ? correos : []).filter(c => c && c.id && !e[c.id])
    .sort((a, b) => s(b.fecha).localeCompare(s(a.fecha)));
}

function progreso(etiquetas) {
  const v = Object.values(limpiar(etiquetas)), importantes = v.filter(e => e.importante).length;
  return { total: v.length, importantes, noImportantes: v.length - importantes };
}

const razon = (a, b) => (b ? a / b : null);

// Compara lo que diría el clasificador con lo que etiquetó la persona
function evaluar(etiquetas, reglas) {
  const e = limpiar(etiquetas), ids = Object.keys(e);
  const cl = clasificar(ids.map(id => ({ id, ...e[id] })), reglas);
  let vp = 0, fp = 0, fn = 0, vn = 0; const fallos = [];
  for (const c of cl) {
    const real = e[c.id].importante;
    if (real && c.importante) vp++; else if (!real && c.importante) fp++; else if (real) fn++; else vn++;
    if (real !== c.importante) fallos.push({ id: c.id, de: c.de, asunto: c.asunto, esperado: real, puntos: c.puntos, motivos: c.motivos });
  }
  return {
    total: ids.length, verdaderosPositivos: vp, falsosPositivos: fp, falsosNegativos: fn, verdaderosNegativos: vn,
    exactitud: razon(vp + vn, ids.length), precision: razon(vp, vp + fp), recall: razon(vp, vp + fn), fallos
  };
}

// Remitentes que siempre etiquetaste igual (al menos `minimo` veces): candidatos a VIP o silenciados
function sugerirListas(etiquetas, minimo = 3) {
  const g = {};
  for (const e of Object.values(limpiar(etiquetas))) {
    const k = (e.email || e.de).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (!k) continue;
    const x = g[k] || (g[k] = { si: 0, no: 0 });
    e.importante ? x.si++ : x.no++;
  }
  const claves = Object.keys(g).sort();
  return {
    vip: claves.filter(k => g[k].no === 0 && g[k].si >= minimo),
    silenciados: claves.filter(k => g[k].si === 0 && g[k].no >= minimo)
  };
}

module.exports = { etiquetar, limpiar, pendientes, progreso, evaluar, sugerirListas };
