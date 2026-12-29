// node tests/test_pantalla_completa.js  → debe acabar en "TEST OK"
// pantalla_completa.ps1: las capas de Windows que tapan el monitor (Alt+Tab, vista de tareas, recorte) no son una app a pantalla completa,
// y hacen falta dos lecturas seguidas para esconder los widgets. Se ejecuta el bucle de verdad con lecturas inventadas (no mira la pantalla).
const assert = require('assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ps = fs.readFileSync(path.join(__dirname, '..', 'pantalla_completa.ps1'), 'utf8').replace(/\r\n/g, '\n');
const cs = /Add-Type @'\n([\s\S]*?)\n'@/.exec(ps)[1];
const linea = ps.split('\n').find(l => l.startsWith('  $v = try'));
assert.ok(linea && ps.includes('$previa = 0'), 'falta la lectura con antirrebote');
if (process.platform === 'win32') {
  const correr = c => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from("$ProgressPreference='SilentlyContinue'\n" + c, 'utf16le').toString('base64')], { encoding: 'utf8' }).trim();
  const casos = [['XamlExplorerHostIslandWindow', 'explorer', 1], ['ForegroundStaging', 'explorer', 1], ['MultitaskingViewFrame', 'explorer', 1], ['XamlWindow', 'snippingtool', 1],
    ['XamlWindow', 'otra', 0], ['Chrome_WidgetWin_1', 'opera', 0], ['Window Class', 'zapfast', 0], ['UnityWndClass', 'juego', 0], ['Progman', 'explorer', 0]];
  const r = correr("Add-Type @'\n" + cs + "\n'@\n" + casos.map(([c, p]) => `[int][PC]::EsCapa('${c}','${p}')`).join('\n')).split(/\s+/).map(Number);
  casos.forEach(([c, p, v], i) => assert.strictEqual(r[i], v, c + ' / ' + p));
  // fantasmas: una ventana normal no lo es; oculta, cloaked, de herramienta, transparente al ratón o que no se activa, sí (apps de la bandeja)
  const f = correr("Add-Type @'\n" + cs + "\n'@\n" + [['$true', 0, 0x100, 0], ['$false', 0, 0, 1], ['$true', 2, 0, 1], ['$true', 0, 0x80, 1], ['$true', 0, 0x80020, 1], ['$true', 0, 0x08000000, 1], ['$true', 0, 0x40008, 0]].map(([v, k, x]) => `[int][PC]::EsFantasma(${v},${k},${x})`).join('\n')).split(/\s+/).map(Number);
  assert.deepStrictEqual(f, [0, 1, 1, 1, 1, 1, 0], 'ventanas fantasma');
  // N = ventana normal, F = app a pantalla completa, C = capa de Windows
  const estados = s => correr(`Add-Type 'public static class PC { public static string S = "${s}"; public static int I = 0; public static bool Capa() { return S[I] == (char)67; } public static bool Completa() { return S[I] == (char)70; } }'
$antes = $null; $previa = 0; $o = ''
while ([PC]::I -lt [PC]::S.Length) {
${linea}
  $antes = $v; $o += $v; [PC]::I++
}
$o`);
  assert.strictEqual(estados('NCCCN'), '00000', 'la vista de tareas o un recorte no esconden');
  assert.strictEqual(estados('NFN'), '000', 'un instante no esconde');
  assert.strictEqual(estados('NFFFN'), '00110', 'un juego o un vídeo sí esconden, y al salir vuelven al momento');
  assert.strictEqual(estados('FFCCFN'), '011110', 'Alt+Tab desde un juego los deja escondidos');
  assert.strictEqual(estados('CN'), '00', 'arrancar con una capa delante');
}
assert.ok(!/s == 2/.test(cs), 'el «ocupado» de Windows es global: no vale como pista');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), ap = main.slice(main.indexOf('function aplicarCompleta'), main.indexOf('function vigilarCompleta'));
assert.ok(!/\.hide\(\)[^\n]*widgets|widgets\.forEach/.test(ap), 'la pantalla completa no esconde los widgets');
console.log('TEST OK');
