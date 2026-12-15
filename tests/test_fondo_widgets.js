// node tests/test_fondo_widgets.js  → debe acabar en "TEST OK"
// widgets_fondo.ps1 localiza los widgets por el título de widget.html: los dos deben seguir de acuerdo, y el script debe ir en el instalador.
const assert = require('assert'), fs = require('fs'), path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const titulo = /<title>([^<]*)<\/title>/.exec(leer('widget.html'))[1];
const ps = leer('widgets_fondo.ps1'), marca = /StartsWith\("([^"]+)"\)/.exec(ps)[1].replace(/\\u00b7/i, '·');
assert.ok(titulo.startsWith(marca), 'el título del widget («' + titulo + '») debe empezar por «' + marca + '»');
for (const f of ['panel.html', 'overlay.html']) assert.ok(!(/<title>([^<]*)<\/title>/.exec(leer(f))[1]).startsWith(marca), f + ' no debe llevar la marca de widget');
// PowerShell 5.1 lee un .ps1 sin BOM como ANSI: un «·» suelto en el código estropea la marca y el script no encuentra ningún widget (así estuvo roto hasta 1.37)
assert.ok(!ps.split('\n').filter(l => !l.trim().startsWith('#')).some(l => /[^\x00-\x7f]/.test(l)), 'widgets_fondo.ps1: solo ASCII fuera de los comentarios (usa \\u00B7)');
assert.ok(leer('app.json').includes('"widgets_fondo.ps1"'), 'app.json debe listar widgets_fondo.ps1');
assert.ok(/HWND_BOTTOM/.test(ps) && /\(IntPtr\)1/.test(ps));
console.log('TEST OK');
