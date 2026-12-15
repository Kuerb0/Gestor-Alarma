// Vista «Burbujas» del widget Notas: cada nota raíz con hijos es un círculo que envuelve una burbuja por descendiente; una raíz sin hijos es una burbuja suelta.
// Función pura (tests/test_notas_burbujas.js): solo calcula posiciones en un lienzo de `ancho` unidades; dibujarlo es cosa de graficos.js.
// Depende de notas_arbol.js (orden y árbol efectivo, con sus reglas de ciclos y padres que faltan).
(function (raiz) {
  const NA = typeof require === 'function' && typeof module !== 'undefined' ? require('./notas_arbol') : raiz.NotasArbol;
  const R_B = 30, R_SUELTA = 34, SEP = 2, MARGEN = 6, TITULO = 18, HUECO = 8, LINEA = 10;

  // Etiqueta de una burbuja: una o dos líneas de ≤10 caracteres; parte por el espacio más cercano al medio (el último si empatan) y recorta con «…»
  function lineas(texto, max = LINEA) {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return [t];
    const corta = s => (s.length > max ? s.slice(0, max - 1) + '…' : s);
    let mejor = -1, dist = Infinity;
    for (let k = 0; k < t.length; k++) if (t[k] === ' ' && Math.abs(k - t.length / 2) <= dist) { dist = Math.abs(k - t.length / 2); mejor = k; }
    return mejor < 0 ? [corta(t)] : [corta(t.slice(0, mejor)), corta(t.slice(mejor + 1))];
  }

  // → { ancho, alto, grupos: [{ id, titulo, etiqueta, solo, cx, cy, r, hijos, burbujas: [{ id, titulo, lineas, cx, cy, r, mas? }] }] }
  // `max`: tope de burbujas por grupo (la última pasa a «+N más», que al pulsarla abre la nota raíz).
  function disponer(notas, { ancho = 340, max = 8, ordenRaiz } = {}) {
    const grupos = [];
    for (const f of NA.filas(notas || [], { ordenRaiz })) {
      if (f.nivel === 0) grupos.push({ nota: f.nota, desc: [] }); else grupos[grupos.length - 1].desc.push(f.nota);
    }
    const out = grupos.map(({ nota, desc }) => {
      const base = { id: nota.id, titulo: NA.titulo(nota), solo: !desc.length, hijos: desc.length };
      base.etiqueta = base.titulo.length > 24 ? base.titulo.slice(0, 23) + '…' : base.titulo;
      if (!desc.length) return { ...base, r: R_SUELTA, burbujas: [{ id: nota.id, titulo: base.titulo, lineas: lineas(base.titulo), cx: 0, cy: 0, r: R_SUELTA }] };
      const vis = desc.length > max ? desc.slice(0, max - 1) : desc, n = desc.length > max ? max : desc.length;
      const radio = n < 2 ? 0 : Math.max(R_B + SEP, (R_B + SEP) / Math.sin(Math.PI / n));
      const burbujas = Array.from({ length: n }, (_, k) => {
        const a = -Math.PI / 2 + (2 * Math.PI * k) / n, cx = radio * Math.cos(a), cy = radio * Math.sin(a);
        if (k < vis.length) { const t = NA.titulo(vis[k]); return { id: vis[k].id, titulo: t, lineas: lineas(t), cx, cy, r: R_B }; }
        return { id: nota.id, titulo: base.titulo, lineas: ['+' + (desc.length - vis.length) + ' más'], cx, cy, r: R_B, mas: desc.length - vis.length };
      });
      return { ...base, r: radio + R_B + MARGEN, burbujas };
    });

    // Reparto en filas de izquierda a derecha, cada fila centrada; el título de un grupo con hijos va debajo de su círculo.
    const filasG = []; let fila = [], usado = 0;
    for (const g of out) {
      const w = 2 * g.r + (fila.length ? HUECO : 0);
      if (fila.length && usado + w > ancho) { filasG.push(fila); fila = []; usado = 0; }
      usado += 2 * g.r + (fila.length ? HUECO : 0); fila.push(g);
    }
    if (fila.length) filasG.push(fila);
    let y = 0;
    filasG.forEach((fl, i) => {
      const total = fl.reduce((s, g) => s + 2 * g.r, 0) + HUECO * (fl.length - 1), alto = Math.max(...fl.map(g => 2 * g.r + (g.solo ? 0 : TITULO)));
      let x = Math.max(0, (ancho - total) / 2);
      for (const g of fl) {
        g.cx = x + g.r; g.cy = y + g.r; x += 2 * g.r + HUECO;
        for (const b of g.burbujas) { b.cx += g.cx; b.cy += g.cy; }
      }
      y += alto + (i < filasG.length - 1 ? HUECO : 0);
    });
    return { ancho, alto: Math.ceil(y), grupos: out };
  }

  const API = { disponer, lineas };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.NotasBurbujas = API;
})(typeof window !== 'undefined' ? window : globalThis);
