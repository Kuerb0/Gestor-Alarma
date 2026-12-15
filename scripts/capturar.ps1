# Captura cada widget de la app EN MARCHA (aunque esten tapados) y comprueba el orden Z real.
# Escribe en -Carpeta: <id>.png, capturas.json (lo escribe la app) y orden-z.json. Sin tocar ajustes ni cerrar nada.
param([string]$Carpeta = '')
$ErrorActionPreference = 'Stop'
if (-not $Carpeta) { $Carpeta = Join-Path $PSScriptRoot 'capturas' }
New-Item -ItemType Directory -Force -Path $Carpeta | Out-Null
$Carpeta = (Resolve-Path $Carpeta).Path
$exe = Join-Path $env:LOCALAPPDATA 'Programs\GestorAlarma\GestorAlarma.exe'
if (-not (Test-Path $exe)) { Write-Host 'No encuentro la app instalada.'; exit 2 }
$enMarcha = @(Get-Process -Name GestorAlarma, electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith((Split-Path $exe), [StringComparison]::OrdinalIgnoreCase) })
if ($enMarcha.Count -eq 0) { Write-Host 'Arranca la app primero.'; exit 2 }
$json = Join-Path $Carpeta 'capturas.json'
$antes = if (Test-Path $json) { (Get-Item $json).LastWriteTimeUtc } else { [datetime]::MinValue }
Start-Process -FilePath $exe -ArgumentList ('--capturar="' + $Carpeta + '"') | Out-Null
$limite = (Get-Date).AddSeconds(20)
$listo = $false
while ((Get-Date) -lt $limite) {
  if ((Test-Path $json) -and ((Get-Item $json).LastWriteTimeUtc -gt $antes)) { $listo = $true; break }
  Start-Sleep -Milliseconds 300
}
if (-not $listo) { Write-Host 'No aparecio capturas.json en 20 s.'; exit 1 }
$info = Get-Content $json -Raw | ConvertFrom-Json
$todos = @(& (Join-Path $PSScriptRoot 'orden_z.ps1') | ConvertFrom-Json | ForEach-Object { $_ })
$esW = { param($v) $v.titulo -like 'Widget*' }
$widgets = @($todos | Where-Object { & $esW $_ })
$normales = @($todos | Where-Object { -not (& $esW $_) -and -not $_.topmost } | Select-Object -First 3)
$minW = if ($widgets.Count) { ($widgets | Measure-Object z -Minimum).Minimum } else { 0 }
$maxN = if ($normales.Count) { ($normales | Measure-Object z -Maximum).Maximum } else { 0 }
$ok = ($widgets.Count -gt 0) -and ($minW -gt $maxN)
$orden = [pscustomobject]@{
  ok = $ok
  widgets = @($widgets | ForEach-Object { [pscustomobject]@{ z = $_.z; pid = $_.pid; topmost = $_.topmost; titulo = $_.titulo } })
  normales = @($normales | ForEach-Object { [pscustomobject]@{ z = $_.z; pid = $_.pid; topmost = $_.topmost; titulo = '(otra ventana)' } })
}
ConvertTo-Json -InputObject $orden -Depth 4 | Set-Content -Path (Join-Path $Carpeta 'orden-z.json') -Encoding UTF8
foreach ($w in $info.widgets) { Write-Host (Join-Path $Carpeta ($w.id + '.png')) }
if ($info.fallos -and $info.fallos.Count) { Write-Host ('Fallos: ' + ($info.fallos -join '; ')) }
if ($ok) { Write-Host 'ORDEN OK' } else { Write-Host 'ORDEN MAL' }
