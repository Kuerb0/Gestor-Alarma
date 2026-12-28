# Modo lectura: mientras corre, minimiza (nunca cierra) toda ventana que no sea WhatsApp, ZapFast o YouTube Music. Lo lanza main.js al pulsar el widget Lectura
# y se para al volver a pulsarlo; si Gestor-Alarma muere, sale solo (si no, seguiria minimizando sin forma de pararlo).
# Con -Abrir <nombre> no vigila: trae al frente la ventana de esa app o, si no esta abierta, la lanza desde el menu Inicio. Sale con 3 si no esta instalada.
param([int]$Excluir = 0, [string]$Propio = '', [string]$Abrir = '')
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text; using System.Text.RegularExpressions;
public class V { public IntPtr H; public uint Pid; public string Exe, Ruta, Clase, T; public bool Min; }
public static class LC {
  delegate bool EP(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rr, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int cb; public R mon, work; public uint f; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool b, uint p);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, int f, StringBuilder s, ref int n);
  static readonly HashSet<string> Naveg = new HashSet<string> { "vivaldi.exe", "opera.exe", "chrome.exe", "msedge.exe", "brave.exe", "firefox.exe" };
  // Piezas de Windows sin las que no se puede usar (ni apagar) el equipo
  static readonly HashSet<string> Sistema = new HashSet<string> { "searchhost.exe", "startmenuexperiencehost.exe", "shellexperiencehost.exe", "shellhost.exe", "textinputhost.exe", "lockapp.exe", "logonui.exe", "consent.exe", "credentialuibroker.exe", "taskmgr.exe" };
  // Que app permitida es: whatsapp, zapfast, youtube music o "" (ninguna). La musica es una app web: vale su ventana y tambien una pestana del navegador, mientras sea la que se ve
  public static string App(string exe, string titulo) {
    if (exe.StartsWith("whatsapp.") || (exe == "applicationframehost.exe" && titulo == "WhatsApp")) return "whatsapp";
    if (exe == "zapfast.exe") return "zapfast";
    if (Naveg.Contains(exe) && Regex.IsMatch(titulo, @"^YouTube Music( - .*\| YouTube Music)?$|(^|[|\-] )YouTube Music( [-\u2014] [^-|]+)?$")) return "youtube music";
    return "";
  }
  public static bool Permitida(string exe, string clase, string titulo) {
    return App(exe, titulo) != "" || Sistema.Contains(exe) || (exe == "explorer.exe" && clase != "CabinetWClass"); // escritorio, barra y Alt+Tab si; carpetas no
  }
  static string Ruta(uint pid) {
    IntPtr h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return "";
    try { var s = new StringBuilder(1024); int n = 1024; return QueryFullProcessImageName(h, 0, s, ref n) ? s.ToString() : ""; } finally { CloseHandle(h); }
  }
  static bool Tapa(IntPtr h) { // la activa ocupa todo su monitor (juego sin bordes)
    if (h != GetForegroundWindow()) return false;
    R r; var i = new MI(); i.cb = Marshal.SizeOf(typeof(MI));
    return GetWindowRect(h, out r) && GetMonitorInfo(MonitorFromWindow(h, 2), ref i) && r.L <= i.mon.L && r.T <= i.mon.T && r.Rr >= i.mon.Rr && r.B >= i.mon.B;
  }
  // Ventanas de app, de arriba abajo. Solo las que tienen boton de minimizar o tapan el monitor: los widgets y mascotas de otras apps no lo tienen y se dejan en paz
  public static List<V> Ventanas() {
    var l = new List<V>();
    EnumWindows((h, x) => {
      if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero || (GetWindowLong(h, -20) & 0x80) != 0) return true;
      int c; if (DwmGetWindowAttribute(h, 14, out c, 4) == 0 && c != 0) return true;
      if ((GetWindowLong(h, -16) & 0x20000) == 0 && !Tapa(h)) return true;
      var t = new StringBuilder(512); GetWindowText(h, t, 512); var k = new StringBuilder(64); GetClassName(h, k, 64);
      var v = new V(); v.H = h; v.T = t.ToString(); v.Clase = k.ToString(); v.Min = IsIconic(h); GetWindowThreadProcessId(h, out v.Pid);
      v.Ruta = Ruta(v.Pid); v.Exe = v.Ruta.Substring(v.Ruta.LastIndexOf('\\') + 1).ToLowerInvariant(); l.Add(v); return true;
    }, IntPtr.Zero);
    return l;
  }
  public static List<V> Fuera(uint excluir, string propio) {
    return Ventanas().FindAll(v => !v.Min && v.Pid != excluir && !(propio.Length > 0 && string.Equals(v.Ruta, propio, StringComparison.OrdinalIgnoreCase)) && !Permitida(v.Exe, v.Clase, v.T));
  }
  public static void Minimiza(IntPtr h) { ShowWindowAsync(h, 6); }
  public static bool Trae(string app) {
    foreach (var v in Ventanas()) if (App(v.Exe, v.T) == app) { if (v.Min) ShowWindowAsync(v.H, 9); SetForegroundWindow(v.H); return true; }
    return false;
  }
}
'@
if ($Abrir) {
  if ([LC]::Trae($Abrir.ToLower())) { exit 0 }
  $a = Get-StartApps | Where-Object { $_.Name -eq $Abrir } | Select-Object -First 1
  if (-not $a) { exit 3 }
  Start-Process ('shell:AppsFolder\' + $a.AppID)
  exit 0
}
$antes = @{}  # hacen falta dos vueltas seguidas: una app web tarda un instante en poner su titulo
while (Get-Process -Id $Excluir -ErrorAction SilentlyContinue) {
  try {
    $ahora = @{}
    foreach ($v in [LC]::Fuera([uint32]$Excluir, $Propio)) { $ahora[[string]$v.H] = 1; if ($antes.ContainsKey([string]$v.H)) { [LC]::Minimiza($v.H) } }
    $antes = $ahora
  } catch {}
  Start-Sleep -Milliseconds 400
}
