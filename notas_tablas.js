// Tablas dentro de una nota. Se guardan como texto Markdown (`| a | b |` + `| --- | --- |` + filas) dentro de `texto`:
// el formato de la nota, la sincronización con el móvil y el límite de 5000 caracteres no cambian; el panel las dibuja y edita como cuadrícula.
// Función pura (tests/test_notas_tablas.js). Una tabla = cabecera + separador + filas; solo cuenta como tabla si la primera línea y la segunda empiezan por «|».
(function (raiz) {
  // Celdas de una línea: separa por «|» sin escapar (`\|` es una barra dentro de la celda) y quita las barras de los extremos.
  function celdas(linea) {
    const s = String(linea).trim(), c = [''];
    for (let i = s[0] === '|' ? 1 : 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { c[c.length - 1] += '|'; i++; }
      else if (s[i] === '|') c.push('');
      else c[c.length - 1] += s[i];
    }
    if (c.length > 1 && c[c.length - 1].trim() === '' && /(^|[^\\])\|$/.test(s)) c.pop();
    return c.map(x => x.trim());
  }
  const esFila = l => String(l).trim()[0] === '|';
  const esSeparador = l => esFila(l) && celdas(l).every(x => /^:?-+:?$/.test(x));
  const igualar = filas => { const n = Math.max(1, ...filas.map(f => f.length)); return filas.map(f => Array.from({ length: n }, (_, i) => f[i] ?? '')); };

  // → [{ tipo: 'texto', texto } | { tipo: 'tabla', filas: [[celda]] }] (la primera fila es la cabecera). Sin tablas: un solo bloque de texto.
  function dividir(texto) {
    const l = String(texto ?? '').split('\n'), out = [];
    let sueltas = [];
    const vuelca = () => { if (sueltas.length) out.push({ tipo: 'texto', texto: sueltas.join('\n') }); sueltas = []; };
    for (let i = 0; i < l.length; i++) {
      if (esFila(l[i]) && i + 1 < l.length && esSeparador(l[i + 1]) && !esSeparador(l[i])) {
        vuelca();
        const filas = [celdas(l[i])]; i += 2;
        while (i < l.length && esFila(l[i])) filas.push(celdas(l[i++]));
        i--; out.push({ tipo: 'tabla', filas: igualar(filas) });
      } else sueltas.push(l[i]);
    }
    vuelca();
    return out;
  }

  const celda = c => String(c ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
  const linea = f => '| ' + f.map(celda).join(' | ') + ' |';
  const tablaMd = t => { const f = igualar(t.filas); return [linea(f[0]), '| ' + f[0].map(() => '---').join(' | ') + ' |', ...f.slice(1).map(linea)].join('\n'); };

  // Inverso de `dividir`. Dos tablas seguidas llevan una línea en blanco entre ellas para que no se fundan.
  function unir(bloques) {
    const p = [];
    bloques.forEach((b, i) => {
      if (b.tipo === 'tabla') { if (i > 0 && bloques[i - 1].tipo === 'tabla') p.push(''); p.push(tablaMd(b)); }
      else p.push(String(b.texto ?? ''));
    });
    return p.join('\n');
  }

  const tablaNueva = (filas = 2, cols = 2) => ({ tipo: 'tabla', filas: [Array.from({ length: cols }, (_, i) => 'Col ' + (i + 1)), ...Array.from({ length: filas }, () => Array(cols).fill(''))] });
  const conFila = t => ({ ...t, filas: [...t.filas, Array(t.filas[0].length).fill('')] });
  const conColumna = t => ({ ...t, filas: t.filas.map((f, i) => [...f, i ? '' : 'Col ' + (f.length + 1)]) });
  const sinFila = t => t.filas.length > 2 ? { ...t, filas: t.filas.slice(0, -1) } : t; // cabecera + una fila como mínimo
  const sinColumna = t => t.filas[0].length > 1 ? { ...t, filas: t.filas.map(f => f.slice(0, -1)) } : t;
  // El texto de la nota sin sus tablas (para títulos y vistas compactas)
  const sinTablas = texto => dividir(texto).filter(b => b.tipo === 'texto').map(b => b.texto).join('\n').trim();

  const API = { dividir, unir, tablaNueva, conFila, conColumna, sinFila, sinColumna, sinTablas };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.NotasTablas = API;
})(typeof window !== 'undefined' ? window : globalThis);
