// htmlTareas (graficos.js no es un módulo: se evalúa en un contexto aparte)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { htmlTareas } = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ htmlTareas })', {});
const l = [{ id: 'a', texto: 'hecha <b>x</b>', hecha: true, creada: '2026-01-01' }, { id: 'b', texto: 'segunda', hecha: false, creada: '2026-01-03' }, { id: 'c', texto: 'primera', hecha: false, creada: '2026-01-02' }];
let h = htmlTareas(l, {});
assert(h.indexOf('primera') < h.indexOf('segunda') && h.indexOf('segunda') < h.indexOf('hecha &lt;b'), 'pendientes por creación y hechas al final');
assert(h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>x</b>'), 'escapa el texto');
assert(h.includes('<span class="wt-n puntos">2</span>') && h.includes('TAREAS') && h.includes('LIMPIAR'), 'contador de pendientes y LIMPIAR');
assert(h.includes('aria-pressed="true"') && h.includes('wt-f hecha') && h.includes('id="wt-texto"'), 'casilla, hecha y campo por defecto');
assert(!htmlTareas(l.slice(1), {}).includes('LIMPIAR'), 'sin LIMPIAR si no hay hechas');
h = htmlTareas(l, { hechas: false }); assert(!h.includes('wt-f hecha') && h.includes('segunda') && h.includes('LIMPIAR'), 'hechas:false las oculta');
assert(!htmlTareas(l, { nueva: false }).includes('wt-texto') && !htmlTareas(l, { uid: 'v1' }).includes('wt-texto'), 'sin campo');
assert(htmlTareas([], {}).includes('Sin tareas') && htmlTareas(null, {}).includes('Cargando'), 'vacío y sin cargar');
// fechas: las pendientes con fecha van primero (la más cercana arriba), luego las sin fecha por creación; las hechas al final
const f = [{ id: 'a', texto: 'sinfecha', hecha: false, creada: '2026-01-01' }, { id: 'b', texto: 'lejana', hecha: false, creada: '2026-01-02', fecha: '2026-12-30' }, { id: 'c', texto: 'cercana', hecha: false, creada: '2026-01-03', fecha: '2026-12-10' }, { id: 'd', texto: 'hecha', hecha: true, creada: '2026-01-01', fecha: '2026-12-01' }];
h = htmlTareas(f, { ahora: new Date(2026, 11, 15) });
assert(h.indexOf('cercana') < h.indexOf('lejana') && h.indexOf('lejana') < h.indexOf('sinfecha') && h.indexOf('sinfecha') < h.indexOf('>hecha<'), 'orden por fecha');
assert(h.includes('wt-fe vencida') && h.split('wt-fe vencida').length === 2, 'solo la cercana (10 dic) está vencida el 15 dic');
assert(h.includes('data-fecha="2026-12-30"') && h.includes('10 dic') && h.includes('data-fecha=""'), 'fecha visible y botón vacío para ponerla');
assert(htmlTareas([{ id: 'x', texto: 'hoy', creada: '1', fecha: '2026-12-15' }], { ahora: new Date(2026, 11, 15) }).includes('wt-fe hoy'), 'hoy');
console.log('test_tareas OK');
