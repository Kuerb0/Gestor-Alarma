// Clasificador de correos importantes. Puro: sin Outlook ni disco; solo puntúa lo que le dan.
// Entrada: correos { id, de, email?, asunto, fecha, leido, importancia?(0 baja,1 normal,2 alta), bandera?, paraMi?, adjuntos? }
// y reglas { vip:[correo|nombre], silenciados:[correo|nombre], umbral }. Nunca borra ni oculta nada del buzón: solo marca.
const UMBRAL = 3;

// minúsculas y sin tildes, para comparar «Plazo»/«plazo» y «matrícula»/«matricula»
const norm = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const URGENTES = ['urgente', 'urgent', 'importante', 'vence', 'vencimiento', 'plazo', 'deadline', 'factura', 'invoice', 'pago', 'cobro', 'reunion', 'cita', 'confirmar', 'confirmacion', 'entrevista', 'citacion', 'recordatorio', 'accion requerida', 'ultimo aviso', 'contrato', 'incidencia'];
const AUTOMATICOS = ['no-reply', 'noreply', 'no_reply', 'donotreply', 'do-not-reply', 'newsletter', 'boletin', 'notificaciones@', 'mailer', 'oferta', 'promocion', 'descuento', 'rebajas', 'unsubscribe', 'darse de baja', 'cancelar suscripcion'];

function normalizarReglas(r) {
  const lista = (x) => (Array.isArray(x) ? x : []).filter(v => typeof v === 'string').map(norm).filter(Boolean);
  return { vip: lista(r && r.vip), silenciados: lista(r && r.silenciados), umbral: Number.isFinite(r && r.umbral) ? r.umbral : UMBRAL };
}

// Una regla con «@» casa por correo exacto; sin «@», si el nombre del remitente la contiene
const casa = (reglas, email, nombre) => reglas.some(v => v.includes('@') ? v === email : nombre.includes(v));

// { puntos, motivos[] } de un correo. Los silenciados valen -99: ninguna señal los rescata.
function puntuar(correo, reglas) {
  const c = correo || {}, r = normalizarReglas(reglas);
  const email = norm(c.email), nombre = norm(c.de), asunto = norm(c.asunto);
  const motivos = []; let puntos = 0;
  const suma = (p, m) => { puntos += p; motivos.push(m); };

  if (casa(r.silenciados, email, nombre)) return { puntos: -99, motivos: ['remitente silenciado'] };
  if (casa(r.vip, email, nombre)) suma(4, 'remitente VIP');
  if (c.importancia === 2) suma(3, 'importancia alta'); else if (c.importancia === 0) suma(-2, 'importancia baja');
  if (c.bandera === true) suma(3, 'marcado con bandera');
  const claves = URGENTES.filter(k => asunto.includes(k)).length;
  if (claves) suma(Math.min(4, 1 + claves), 'palabras de urgencia en el asunto');
  if ([email, nombre, asunto].some(t => AUTOMATICOS.some(k => t.includes(k)))) suma(-3, 'envío automático');
  if (c.paraMi === true) suma(1, 'dirigido a mí'); else if (c.paraMi === false) suma(-1, 'solo en copia');
  if (/^(re|rv)\s*:/.test(asunto)) suma(1, 'respuesta en un hilo');
  return { puntos, motivos };
}

// Mismos correos, cada uno con { puntos, motivos, importante }. No muta la entrada.
function clasificar(correos, reglas) {
  const r = normalizarReglas(reglas);
  return (Array.isArray(correos) ? correos : []).map(c => { const p = puntuar(c, r); return { ...c, ...p, importante: p.puntos >= r.umbral }; });
}

// Solo los importantes: más puntos primero y, a igualdad, el más reciente
function importantes(correos, reglas) {
  return clasificar(correos, reglas).filter(c => c.importante)
    .sort((a, b) => b.puntos - a.puntos || String(b.fecha || '').localeCompare(String(a.fecha || '')));
}

module.exports = { puntuar, clasificar, importantes, normalizarReglas, UMBRAL };
