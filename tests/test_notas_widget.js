// htmlNotas (graficos.js no es un módulo: se evalúa en un contexto aparte)
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { htmlNotas } = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ htmlNotas })', {});
const l = [{ id: 'a', texto: 'hola <b>x</b>\nlínea 2', creada: '2026-11-22T10:32:00' }];
let h = htmlNotas(l, {});
assert(h.includes('&lt;b&gt;x&lt;/b&gt;') && !h.includes('<b>x</b>'), 'escapa el texto');
assert(h.includes('<time>') && h.includes('wn-t') && h.includes('id="wn-texto"'), 'fecha y cuadro por defecto');
assert(!htmlNotas(l, { fecha: false }).includes('<time>'), 'sin fecha');
assert(!htmlNotas(l, { nueva: false }).includes('wn-texto'), 'sin cuadro con nueva:false');
assert(!htmlNotas(l, { uid: 'v1' }).includes('wn-texto'), 'sin cuadro en la galería (uid)');
assert(htmlNotas([], {}).includes('Sin notas todavía'), 'lista vacía');
assert(htmlNotas(null, {}).includes('Cargando'), 'sin cargar');
assert(htmlNotas(l, { tam: 'g' }).includes('wn-g'), 'tamaño');
// vistas: árbol (sin NotasArbol cargado cae a la lista), última nota y edición en el widget
const vm2 = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'notas_arbol.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ htmlNotas })', {});
const l2 = [{ id: 'a', texto: 'vieja', creada: '2026-01-01T10:00:00' }, { id: 'b', texto: 'nueva', creada: '2026-02-01T10:00:00' }, { id: 'c', texto: 'hija', creada: '2026-03-01T10:00:00', padre: 'a' }];
assert(vm2.htmlNotas(l2, { vista: 'arbol' }).includes('data-nota="c"'), 'árbol: salen también las hijas');
const u = vm2.htmlNotas(l2, { vista: 'ultima' }); assert(u.includes('hija') && !u.includes('vieja'), 'última: solo la más reciente');
assert(vm2.htmlNotas([{ ...l2[0], mod: 5 }, l2[1]], { vista: 'ultima' }).includes('vieja'), 'última: gana el mod más reciente');
// burbujas: sin el módulo cae a la lista; con él, un SVG con una burbuja por nota y el texto escapado
assert(!htmlNotas(l, { vista: 'burbujas' }).includes('<svg'), 'burbujas: sin NotasBurbujas cae a la lista');
const vm3 = vm.runInNewContext(['notas_arbol.js', 'notas_burbujas.js', 'graficos.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + '\n({ htmlNotas })', { module: undefined });
const hb = vm3.htmlNotas([...l2, { id: 'x', texto: '<i>mal</i>', creada: '2026-04-01T10:00:00' }], { vista: 'burbujas' });
assert(hb.includes('<svg class="wb"') && ['a', 'b', 'c', 'x'].every(id => hb.includes(`data-nota="${id}"`)), 'burbujas: una por nota, clicables');
assert(!hb.includes('<i>mal</i>') && hb.includes('&lt;i&gt;'), 'burbujas: escapa el texto');
assert(vm2.htmlNotas(l2, { edita: 'b' }).includes('id="wn-edit"'), 'edición: cuadro con la nota');
assert(!vm2.htmlNotas(l2, { edita: 'zzz' }).includes('wn-edit'), 'edición: id desconocido no abre nada');
console.log('test_notas_widget OK');
