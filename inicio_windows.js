// Inicio con Windows por una tarea programada «al iniciar sesión». La carpeta Inicio y la clave Run van en una cola que Windows atiende
// cuando le parece (medido el 29-12-2026: 3 min 28 s después de entrar); la tarea sale en cuanto se abre la sesión. No necesita administrador.
const crypto = require('crypto'), fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const NOMBRE = 'Gestor-Alarma';
const xml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Pura. `marca` identifica la definición (ruta, usuario y opciones): si la tarea registrada la lleva, está al día y no se toca.
function definicion({ exe, args = '', cwd, usuario }) {
  const cuerpo = marca => `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Abre Gestor-Alarma al iniciar sesion [${marca}]</Description></RegistrationInfo>
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${xml(usuario)}</UserId></LogonTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>${xml(usuario)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>4</Priority>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author"><Exec><Command>${xml(exe)}</Command>${args ? `<Arguments>${xml(args)}</Arguments>` : ''}<WorkingDirectory>${xml(cwd)}</WorkingDirectory></Exec></Actions>
</Task>`; // Priority 4 = prioridad normal (sin ponerla, Windows usa 7: por debajo de lo normal, también en disco); PT0S = sin límite (por defecto la mataría a las 72 h)
  const marca = 'ga-' + crypto.createHash('sha1').update(cuerpo('')).digest('hex').slice(0, 12);
  return { marca, xml: cuerpo(marca) };
}
const schtasks = args => new Promise(res => execFile('schtasks.exe', args, { windowsHide: true, timeout: 15000 }, (e, out, err) => res({ ok: !e, out: String(out || ''), error: String(err || (e && e.message) || '').trim() })));

// Deja la tarea registrada (o quitada, con activo = false). Devuelve { ok, cambio?, error? }.
async function aplicar({ activo, tmp, ...def }) {
  const hay = await schtasks(['/Query', '/TN', NOMBRE, '/XML']);
  if (!activo) return hay.ok ? { ...(await schtasks(['/Delete', '/TN', NOMBRE, '/F'])), cambio: true } : { ok: true };
  const d = definicion(def);
  if (hay.ok && hay.out.includes(d.marca)) return { ok: true };
  const f = path.join(tmp, 'gestor-alarma-inicio.xml');
  try {
    fs.writeFileSync(f, '\ufeff' + d.xml, 'utf16le');
    return { ...(await schtasks(['/Create', '/TN', NOMBRE, '/XML', f, '/F'])), cambio: true };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { try { fs.rmSync(f, { force: true }); } catch {} }
}
module.exports = { NOMBRE, definicion, aplicar };
