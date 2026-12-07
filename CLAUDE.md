# Gestor-Alarma

Panel lateral para Windows (Electron 45, JavaScript sin transpilar ni dependencias de ejecución) fijo al borde derecho del monitor principal: pestañas Inicio, Alarmas, Correo, Agenda, Tiempo, Notas, Sistema, Uso y Widgets. Además dibuja widgets sueltos en el escritorio y un overlay con fichas de alarmas arriba a la derecha. Una sola persona, datos locales.

Estado: en uso, versión en `package.json` (publicada como Release de GitHub `Kuerb0/Gestor-Alarma`). Absorbió al antiguo Gestor-Alarmas (`alarmas.js`).

## Stack y convenciones
- `package.json` solo trae `electron` (devDependency); no hay build ni bundler: lo que está en la raíz es lo que se ejecuta. `panel.html`/`panel.js`/`panel.css` son el panel, `widget.*` los widgets, `overlay.*` las fichas.
- Todo en español (interfaz, comentarios, commits). Pruebas con `node --test` (`tests/test_*.js`, cada una acaba en «TEST OK»); sin framework.
- La lógica va en módulos puros que reciben «ahora» como parámetro (`tiempo.js`, `vistas_agenda.js`, `alarmas.js`, `burbujas.js`, `tema_fondo.js`, `posicion_widgets.js`): se prueban sin Electron. Los efectos (Outlook, red, disco) quedan en `main.js`, `correo.js`, `meteo.js`, `sync_movil.js`, `outlook_salida.js` y los `.ps1`.
- Outlook se lee con PowerShell contra Outlook **clásico abierto** (`outlook.ps1`). El horizonte de la agenda es de 1 a 364 días (`correo.js`, `outlook.ps1` y `main.js` deben coincidir).
- Si se lee mal un dato se conserva el último bueno y se marca `obsoleto`; nunca se borra nada solo.

## Comandos
- `npm start` · `npm test` · `npm run humo` (abre panel y overlay con datos inventados, recorre las pestañas y comprueba el DOM y guarda capturas: acaba en `HUMO OK`; usa una carpeta de datos temporal y la pantalla de la izquierda).
- Empaquetar: `python C:\Github\herramientas-apps\construir.py exe` (lee `app.json`, que **lista a mano** los ficheros que entran en el instalador: un `.js` nuevo en la raíz hay que añadirlo ahí o el instalador no lo lleva).
- Publicar: `powershell -ExecutionPolicy Bypass -File scripts/publicar.ps1 [-Notas "…"] [-Ensayo]`; ver `docs/publicar.md`.

## Reglas
- La versión visible en la UI sale de package.json (app.getVersion); no la dupliques. El proceso principal la pasa al preload (`--version-app=`) que dibuja la etiqueta `vX.Y.Z` fija y la pone en el título de la ventana.
- Antes de dar algo por terminado: `npm test` (y `npm run humo` si tocaste `main.js`, `panel.*`, `widget.*` o `overlay.*`).
- Probar y escribir primero la prueba cuando se cambie lógica pura; no tocar a la vez lógica y estilo.
- La posición y el tamaño de un widget guardados **mandan**: solo los cambia el usuario (soltar tras arrastrar, soltar un borde, duplicar). Windows puede moverlos o reescalarlos y eso nunca se guarda (`docs/widgets.md`).
- Los widgets se repintan con `morph()` (`graficos.js`), nunca con `innerHTML` entero, para no perder hover, foco ni scroll.
- Estado compartido con Consumo y Bancos (Ctrl+Alt+J): `%LOCALAPPDATA%\Kuerb0\widgets-ocultos.json`; compartir el estado, no la tecla.
- Sincronización con el móvil: cada equipo escribe SOLO su fichero `nothing-<equipo>.json`; gana el `mod` más reciente por id. Ver `docs/datos.md`.
- Ojo: si algo no se puede probar con datos reales (Outlook, captura de pantalla, token), dilo en lugar de darlo por bueno.
- Los `README.md` y flujogramas de cada carpeta son para humanos: no los leas salvo que te lo pidan.

## Datos privados (regla del usuario)
- **Nada privado en el repo ni en los `.md`**: ni tokens (el ejemplo es `github_pat_EJEMPLO…`), ni correos, ni cuentas, ni agenda real. El token de GitHub va cifrado con `safeStorage` en `%APPDATA%\panel\github.bin`, nunca en claro ni en el log. Los datos de prueba son inventados.
- Datos en `%APPDATA%\panel` (ajustes, tareas, notas, log) y `%APPDATA%\gestor-alarmas` (alarmas). Las pruebas y el humo no tocan los reales.

## Documentos (`docs/`)
Lee con `Read` el documento ANTES de tocar ese tema; si la tarea cruza varios, lee todos los que toquen. No se importan solos.
- `docs/estructura.md`: qué hace cada fichero de la raíz, `tests/`, `scripts/` y cómo encajan.
- `docs/pruebas.md`: qué cubre cada prueba, humo, cómo añadir una.
- `docs/widgets.md`: widgets del escritorio, galería, mini, posición guardada, temas y tema automático.
- `docs/datos.md`: ficheros de datos, formato de sincronización con el móvil (GitHub y OneDrive), Outlook, categorías.
- `docs/publicar.md`: actualizador automático, publicar una versión, instalador, icono.
- `docs/flujograma.md`: cinco diagramas del conjunto, **para humanos**: no lo leas salvo que te lo pidan; si cambias quién lee o escribe qué, actualízalo.
