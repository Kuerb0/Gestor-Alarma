// Sincronización de tareas y notas con la app del móvil (Nothing Agenda) por una carpeta compartida, sin servidor ni cuenta:
// en el PC es `%OneDriveConsumer%\NothingSync` (OneDrive la lleva entre PCs) y Syncthing la comparte con el móvil.
// Cada dispositivo escribe SOLO su fichero `nothing-<equipo>.json` y lee los de los demás: ni OneDrive ni Syncthing deberían crear copias en conflicto
// (si aparece alguna, `nothing-X.sync-conflict-….json`, se ignora).
// Formato (v1): { v:1, equipo, t: ms, tareas:[{id,texto,hecha,creada,mod,fecha?}], tareas_borradas:[{id,mod}], notas:[{id,texto,creada,mod}], notas_borradas:[{id,mod}] }
// Campos opcionales (hábitos, siguen en v1; una app antigua los ignora): habitos:[{id,nombre,periodo,creada,mod,archivado?,objetivo?}], habitos_borradas:[{id,mod}],
// habitos_marcas:[{id:'<h>|<AAAA-MM-DD>',h,d,e:'ok'|'skip'|'parcial',c?,mod}], habitos_marcas_borradas:[{id,mod}]. Quitar una marca es un borrado con `mod`. Periodos y marcas: ver habitos.js.
// Campos opcionales (límites de apps del móvil): limites_movil:[{id:'juegos'|'app:<paquete>',nombre,plan:[7 minutos],mod,dias?:{'AAAA-MM-DD':minutos},elegido?:ms}], limites_movil_borradas:[{id,mod}]; id de hasta 260. Ver uso_movil.js.
// Regla de fusión: por id gana el `mod` (ms) más reciente, sea un elemento o un borrado. Funciones puras: se prueban con node (tests/test_sync_movil.js).
const fs = require('fs'), os = require('os'), path = require('path');

const equipo = () => os.hostname().replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) || 'PC';
const PREFIJO = 'nothing-', MAX = 500;
// Fichero de otro equipo: `nothing-<equipo>.json` con nombre limpio (deja fuera las copias en conflicto de Syncthing/OneDrive, los .tmp y el propio).
const esAjeno = (n, yo) => /^nothing-[A-Za-z0-9_-]{1,40}\.json$/.test(n) && n !== PREFIJO + yo + '.json';

// Cambios locales: pone `mod` = ahora (o, si lo anterior traía uno del futuro por un reloj adelantado, justo por encima: si no, el cambio perdería
// hasta esa hora; igual que TaskSync.modTras en Widget Movil) a lo nuevo o cambiado, conserva el de lo que sigue igual y anota como borrados (con `mod` = ahora) los ids que desaparecen.
// antes/despues: listas de elementos con id; `borrados`: [{id,mod}] ya conocidos (un id que reaparece deja de estar borrado).
function registrar(antes, despues, borrados, ahora = Date.now()) {
  const prev = new Map((antes || []).map(x => [x.id, x])), borr = new Map((borrados || []).map(x => [x.id, x])), ids = new Set(despues.map(x => x.id));
  const lista = despues.map(x => { const p = prev.get(x.id); return { ...x, mod: p && p.mod && same(p, x) ? p.mod : tras(p || borr.get(x.id), ahora) }; }); // lo que reaparece supera también a su borrado (los ids fijos de límites y marcas vuelven)
  const b = new Map((borrados || []).filter(x => !ids.has(x.id)).map(x => [x.id, x]));
  for (const p of prev.values()) if (!ids.has(p.id)) b.set(p.id, { id: p.id, mod: tras(p, ahora) });
  return { lista, borrados: [...b.values()].slice(-2000) };
}
const tras = (p, ahora) => Math.max(ahora, ((p && p.mod) || 0) + 1);
const same = (a, b) => JSON.stringify({ ...a, mod: 0 }) === JSON.stringify({ ...b, mod: 0 });

// Une la lista local con las de los demás dispositivos. Elementos sin `mod` cuentan como 0 (pierden ante cualquier cambio con fecha).
// → { lista (orden: el de local y, tras él, lo nuevo por `creada`), borrados }
function fusionar(local, borrLocal, remotos, max = MAX) {
  const mejor = new Map(); // id → { x (elemento) | null (borrado), mod }
  const ofrece = (id, x, mod) => { const m = mejor.get(id); if (!m || mod > m.mod) mejor.set(id, { x, mod }); };
  (local || []).forEach(x => ofrece(x.id, x, x.mod || 0));
  (borrLocal || []).forEach(b => ofrece(b.id, null, b.mod || 0));
  for (const r of remotos || []) { (r.items || []).forEach(x => ofrece(x.id, x, x.mod || 0)); (r.borrados || []).forEach(b => ofrece(b.id, null, b.mod || 0)); }
  const orden = new Map((local || []).map((x, i) => [x.id, i]));
  const vivos = [...mejor.values()].filter(m => m.x).map(m => m.x);
  vivos.sort((a, b) => (orden.has(a.id) ? orden.get(a.id) : 1e9) - (orden.has(b.id) ? orden.get(b.id) : 1e9) || String(a.creada).localeCompare(String(b.creada)));
  const borrados = [...mejor.entries()].filter(([, m]) => !m.x).map(([id, m]) => ({ id, mod: m.mod }));
  return { lista: vivos.slice(0, max), borrados: borrados.slice(-2000) };
}

// JSON v1 de otro equipo → { tareas, tareas_borradas, notas, notas_borradas, habitos, habitos_borradas, habitos_marcas, habitos_marcas_borradas, limites_movil, limites_movil_borradas } saneado, o null si no es v1.
function sanearRemoto(j) {
  if (!j || j.v !== 1) return null;
  const it = (a, max = 64) => (Array.isArray(a) ? a : []).filter(x => x && typeof x.id === 'string' && x.id && x.id.length <= max); // las marcas llevan id `h|AAAA-MM-DD`: hasta 75
  return { tareas: it(j.tareas), tareas_borradas: it(j.tareas_borradas), notas: it(j.notas), notas_borradas: it(j.notas_borradas),
    habitos: it(j.habitos), habitos_borradas: it(j.habitos_borradas), habitos_marcas: it(j.habitos_marcas, 80), habitos_marcas_borradas: it(j.habitos_marcas_borradas, 80),
    limites_movil: it(j.limites_movil, 260), limites_movil_borradas: it(j.limites_movil_borradas, 260) };
}

// Lee los ficheros de los demás equipos de la carpeta → [{ tareas, tareas_borradas, notas, notas_borradas }] saneado (un fichero roto se ignora).
function leerRemotos(carpeta, yo = equipo()) {
  let nombres; try { nombres = fs.readdirSync(carpeta); } catch { return null; } // null = no hay carpeta (OneDrive sin montar): no tocar nada
  const out = [];
  for (const n of nombres) {
    if (!esAjeno(n, yo)) continue;
    try { const r = sanearRemoto(JSON.parse(fs.readFileSync(path.join(carpeta, n), 'utf8'))); if (r) out.push(r); }
    catch { /* fichero a medio sincronizar: se lee la próxima vez */ }
  }
  return out;
}

function escribir(carpeta, d, yo = equipo()) { // escritura atómica: ni OneDrive ni Syncthing suben un fichero a medias
  fs.mkdirSync(carpeta, { recursive: true });
  const f = path.join(carpeta, PREFIJO + yo + '.json'), txt = JSON.stringify({ v: 1, equipo: yo, t: Date.now(), ...d });
  try { if (JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), t: 0 }) === JSON.stringify({ ...JSON.parse(txt), t: 0 })) return false; } catch { /* no existe o ilegible: se escribe */ }
  fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); return true;
}

module.exports = { equipo, registrar, fusionar, sanearRemoto, leerRemotos, escribir, esAjeno };
