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

test('una fila por hábito no archivado con 7 cuadrados (3 atrás, hoy y 3 adelante) y hoy resaltado', () => {
  const h = htmlHabitos({ habitos: hab, marcas }, HOY, {});
  assert.strictEqual(cuenta(h, /<tr class="hb-tr"/g), 2);
  assert.strictEqual(cuenta(h, /<th class=/g), 8, 'fechas arriba (7 días + la esquina)'); assert.strictEqual(cuenta(h, /hb-th-hoy/g), 1);
  assert.strictEqual(cuenta(h, /<button class="hb-d /g), 14);
  assert.ok(h.includes('data-d="2026-12-13"') && !h.includes('data-d="2026-12-12"') && h.includes('data-d="2026-12-19"') && !h.includes('data-d="2026-12-20"'), 'de hoy - 3 a hoy + 3');
  assert.strictEqual(cuenta(h, /hb-hoy/g), 2);
  assert.ok(!h.includes('Archivado'));
  assert.ok(h.includes('Beber &lt;agua&gt;'), 'el nombre se escapa');
});
test('estados: hecho, saltado, pendiente y no toca (como en la pestaña)', () => {
  const f = htmlHabitoFila(hab[0], marcas, HOY, {});
  assert.strictEqual(cuenta(f, /hb-skip/g), 1); assert.strictEqual(cuenta(f, /hb-pendiente/g), 3, 'hoy, 17 y 19');
  assert.ok(htmlHabitoFila(hab[0], marcas, '2026-12-15', {}).includes('hb-ok'));
  const g = htmlHabitoFila(hab[1], marcas, HOY, {});
  assert.ok(g.includes('hb-notoca') && g.includes('hb-pendiente'));
  assert.ok(f.includes('aria-pressed="false"') && f.includes('Miércoles 16 (hoy): pendiente'));
});
test('colores: fallo (rojo) en días pasados sin marca, con símbolo; hecho y saltado también', () => {
  const h = htmlHabitos({ habitos: hab, marcas }, '2026-12-17', {}); // del 14 al 20: el 16 sin marca en «a» = fallo; en «b» (L X V) tocaban el 14 y el 16
  assert.strictEqual(cuenta(h, /hb-fallo/g), 3);
  assert.ok(h.includes('Miércoles 16: no hecho'));
  assert.ok(/hb-fallo[^>]*>✕</.test(h) && /hb-skip[^>]*>–</.test(h));
  const ok = htmlHabitos({ habitos: [hab[0]], marcas }, HOY, { desde: '2026-12-14' }); // 14 y 15 hechos
  assert.ok(/hb-ok[^>]*>✓</.test(ok) && !ok.includes('hb-fallo'));
  assert.ok(htmlHabitoFila(hab[0], marcas, '2026-12-17', { desde: '2026-12-16' }).includes('hb-fallo'), 'la pestaña también lo pinta');
});
test('recuadro translúcido (hb-plazo) en los hábitos «cada N», con su texto; los demás no lo llevan', () => {
  const c = { id: 'c3', nombre: 'Regar', periodo: { tipo: 'cada', n: 3 }, creada: '2026-12-10', mod: 1 }, q = { id: 'q1', nombre: 'Piano', periodo: { tipo: 'cuota', n: 1 }, creada: '2026-11-01', mod: 1 };
  const mq = [{ id: 'q1|2026-12-11', h: 'q1', d: '2026-12-11', e: 'ok', mod: 1 }];
  for (const f of [h => htmlHabitoFila(h, mq, HOY, {}), h => htmlHabitos({ habitos: [h], marcas: mq }, HOY, {})]) {
    assert.strictEqual(cuenta(f(c), /hb-plazo/g), 3, '13, 16 y 19'); assert.ok(f(c).includes('toca (cada 3 días)'));
    assert.ok(/hb-plazo" data-h="q1" data-d="2026-12-18"/.test(f(q)) && cuenta(f(q), /hb-plazo/g) === 1 && f(q).includes('se cumplen 7 días'));
    assert.ok(!f(hab[0]).includes('hb-plazo'));
  }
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
test('galería: dos variantes de Hábitos con ancho propio; 51 en total', () => {
  const v = WVARIANTES.filter(x => x.tipo === 'habitos');
  assert.strictEqual(v.map(x => x.nombre).join('|'), 'Hábitos · Normal|Hábitos · Compacto');
  assert.ok(v.every(x => ['p', 'm', 'g'].includes(x.cfg.tam) && typeof x.cfg.racha === 'boolean'));
  assert.strictEqual(WANCHO.habitos.m, 320); assert.strictEqual(WVARIANTES.length, 51);
});
test('cableado: main.js (tipo, interruptor, cache al abrir), widget.js, widget.html y panel.js', () => {
  const main = leer('main.js'), w = leer('widget.js');
  assert.ok(/habitos: \{ ancho: \{ p: 260, m: 320, g: 420 \}, nombre: 'Hábitos' \}/.test(main));
  assert.ok(main.includes("habitos: ['racha']"));
  assert.ok(/did-finish-load[^\n]*'tareas', 'habitos'\]/.test(main));
  assert.ok(/\['sistema', 'agenda', 'notas', 'tareas', 'habitos', 'alarmas', 'mini', 'juego', 'lectura', 'plan'\]/.test(w));
  assert.ok(w.includes('api.habitosMarcar(b.dataset.h, b.dataset.d, e)') && w.includes("marcar(b, 'skip')") && w.includes("window.addEventListener('focus', pinta)"));
  assert.ok(leer('widget.html').includes('<script src="habitos.js">'));
  assert.ok(leer('panel.js').includes('htmlHabitos(habitosW'));
  assert.ok(leer('pestana_habitos.js').includes('htmlHabitoFila(') && !leer('pestana_habitos.js').includes('data-d="'), 'la pestaña no duplica el constructor');
});
// --- periodicidades nuevas, cantidad y «última vez» ---
const { hbPeriodoTxt } = vm.runInContext('({ hbPeriodoTxt })', ctx);
const cre = { creada: '2026-12-01T10:00:00Z', mod: 1 };
const hQ = { id: 'q', nombre: 'Correr', periodo: { tipo: 'cuota', n: 3 }, ...cre };
const hO = { id: 'o', nombre: 'Vasos', periodo: { tipo: 'diaria' }, objetivo: 4, ...cre };
const hN = { id: 'n', nombre: 'Leer', periodo: { tipo: 'mesdia', pos: -1, dia: 6 }, ...cre };
const mQ = [{ id: 'q|2026-12-15', h: 'q', d: '2026-12-15', e: 'ok', mod: 1 }];
const mO = [{ id: 'o|2026-12-16', h: 'o', d: '2026-12-16', e: 'parcial', c: 2, mod: 1 }];
const limpio = s => assert.ok(!/undefined|NaN|null/.test(s), 'sin undefined/NaN/null: ' + s.slice(0, 200));
test('hbPeriodoTxt: texto para los 7 tipos y nunca lanza', () => {
  const t = p => hbPeriodoTxt(p);
  assert.strictEqual(t({ tipo: 'diaria' }), 'cada día'); assert.strictEqual(t({ tipo: 'cada', n: 3 }), 'cada 3 días');
  assert.strictEqual(t({ tipo: 'semana', dias: [0, 2, 4] }), 'L X V');
  assert.strictEqual(t({ tipo: 'cuota', n: 3 }), '3 veces por semana'); assert.strictEqual(t({ tipo: 'cuota', n: 1 }), '1 vez por semana');
  assert.strictEqual(t({ tipo: 'mes', dia: 15 }), 'día 15 de cada mes'); assert.strictEqual(t({ tipo: 'mes', dia: -1 }), 'último día del mes');
  assert.strictEqual(t({ tipo: 'mesdia', pos: 1, dia: 0 }), 'primer lunes del mes'); assert.strictEqual(t({ tipo: 'mesdia', pos: -1, dia: 6 }), 'último domingo del mes');
  assert.strictEqual(t({ tipo: 'mesdia', pos: 3, dia: 2 }), 'tercer miércoles del mes');
  assert.strictEqual(t({ tipo: 'semanas', n: 2, dias: [0, 2] }), 'cada 2 semanas: L X');
  for (const p of [undefined, null, {}, { tipo: 'raro' }, { tipo: 'semana' }, { tipo: 'semanas', n: 2 }, { tipo: 'mes' }, { tipo: 'mesdia' }]) assert.doesNotThrow(() => { assert.strictEqual(typeof t(p), 'string'); limpio(t(p)); });
});
test('cuota: día libre marcable, contador hecho/meta y «ayer»/«hoy»', () => {
  const f = htmlHabitoFila(hQ, mQ, HOY, {});
  assert.ok(f.includes('hb-libre') && f.includes('hb-cuota') && f.includes('>1/3<') && f.includes('hb-ult'));
  assert.ok(f.includes('sin marcar') && f.includes('3 veces por semana')); limpio(f);
  assert.ok(f.includes('ayer') && !f.includes('hace 1 días'));
  const w = htmlHabitos({ habitos: [hQ], marcas: mQ }, HOY, {});
  assert.ok(w.includes('hb-libre') && w.includes('>1/3<') && w.includes('ayer')); limpio(w);
  assert.ok(!/ style=/.test(w));
  const hoy = htmlHabitoFila(hQ, [...mQ, { id: 'q|2026-12-16', h: 'q', d: '2026-12-16', e: 'ok', mod: 2 }], HOY, {});
  assert.ok(hoy.includes('>hoy<') && hoy.includes('>2/3<'));
  assert.ok(htmlHabitoFila(hQ, [{ id: 'q|2026-12-10', h: 'q', d: '2026-12-10', e: 'ok', mod: 1 }], HOY, {}).includes('hace 6 días'));
});
test('objetivo: día parcial con la cantidad en el widget y en el aria-label', () => {
  const f = htmlHabitoFila(hO, mO, HOY, {});
  assert.ok(f.includes('hb-parcial') && f.includes('2 de 4') && f.includes('en progreso')); limpio(f);
  const w = htmlHabitos({ habitos: [hO], marcas: mO }, HOY, {});
  assert.ok(/hb-parcial[^>]*>2</.test(w) && w.includes('2 de 4')); limpio(w);
  const ok = htmlHabitos({ habitos: [hO], marcas: [{ id: 'o|2026-12-16', h: 'o', d: '2026-12-16', e: 'ok', c: 4, mod: 1 }] }, HOY, {});
  assert.ok(/hb-ok[^>]*>✓</.test(ok) && ok.includes('4 de 4'));
});
test('pestaña: el círculo del día con cantidad lleva «c/meta» (hb-q) y title; sí/no no', () => {
  const f = htmlHabitoFila(hO, mO, HOY, {});
  assert.ok(/<button class="hb-d hb-parcial[^>]*title="[^"]*2 de 4[^"]*"[^>]*>.*?<i class="hb-q">2\/4<\/i><\/button>/.test(f), 'parcial: 2/4 dentro del botón y en el title'); limpio(f);
  assert.strictEqual(cuenta(f, /hb-q/g), 1, 'solo el día con marca');
  const ok = htmlHabitoFila(hO, [{ id: 'o|2026-12-16', h: 'o', d: '2026-12-16', e: 'ok', c: 4, mod: 1 }], HOY, {});
  assert.ok(ok.includes('<i class="hb-q">4/4</i>') && /hb-ok[^>]*title="[^"]*4 de 4/.test(ok));
  const sn = htmlHabitoFila(hab[0], marcas, HOY, {});
  assert.ok(!sn.includes('hb-q'), 'un hábito de sí/no no lleva hb-q');
  assert.ok(!htmlHabitos({ habitos: [hO], marcas: mO }, HOY, {}).includes('hb-q'), 'el widget no cambia');
});
test('sin marcas: «sin marcar»; mesdia y sí/no clásicos no rompen', () => {
  const f = htmlHabitoFila(hN, [], HOY, {}); assert.ok(f.includes('sin marcar') && f.includes('último domingo del mes')); limpio(f);
  const w = htmlHabitos({ habitos: [hN, hQ, hO, ...hab], marcas: [] }, HOY, {}); assert.ok(w.includes('sin marcar')); limpio(w);
  assert.ok(!htmlHabitos({ habitos: [hab[1]], marcas: [] }, HOY, {}).includes('hb-cuota'), 'sin contador si no es de cuota');
});
test('cabecera: una cuota ya cumplida esta semana no cuenta como «toca hoy»', () => {
  const cq = { id: 'q', nombre: 'Piano', periodo: { tipo: 'cuota', n: 1 }, creada: '2026-11-01T10:00:00Z', mod: 1 };
  const mk = (h, d) => ({ id: h + '|' + d, h, d, e: 'ok', mod: 1 });
  const base = htmlHabitos({ habitos: [hab[0], cq], marcas: [] }, HOY, {});
  assert.ok(base.includes('>0/2<'), 'cuota sin cumplir: cuenta');
  const cumplida = htmlHabitos({ habitos: [hab[0], cq], marcas: [mk('q', '2026-12-14')] }, HOY, {});
  assert.ok(cumplida.includes('>0/1<'), 'cuota cumplida: no cuenta, sale 0/1');
});
console.log('TEST OK');
