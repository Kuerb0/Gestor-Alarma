// Comprueba por texto (main.js no se puede cargar sin Electron) que los hábitos están cableados: IPC, canal, api y sincronización.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), pre = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
test('main.js tiene los cuatro IPC de hábitos', () => {
  for (const c of ['leer', 'guardar', 'borrar', 'marcar']) assert.ok(main.includes("ipcMain.handle('habitos:" + c + "'"), c);
});
test('habitos:guardar valida y aplica el objetivo (poner o quitar)', () => {
  const i = main.indexOf("ipcMain.handle('habitos:guardar'"), f = main.slice(i, main.indexOf("ipcMain.handle('habitos:borrar'"));
  assert.ok(f.includes('h.objetivo'), 'menciona h.objetivo');
  assert.ok(/delete \w+\.objetivo/.test(f), 'borra el objetivo cuando no viene');
  assert.ok(f.includes('Number.isInteger(h.objetivo)'), 'valida que sea entero');
});
test('preload.js: canal habitos y cuatro métodos de api', () => {
  assert.match(pre, /CANALES = \[[^\]]*'habitos'/);
  for (const m of ['habitosLeer', 'habitosGuardar', 'habitosBorrar', 'habitosMarcar']) assert.ok(pre.includes(m + ':'), m);
});
test('smFusionar sincroniza hábitos y marcas', () => {
  const f = main.slice(main.indexOf('function smFusionar'), main.indexOf('let smEstadoTxt'));
  assert.ok(f.includes('habitos_marcas') && f.includes('habitos:'));
});
console.log('TEST OK');
