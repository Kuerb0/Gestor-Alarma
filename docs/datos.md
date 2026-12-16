# Datos: ficheros, sincronización con el móvil y Outlook

Léelo antes de tocar cómo se guarda algo, `sync_movil.js`, `correo.js`, `outlook*.ps1` o el transporte por carpeta en `main.js`. Los datos de ejemplo del repo son siempre inventados.

## Dónde se guarda (no se versiona)
- `%APPDATA%\panel`: `ajustes.json` (panel, widgets, ciudades, versión descartada…), `panel.log`, `tareas.json`, `notas.json`, `habitos.json`, `habitos_marcas.json` y `sync_movil.json` (borrados locales). Desde 1.30 al arrancar se borran los restos de la antigua sync por GitHub (`github.bin` y `githubRepo`).
- `%APPDATA%\gestor-alarmas`: `alarmas.json` (con `.bak`), `ajustes.json` (solo se leen `formato`, `ventanaDias`, `calendarioOutlook`, `etiquetas`, `ocultas`), `categorias.json` y `outlook-pendiente.json`.
- `%LOCALAPPDATA%\Kuerb0\widgets-ocultos.json`: estado compartido de Ctrl+Alt+J.
- Con `--humo` todo va a una carpeta temporal y no se sincroniza con el móvil.

## Sincronización de tareas y notas con el móvil
- Cada equipo escribe **solo** su fichero `nothing-<equipo>.json` y lee los de los demás: así nunca hay copias en conflicto. Cada 30 s y 2 s después de un cambio local.
- Formato v1: `{ v:1, equipo, t, tareas:[{id,texto,hecha,creada,mod,fecha?}], tareas_borradas:[{id,mod}], notas:[{id,texto,creada,mod}], notas_borradas:[{id,mod}] }`, con `mod` en ms. Por id gana el `mod` más reciente; un borrado también tiene `mod`.
- Hábitos (campos opcionales nuevos del formato v1; una app antigua los ignora): `habitos:[{id,nombre,periodo,creada,mod,archivado?}]`, `habitos_borradas:[{id,mod}]`, `habitos_marcas:[{id,h,d,e,mod}]` y `habitos_marcas_borradas:[{id,mod}]`. `periodo` es `{tipo:'diaria'}`, `{tipo:'semana',dias:[0..6]}` (0 = lunes) o `{tipo:'cada',n:2..365}` (cuenta desde `creada`). Una marca dice que el hábito `h` quedó `e` = `ok` o `skip` el día `d` (`AAAA-MM-DD`); su `id` es `h|d` (máx. 64 caracteres) y quitarla es un borrado con `mod`. Borrar un hábito borra también sus marcas. Local: `habitos.json` y `habitos_marcas.json`. **La app móvil (Nothing Agenda) debe leer y escribir estos campos**; ese cambio vive fuera de este repo y no está probado contra el móvil real.
- Fecha de tarea: `fecha` opcional `AAAA-MM-DD` (sin clave si no hay). Las tareas con fecha salen primero, la más cercana arriba. Solo viaja en esta sincronización con el móvil: nunca va a Outlook ni a ningún calendario.
- Notas anidadas (campos opcionales en cada nota, el formato sigue siendo v1; una app antigua los ignora): `padre` (id de otra nota; sin él es raíz), `titulo` y `orden` (criterio de sus hijos, p. ej. `alfa-asc`). Un padre inexistente manda la nota a la raíz y un ciclo se corta en el id menor; nada se borra solo. Plegadas, «última vez abierta» y el orden de la raíz son solo locales (localStorage del panel) para no generar cambios de sync.
- **Transporte: carpeta compartida** (1.30): por defecto `%OneDriveConsumer%\NothingSync` (si no existe esa variable, `%OneDrive%`); se crea sola si la carpeta de arriba existe. **Syncthing** comparte esa carpeta con el móvil (la app OneDrive del móvil no sale en su selector de carpetas). Sin red ni token. Solo se leen nombres limpios `nothing-<equipo>.json` (fuera las copias `.sync-conflict-…`, los temporales de Syncthing y los `.tmp`). Bandeja → Tareas y notas con el móvil: *Sincronizar ahora*, *Elegir carpeta…*, *Sincronización activa*. Si la carpeta no se puede leer no se toca nada local. Hasta 1.29 el transporte era la API de GitHub con token.

## Outlook
- Solo Outlook **clásico abierto** (COM vía PowerShell). `outlook.ps1 -Dias N` lee la agenda de N días (1-364); `correo.js` limita a 364 y devuelve `{ ok:false, motivo }` en vez de lanzar.
- Un color por categoría en toda la agenda: `outlook.ps1` construye un único mapa nombre→color empezando por la cuenta predeterminada; el gris de Outlook (colores 11-15) cede ante el color real de otra cuenta.
- Si una lectura falla se conserva el último dato bueno y se marca `obsoleto`; hay caché en disco con caducidad.
- Escritura (`outlook_escribir.ps1`): crear, actualizar y borrar eventos. Las alarmas a fecha y hora se reflejan como evento con categoría `Alarma` (15 min, recordatorio 10 min antes) y siguen a su evento: **Outlook manda** (`reconciliar()` y `seguirOutlook()`). Nunca se borra nada solo.
- `puente.js` trae de Post-It (solo lectura) las alarmas ⏰ de sus notas; si no encuentra su carpeta (`GESTOR_POSTIT`), el gestor funciona igual.

## Uso de apps
`pantalla_completa.ps1` emite líneas `U {json}`; `uso.js` las convierte en tramos por día (`AAAA-MM-DD.jsonl`) y `categorias_uso.js` los clasifica al leer, así que cambiar una regla reclasifica todo el historial.
