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
// fallo: tocaba, ya pasó y no hay marca (rojo). Antes de crearse no cuenta. Ventana de n días (aquí 9)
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
assert.strictEqual(H.alternar([], diaria, '2026-12-15', 'skip', hoy, 1).ok, true, 'skip en pasado: los días pasados se corrigen');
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

// plazo: el recuadro de los hábitos «cada N»
const plazos = (h, mk, desde, n) => H.siete(h, mk, hoy, desde, n).map(x => H.plazo(h, mk, x.dia));
assert.deepStrictEqual(plazos(cada3, [], '2026-12-09', 8), [0, 3, 0, 0, 3, 0, 0, 3], 'cada 3 días: los días que toca, desde que se creó');
const sem1 = { id: 'h7', nombre: 'Piano', periodo: { tipo: 'cuota', n: 1 }, creada: '2026-11-01', mod: 1 };
assert.deepStrictEqual(plazos(sem1, [m('h7', '2026-12-10', 'ok')], '2026-12-13', 7), [0, 0, 0, 0, 7, 0, 0], 'una vez por semana: a los 7 días de la última');
assert.deepStrictEqual(plazos(sem1, [m('h7', '2026-12-10', 'ok'), m('h7', '2026-12-14', 'ok')], '2026-12-15', 7), [0, 0, 0, 0, 0, 0, 7], 'hacerlo antes vuelve a contar desde ese día');
assert.deepStrictEqual(plazos(sem1, [m('h7', '2026-12-10', 'ok'), m('h7', '2026-12-17', 'ok')], '2026-12-17', 1), [7], 'hacerlo justo ese día no quita el recuadro');
assert.deepStrictEqual(plazos(sem1, [m('h7', '2026-12-10', 'skip')], '2026-12-13', 7), [0, 0, 0, 0, 0, 0, 0], 'saltado no es hecho; sin ninguna vez no hay plazo');
assert.deepStrictEqual([H.plazo(diaria, [], hoy), H.plazo(lmv, [], hoy), H.plazo(null, [], hoy), H.plazo(cada3, [], 'mal')], [0, 0, 0, 0], 'los demás no llevan recuadro');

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

// ---- Periodos nuevos: mes, mesdia, semanas, cuota ----
const con = (periodo, creada = '2026-11-01', id = 'hx') => ({ id, nombre: 'x', periodo, creada, mod: 1 });
const hace = (h, dias) => dias.every(d => H.toca(h, d));
const nunca = (h, dias) => dias.every(d => !H.toca(h, d));

// mes: día 31 se acorta al último día de meses cortos
const m31 = con({ tipo: 'mes', dia: 31 });
assert.ok(hace(m31, ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-06-30', '2026-12-31', '2028-02-29']), '31: último día de cada mes');
assert.ok(nunca(m31, ['2026-02-27', '2026-04-29', '2026-01-30', '2028-02-28', '2026-12-15']), '31: no toca antes del último día');
const m30 = con({ tipo: 'mes', dia: 30 });
assert.ok(hace(m30, ['2026-02-28', '2026-04-30', '2026-12-30', '2028-02-29']) && nunca(m30, ['2026-12-31', '2026-02-27']), '30 en febrero → 28/29');
const m29 = con({ tipo: 'mes', dia: 29 });
assert.ok(hace(m29, ['2026-02-28', '2028-02-29', '2026-03-29']) && nunca(m29, ['2028-02-28', '2026-03-28']), '29: 28 en año no bisiesto, 29 en bisiesto');
const m15 = con({ tipo: 'mes', dia: 15 });
assert.ok(hace(m15, ['2026-02-15', '2026-12-15']) && nunca(m15, ['2026-12-14', '2026-12-16']));
const mUlt = con({ tipo: 'mes', dia: -1 });
assert.ok(hace(mUlt, ['2026-01-31', '2026-02-28', '2028-02-29', '2026-04-30']) && nunca(mUlt, ['2026-02-27', '2026-04-29', '2026-01-30']), '-1 = último día');
assert.strictEqual(H.toca(m15, 'mal'), false);

// mesdia: «primer lunes», «último domingo», 4.º… (2026-12-01 es martes; 2026-11-01 domingo; 2027-01-01 viernes)
const primLun = con({ tipo: 'mesdia', pos: 1, dia: 0 });
assert.ok(hace(primLun, ['2026-12-07', '2027-01-04', '2026-11-02']) && nunca(primLun, ['2026-12-14', '2026-12-28', '2026-12-01', '2026-11-09']), 'primer lunes');
const ultDom = con({ tipo: 'mesdia', pos: -1, dia: 6 });
assert.ok(hace(ultDom, ['2026-12-27', '2027-01-31', '2026-11-29']) && nunca(ultDom, ['2026-12-20', '2027-01-24', '2026-11-22']), 'último domingo');
const cuartoDom = con({ tipo: 'mesdia', pos: 4, dia: 6 });
assert.ok(hace(cuartoDom, ['2026-11-22', '2027-01-24', '2026-12-27']) && nunca(cuartoDom, ['2026-11-29', '2027-01-31', '2026-11-15']), '4.º domingo');
const ultLun = con({ tipo: 'mesdia', pos: -1, dia: 0 });
assert.ok(hace(ultLun, ['2026-12-28', '2027-01-25']) && nunca(ultLun, ['2026-12-21', '2027-01-18']), 'último lunes');
const ultFeb = con({ tipo: 'mesdia', pos: -1, dia: 5 }); // último sábado de febrero 2026 = 28
assert.ok(hace(ultFeb, ['2026-02-28']) && nunca(ultFeb, ['2026-02-21']), 'último sábado de febrero');

// semanas: cada 2 semanas, desde la semana (lun–dom) de `creada`
const s2 = con({ tipo: 'semanas', n: 2, dias: [0, 2, 4] }, '2026-12-16'); // creada miércoles; su semana empieza el lunes 14
assert.ok(hace(s2, ['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-28', '2026-12-30', '2027-01-01', '2027-01-11']), 'semana de creación (incluido el lunes anterior a creada), +2 y +4 semanas');
assert.ok(nunca(s2, ['2026-12-15', '2026-12-17', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-23', '2026-12-25', '2027-01-04', '2027-01-06', '2026-12-07', '2026-12-09', '2026-12-13']), 'días no elegidos, semana intermedia y semanas anteriores a la de creación');
const s3 = con({ tipo: 'semanas', n: 3, dias: [6] }, '2026-12-14');
assert.ok(hace(s3, ['2026-12-20', '2027-01-10', '2027-01-31']) && nunca(s3, ['2026-12-27', '2027-01-03', '2027-01-17']), 'cada 3 semanas, domingo');
assert.strictEqual(H.toca(con({ tipo: 'semanas', n: 2, dias: [0] }, 'sin fecha'), '2026-12-14'), false, 'creada no válida → no toca');
assert.strictEqual(H.toca(con({ tipo: 'semanas', n: 2, dias: [0] }, ''), '2026-12-14'), false);
// siete con semanas: antes de creada no hay fallo
s = H.siete(s2, [], hoy, '2026-12-14', 3); // hoy = miércoles 16
assert.deepStrictEqual(s.map(x => x.estado), ['notoca', 'notoca', 'pendiente'], 'lunes anterior a creada: notoca');
s = H.siete(s2, [], hoy, '2026-12-16', 4);
assert.deepStrictEqual(s.map(x => x.estado), ['pendiente', 'notoca', 'pendiente', 'notoca']);

// cuota: n veces por semana natural lun–dom (2026-12-14 lunes; hoy miércoles 16)
const cu3 = con({ tipo: 'cuota', n: 3 }, '2026-11-01', 'h4');
assert.ok(hace(cu3, ['2026-12-14', '2026-12-20', '2027-01-01']), 'cuota: cualquier día es libre');
const estados = (h, marcas, desde, n) => H.siete(h, marcas, hoy, desde, n).map(x => x.estado);
assert.deepStrictEqual(estados(cu3, [], '2026-12-14', 7), ['libre', 'libre', 'libre', 'libre', 'libre', 'libre', 'libre'], 'semana en curso con 0 marcas: sin pendiente ni fallo');
assert.deepStrictEqual(estados(cu3, [m('h4', '2026-12-14', 'ok'), m('h4', '2026-12-15', 'ok'), m('h4', '2026-12-16', 'ok')], '2026-12-14', 7),
  ['ok', 'ok', 'ok', 'libre', 'libre', 'libre', 'libre'], 'semana en curso cumplida: lo demás sigue libre');
assert.deepStrictEqual(estados(cu3, [m('h4', '2026-12-17', 'skip')], '2026-12-17', 1), ['skip']);
// semana pasada (7–13): cumplida → domingo libre; incumplida → domingo fallo; con skip → domingo libre; domingo marcado → su marca
const sem = d => ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].slice(0, d);
const oks = (idh, k) => sem(k).map(d => m(idh, d, 'ok'));
assert.deepStrictEqual(estados(cu3, oks('h4', 3), '2026-12-07', 7), ['ok', 'ok', 'ok', 'libre', 'libre', 'libre', 'libre'], 'semana pasada cumplida: domingo libre');
assert.deepStrictEqual(estados(cu3, oks('h4', 2), '2026-12-07', 7), ['ok', 'ok', 'libre', 'libre', 'libre', 'libre', 'fallo'], 'semana pasada incumplida: solo el domingo falla');
assert.deepStrictEqual(estados(cu3, [...oks('h4', 2), m('h4', '2026-12-11', 'skip')], '2026-12-07', 7), ['ok', 'ok', 'libre', 'libre', 'skip', 'libre', 'libre'], 'con un skip en la semana no falla');
assert.deepStrictEqual(estados(cu3, [...oks('h4', 2), m('h4', '2026-12-13', 'ok')], '2026-12-07', 7)[6], 'ok', 'domingo con marca: su marca');
assert.deepStrictEqual(estados(cu3, [...oks('h4', 2), m('h4', '2026-12-13', 'skip')], '2026-12-07', 7)[6], 'skip');
assert.strictEqual(estados(cu3, oks('h9', 3).map(x => ({ ...x, h: 'h9' })), '2026-12-13', 1)[0], 'fallo', 'marcas de otro hábito no cuentan');
// semana de creación (creada miércoles 9): nunca falla; antes de creada, notoca
const cuNuevo = con({ tipo: 'cuota', n: 3 }, '2026-12-09T08:00:00', 'h4');
assert.deepStrictEqual(estados(cuNuevo, [], '2026-12-07', 7), ['notoca', 'notoca', 'libre', 'libre', 'libre', 'libre', 'libre'], 'semana de creación: domingo libre, lunes y martes anteriores a creada notoca');
// la semana siguiente a la de creación sí puede fallar
assert.strictEqual(estados(cuNuevo, [], '2026-12-13', 1)[0], 'libre');
const cuAnt = con({ tipo: 'cuota', n: 2 }, '2026-11-25', 'h4'); // creada miércoles; semana 23–29 nov
assert.strictEqual(estados(cuAnt, [], '2026-11-29', 1)[0], 'libre', 'domingo de la semana de creación');
assert.strictEqual(estados(cuAnt, [], '2026-12-06', 1)[0], 'fallo', 'domingo de la semana siguiente, incumplida');
// el comportamiento de los demás periodos no cambia
assert.deepStrictEqual(estados(diaria, [], '2026-12-15', 2), ['fallo', 'pendiente']);

// racha de cuota: semanas naturales seguidas cumplidas (n = 2)
const cu2 = con({ tipo: 'cuota', n: 2 }, '2026-11-01', 'h4');
const dos = (...ds) => ds.map(d => m('h4', d, 'ok'));
const sem14 = dos('2026-12-14', '2026-12-15'), sem07 = dos('2026-12-07', '2026-12-13'), sem30 = dos('2026-11-30', '2026-12-02'), sem23 = dos('2026-11-23');
assert.strictEqual(H.racha(cu2, [], hoy), 0);
assert.strictEqual(H.racha(cu2, [...sem07, ...sem30], hoy), 2, 'semana en curso sin cumplir aún no rompe');
assert.strictEqual(H.racha(cu2, [...sem14, ...sem07, ...sem30], hoy), 3, 'la semana en curso cumplida suma');
assert.strictEqual(H.racha(cu2, [...sem14, ...sem07, ...sem30, ...sem23], hoy), 3, 'una semana con 1 de 2 rompe');
assert.strictEqual(H.racha(cu2, [...sem14, ...sem30], hoy), 1, 'una semana pasada incumplida rompe');
assert.strictEqual(H.racha(cu2, [...sem14, m('h4', '2026-12-08', 'skip'), ...sem30], hoy), 2, 'semana con skip: neutra');
assert.strictEqual(H.racha(cu2, [...sem07, m('h4', '2026-12-17', 'skip')], hoy), 1, 'skip en la semana en curso: neutra; solo suma la anterior');
assert.strictEqual(H.racha(cu2, [...sem14, ...dos('2026-12-08', '2026-12-09'), m('h4', '2026-12-10', 'skip')], hoy), 2, 'semana cumplida con un skip: también suma');
assert.strictEqual(H.racha(cu2, [...dos('2026-12-07', '2026-12-08'), ...dos('2026-11-30', '2026-12-01'), ...dos('2026-11-23', '2026-11-24')].filter(x => x.h === 'h4'), hoy), 3);
// no cuenta semanas anteriores a la de creación
const cu2n = con({ tipo: 'cuota', n: 2 }, '2026-12-09', 'h4');
assert.strictEqual(H.racha(cu2n, [...sem14, ...sem07, ...sem30], hoy), 2, 'la semana de creación (7–13) es la última que cuenta');
assert.strictEqual(H.racha(cu2, [...sem07].map(x => ({ ...x, h: 'otro' })), hoy), 0, 'marcas de otro hábito no cuentan');
// tope de 60 semanas
const larga = []; for (let i = 0; i < 80; i++) { for (const k of [0, 1]) larga.push(m('h4', suma7(i, k), 'ok')); }
function suma7(i, k) { return H.sumaDias('2026-12-14', -7 * i + k); }
assert.strictEqual(H.racha(con({ tipo: 'cuota', n: 2 }, '2020-01-01', 'h4'), larga, hoy), 60, 'tope de 60 semanas');

// limpiaPeriodo de los tipos nuevos (valores límite y basura) vía limpiaHabito
const per = p => { const r = H.limpiaHabito({ id: 'a', nombre: 'x', periodo: p, creada: '2026-12-01' }); return r && r.periodo; };
assert.deepStrictEqual(per({ tipo: 'cuota', n: 1 }), { tipo: 'cuota', n: 1 });
assert.deepStrictEqual(per({ tipo: 'cuota', n: 7, extra: 1 }), { tipo: 'cuota', n: 7 });
for (const n of [0, 8, 2.5, '3', null, undefined, NaN, -1]) assert.strictEqual(per({ tipo: 'cuota', n }), null, 'cuota n=' + String(n));
assert.deepStrictEqual(per({ tipo: 'mes', dia: 1 }), { tipo: 'mes', dia: 1 });
assert.deepStrictEqual(per({ tipo: 'mes', dia: 31 }), { tipo: 'mes', dia: 31 });
assert.deepStrictEqual(per({ tipo: 'mes', dia: -1 }), { tipo: 'mes', dia: -1 });
for (const dia of [0, 32, -2, 1.5, '5', null, undefined, NaN]) assert.strictEqual(per({ tipo: 'mes', dia }), null, 'mes dia=' + String(dia));
for (const pos of [1, 2, 3, 4, -1]) assert.deepStrictEqual(per({ tipo: 'mesdia', pos, dia: 0, x: 1 }), { tipo: 'mesdia', pos, dia: 0 });
assert.deepStrictEqual(per({ tipo: 'mesdia', pos: 4, dia: 6 }), { tipo: 'mesdia', pos: 4, dia: 6 });
for (const pos of [0, 5, -2, 1.5, '1', null, undefined]) assert.strictEqual(per({ tipo: 'mesdia', pos, dia: 2 }), null, 'mesdia pos=' + String(pos));
for (const dia of [-1, 7, 1.5, '2', null, undefined]) assert.strictEqual(per({ tipo: 'mesdia', pos: 1, dia }), null, 'mesdia dia=' + String(dia));
assert.deepStrictEqual(per({ tipo: 'semanas', n: 2, dias: [4, 0, 0, 9, 'x', -1] }), { tipo: 'semanas', n: 2, dias: [0, 4] }, 'semanas: dias únicos y ordenados');
assert.deepStrictEqual(per({ tipo: 'semanas', n: 52, dias: [6] }), { tipo: 'semanas', n: 52, dias: [6] });
for (const n of [1, 53, 2.5, '2', null, undefined]) assert.strictEqual(per({ tipo: 'semanas', n, dias: [0] }), null, 'semanas n=' + String(n));
for (const dias of [[], [9], ['a'], null, undefined, 'lunes']) assert.strictEqual(per({ tipo: 'semanas', n: 2, dias }), null, 'semanas dias=' + String(dias));
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'cuota' } }), null, 'cuota sin n: hábito no válido');
assert.strictEqual(H.limpiaHabito({ id: 'a', nombre: 'x', periodo: 'cuota' }), null);

// ---- Cantidad por día: objetivo, marcas parciales, ultimaVez, progreso, cantidad ----
{
  const ob = (n, extra = {}) => ({ id: 'hq', nombre: 'Agua', periodo: { tipo: 'diaria' }, creada: '2026-12-01', mod: 1, ...(n === undefined ? {} : { objetivo: n }), ...extra });
  const mq = (d, e, c) => ({ id: H.idMarca('hq', d), h: 'hq', d, e, ...(c === undefined ? {} : { c }), mod: 1 });
  const est = (h, marcas, desde = hoy, n = 1) => H.siete(h, marcas, hoy, desde, n).map(x => x.estado);

  // limpiaHabito con objetivo
  const lo = v => H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'diaria' }, creada: '2026-12-01', objetivo: v });
  assert.strictEqual(lo(2).objetivo, 2); assert.strictEqual(lo(99).objetivo, 99); assert.strictEqual(lo(3).objetivo, 3);
  for (const v of [1, 100, 2.5, '3', null, 0, -2, NaN]) { const r = lo(v); assert.ok(r, 'el hábito no se rechaza con objetivo ' + String(v)); assert.ok(!('objetivo' in r), 'objetivo inválido se descarta: ' + String(v)); }
  assert.ok(!('objetivo' in H.limpiaHabito({ id: 'a', nombre: 'x', periodo: { tipo: 'diaria' } })), 'ausente → sin campo');

  // limpiaMarca con parcial / c
  const lm = (e, c) => H.limpiaMarca({ id: 'hq|2026-12-16', h: 'hq', d: '2026-12-16', e, ...(c === undefined ? {} : { c }), mod: 4 });
  assert.deepStrictEqual(lm('parcial', 2), { id: 'hq|2026-12-16', h: 'hq', d: '2026-12-16', e: 'parcial', c: 2, mod: 4 });
  for (const c of [undefined, 0, 100, 1.5, '2', null, -1]) assert.strictEqual(lm('parcial', c), null, 'parcial exige c válido: ' + String(c));
  assert.strictEqual(lm('ok', 3).c, 3); assert.strictEqual(lm('ok', 99).c, 99); assert.strictEqual(lm('ok', 3).mod, 4);
  for (const c of [0, 100, 1.5, '2', null]) { const r = lm('ok', c); assert.ok(r && r.e === 'ok' && !('c' in r) && r.mod === 4, 'ok con c inválido conserva la marca sin c: ' + String(c)); }
  assert.ok(!('c' in lm('ok')), 'ok sin c');
  assert.ok(!('c' in lm('skip', 2)), 'skip nunca lleva c');

  // alternar con objetivo 3: vacío → 1 → 2 → ok(3) → vacío
  const h3 = ob(3);
  let mk = [];
  const paso = () => { const r = H.alternar(mk, h3, hoy, 'ok', hoy, 10); assert.strictEqual(r.ok, true); mk = r.marcas; return mk.length ? { e: mk[0].e, c: mk[0].c } : null; };
  assert.deepStrictEqual(paso(), { e: 'parcial', c: 1 });
  assert.deepStrictEqual(paso(), { e: 'parcial', c: 2 });
  assert.deepStrictEqual(paso(), { e: 'ok', c: 3 });
  assert.strictEqual(paso(), null, 'ok completa → quita la marca');
  assert.strictEqual(H.alternar([mq(hoy, 'skip')], h3, hoy, 'ok', hoy, 11).marcas.map(x => x.e + x.c).join(), 'parcial1', 'desde skip → parcial 1');
  assert.strictEqual(H.alternar([mq(hoy, 'parcial', 1)], h3, hoy, 'ok', hoy, 12).marcas[0].mod, 12, 'mod = ahora');
  assert.strictEqual(H.alternar([], h3, '2026-12-17', 'ok', hoy, 1).ok, false, 'ok futuro rechazado con objetivo');
  assert.strictEqual(H.alternar([], { ...h3, archivado: true }, hoy, 'ok', hoy, 1).ok, false);
  r = H.alternar([mq(hoy, 'parcial', 2)], h3, hoy, 'skip', hoy, 13); assert.deepStrictEqual(r.marcas.map(x => x.e), ['skip'], 'skip sustituye al parcial');
  assert.ok(!('c' in r.marcas[0]));
  r = H.alternar([mq(hoy, 'skip')], h3, hoy, 'skip', hoy, 13); assert.deepStrictEqual(r.marcas, [], 'skip repetido quita');
  r = H.alternar([], ob(2), hoy, 'ok', hoy, 1); assert.deepStrictEqual([r.marcas[0].e, r.marcas[0].c], ['parcial', 1], 'objetivo 2: 1 parcial');
  r = H.alternar(r.marcas, ob(2), hoy, 'ok', hoy, 2); assert.deepStrictEqual([r.marcas[0].e, r.marcas[0].c], ['ok', 2], 'objetivo 2: luego ok');
  assert.deepStrictEqual(H.alternar([], diaria, hoy, 'ok', hoy, 1).marcas.map(x => 'c' in x), [false], 'sin objetivo: ok sin c como siempre');

  // siete con parcial
  assert.deepStrictEqual(est(h3, [mq(hoy, 'parcial', 1)]), ['parcial']);
  assert.deepStrictEqual(est(h3, [mq(hoy, 'ok', 3)]), ['ok']);
  assert.deepStrictEqual(est(h3, [mq(hoy, 'ok')]), ['ok'], 'ok sin c = objetivo');
  assert.deepStrictEqual(est(ob(5), [mq(hoy, 'ok', 3)]), ['parcial'], 'ok con c < objetivo tras subir el objetivo');
  assert.deepStrictEqual(est(ob(2), [mq(hoy, 'parcial', 3)]), ['ok'], 'parcial con c ≥ objetivo tras bajarlo');
  assert.deepStrictEqual(est(ob(), [mq(hoy, 'parcial', 2)]), ['pendiente'], 'parcial sin objetivo se ignora');
  assert.deepStrictEqual(est(ob(), [mq('2026-12-15', 'parcial', 2)], '2026-12-15'), ['fallo'], 'parcial ignorada en día pasado = fallo');
  assert.deepStrictEqual(est(h3, [mq('2026-12-15', 'parcial', 2)], '2026-12-15'), ['parcial'], 'parcial pasada sigue parcial');
  assert.deepStrictEqual(est(h3, [mq(hoy, 'skip')]), ['skip']);

  // racha: los parciales no cuentan (y rompen como una marca ausente)
  assert.strictEqual(H.racha(h3, [mq(hoy, 'ok', 3), mq('2026-12-15', 'ok', 3)], hoy), 2);
  assert.strictEqual(H.racha(h3, [mq(hoy, 'ok', 3), mq('2026-12-15', 'parcial', 2), mq('2026-12-14', 'ok', 3)], hoy), 1, 'parcial ayer rompe');
  assert.strictEqual(H.racha(h3, [mq(hoy, 'parcial', 2), mq('2026-12-15', 'ok', 3)], hoy), 1, 'parcial hoy no suma ni rompe');
  assert.strictEqual(H.racha(ob(5), [mq(hoy, 'ok', 3), mq('2026-12-15', 'ok', 5)], hoy), 1, 'ok con c < objetivo es parcial: no cuenta');
  assert.strictEqual(H.racha(ob(), [mq(hoy, 'parcial', 2), mq('2026-12-15', 'ok')], hoy), 1, 'parcial sin objetivo ignorada');
  assert.strictEqual(H.racha(ob(2), [mq(hoy, 'parcial', 3)], hoy), 1, 'parcial con c ≥ objetivo cuenta');

  // cuota: los parciales no cuentan para la semana
  const cq = ob(2, { periodo: { tipo: 'cuota', n: 2 } });
  assert.deepStrictEqual(H.progreso(cq, [mq('2026-12-14', 'ok', 2), mq('2026-12-15', 'parcial', 1)], hoy), { hecho: 1, meta: 2, perdonada: false });
  assert.strictEqual(H.racha(cq, [mq('2026-12-14', 'ok', 2), mq('2026-12-15', 'parcial', 1)], hoy), 0, 'parcial no completa la cuota');
  assert.strictEqual(H.racha(cq, [mq('2026-12-14', 'ok', 2), mq('2026-12-15', 'ok', 2)], hoy), 1);
  assert.deepStrictEqual(est(cq, [mq(hoy, 'parcial', 1)]), ['parcial']);
  assert.deepStrictEqual(est(cq, [mq('2026-12-07', 'ok', 2), mq('2026-12-08', 'parcial', 1)], '2026-12-13'), ['fallo'], 'parciales no evitan el fallo');

  // ultimaVez
  assert.strictEqual(H.ultimaVez(diaria, [m('h1', hoy, 'ok')], hoy), 0);
  assert.strictEqual(H.ultimaVez(diaria, [m('h1', '2026-12-13', 'ok'), m('h1', '2026-12-10', 'ok')], hoy), 3);
  assert.strictEqual(H.ultimaVez(diaria, [], hoy), null);
  assert.strictEqual(H.ultimaVez(diaria, [m('h1', '2026-12-17', 'ok')], hoy), null, 'día futuro ignorado');
  assert.strictEqual(H.ultimaVez(diaria, [m('h1', '2026-12-17', 'ok'), m('h1', '2026-12-14', 'ok')], hoy), 2);
  assert.strictEqual(H.ultimaVez(diaria, [m('h1', hoy, 'skip')], hoy), null, 'skip no cuenta');
  assert.strictEqual(H.ultimaVez(diaria, [m('h2', hoy, 'ok')], hoy), null, 'marca de otro hábito');
  assert.strictEqual(H.ultimaVez(h3, [mq(hoy, 'parcial', 2), mq('2026-12-14', 'ok', 3)], hoy), 2, 'parcial no cuenta');
  assert.strictEqual(H.ultimaVez(ob(), [mq(hoy, 'parcial', 2)], hoy), null, 'parcial ignorada');
  assert.strictEqual(H.ultimaVez(ob(5), [mq(hoy, 'ok', 3)], hoy), null, 'ok con c < objetivo no cuenta');

  // progreso (solo cuota)
  const cu = con({ tipo: 'cuota', n: 3 }, '2026-11-01', 'h4');
  assert.deepStrictEqual(H.progreso(cu, [], hoy), { hecho: 0, meta: 3, perdonada: false });
  assert.deepStrictEqual(H.progreso(cu, [m('h4', '2026-12-14', 'ok')], hoy), { hecho: 1, meta: 3, perdonada: false });
  assert.deepStrictEqual(H.progreso(cu, [m('h4', '2026-12-14', 'ok'), m('h4', '2026-12-16', 'ok'), m('h4', '2026-12-20', 'ok')], hoy), { hecho: 3, meta: 3, perdonada: false });
  assert.deepStrictEqual(H.progreso(cu, [m('h4', '2026-12-14', 'ok'), m('h4', '2026-12-17', 'skip')], hoy), { hecho: 1, meta: 3, perdonada: true });
  assert.deepStrictEqual(H.progreso(cu, [m('h4', '2026-12-13', 'ok'), m('h4', '2026-12-21', 'ok'), m('h9', '2026-12-15', 'ok')], hoy), { hecho: 0, meta: 3, perdonada: false }, 'solo la semana en curso y su hábito');
  assert.strictEqual(H.progreso(diaria, [], hoy), null); assert.strictEqual(H.progreso(lmv, [], hoy), null); assert.strictEqual(H.progreso(cada3, [], hoy), null);
  assert.strictEqual(H.progreso(con({ tipo: 'mes', dia: 3 }), [], hoy), null);

  // cantidad
  assert.strictEqual(H.cantidad(diaria, [], hoy), null, 'sin objetivo → null');
  assert.deepStrictEqual(H.cantidad(h3, [], hoy), { c: 0, meta: 3 });
  assert.deepStrictEqual(H.cantidad(h3, [mq(hoy, 'parcial', 2)], hoy), { c: 2, meta: 3 });
  assert.deepStrictEqual(H.cantidad(h3, [mq(hoy, 'ok', 3)], hoy), { c: 3, meta: 3 });
  assert.deepStrictEqual(H.cantidad(h3, [mq(hoy, 'ok')], hoy), { c: 3, meta: 3 }, 'ok sin c = objetivo');
  assert.deepStrictEqual(H.cantidad(h3, [mq(hoy, 'ok', 9)], hoy), { c: 3, meta: 3 }, 'tope en meta');
  assert.deepStrictEqual(H.cantidad(ob(5), [mq(hoy, 'ok', 3)], hoy), { c: 3, meta: 5 });
  assert.deepStrictEqual(H.cantidad(h3, [mq(hoy, 'skip')], hoy), { c: 0, meta: 3 }, 'skip = 0');
  assert.deepStrictEqual(H.cantidad(h3, [mq('2026-12-15', 'parcial', 2)], hoy), { c: 0, meta: 3 }, 'otro día');
}

console.log('TEST OK');
