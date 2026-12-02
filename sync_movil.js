// Sincronización de tareas y notas con la app del móvil (Nothing Agenda) por una carpeta compartida (OneDrive), sin servidor ni cuenta.
// Cada dispositivo escribe SOLO su fichero `nothing-<equipo>.json` y lee los de los demás: OneDrive nunca crea copias en conflicto.
// Formato (v1): { v:1, equipo, t: ms, tareas:[{id,texto,hecha,creada,mod}], tareas_borradas:[{id,mod}], notas:[{id,texto,creada,mod}], notas_borradas:[{id,mod}] }
// Regla de fusión: por id gana el `mod` (ms) más reciente, sea un elemento o un borrado. Funciones puras: se prueban con node (tests/test_sync_movil.js).
const fs = require('fs'), os = require('os'), path = require('path');

const equipo = () => os.hostname().replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) || 'PC';
const PREFIJO = 'nothing-', MAX = 500;

// Cambios locales: pone `mod` = ahora a lo nuevo o cambiado, conserva el de lo que sigue igual y anota como borrados (con `mod` = ahora) los ids que desaparecen.
// antes/despues: listas de elementos con id; `borrados`: [{id,mod}] ya conocidos (un id que reaparece deja de estar borrado).
function registrar(antes, despues, borrados, ahora = Date.now()) {
  const prev = new Map((antes || []).map(x => [x.id, x])), ids = new Set(despues.map(x => x.id));
  const lista = despues.map(x => { const p = prev.get(x.id); return { ...x, mod: p && p.mod && same(p, x) ? p.mod : ahora }; });
  const b = new Map((borrados || []).filter(x => !ids.has(x.id)).map(x => [x.id, x]));
  for (const p of prev.values()) if (!ids.has(p.id)) b.set(p.id, { id: p.id, mod: ahora });
  return { lista, borrados: [...b.values()].slice(-2000) };
}
const same = (a, b) => JSON.stringify({ ...a, mod: 0 }) === JSON.stringify({ ...b, mod: 0 });

// Une la lista local con las de los demás dispositivos. Elementos sin `mod` cuentan como 0 (pierden ante cualquier cambio con fecha).
// → { lista (orden: el de local y, tras él, lo nuevo por `creada`), borrados }
function fusionar(local, borrLocal, remotos) {
  const mejor = new Map(); // id → { x (elemento) | null (borrado), mod }
  const ofrece = (id, x, mod) => { const m = mejor.get(id); if (!m || mod > m.mod) mejor.set(id, { x, mod }); };
  (local || []).forEach(x => ofrece(x.id, x, x.mod || 0));
  (borrLocal || []).forEach(b => ofrece(b.id, null, b.mod || 0));
  for (const r of remotos || []) { (r.items || []).forEach(x => ofrece(x.id, x, x.mod || 0)); (r.borrados || []).forEach(b => ofrece(b.id, null, b.mod || 0)); }
  const orden = new Map((local || []).map((x, i) => [x.id, i]));
  const vivos = [...mejor.values()].filter(m => m.x).map(m => m.x);
  vivos.sort((a, b) => (orden.has(a.id) ? orden.get(a.id) : 1e9) - (orden.has(b.id) ? orden.get(b.id) : 1e9) || String(a.creada).localeCompare(String(b.creada)));
  const borrados = [...mejor.entries()].filter(([, m]) => !m.x).map(([id, m]) => ({ id, mod: m.mod }));
  return { lista: vivos.slice(0, MAX), borrados: borrados.slice(-2000) };
}

// Lee los ficheros de los demás equipos de la carpeta → [{ tareas, tareas_borradas, notas, notas_borradas }] saneado (un fichero roto se ignora).
function leerRemotos(carpeta, yo = equipo()) {
  let nombres; try { nombres = fs.readdirSync(carpeta); } catch { return null; } // null = no hay carpeta (OneDrive sin montar): no tocar nada
  const out = [];
  for (const n of nombres) {
    if (!n.startsWith(PREFIJO) || !n.endsWith('.json') || n === PREFIJO + yo + '.json') continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(carpeta, n), 'utf8'));
      if (!j || j.v !== 1) continue;
      const it = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x.id === 'string' && x.id && x.id.length <= 64);
      out.push({ tareas: it(j.tareas), tareas_borradas: it(j.tareas_borradas), notas: it(j.notas), notas_borradas: it(j.notas_borradas) });
    } catch { /* fichero a medio sincronizar: se lee la próxima vez */ }
  }
  return out;
}

function escribir(carpeta, d, yo = equipo()) { // escritura atómica: OneDrive no sube un fichero a medias
  fs.mkdirSync(carpeta, { recursive: true });
  const f = path.join(carpeta, PREFIJO + yo + '.json'), txt = JSON.stringify({ v: 1, equipo: yo, t: Date.now(), ...d });
  try { if (JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), t: 0 }) === JSON.stringify({ ...JSON.parse(txt), t: 0 })) return false; } catch { /* no existe o ilegible: se escribe */ }
  fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); return true;
}

module.exports = { equipo, registrar, fusionar, leerRemotos, escribir };
