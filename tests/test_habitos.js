const assert = require('assert');
const H = require('../habitos');

// Fechas de prueba (2026-12-14 es lunes). `hoy` siempre es parámetro.
const hoy = '2026-12-16'; // miércoles
const diaria = { id: 'h1', nombre: 'Leer', periodo: { tipo: 'diaria' }, creada: '2026-12-01T10:00:00', mod: 1 };
const lmv = { id: 'h2', nombre: 'Gimnasio', periodo: { tipo: 'semana', dias: [0, 2, 4] }, creada: '2026-12-01', mod: 1 };
const cada3 = { id: 'h3', nombre: 'Regar', periodo: { tipo: 'cada', n: 3 }, creada: '2026-12-10T08:00:00', mod: 1 };
const m = (h, d, e) => ({ id: H.idMarca(h, d), h, d, e, mod: 1 });

// idMarca
assert.strictEqual(H.idMarca('h1', '2026-12-16'), 'h1|2026-12-16');

// toca
assert.strictEqual(H.toca(diaria, '2026-12-20'), true);
assert.strictEqual(H.toca(lmv, '2026-12-14'), true, 'lunes');
assert.strictEqual(H.toca(lmv, '2026-12-15'), false, 'martes');
assert.strictEqual(H.toca(lmv, '2026-12-16'), true, 'miércoles');
assert.strictEqual(H.toca(lmv, '2026-12-20'), false, 'domingo');
assert.strictEqual(H.toca(cada3, '2026-12-10'), true, 'el día de creación');
assert.strictEqual(H.toca(cada3, '2026-12-11'), false);
assert.strictEqual(H.toca(cada3, '2026-12-13'), true);
assert.strictEqual(H.toca(cada3, '2026-12-16'), true);
assert.strictEqual(H.toca(cada3, '2026-12-09'), false, 'antes de crearse no toca');
assert.strictEqual(H.toca(cada3, '2027-03-31'), true, 'cruza el cambio de hora (DST) sin desfase: 111 días');
assert.strictEqual(H.toca({ ...diaria, periodo: null }, hoy), false, 'periodo roto no toca');

// siete
let s = H.siete(lmv, [], hoy);
assert.strictEqual(s.length, 7);
assert.deepStrictEqual(s.map(x => x.dia), ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']);
assert.deepStrictEqual(s.map(x => x.estado), ['pendiente', 'notoca', 'pendiente', 'notoca', 'notoca', 'pendiente', 'notoca']);
s = H.siete(lmv, [m('h2', '2026-12-16', 'ok'), m('h2', '2026-12-17', 'skip'), m('h2', '2026-12-18', 'skip'), m('h9', '2026-12-21', 'ok')], hoy);
assert.deepStrictEqual(s.map(x => x.estado), ['ok', 'skip', 'skip', 'notoca', 'notoca', 'pendiente', 'notoca'], 'skip en día que no toca se muestra; marca de otro hábito se ignora');
assert.strictEqual(H.siete(diaria, [], '2026-12-30')[6].dia, '2027-01-05', 'cruza de año');
assert.strictEqual(H.siete(diaria, [], hoy, '2026-12-10')[0].dia, '2026-12-10', 'desde otro día (semana pasada)');
assert.strictEqual(H.siete(diaria, [], hoy, '2026-12-24')[6].dia, '2026-12-30', 'semana futura');
// fallo: tocaba, ya pasó y no hay marca (rojo). Antes de crearse no cuenta. Ventana de n días (el widget usa ayer + hoy + 7 = 9)
s = H.siete(diaria, [m('h1', '2026-12-14', 'ok'), m('h1', '2026-12-13', 'skip')], hoy, '2026-12-13', 9);
assert.strictEqual(s.length, 9); assert.strictEqual(s[8].dia, '2026-12-21');
assert.deepStrictEqual(s.map(x => x.estado), ['skip', 'ok', 'fallo', 'pendiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente', 'pendiente'], 'ayer sin marca = fallo; hoy pendiente');
s = H.siete(lmv, [], hoy, '2026-12-14', 3);
assert.deepStrictEqual(s.map(x => x.estado), ['fallo', 'notoca', 'pendiente'], 'un día pasado que no toca sigue en blanco');
assert.deepStrictEqual(H.siete({ ...diaria, creada: '2026-12-16T09:00:00' }, [], hoy, '2026-12-15', 2).map(x => x.estado), ['notoca', 'pendiente'], 'antes de crearse no hay fallo');
assert.strictEqual(H.siete(diaria, [], hoy, hoy, 0).length, 7, 'n raro = 7');

// alternar
let r = H.alternar([], diaria, hoy, 'ok', hoy, 500);
assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.marcas, [{ id: 'h1|2026-12-16', h: 'h1', d: hoy, e: 'ok', mod: 500 }]);
const orig = r.marcas; const copia = JSON.stringify(orig);
r = H.alternar(orig, diaria, hoy, 'ok', hoy, 600); assert.deepStrictEqual(r.marcas, [], 'mismo clic quita');
r = H.alternar(orig, diaria, hoy, 'skip', hoy, 700); assert.deepStrictEqual(r.marcas.map(x => [x.e, x.mod]), [['skip', 700]], 'la otra sustituye');
assert.strictEqual(JSON.stringify(orig), copia, 'no muta la original');
assert.strictEqual(H.alternar([], diaria, '2026-12-17', 'ok', hoy, 1).ok, false, 'ok en futuro no');
assert.strictEqual(typeof H.alternar([], diaria, '2026-12-17', 'ok', hoy, 1).motivo, 'string');
assert.strictEqual(H.alternar([], diaria, '2026-12-17', 'skip', hoy, 1).ok, true, 'skip planificado en futuro');
assert.strictEqual(H.alternar([], diaria, '2026-12-15', 'skip', hoy, 1).ok, false, 'skip en pasado no');
assert.strictEqual(H.alternar([], diaria, '2026-12-15', 'ok', hoy, 1).ok, true, 'ok en pasado');
assert.strictEqual(H.alternar([], { ...diaria, archivado: true }, hoy, 'ok', hoy, 1).ok, false, 'archivado no admite marcas');
assert.strictEqual(H.alternar([], diaria, 'mal', 'ok', hoy, 1).ok, false);
assert.strictEqual(H.alternar([], diaria, hoy, 'zzz', hoy, 1).ok, false);
r = H.alternar([m('h2', hoy, 'ok')], diaria, hoy, 'ok', hoy, 9); assert.strictEqual(r.marcas.length, 2, 'otro hábito no se toca');

// racha
assert.strictEqual(H.racha(diaria, [], hoy), 0);
assert.strictEqual(H.racha(diaria, [m('h1', '2026-12-15', 'ok'), m('h1', '2026-12-14', 'ok')], hoy), 2, 'hoy pendiente no rompe');
assert.strictEqual(H.racha(diaria, [m('h1', hoy, 'ok'), m('h1', '2026-12-15', 'ok'), m('h1', '2026-12-14', 'ok')], hoy), 3);
assert.strictEqual(H.racha(diaria, [m('h1', hoy, 'ok'), m('h1', '2026-12-14', 'ok')], hoy), 1, 'ayer sin marca rompe');
assert.strictEqual(H.racha(diaria, [m('h1', hoy, 'ok'), m('h1', '2026-12-15', 'skip'), m('h1', '2026-12-14', 'ok')], hoy), 2, 'skip es neutro');
assert.strictEqual(H.racha(lmv, [m('h2', hoy, 'ok'), m('h2', '2026-12-14', 'ok')], hoy), 2, 'los días que no tocan se saltan');
assert.strictEqual(H.racha(cada3, [m('h3', '2026-12-13', 'ok'), m('h3', '2026-12-10', 'ok')], hoy), 2, 'cada 3: hoy pendiente, 13 y 10 ok');
assert.strictEqual(H.racha(diaria, [m('h1', '2026-12-15', 'ok'), m('h2', '2026-12-14', 'ok')], hoy), 1, 'marcas de otro hábito no cuentan');
const largo = []; for (let i = 0; i < 500; i++) { const t = Date.UTC(2026, 11, 16) - i * 864e5; largo.push(m('h1', new Date(t).toISOString().slice(0, 10), 'ok')); }
assert.strictEqual(H.racha({ ...diaria, creada: '2020-01-01' }, largo, hoy), 400, 'tope de 400 días');
assert.strictEqual(H.racha(diaria, largo, hoy) <= 16, true, 'no cuenta antes de crearse');

// limpiaHabito
assert.deepStrictEqual(H.limpiaHabito({ id: 'a', nombre: '  Beber agua ', periodo: { tipo: 'cada', n: 2 }, creada: '2026-12-01', mod: 5, archivado: true, extra: 1 }),
  { id: 'a', nombre: 'Beber agua', periodo: { tipo: 'cada', n: 2 }, creada: '2026-12-01', mod: 5, archivado: true });
assert.deepStrictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'diaria' }, creada: '2026-12-01', mod: 'no', archivado: 'si' }),
  { id: 'a', nombre: 'x', periodo: { tipo: 'diaria' }, creada: '2026-12-01' }, 'mod no numérico y archivado no true se omiten');
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x'.repeat(80), periodo: { tipo: 'diaria' }, creada: '2026-12-01' }).nombre.length, 60);
assert.strictEqual(H.limpiaHabito({ id: '', nombre: 'x', periodo: { tipo: 'diaria' } }), null);
assert.strictEqual(H.limpiaHabito({ id: 'a'.repeat(65), nombre: 'x', periodo: { tipo: 'diaria' } }), null);
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: '   ', periodo: { tipo: 'diaria' } }), null);
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'cada', n: 1 } }), null, 'N fuera de 2..365');
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'cada', n: 366 } }), null);
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'semana', dias: [] } }), null, 'semana sin días');
assert.deepStrictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'semana', dias: [4, 0, 0, 9, 'x'] }, creada: '2026-12-01' }).periodo, { tipo: 'semana', dias: [0, 4] });
assert.strictEqual(H.limpiaHabito(null), null);
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'raro' } }), null);

// limpiaMarca
assert.deepStrictEqual(H.limpiaMarca({ id: 'h1|2026-12-16', h: 'h1', d: '2026-12-16', e: 'ok', mod: 3, x: 1 }), { id: 'h1|2026-12-16', h: 'h1', d: '2026-12-16', e: 'ok', mod: 3 });
assert.deepStrictEqual(H.limpiaMarca({ id: 'h1|2026-12-16', h: 'h1', d: '2026-12-16', e: 'skip', mod: NaN }), { id: 'h1|2026-12-16', h: 'h1', d: '2026-12-16', e: 'skip' });
assert.strictEqual(H.limpiaMarca({ id: 'h1|2026-13-40', h: 'h1', d: '2026-13-40', e: 'ok' }), null, 'fecha imposible');
assert.strictEqual(H.limpiaMarca({ id: 'h1|x', h: 'h1', d: '16/12/2026', e: 'ok' }), null);
assert.strictEqual(H.limpiaMarca({ id: 'h1|2026-12-16', h: 'h1', d: '2026-12-16', e: 'hecho' }), null);
assert.strictEqual(H.limpiaMarca(undefined), null);

console.log('TEST OK');
