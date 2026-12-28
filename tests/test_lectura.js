// node tests/test_lectura.js  → debe acabar en "TEST OK"
// lectura.ps1: qué ventanas deja el modo lectura (función real del script, títulos inventados; no minimiza nada) y que va en el instalador.
const assert = require('assert'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const ps = leer('lectura.ps1'), cs = /Add-Type @'\n([\s\S]*?)\n'@/.exec(ps)[1];
assert.ok(leer('app.json').includes('"lectura.ps1"'), 'app.json debe listar lectura.ps1');
assert.ok(!/[^\x00-\x7f]/.test(ps), 'lectura.ps1: solo ASCII (PowerShell 5.1 lo lee como ANSI)');
assert.ok(/while \(Get-Process -Id \$Excluir/.test(ps), 'debe salir solo si Gestor-Alarma muere: si no, seguiría minimizando para siempre');
if (process.platform === 'win32') {
  const N = 'Chrome_WidgetWin_1', casos = [
    ['whatsapp.root.exe', 'x', 'WhatsApp', 1], ['whatsapp.exe', 'x', 'WhatsApp', 1], ['zapfast.exe', 'Window Class', 'ZapFast', 1],
    ['vivaldi.exe', N, 'YouTube Music', 1], ['vivaldi.exe', N, 'YouTube Music - Una canción | YouTube Music', 1], ['opera.exe', N, 'Una canción | YouTube Music - Opera', 1], ['vivaldi.exe', N, 'YouTube Music - Vivaldi', 1],
    ['vivaldi.exe', N, 'Un vídeo - YouTube', 0], ['opera.exe', N, 'YouTube - Opera', 0], ['opera.exe', N, 'youtube music - Buscar con Google - Opera', 0], ['opera.exe', N, 'YouTube Music - Buscar con Google - Opera', 0], ['notepad.exe', 'Notepad', 'YouTube Music', 0],
    ['explorer.exe', 'Progman', 'Program Manager', 1], ['explorer.exe', 'Shell_TrayWnd', '', 1], ['explorer.exe', 'CabinetWClass', 'Descargas', 0],
    ['searchhost.exe', 'x', 'Buscar', 1], ['taskmgr.exe', 'TaskManagerWindow', 'x', 1], ['applicationframehost.exe', 'ApplicationFrameWindow', 'Configuración', 0], ['discord.exe', N, 'Discord', 0], ['', 'x', 'x', 0]];
  const orden = "$ProgressPreference='SilentlyContinue'\nAdd-Type @'\n" + cs + "\n'@\n" + casos.map(([e, c, t]) => `[int][LC]::Permitida('${e}','${c}','${t}')`).join('\n');
  const tmp = path.join(require('os').tmpdir(), 'test_lectura_' + process.pid + '.ps1'); // por fichero: el script no cabe en la línea de órdenes
  fs.writeFileSync(tmp, '\ufeff' + orden);
  let r; try { r = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmp], { encoding: 'utf8' }).trim().split(/\s+/).map(Number); } finally { fs.rmSync(tmp, { force: true }); }
  casos.forEach(([e, c, t, v], i) => assert.strictEqual(r[i], v, e + ' / ' + c + ' / ' + t));
}
console.log('TEST OK');
