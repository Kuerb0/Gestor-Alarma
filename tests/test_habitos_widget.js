// Widget Hábitos: htmlHabitos (tabla del widget) / htmlHabitoFila (filas de la pestaña) en graficos.js y el cableado en main.js, widget.js y panel.js.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(leer('habitos.js'), ctx); // deja `Habitos` en el contexto (como en el widget)
const { htmlHabitos, htmlHabitoFila, WVARIANTES, WANCHO } = vm.runInContext(leer('graficos.js') + '\n({ htmlHabitos, htmlHabitoFila, WVARIANTES, WANCHO })', ctx);
const H = ctx.Habitos, HOY = '2026-12-16', cuenta = (h, re) => (h.match(re) || []).length;
const hab = [
  { id: 'a', nombre: 'Beber <agua>', periodo: { tipo: 'diaria' }, creada: '2026-12-01T10:00:00Z', mod: 1 },
  { id: 'b', nombre: 'Gimnasio', periodo: { tipo: 'semana', dias: [0, 2, 4] }, creada: '2026-12-01T10:00:00Z', mod: 1 },
  { id: 'c', nombre: 'Archivado', periodo: { tipo: 'diaria' }, creada: '2026-12-01T10:00:00Z', mod: 1, archivado: true },
];
const marcas = [{ id: 'a|2026-12-15', h: 'a', d: '2026-12-15', e: 'ok', mod: 1 }, { id: 'a|2026-12-14', h: 'a', d: '2026-12-14', e: 'ok', mod: 1 }, { id: 'a|2026-12-18', h: 'a', d: '2026-12-18', e: 'skip', mod: 1 }];

test('una fila por hábito no archivado con 9 cuadrados (ayer + hoy + 7) y hoy resaltado', () => {
  const h = htmlHabitos({ habitos: hab, marcas }, HOY, {});
  assert.strictEqual(cuenta(h, /<tr class="hb-tr"/g), 2);
  assert.strictEqual(cuenta(h, /<th class=/g), 10, 'fechas arriba (9 días + la esquina)'); assert.strictEqual(cuenta(h, /hb-th-hoy/g), 1);
  assert.strictEqual(cuenta(h, /<button class="hb-d /g), 18);
  assert.ok(h.indexOf('data-d="2026-12-15"') < h.indexOf('data-d="2026-12-16"') && h.includes('data-d="2026-12-23"') && !h.includes('data-d="2026-12-24"'), 'empieza en ayer y acaba en hoy + 7');
  assert.strictEqual(cuenta(h, /hb-hoy/g), 2);
  assert.ok(!h.includes('Archivado'));
  assert.ok(h.includes('Beber &lt;agua&gt;'), 'el nombre se escapa');
});
test('estados: hecho, saltado, pendiente y no toca (como en la pestaña)', () => {
  const f = htmlHabitoFila(hab[0], marcas, HOY, {});
  assert.strictEqual(cuenta(f, /hb-skip/g), 1); assert.strictEqual(cuenta(f, /hb-pendiente/g), 6);
  assert.ok(htmlHabitoFila(hab[0], marcas, '2026-12-15', {}).includes('hb-ok'));
  const g = htmlHabitoFila(hab[1], marcas, HOY, {});
  assert.ok(g.includes('hb-notoca') && g.includes('hb-pendiente'));
  assert.ok(f.includes('aria-pressed="false"') && f.includes('Miércoles 16 (hoy): pendiente'));
});
test('colores: fallo (rojo) en días pasados sin marca, con símbolo; hecho y saltado también', () => {
  const h = htmlHabitos({ habitos: hab, marcas }, '2026-12-17', {}); // ayer (16) sin marca en «a» = fallo; «b» (L X V) el 16 tocaba
  assert.strictEqual(cuenta(h, /hb-fallo/g), 2);
  assert.ok(h.includes('Miércoles 16: no hecho'));
  assert.ok(/hb-fallo[^>]*>✕</.test(h) && /hb-skip[^>]*>–</.test(h));
  const ok = htmlHabitos({ habitos: hab, marcas }, HOY, {}); // ayer (15) hecho
  assert.ok(/hb-ok[^>]*>✓</.test(ok) && !ok.includes('hb-fallo'));
  assert.ok(htmlHabitoFila(hab[0], marcas, '2026-12-17', { desde: '2026-12-16' }).includes('hb-fallo'), 'la pestaña también lo pinta');
});
test('racha: «Racha n» si hay y se puede ocultar; hoy pendiente no la rompe', () => {
  assert.strictEqual(H.racha(hab[0], marcas, HOY), 2);
  assert.ok(htmlHabitos({ habitos: hab, marcas }, HOY, {}).includes('aria-label="Racha 2"') && htmlHabitos({ habitos: hab, marcas }, HOY, {}).includes('hb-fuego'));
  const sin = htmlHabitos({ habitos: hab, marcas }, HOY, { racha: false });
  assert.ok(!sin.includes('hb-racha') && !sin.includes('Racha'));
});
test('cabecera: hechos hoy / que tocan hoy', () => {
  const m2 = [...marcas, { id: 'a|2026-12-16', h: 'a', d: '2026-12-16', e: 'ok', mod: 2 }];
  assert.ok(htmlHabitos({ habitos: hab, marcas: m2 }, HOY, {}).includes('>1/2<'));
  assert.ok(htmlHabitos({ habitos: hab, marcas }, HOY, {}).includes('>0/2<'));
});
test('vacío, sin cargar, archivados solos y aviso', () => {
  assert.ok(htmlHabitos({ habitos: [], marcas: [] }, HOY, {}).includes('Sin hábitos'));
  assert.ok(htmlHabitos({ habitos: [hab[2]], marcas: [] }, HOY, {}).includes('Sin hábitos'));
  assert.ok(htmlHabitos(null, HOY, {}).includes('Cargando'));
  assert.ok(htmlHabitos({ habitos: hab, marcas }, HOY, { msg: 'no se puede <completar>' }).includes('hb-aviso') && !htmlHabitos({ habitos: hab, marcas }, HOY, {}).includes('hb-aviso'));
});
test('tamaño y CSP: clases wt-p/m/g, sin style= ni on…=; la pestaña añade editar y tarjeta', () => {
  assert.ok(htmlHabitos({ habitos: hab, marcas }, HOY, { tam: 'g' }).includes('wt-g') && htmlHabitos({ habitos: hab, marcas }, HOY, { tam: 'x' }).includes('wt-m'));
  const h = htmlHabitos({ habitos: hab, marcas }, HOY, { msg: 'x' });
  assert.ok(!/ style=/.test(h) && !/ on[a-z]+=/.test(h));
  assert.ok(!h.includes('hb-ed') && !h.includes('tarjeta'));
  const p = htmlHabitoFila(hab[0], marcas, HOY, { editar: true, tarjeta: true });
  assert.ok(p.includes('hb-ed') && p.includes('tarjeta'));
});
test('galería: dos variantes de Hábitos con ancho propio; 45 en total', () => {
  const v = WVARIANTES.filter(x => x.tipo === 'habitos');
  assert.strictEqual(v.map(x => x.nombre).join('|'), 'Hábitos · Normal|Hábitos · Compacto');
  assert.ok(v.every(x => ['p', 'm', 'g'].includes(x.cfg.tam) && typeof x.cfg.racha === 'boolean'));
  assert.strictEqual(WANCHO.habitos.m, 320); assert.strictEqual(WVARIANTES.length, 45);
});
test('cableado: main.js (tipo, interruptor, cache al abrir), widget.js, widget.html y panel.js', () => {
  const main = leer('main.js'), w = leer('widget.js');
  assert.ok(/habitos: \{ ancho: \{ p: 260, m: 320, g: 420 \}, nombre: 'Hábitos' \}/.test(main));
  assert.ok(main.includes("habitos: ['racha']"));
  assert.ok(/did-finish-load[^\n]*'tareas', 'habitos'\]/.test(main));
  assert.ok(/\['sistema', 'agenda', 'notas', 'tareas', 'habitos', 'alarmas', 'mini'\]/.test(w));
  assert.ok(w.includes('api.habitosMarcar(b.dataset.h, b.dataset.d, e)') && w.includes("marcar(b, 'skip')") && w.includes("window.addEventListener('focus', pinta)"));
  assert.ok(leer('widget.html').includes('<script src="habitos.js">'));
  assert.ok(leer('panel.js').includes('htmlHabitos(habitosW'));
  assert.ok(leer('pestana_habitos.js').includes('htmlHabitoFila(') && !leer('pestana_habitos.js').includes('data-d="'), 'la pestaña no duplica el constructor');
});
console.log('TEST OK');
