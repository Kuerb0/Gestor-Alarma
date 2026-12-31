# Estructura: qué hace cada fichero

Léelo antes de añadir un fichero o mover algo. La raíz es plana a propósito: `app.json` lista a mano los ficheros que entran en el instalador y el actualizador instala encima de lo anterior, así que **no se mueve el código a `src/`** sin rehacer ese empaquetado.

## Procesos de Electron
- **Principal (`main.js`)**: ventanas (panel, widgets), bandeja, atajos globales, lecturas periódicas, IPC, prueba de humo (`--humo`). Es el único que toca Outlook, la red y el disco.
- **`preload.js`**: puente `window.api` con una lista blanca de canales (`CANALES`); un canal nuevo hay que añadirlo ahí.
- **Panel (`panel.html`/`panel.js`/`panel.css`, `pestana_alarmas.js`, `pestana_habitos.js`)**: las pestañas. `pestana_habitos.js` pinta la rejilla de Hábitos (clic izquierdo = hecho, derecho = saltar) y su formulario con `morph()`, y usa `habitos.js` cargado como `<script>` (`window.Habitos`). **Widgets (`widget.*`)**: ventanitas del escritorio.

## Módulos puros (sin Electron, con prueba en `tests/`)
| Fichero | Qué hace |
|---|---|
| `tiempo.js` | leer lo que escribe la persona («Pizza 25m»), formatear tiempo, fase de cada alarma, urgencia por días. Nunca lee el reloj: recibe `ahora`. |
| `vistas_agenda.js` | vistas del widget Agenda y widgets mini (HTML). |
| `graficos.js`, `graficos_uso.js` | HTML/SVG compartido por panel y widgets; `morph()` repinta sin perder hover ni scroll; `WVARIANTES` es la galería. |
| `tema_fondo.js` | decide el tema de contraste a partir de una captura del fondo. |
| `ajustes_widget.js` | controles visuales por widget (letra, opacidad, acento) y migración del esquema de `ajustes.json`. |
| `posicion_widgets.js` | destino de un widget: lo guardado manda. |
| `categorias_uso.js`, `uso.js` | reglas y tramos del seguimiento de uso de apps. |
| `juego.js` | tiempo de juego de cada día de la semana a partir de los tramos de uso, límite de cada día (plan) y cuándo avisar. |
| `plan_estudio.js` | widget Plan: sanea `plan.json`, reparte las sesiones pendientes por días (topes, pausas, «hoy no puedo») y apunta las hechas. |
| `uso_movil.js` | uso de apps del móvil (`uso-movil.json`, solo lectura) y sus límites: saneado, resumen de hoy y opciones del selector (puro). |
| `aviso_juego.html`, `aviso_juego.js` | tarjeta de aviso del tiempo de juego (`avisoJuego` en `main.js`): elegir límite o «te has pasado». |
| `notas_arbol.js` | notas anidadas: árbol, orden por carpeta, mover sin ciclos, borrar subárbol, huérfanas a la raíz (puro). |
| `notas_tablas.js` | tablas dentro de una nota: se guardan como Markdown en `texto`; divide en bloques texto/tabla y los une de nuevo, y añade/quita filas y columnas (puro; el panel las dibuja como cuadrícula). |
| `notas.html`, `notas.js`, `notas.css` | ventana grande de Notas (`abrirNotasApp` en `main.js`): árbol, burbujas y editor con tablas y autoguardado; usa `notas_arbol`, `notas_burbujas` y `notas_tablas`. |
| `notas_burbujas.js` | vista «Burbujas» del widget Notas: coloca cada nota raíz como círculo con una burbuja por descendiente (puro; lo dibuja `htmlNotas`). |
| `habitos.js` | pestaña Hábitos: cuándo toca un hábito (diaria, días de la semana, cada N días), estado de una ventana de 7 días, plazo cumplido (recuadro), alternar hecho/saltado con sus reglas y racha (el salto no la rompe). Recibe «hoy» y «ahora». Se carga también como `<script>` en el panel. |
| `sync_movil.js` | fusión de tareas, notas, hábitos y límites de apps con el móvil (formato v1). |
| `clasificador_correo.js` | decide qué correos son importantes: puntúa por señales de Outlook (importancia, bandera), VIP, silenciados, palabras de urgencia y envíos automáticos; solo marca, nunca borra (puro). |
| `etiquetas_correo.js` | etiquetas a mano (importante / no) de los correos: guarda, lista pendientes, evalúa las reglas contra ellas (aciertos, fallos) y sugiere VIP y silenciados (puro). |
| `outlook_salida.js` | planifica y reconcilia alarmas ↔ eventos de Outlook (`aplicar()` llama al `.ps1`). |
| `ocultos.js` | estado «widgets escondidos» compartido con Consumo y Bancos. |
| `virtualizacion.js` | detecta el AppData virtual de un paquete MSIX. |

## Con efectos
- `alarmas.js`: motor de alarmas (estado, disco, IPC); antes era Gestor-Alarmas.
- `correo.js` + `outlook.ps1` / `outlook_escribir.ps1`: leer y escribir Outlook clásico. `correo.js` nunca lanza: devuelve `{ ok:false, motivo }`.
- `inicio_windows.js`: registra o quita la tarea programada que abre la app al iniciar sesión (`definicion` es pura; `aplicar` llama a `schtasks`).
- `meteo.js` (Open-Meteo, sin clave), `sistema.js` + `dispositivos.ps1` (CPU, RAM, disco, baterías), `pantalla_completa.ps1` (vigía de pantalla completa y uso de apps), `widgets_fondo.ps1` (widgets siempre al fondo), `lectura.ps1` (modo lectura: minimiza lo que no sea WhatsApp, ZapFast o YouTube Music, y abre esas tres), `puente.js` (solo lectura de Post-It), `actualizar.js` (actualizador).

## Resto
- `app.json`: configuración del empaquetado (`construir.py`). `package.json`: versión (fuente única), scripts, Electron.
- `assets/`: icono, fuentes (Doto, Space Mono) y sus licencias.
- `scripts/`: publicar versión y regenerar el icono (`docs/publicar.md`).
- `tests/`: ver `docs/pruebas.md`.
- `dist/` y `node_modules/` no se versionan. `debug.log` tampoco.
