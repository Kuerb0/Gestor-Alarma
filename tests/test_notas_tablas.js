// Tablas dentro de una nota (notas_tablas.js, pura): se guardan como texto Markdown, así que el móvil y la sincronización no cambian. Datos inventados.
const assert = require('assert');
const T = require('../notas_tablas');

// sin tablas: un solo bloque de texto, y unir devuelve lo mismo
assert.deepStrictEqual(T.dividir(''), [{ tipo: 'texto', texto: '' }]);
assert.deepStrictEqual(T.dividir('hola\nmundo'), [{ tipo: 'texto', texto: 'hola\nmundo' }]);

// una tabla entre dos textos
const md = 'Antes\n| Pieza | Cant |\n| --- | --- |\n| Tornillo | 4 |\n| Tuerca | 2 |\nDespués';
const b = T.dividir(md);
assert.strictEqual(b.length, 3);
assert.deepStrictEqual(b[0], { tipo: 'texto', texto: 'Antes' });
assert.deepStrictEqual(b[1], { tipo: 'tabla', filas: [['Pieza', 'Cant'], ['Tornillo', '4'], ['Tuerca', '2']] });
assert.deepStrictEqual(b[2], { tipo: 'texto', texto: 'Después' });
assert.strictEqual(T.unir(b), md, 'ida y vuelta sin cambios');

// una cabecera sin separador NO es tabla (solo una línea con barras)
assert.strictEqual(T.dividir('a | b\nc | d').length, 1);
assert.strictEqual(T.dividir('| solo |').length, 1);

// celdas con barra: se escapan y vuelven iguales
const raras = [{ tipo: 'tabla', filas: [['a|b', 'c'], ['d', '']] }];
const t2 = T.unir(raras);
assert.ok(t2.includes('a\\|b'));
assert.deepStrictEqual(T.dividir(t2), raras);

// celda con salto de línea: pasa a espacio (una fila = una línea)
assert.ok(!T.unir([{ tipo: 'tabla', filas: [['a\nb', 'c'], ['d', 'e']] }]).includes('a\nb'));

// dos tablas seguidas separadas por texto vacío no se pegan
const dos = [{ tipo: 'tabla', filas: [['x'], ['1']] }, { tipo: 'tabla', filas: [['y'], ['2']] }];
assert.strictEqual(T.dividir(T.unir(dos)).filter(x => x.tipo === 'tabla').length, 2);

// filas con distinto número de celdas se igualan
const irreg = T.dividir('| a | b | c |\n|---|---|---|\n| 1 |\n');
assert.deepStrictEqual(irreg[0].filas, [['a', 'b', 'c'], ['1', '', '']]);

// tabla nueva y operaciones
const nueva = T.tablaNueva(2, 3);
assert.strictEqual(nueva.filas.length, 3, 'cabecera + 2 filas');
assert.strictEqual(nueva.filas[0].length, 3);
assert.deepStrictEqual(T.conFila(nueva, 1).filas.length, 4);
assert.strictEqual(T.conColumna(nueva).filas[0].length, 4);
assert.strictEqual(T.sinFila(T.tablaNueva(1, 2)).filas.length, 2, 'no quita la última fila de datos... deja cabecera + 1');
assert.strictEqual(T.sinFila(T.sinFila(T.tablaNueva(1, 2))).filas.length, 2, 'cabecera + una fila como mínimo');
assert.strictEqual(T.sinColumna(T.tablaNueva(1, 1)).filas[0].length, 1, 'una columna como mínimo');

// el texto con tabla vacía se puede escribir y volver a leer
assert.strictEqual(T.dividir(T.unir([{ tipo: 'texto', texto: 'x' }, T.tablaNueva(1, 2)])).filter(x => x.tipo === 'tabla').length, 1);

// vista de texto plano de un título (para listas/burbujas): una tabla no ensucia el título
assert.strictEqual(T.sinTablas('Hola\n| a | b |\n| --- | --- |\n| 1 | 2 |'), 'Hola');

console.log('TEST OK');
