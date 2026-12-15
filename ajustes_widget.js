// Controles visuales por widget (letra, opacidad, acento) y migración del esquema de ajustes.json. Puro: recibe datos, no toca disco.
const ACENTOS = [['rojo', '#e5322d'], ['naranja', '#f08a24'], ['amarillo', '#f2c230'], ['verde', '#2fb36b'], ['azul', '#3b82f6'], ['violeta', '#8b5cf6'], ['rosa', '#ec4899'], ['blanco', '#f2f2f2']].map(([nombre, color]) => ({ nombre, color }));
const OPAC_DEF = 85, LETRA_MIN = 70, LETRA_MAX = 200, LETRA_PASO = 5, ESQUEMA = 2;

function limpiaVisual(c) {
  c = c && typeof c === 'object' ? c : {};
  const l = c.letra, letra = Number.isInteger(l) && l >= LETRA_MIN && l <= LETRA_MAX && l % LETRA_PASO === 0 ? l : null;
  const opac = typeof c.opac === 'number' && Number.isFinite(c.opac) ? Math.max(30, Math.min(100, Math.round(c.opac))) : OPAC_DEF;
  const a = typeof c.acento === 'string' ? c.acento.trim().toLowerCase() : '', acento = ACENTOS.some(x => x.color === a) ? a : null;
  return { letra, opac, acento };
}

function migrar(ajustes) {
  if (!ajustes || typeof ajustes !== 'object' || Array.isArray(ajustes)) return { ajustes, cambiado: false, desde: ESQUEMA };
  const desde = Number.isFinite(ajustes.esquema) ? ajustes.esquema : 1;
  if (desde >= ESQUEMA) return { ajustes, cambiado: false, desde };
  const nuevo = { ...ajustes, esquema: ESQUEMA };
  if (ajustes.widgets && typeof ajustes.widgets === 'object') {
    nuevo.widgets = {};
    for (const [id, g] of Object.entries(ajustes.widgets)) {
      if (g && typeof g === 'object' && g.cfg && typeof g.cfg === 'object' && !Array.isArray(g.cfg)) {
        nuevo.widgets[id] = { ...g, cfg: 'opac' in g.cfg ? { ...g.cfg } : { ...g.cfg, opac: OPAC_DEF } };
      } else nuevo.widgets[id] = g;
    }
  }
  return { ajustes: nuevo, cambiado: true, desde };
}

module.exports = { limpiaVisual, migrar, ACENTOS, OPAC_DEF, LETRA_MIN, LETRA_MAX, LETRA_PASO, ESQUEMA };
