// Regresión 1.19.1: en 1.14.0 un comentario se comió `conservar('correo', c)` y la app dejó de actualizar Outlook tras arrancar.
const assert = require('assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const cuerpo = src.slice(src.indexOf('async function leerCorreo'), src.indexOf('// Ciudades del tiempo'));
assert(/^\s*conservar\('correo', c\);/m.test(cuerpo), "leerCorreo debe llamar a conservar('correo', c) en su propia línea (no dentro de un comentario)");
console.log('test_main_correo OK');
