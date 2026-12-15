// Capturar widgets: los .ps1 nuevos son ASCII fuera de comentarios y main.js/.gitignore lo tienen cableado.
const fs = require('fs'), path = require('path'), assert = require('assert');
const raiz = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(raiz, f), 'utf8');
for (const f of ['scripts/orden_z.ps1', 'scripts/capturar.ps1']) {
  const sinComentarios = leer(f).split(/\r?\n/).filter(l => !/^\s*#/.test(l)).join('\n');
  assert.ok(!/[^\x00-\x7F]/.test(sinComentarios), f + ' tiene caracteres no ASCII fuera de comentarios');
}
const main = leer('main.js');
assert.ok(main.includes('--capturar=') && main.includes('capturas.json'), 'main.js sin --capturar= / capturas.json');
assert.ok(/^scripts\/capturas\/\s*$/m.test(leer('.gitignore')), '.gitignore sin scripts/capturas/');
console.log('TEST OK');
