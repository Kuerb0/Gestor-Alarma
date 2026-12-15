// Letra, opacidad y acento del engranaje de los widgets: comprobaciones estáticas (sin Electron)
const assert = require('assert'), fs = require('fs'), path = require('path');
const { ACENTOS } = require('../ajustes_widget');
const css = fs.readFileSync(path.join(__dirname, '..', 'widget.css'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', 'widget.js'), 'utf8');
for (const a of ACENTOS) assert.ok(new RegExp('\\.ac-' + a.nombre + '\\s*\\{[^}]*' + a.color, 'i').test(css), 'widget.css: falta .ac-' + a.nombre + ' con ' + a.color);
// la lista copiada en widget.js (el HTML del widget no carga el módulo) coincide con la oficial
const m = js.match(/const ACENTOS = (\[\[.*?\]\]);/); assert.ok(m, 'widget.js: falta la lista ACENTOS');
assert.deepStrictEqual(eval(m[1]).map(([k, c]) => [k, c]), ACENTOS.map(a => [a.nombre, a.color]), 'ACENTOS de widget.js distinto del de ajustes_widget.js');
assert.ok(/--wop\b/.test(css), 'widget.css: falta --wop');
assert.ok(/color-mix\([^)]*var\(--wfondo\)[^)]*var\(--wop\)/.test(css), 'la opacidad debe mezclarse solo con --wfondo');
// constructores de HTML (plantillas): sin style= ni on…= (CSP)
const plantillas = js.match(/`(?:[^`\\]|\\.)*`/g) || [];
for (const p of plantillas) { assert.ok(!/\sstyle\s*=/i.test(p), 'style= en una plantilla HTML: ' + p.slice(0, 80)); assert.ok(!/<[^>]*\son[a-z]+\s*=/i.test(p), 'on…= en una plantilla HTML: ' + p.slice(0, 80)); }
for (const k of ['data-letra', 'w-opac', 'cfg-ac']) assert.ok(js.includes(k), 'widget.js: falta ' + k);
console.log('TEST OK');
