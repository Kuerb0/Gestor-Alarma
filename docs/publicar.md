# Publicar una versión, instalador y actualizador

Léelo antes de publicar, de tocar `actualizar.js`, `app.json`, `scripts/` o el nombre del instalador.

## Publicar
1. Sube `version` en `package.json` (es la fuente única; `app.json` la lee de ahí) y haz commit con `npm test` en verde.
2. `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/publicar.ps1 [-Notas "texto"]` (`-Ensayo` solo imprime los pasos). La política de ejecución del sistema bloquea los `.ps1`; el parámetro vale solo para ese proceso.
3. El script exige **árbol limpio**, construye el instalador (`python C:\Github\herramientas-apps\construir.py exe`, ~8 min), crea la etiqueta `v<versión>` (no puede existir ya), hace `git push` y `git push --tags`, y `gh release create` con `dist\GestorAlarma <versión> - Instalador.exe` como asset. Necesita `gh` con sesión iniciada.
4. Lánzalo en segundo plano: tarda. Si `gh` sube el asset, GitHub cambia los espacios del nombre por puntos; el actualizador solo busca que termine en `Instalador.exe`.
- No publiques sin que el usuario lo confirme: sube código y crea una Release pública.

## Empaquetado (`app.json`)
- `exe.archivos` **lista a mano** cada fichero que entra en el instalador. Un `.js`, `.html`, `.css` o `.ps1` nuevo en la raíz se añade ahí, o el instalador sale sin él y la app falla al arrancar. `tests/test_documentacion.js` comprueba que lo listado existe, no que no falte nada: tras añadir un fichero, haz la prueba del instalador (`prueba` en `app.json` arranca la app 8 s con una carpeta de datos temporal).
- `datos_usuario` está vacío: el instalador no toca `%APPDATA%`.

## Actualizador (`actualizar.js`)
- A los ~20 s de arrancar y cada 6 h consulta `releases/latest` de `Kuerb0/Gestor-Alarma` (también «Buscar actualizaciones…» en la bandeja). Si `vX.Y.Z` es mayor que el `package.json` instalado, sale la pastilla «Nueva versión» y la entrada de la bandeja.
- Baja el asset `… Instalador.exe` a `%TEMP%` (solo de `https://github.com/Kuerb0/Gestor-Alarma/releases/download/`, máximo 400 MB) y lo lanza con `/S` en un `cmd` desacoplado: el instalador cierra la app, copia encima y el `cmd` reabre `GestorAlarma.exe`.
- En desarrollo (`npm start`) comprueba pero no instala. No se actualiza en pantalla completa.
- Ojo: el instalador pisa los ficheros de la app, así que cualquier cambio de nombre de fichero o de carpeta de instalación afecta a las instalaciones ya hechas.

## Icono
`assets/icon.png` y `assets/icon.ico` se generan con `python scripts/icono.py assets` (campana de cristal; necesita Pillow).
