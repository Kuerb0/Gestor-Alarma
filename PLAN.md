# Plan: notas anidadas en Gestor-Alarma y Nothing Agenda (2026-12-06)

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Modelo | Todo es una nota con `titulo` + `texto`; cualquier nota puede tener hijos, sin límite de niveles | Una «carpeta» es solo una nota con hijos; un único tipo de nodo |
| Migración | Nada que migrar; una nota sin `padre` es raíz | El usuario no tiene notas planas (sus tareas son otra cosa) |
| Vista del panel | Árbol plegable con sangría; clic abre el editor; estado plegado recordado | Cabe en el panel estrecho |
| Borrado | Confirmación «se borrarán N notas» y se borra el subárbol; cada nota queda con borrado y `mod` | El móvil respeta los borrados |
| Mover | Arrastrar en el panel y menú «Mover a…» (en el móvil solo «Mover a…»); no se puede mover a un descendiente | Evita ciclos desde la interfaz |
| Título | Campo propio; si está vacío, primera línea del texto | |
| Sync | Mismo `nothing-<equipo>.json`, campos opcionales nuevos (`padre`, `titulo`, `orden`, `visto`, criterio de orden en el padre); una app vieja los ignora y ve notas planas | Sin romper v1; gana el `mod` más reciente por id |
| Conflictos | Huérfana (padre borrado/inexistente) sube a la raíz; un ciclo se corta en la raíz; nunca se borra nada solo | Regla del proyecto |
| Orden | Un criterio por carpeta (creación, modificación, última vez abierta, alfabético) + ascendente/descendente; guardado en la nota padre; la raíz lo guarda en ajustes | Pedido por el usuario |
| Widget del escritorio | Sin cambios (fuera de alcance) | No se pidió |
| Entrega | 1º Gestor-Alarma (lógica pura + panel + pruebas), 2º móvil (repo `Widget Movil`) | El formato queda probado antes de tocar el otro repo |

## Riesgos y puntos abiertos
- Una app móvil antigua puede reescribir `notas` sin `padre` y aplanar el árbol: hay que conservar los campos que no entiende (o que el móvil se actualice primero).
- `visto` cambia al abrir una nota y eso genera escrituras de sync; valorar no sincronizarlo o limitarlo en frecuencia.
- Movimientos concurrentes en dos equipos: gana el `mod` más reciente, puede sorprender.
- Árboles grandes en el panel estrecho: rendimiento y repintado con `morph()`.

## Siguientes pasos
1. Leer `docs/datos.md`, `docs/pruebas.md` y `docs/estructura.md`; ver `sync_movil.js` y la pestaña Notas.
2. Módulo puro nuevo (árbol, ordenar, mover, huérfanas/ciclos, contar subárbol) con pruebas primero.
3. Ampliar `sync_movil.js` con los campos nuevos y probar compatibilidad v1/v2.
4. Panel: árbol, editor, mover, borrar, orden; `npm test` y `npm run humo`.
5. Añadir el módulo nuevo a `app.json`; actualizar `docs/`, reinstalar y publicar versión.
6. Móvil (repo `Widget Movil`): mismo modelo y formato.


# Plan: widgets siempre debajo y sin destellos (2026-12-06)

Objetivo: los widgets de escritorio quedan siempre por debajo de todas las ventanas y no pasan delante al actualizarse.

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Nivel de «debajo» | Debajo de todas las ventanas (HWND_BOTTOM) | Como un widget pegado al escritorio |
| Mecanismo | `SetWindowPos(HWND_BOTTOM, SWP_NOACTIVATE\|SWP_NOMOVE\|SWP_NOSIZE)` vía PowerShell (`.ps1` residente, como `pantalla_completa.ps1`) | Sin dependencias de ejecución nuevas |
| `medirFondo` | Medir sin apagar el widget (sin `setOpacity(0)`) | Es una fuente directa de parpadeo |
| Clic / Win+D | Siguen al fondo; el clic no los sube | «Pase lo que pase» |

## Ramas del plan
1. Causas del destello: `showInactive()` en cada mostrar/ocultar, `setOpacity` en `medirFondo`, `setBounds` en `recolocarWidgets` (cada 30 s).
2. Módulo puro (con «ahora» y lista de manejadores) que decide cuándo reenviar al fondo; pruebas primero.
3. Script PowerShell que recibe los HWND y aplica HWND_BOTTOM; se reaplica tras mostrar, mover, redimensionar y cada ciclo de `recolocarWidgets`.
4. `medirFondo` sin apagar: capturar con el widget presente (excluyéndolo del recuento) o usar el último fondo conocido.
5. Clic y arrastre: devolver al fondo al instante; no «traer al frente» al enfocar.

## Riesgos
- Windows puede subir la ventana entre dos reaplicaciones: ventana de destello residual de milisegundos; hay que medirlo en la práctica.
- El `.ps1` nuevo debe entrar en `app.json` o el instalador no lo lleva.
- Panel y overlay de alarmas deben seguir `alwaysOnTop`; no tocarlos.
- Probar solo es posible a ojo en el escritorio real (el humo no ve el orden de ventanas): decirlo al cerrar.

## Pasos
1. Prueba y módulo puro de reenvío al fondo.
2. Script `.ps1` y su uso desde `main.js`; añadirlo a `app.json`.
3. Quitar el apagón de `medirFondo`.
4. `npm test` y `npm run humo`; actualizar `docs/widgets.md` («No van siempre encima» + orden).
5. Reinstalar y comprobar en el escritorio; versión si se pide.


# Plan: reforma de los widgets del escritorio (2026-12-15)

Alcance: solo widgets de Gestor-Alarma en PC. El panel lateral no se rompe. Sincronización con el móvil, datos de Outlook y ajustes guardados (posición, tamaño, tema) quedan intactos.

## Problemas a resolver
1. Tras actualizar/reinstalar se quedan delante de otras ventanas hasta mover la ventana que se quiere ver (el `.ps1` corre, así que falla algo más).
2. Parpadeo al aparecer nuevas versiones de los widgets (reinstalar/actualizar).
3. El tema automático no sigue al fondo.
4. El contenido se corta al redimensionar; letra sin tamaño unificado ni control propio.
5. Sin estilo unificado (7 estilos, 43 variantes); falta personalización.
6. Tareas: la letra no escala y con pocas tareas ocupa todo el widget.

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Forma ideal | Pegado al escritorio, nunca encima de ventanas | Es lo que se espera de un widget |
| Éxito | Una semana de uso sin tocarlos; cada fase se da por buena con capturas y pruebas | Criterio práctico y verificable |
| Widgets que usa | Horario por horas de 3 días (vertical y horizontal), eventos de atención, Tareas, Tiempo; Notas nuevo | Uso real |
| Mecanismo de fondo | Diagnosticar primero; si no basta, incrustar en el escritorio (WorkerW/Progman) | Fijo al escritorio, no tapa |
| Actualizar | Reaparecen colocados donde estaban, con el último contenido guardado | Sin saltos ni esqueleto |
| Tema auto | Medir, guardar y revisar cada 30 min o al cambiar el fondo; sin apagar el widget | Fondo fijo; sin parpadeo |
| Letra | Control de tamaño de texto por widget, independiente de la ventana; en DIP (Windows al 120 %) | Falta personalización |
| Estilo | Sistema de tokens con base Nothing; acento por widget, urgencia fija igual en todos | Coherencia |
| Opacidad | 30-100 %, por defecto 85 % | Nunca ilegible |
| Controles | Engranaje en el propio widget; la pestaña Widgets queda como catálogo para añadir | Cada cosa en su sitio |
| Tareas | Mantienen tamaño de letra; sobra espacio abajo | La letra la manda el control |
| Variantes | Migrar las 43; primero los widgets que usa, luego el resto | Evitar rehacer a ciegas |
| Overlay de alarmas | Borrar `overlay.*` y sus ajustes; las alarmas y avisos siguen en el panel | No se usa |
| Notas | Varios widgets: árbol (clic abre la nota) y última nota; edición fuera del panel; atajo global Ctrl+Alt+N los sube al frente y vuelven al fondo al perder el foco | El panel es incómodo para editar |
| Clics | Interactivos siempre, sin subir de nivel | Marcar tareas, abrir notas |
| Pantalla completa | Se esconden y vuelven a su sitio sin parpadeo | Como ahora, sin destello |
| Ajustes | Copia de `ajustes.json` y migración automática al abrir | No perder la colocación |
| Verificación | `npm test`, `npm run humo` y `--capturar` (PNG de cada widget con `capturePage`) en la instalada | Veo los widgets aunque estén tapados |
| Entrega | Una versión publicada por fase (1.38, 1.39…), reinstalo y mando capturas | Vuelta fácil |
| Aceptación | Cuando mis capturas y pruebas lo confirmen | Decidido en la entrevista |
| Carga | Hasta 8-10 widgets abiertos a la vez | Presupuesto de repintado |

## Fases
1. Bugs: orden Z (diagnóstico y, si hace falta, WorkerW/Progman), arranque sin parpadeo, `medirFondo` sin apagar el widget y con caché, modo `--capturar`.
2. Sistema unificado + letra/opacidad/acento + engranaje en los widgets que usa (horario, atención, Tareas, Tiempo); migración de ajustes con copia.
3. Notas: widgets árbol y última nota, edición propia, atajo Ctrl+Alt+N; quitar overlay.
4. Resto de variantes migradas al sistema.

## Riesgos y puntos abiertos
- El orden Z solo se ve en el escritorio real: el humo no lo detecta; lo cubro con `--capturar` y lo digo si no basta.
- Incrustar en el escritorio puede cambiar cómo funcionan clic y foco; probar con Win+D y pantalla completa.
- El tema automático depende de la captura de pantalla: no se prueba con datos de humo.
- Las 43 variantes migradas son mucho trabajo: la fase 4 puede dividirse.
- Todo `.js` o `.ps1` nuevo debe entrar en `app.json` o el instalador no lo lleva.
- Editar notas desde el widget debe respetar la regla de sincronización con el móvil (`mod` más reciente por id).
