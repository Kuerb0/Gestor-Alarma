// Notas anidadas: toda nota puede tener hijos (`padre` = id de otra nota; sin `padre` = raíz). Funciones puras (tests/test_notas_arbol.js), sin tocar disco.
// Cada nota: { id, texto, creada, mod, titulo?, padre?, orden? }; `orden` ('crea-desc', 'alfa-asc'…) es el criterio con que se ordenan SUS hijos.
// Los datos pueden venir de varios equipos: un padre inexistente (borrado en otro equipo) manda la nota a la raíz y un ciclo se corta en el id menor
// (el mismo en todos los equipos), así nunca se pierde ni se borra nada.
(function (raiz) {
  const CRITERIOS = ['crea', 'mod', 'visto', 'alfa'], DIRS = ['asc', 'desc'], ORDEN_DEF = 'crea-desc';

  const titulo = n => { const t = String(n && n.titulo || '').trim() || String(n && n.texto || '').split('\n').find(l => l.trim() && !l.trim().startsWith('|')) || ''; return t.trim().slice(0, 80) || (/^\s*\|/m.test(String(n && n.texto || '')) ? 'Tabla' : 'Sin título'); }; // las líneas de tabla (`| a | b |`) no valen de título

  // 'mod-desc' → { c, d }; lo no válido cae al orden por defecto
  function parseOrden(s) {
    const [c, d] = String(s || '').split('-');
    return CRITERIOS.includes(c) && DIRS.includes(d) ? { c, d } : parseOrden(ORDEN_DEF);
  }

  // Map id → id del padre efectivo (null = raíz)
  function padres(notas) {
    const ids = new Set(notas.map(n => n.id)), ef = new Map(notas.map(n => [n.id, n.padre && n.padre !== n.id && ids.has(n.padre) ? n.padre : null]));
    for (const n of notas) { // ciclos: se corta en el id menor del ciclo
      const visto = []; let x = n.id;
      while (x !== null && !visto.includes(x)) { visto.push(x); x = ef.get(x); }
      if (x !== null) { const ciclo = visto.slice(visto.indexOf(x)); ef.set(ciclo.reduce((a, b) => (b < a ? b : a)), null); }
    }
    return ef;
  }

  // Ordena una lista de hermanos. `visto`: { id → ms } de la última vez abierta (solo local).
  function ordenar(lista, orden, visto = {}) {
    const { c, d } = parseOrden(orden), k = n => c === 'crea' ? String(n.creada || '') : c === 'mod' ? n.mod || 0 : c === 'visto' ? visto[n.id] || 0 : titulo(n).toLocaleLowerCase('es');
    const cmp = (a, b) => { const x = k(a), y = k(b); return (typeof x === 'string' ? x.localeCompare(y, 'es') : x - y) || String(a.id).localeCompare(String(b.id)); };
    return [...lista].sort((a, b) => (d === 'desc' ? cmp(b, a) : cmp(a, b)));
  }

  // Filas del árbol en orden de pantalla: [{ nota, nivel, hijos (cuántos), plegada }]. `plegadas`: Set de ids; la raíz usa `ordenRaiz`.
  function filas(notas, { plegadas = new Set(), ordenRaiz = ORDEN_DEF, visto = {} } = {}) {
    const ef = padres(notas), hij = new Map();
    for (const n of notas) { const p = ef.get(n.id); if (!hij.has(p)) hij.set(p, []); hij.get(p).push(n); }
    const out = [], rec = (p, nivel, orden) => {
      for (const n of ordenar(hij.get(p) || [], orden, visto)) {
        const h = (hij.get(n.id) || []).length, plegada = plegadas.has(n.id);
        out.push({ nota: n, nivel, hijos: h, plegada });
        if (h && !plegada) rec(n.id, nivel + 1, n.orden);
      }
    };
    rec(null, 0, ordenRaiz); return out;
  }

  // Ids de todos los descendientes (según el árbol efectivo)
  function descendientes(notas, id) {
    const ef = padres(notas), res = [];
    for (let i = 0, cola = [id]; i < cola.length; i++) for (const n of notas) if (ef.get(n.id) === cola[i] && !res.includes(n.id)) { res.push(n.id); cola.push(n.id); }
    return res;
  }

  // ¿Se puede mover `id` bajo `destino` (null = raíz)? No a sí misma, ni a un descendiente, ni a un id que no existe.
  const puedeMover = (notas, id, destino) => notas.some(n => n.id === id) && (destino === null || (destino !== id && notas.some(n => n.id === destino) && !descendientes(notas, id).includes(destino)));

  // Lista nueva con `id` bajo `destino`; si no se puede, la misma lista.
  const mover = (notas, id, destino) => puedeMover(notas, id, destino) ? notas.map(n => { if (n.id !== id) return n; const { padre, ...r } = n; return destino === null ? r : { ...r, padre: destino }; }) : notas;

  // Quita la nota y todo su subárbol → { lista, ids (los quitados) }
  function borrar(notas, id) {
    const ids = [id, ...descendientes(notas, id)]; return { lista: notas.filter(n => !ids.includes(n.id)), ids };
  }

  const API = { CRITERIOS, ORDEN_DEF, titulo, parseOrden, padres, ordenar, filas, descendientes, puedeMover, mover, borrar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.NotasArbol = API;
})(typeof window !== 'undefined' ? window : globalThis);
