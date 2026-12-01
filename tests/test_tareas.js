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
console.log('test_tareas OK');
