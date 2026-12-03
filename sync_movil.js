// Sincronización de tareas y notas con la app del móvil (Nothing Agenda) por una carpeta compartida (OneDrive), sin servidor ni cuenta.
// Cada dispositivo escribe SOLO su fichero `nothing-<equipo>.json` y lee los de los demás: OneDrive nunca crea copias en conflicto.
// Formato (v1): { v:1, equipo, t: ms, tareas:[{id,texto,hecha,creada,mod}], tareas_borradas:[{id,mod}], notas:[{id,texto,creada,mod}], notas_borradas:[{id,mod}], portapapeles:[{id,texto,creada,mod}], portapapeles_borradas:[{id,mod}] }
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

// JSON v1 de otro equipo → { tareas, tareas_borradas, notas, notas_borradas, portapapeles, portapapeles_borradas } saneado, o null si no es v1.
function sanearRemoto(j) {
  if (!j || j.v !== 1) return null;
  const it = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x.id === 'string' && x.id && x.id.length <= 64);
  return { tareas: it(j.tareas), tareas_borradas: it(j.tareas_borradas), notas: it(j.notas), notas_borradas: it(j.notas_borradas), portapapeles: it(j.portapapeles), portapapeles_borradas: it(j.portapapeles_borradas) };
}

// Lee los ficheros de los demás equipos de la carpeta → [{ tareas, tareas_borradas, notas, notas_borradas }] saneado (un fichero roto se ignora).
function leerRemotos(carpeta, yo = equipo()) {
  let nombres; try { nombres = fs.readdirSync(carpeta); } catch { return null; } // null = no hay carpeta (OneDrive sin montar): no tocar nada
  const out = [];
  for (const n of nombres) {
    if (!n.startsWith(PREFIJO) || !n.endsWith('.json') || n === PREFIJO + yo + '.json') continue;
    try { const r = sanearRemoto(JSON.parse(fs.readFileSync(path.join(carpeta, n), 'utf8'))); if (r) out.push(r); }
    catch { /* fichero a medio sincronizar: se lee la próxima vez */ }
  }
  return out;
}

function escribir(carpeta, d, yo = equipo()) { // escritura atómica: OneDrive no sube un fichero a medias
  fs.mkdirSync(carpeta, { recursive: true });
  const f = path.join(carpeta, PREFIJO + yo + '.json'), txt = JSON.stringify({ v: 1, equipo: yo, t: Date.now(), ...d });
  try { if (JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), t: 0 }) === JSON.stringify({ ...JSON.parse(txt), t: 0 })) return false; } catch { /* no existe o ilegible: se escribe */ }
  fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); return true;
}

// ---- transporte GitHub (repo privado, un fichero por equipo). Sin `electron`; `fetchFn` inyectable. Nunca registra el token.
const API = 'https://api.github.com', REPO = 'Kuerb0/nothing-sync';
const codigoEstado = e => { const c = typeof e === 'number' ? e : e && e.status;
  return c === 401 || c === 403 ? 'Token no válido o sin permiso' : c === 404 ? 'Repo no encontrado' : c ? 'Error HTTP ' + c : 'Sin conexión'; };

// → { status, texto }; lanza { status: 0 } si no hay red o se pasa el tiempo
async function pet({ repo, token, api, fetchFn }, ruta, { metodo = 'GET', raw = false, cuerpo } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await (fetchFn || fetch)((api || process.env.NOTHING_SYNC_API || API) + '/repos/' + (repo || REPO) + '/contents/' + ruta, {
      method: metodo, signal: ac.signal, body: cuerpo,
      headers: { Authorization: 'Bearer ' + token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Gestor-Alarma', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) } });
    return { status: r.status, texto: await r.text() };
  } catch { throw { status: 0 }; } finally { clearTimeout(t); }
}

// → { ok:true, remotos:[…] } | { ok:false, estado }. Un fallo en la lista o en una lectura = fallo total (no se toca nada local); un fichero ajeno roto se ignora.
async function leerRemotosGitHub({ repo, token, yo = equipo(), api, fetchFn }) {
  const c = { repo, token, api, fetchFn };
  try {
    const l = await pet(c, ''); if (l.status !== 200) return { ok: false, estado: codigoEstado(l.status) };
    const lista = JSON.parse(l.texto), remotos = [];
    for (const f of Array.isArray(lista) ? lista : []) {
      if (!f || f.type !== 'file' || typeof f.name !== 'string' || !f.name.startsWith(PREFIJO) || !f.name.endsWith('.json') || f.name === PREFIJO + yo + '.json') continue;
      const r = await pet(c, encodeURIComponent(f.name), { raw: true }); if (r.status !== 200) return { ok: false, estado: codigoEstado(r.status) };
      try { const j = sanearRemoto(JSON.parse(r.texto)); if (j) remotos.push(j); } catch { /* roto: se ignora */ }
    }
    return { ok: true, remotos };
  } catch (e) { return { ok: false, estado: codigoEstado(e) }; }
}

// → { ok, cambio, estado? }. Solo sube si el contenido (sin `t`) cambió; ante cualquier error no reintenta (lo hará el siguiente ciclo).
async function escribirGitHub({ repo, token, d, yo = equipo(), api, fetchFn }) {
  const c = { repo, token, api, fetchFn }, ruta = encodeURIComponent(PREFIJO + yo + '.json'), obj = { v: 1, equipo: yo, t: Date.now(), ...d };
  try {
    const g = await pet(c, ruta); let sha;
    if (g.status === 200) {
      const j = JSON.parse(g.texto); sha = j.sha;
      try { if (JSON.stringify({ ...JSON.parse(Buffer.from(j.content || '', 'base64').toString('utf8')), t: 0 }) === JSON.stringify({ ...obj, t: 0 })) return { ok: true, cambio: false }; } catch { /* ilegible: se escribe */ }
    } else if (g.status !== 404) return { ok: false, cambio: false, estado: codigoEstado(g.status) };
    const p = await pet(c, ruta, { metodo: 'PUT', cuerpo: JSON.stringify({ message: 'sync ' + yo, content: Buffer.from(JSON.stringify(obj)).toString('base64'), ...(sha ? { sha } : {}) }) });
    return p.status === 200 || p.status === 201 ? { ok: true, cambio: true } : { ok: false, cambio: false, estado: codigoEstado(p.status) };
  } catch (e) { return { ok: false, cambio: false, estado: codigoEstado(e) }; }
}

module.exports = { equipo, registrar, fusionar, sanearRemoto, leerRemotos, escribir, codigoEstado, leerRemotosGitHub, escribirGitHub };
