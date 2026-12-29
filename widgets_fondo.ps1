# Mantiene los widgets del escritorio de Gestor-Alarma SIEMPRE por debajo de las demás ventanas (HWND_BOTTOM, sin activar).
# Lo lanza main.js y vive con él. Busca las ventanas visibles del proceso -Pid cuyo título empieza por «Widget ·» (el <title> de widget.html)
# y las reenvía al fondo unas diez veces por segundo: si Windows o showInactive() las suben un instante, el destello dura una décima.
param([int]$Pid_ = 0)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class WF {
  delegate bool EP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int c, uint f);
  public static void Fondo(uint pid) {
    var hs = new List<IntPtr>(); bool mal = false;  // mal = hay una ventana ajena por debajo de algun widget
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (!IsWindowVisible(h)) return true;
      var s = new StringBuilder(64); GetWindowText(h, s, 64); 
      if (p == pid && s.ToString().StartsWith("Widget \u00B7")) hs.Add(h);
      else if (hs.Count > 0 && !mal) { GetClassName(h, s, 64); string k = s.ToString(); mal = k != "Progman" && k != "WorkerW"; }
      return true;
    }, IntPtr.Zero);
    if (!mal) return;  // ya estan al fondo: no se molesta a Windows (ni a un juego a pantalla completa)
    foreach (var h in hs) SetWindowPos(h, (IntPtr)1, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);  // HWND_BOTTOM; NOSIZE | NOMOVE | NOACTIVATE
  }
}
'@
while ($true) { try { [WF]::Fondo([uint32]$Pid_) } catch {}; Start-Sleep -Milliseconds 100 }
