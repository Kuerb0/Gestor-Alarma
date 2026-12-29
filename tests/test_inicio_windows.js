// node tests/test_inicio_windows.js  → debe acabar en "TEST OK"
// La definición de la tarea «al iniciar sesión» (pura) y que main.js la use. No registra nada en Windows.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { definicion } = require('../inicio_windows');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const base = { exe: 'C:\\Apps\\A & B\\GestorAlarma.exe', cwd: 'C:\\Apps\\A & B\\app', usuario: 'EQUIPO\\persona' };
const d = definicion(base);
assert.ok(d.xml.includes('<LogonTrigger>') && !d.xml.includes('<Delay>'), 'al iniciar sesión y sin espera');
assert.ok(d.xml.includes('<ExecutionTimeLimit>PT0S<'), 'sin límite: por defecto Windows la mataría a las 72 h');
assert.ok(d.xml.includes('<Priority>4<'), 'prioridad normal: por defecto va por debajo');
assert.ok(d.xml.includes('<RunLevel>LeastPrivilege<') && d.xml.includes('<StopIfGoingOnBatteries>false<') && d.xml.includes('<DisallowStartIfOnBatteries>false<'));
assert.ok(d.xml.includes('A &amp; B') && !/A & B/.test(d.xml), 'las rutas se escapan');
assert.ok(d.xml.includes(d.marca) && /^ga-[0-9a-f]{12}$/.test(d.marca));
assert.ok(!d.xml.includes('<Arguments>') && definicion({ ...base, args: '"C:\\x"' }).xml.includes('<Arguments>&quot;C:\\x&quot;</Arguments>'));
assert.strictEqual(definicion(base).marca, d.marca, 'misma definición, misma marca');
assert.notStrictEqual(definicion({ ...base, exe: 'D:\\otra.exe' }).marca, d.marca, 'si cambia la ruta se vuelve a registrar');
const main = leer('main.js'), listo = main.slice(main.indexOf('app.whenReady()'), main.indexOf("app.on('will-quit', () => globalShortcut"));
assert.ok(leer('app.json').includes('"inicio_windows.js"'), 'app.json debe listar inicio_windows.js');
assert.ok(listo.indexOf('restaurarWidgets()') > 0 && listo.indexOf('restaurarWidgets()') < listo.indexOf('crearVentana()'), 'los widgets se abren antes que el panel');
assert.ok(listo.indexOf('crearVentana()') < listo.indexOf('aplicarInicio()'));
console.log('TEST OK');
