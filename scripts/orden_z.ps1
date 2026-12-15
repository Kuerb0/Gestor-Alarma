# Lista las ventanas visibles con titulo en orden Z real (la primera = la mas arriba) y emite JSON.
# Los titulos pueden llevar datos privados: se truncan a 40 caracteres y solo salen por la salida, nunca a disco.
param([string]$Filtro = '', [int]$Max = 0)
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class OrdenZ {
  delegate bool Cb(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cb f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
  public static List<object[]> Lista() {
    var r = new List<object[]>();
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h)) return true;
      int n = GetWindowTextLength(h);
      if (n <= 0) return true;
      var sb = new StringBuilder(n + 1);
      GetWindowText(h, sb, sb.Capacity);
      uint pid; GetWindowThreadProcessId(h, out pid);
      bool top = (GetWindowLong(h, -20) & 0x8) != 0;
      r.Add(new object[] { (int)pid, top, sb.ToString() });
      return true;
    }, IntPtr.Zero);
    return r;
  }
}
'@
$salida = @()
$z = 0
foreach ($v in [OrdenZ]::Lista()) {
  $z++
  $t = [string]$v[2]
  if ($Filtro -and $t.IndexOf($Filtro, [StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
  if ($t.Length -gt 40) { $t = $t.Substring(0, 40) }
  $salida += [pscustomobject]@{ z = $z; pid = $v[0]; topmost = $v[1]; titulo = $t }
  if ($Max -gt 0 -and $salida.Count -ge $Max) { break }
}
ConvertTo-Json -InputObject @($salida) -Compress
