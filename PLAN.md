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

# Plan: pestaña Hábitos (2026-12-16)

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Ubicación | Pestaña nueva «Hábitos» (sin widget por ahora) | Encaja con las pestañas actuales y tiene espacio propio |
| Periodicidad | Diaria, días de la semana concretos y cada N días | Cubre casi todo con un modelo simple |
| Ventana | Hoy + 6 días siguientes | Literal a lo pedido |
| Día que no toca | Casilla vacía o guion tenue | El círculo grisáceo queda solo para «skipeado» |
| Clic izquierdo | Completa hoy (o día pasado si se viera); el mismo clic lo desmarca | Con la ventana hoy+6 equivale a «solo hoy» |
| Clic derecho | Skipea hoy o un día futuro (skip planificado); el mismo clic lo quita | Permite avisar de antemano de un día libre |
| Skip y racha | Neutro: no rompe la racha ni cuenta como hecho | El skip existe para no penalizar |
| Datos | `%APPDATA%\panel\habitos.json` **y sincronizado con Nothing Agenda** (actualizado 2026-12-16) | Pedido por el usuario; mismo transporte que tareas y notas |
| Historial | Se guarda todo; la UI muestra 7 días y la racha | Coste mínimo y deja abierta una vista futura |
| Aviso | Ninguno por ahora | Alcance acotado |
| Edición | Formulario en la pestaña: nombre, periodicidad, archivar y borrar | Archivar conserva el historial; borrar pide confirmación |

## Valores por defecto (no preguntados)
- «Cada N días» cuenta desde la fecha de creación del hábito (ancla guardada).
- Cambiar la periodicidad no reescribe el historial: se guarda el registro de días y se evalúa «toca» con la periodicidad actual desde hoy.
- Clic derecho sobre un día pasado: no hace nada.

## Riesgos y puntos abiertos
- Con la ventana hoy+6 no se pueden corregir olvidos de ayer; si molesta, añadir flecha o ventana con pasado.
- Cambio de periodicidad con historial: puede cambiar la racha calculada hacia atrás.
- La pestaña nueva toca `panel.html`, `panel.js`, `panel.css` y `main.js`, así que hay que pasar `npm run humo`.
- Si se crea un `.js` nuevo en la raíz, hay que añadirlo a `app.json` o el instalador no lo lleva.

## Siguientes pasos
1. Leer `docs/estructura.md`, `docs/pruebas.md` y `docs/datos.md`.
2. Módulo puro `habitos.js` (toca el día, estado de 7 días, alternar completado y skip, racha) con `tests/test_habitos.js` escrito primero.
3. Persistencia en `main.js` (fichero propio en `%APPDATA%\panel`, sin tocar los datos reales en pruebas) y paso por el preload.
4. Pestaña en `panel.html`/`panel.js`/`panel.css`: rejilla de 7 días, clic izquierdo y derecho, formulario de hábito. Estilo en un paso aparte de la lógica.
5. Ampliar el humo con la pestaña nueva; `npm test` y `npm run humo`.
6. Actualizar `docs/` y `flujograma.md`; reinstalar la app.

## Ampliación: sincronización con Nothing Agenda (pedida el 2026-12-16)
- Mismo mecanismo que tareas y notas (`sync_movil.js`, fichero `nothing-<equipo>.json`, gana el `mod` más reciente por id, cada equipo escribe solo el suyo). Sigue siendo formato v1 con campos opcionales nuevos, así una app antigua los ignora.
- Campos nuevos: `habitos:[{id,nombre,periodo,creada,mod,archivado?}]`, `habitos_borradas:[{id,mod}]`, `habitos_marcas:[{id,h,d,e,mod}]` y `habitos_marcas_borradas:[{id,mod}]`. Una marca es `e` = `ok` | `skip` para el hábito `h` el día `d` (`AAAA-MM-DD`); su `id` es `h|d` (≤64 caracteres), así encaja en el mismo `registrar`/`fusionar` que tareas y notas: quitar una marca es un borrado con `mod`.
- `periodo`: `{tipo:'diaria'}` | `{tipo:'semana', dias:[0..6]}` (0 = lunes) | `{tipo:'cada', n:N}` con ancla en `creada`.
- Ampliar `docs/datos.md` con este formato (y `docs/flujograma.md` si cambia quién lee o escribe qué) y probar en `tests/` la fusión: dos equipos, marcas en conflicto, borrado, archivado.
- Punto abierto: la app móvil Nothing Agenda debe leer/escribir estos campos; ese cambio queda fuera de este repo y hay que decirlo al terminar (no se puede probar aquí contra el móvil real).
- Con `--humo` no se sincroniza (regla existente).

# Plan: más periodicidades y cantidad en los hábitos (2026-12-20)

## Contexto
Hoy hay tres periodos (`diaria`, `semana` con días fijos, `cada` N días desde la creación). «Limpiar la habitación los domingos» ya se cubre con `semana` marcando solo el domingo. Falta lo que no tiene día fijo («voy al menos un día a la semana a ver a las abuelas»), lo mensual, lo quincenal y objetivos con cantidad.

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Cuota semanal | Nuevo periodo «N veces por semana» (lun–dom natural); cualquier día cuenta | Es lo que describe «al menos un día a la semana» |
| Fallo en cuota | Neutro toda la semana; rojo solo si acaba sin cumplir | No se castiga un día suelto |
| Sobrecumplir | Se permite y suma (2/1) | No se pierde lo hecho de más |
| Mensual | Día del mes (1–31, o «último día») y n-ésimo día de la semana («primer lunes», «último domingo»); un mes sin ese día usa el último | Cubre las formas habituales |
| Cada N semanas | Cuenta semanas desde la semana de creación, eligiendo los días dentro de la semana | Coherente con «cada N días» actual; sin campo extra |
| Cantidad por día | Campo opcional `objetivo` (2–99) combinable con cualquier periodo; cada clic suma 1 y la casilla se llena al llegar | Cubre «3 vasos» y «2 páginas los lunes»; el sí/no no cambia |
| Rejilla de cuota | Días libres marcables, neutros, con contador «0/1» junto al nombre; semana verde al cumplir, roja si acaba sin cumplir | Se ve el progreso sin rojos falsos |
| Racha | En periodos sin día fijo cuenta periodos seguidos cumplidos (semanas o meses) | Un día suelto no dice si cumpliste |
| Skip | En cuota y mensual perdona el periodo entero | No rompe la racha por vacaciones o enfermedad |
| «Última vez» | Texto «última vez: hace N días» (o «hoy») en cada hábito, en pestaña y widget | Responde a la idea de «7 días desde la última vez» |
| Móvil | Primero el PC; la app del móvil después, en su repo (`Widget Movil`, `Habitos.kt`) | Dos proyectos, dos cambios; el APK no se puede probar en el móvil real desde aquí |

## Cambios previstos (PC)
1. `habitos.js`: nuevos tipos en `toca`, `siete`, `racha`, `limpiaPeriodo` y `limpiaHabito`; `objetivo` opcional en el hábito y `n` (cantidad) opcional en la marca; función de «última vez» y de progreso del periodo. Pruebas primero en `tests/test_habitos.js`.
2. `pestana_habitos.js` y `panel.*`: selector con los tipos nuevos, campos de cuota, mensual, semanas y objetivo; contador y «hace N días»; clic que suma hacia el objetivo.
3. `graficos.js`, `widget.*`: rejilla de cuota y contador en el widget (con `morph()`); `main.js` solo si cambia algo de disco.
4. `sync_movil.js` y `docs/datos.md`: formato v1 con campos opcionales (los dos nuevos y `objetivo` y `n`); una app antigua descarta el hábito que no entiende, no lo borra.
5. Docs (`docs/datos.md`, `docs/widgets.md`, `docs/pruebas.md`), versión nueva y `npm test` + `npm run humo`.

## Riesgos y puntos abiertos
- Hasta adaptar el móvil, los hábitos con periodo nuevo no se ven allí (`limpiaPeriodo` los descarta al leer) y una marca con `n` pierde la cantidad si el móvil la reescribe.
- Cambiar el periodo de un hábito existente recalcula también el pasado (los rojos antiguos pueden cambiar): ya ocurre hoy con los periodos actuales.
- Quedan sin decidir los detalles del formulario (orden y textos); se resuelven al implementarlo.
- Outlook y capturas reales no intervienen; el humo usa datos inventados.

## Siguientes pasos
1. Pruebas de lógica pura para cada tipo nuevo, luego implementar `habitos.js`.
2. Formulario, pestaña y widget.
3. Formato de sincronización y documentación.
4. Segundo paso: adaptar `Widget Movil` (Kotlin) al mismo formato.

# Plan: uso del móvil (juegos e Instagram) en Nothing Agenda y el widget Juego (2026-12-30)

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Objetivo | Ver y avisar; no bloquea nada | Bloquear exige permisos delicados y es frágil |
| App que mide | Nothing Agenda (repo `Widget Movil`) | Ya sincroniza con el panel por la carpeta compartida; el lector de uso se copia de `Consumo-Movil` (`UsoMovil.kt`) |
| Qué se mide | Todas las apps: nombre y minutos por app y día, nunca contenido | Basta para límites y totales; fichero pequeño |
| Límites | Separados de los del PC: uno para todos los juegos del móvil y uno por app elegida (la primera, Instagram) | Pedido por el usuario |
| Forma del límite | Minutos de lunes a domingo; 0 = sin límite | Igual que el plan del PC |
| Dónde se cambian | En el PC y en el móvil; gana el `mod` más reciente | Reutiliza `registrar()` y `fusionar()` de `sync_movil.js` |
| Avisos | En el móvil: unos 5 min antes y al llegar; no repite ese día salvo que se suba el límite | |
| En el PC | Sección «Móvil» en el widget Juego: juegos, apps con límite, las 5 apps más usadas hoy y cuándo se actualizó; se puede ocultar | Sin widget nuevo ni cambios en la pestaña Uso |
| Editar en el PC | Tarjeta «Horas por día» con selector: PC, juegos del móvil, Instagram… | |
| En el móvil | Pantalla (permiso, uso de hoy, límites) y widget con lo que queda de cada límite | |
| Orden | Primero la medición en el móvil; después PC y límites | Es lo más incierto |

## Diseño técnico (propuesto, sin objeciones del usuario pero no preguntado)
- **Uso**: fichero nuevo `uso-movil.json` en la carpeta compartida, escrito solo por el móvil: `{ v:1, t, dias:{ 'AAAA-MM-DD':[{ p:paquete, d:nombre, m:minutos, j?:true }] } }`, últimos 35 días. No empieza por `nothing-` para que las versiones actuales no lo tomen por un equipo.
- **Límites**: campos opcionales en `nothing-<equipo>.json` (sigue en v1): `limites_movil:[{ id:'juegos'|'app:<paquete>', nombre, plan:[7], mod }]` y `limites_movil_borradas:[{ id, mod }]`. Una versión antigua los ignora.
- **Qué es un juego**: la categoría que la app declara en Android, corregible a mano en la pantalla del móvil. No cuentan el lanzador ni la interfaz del sistema.
- **Comprobación**: aprovecha la alarma de 5 min que ya existe (`Scheduler.tick`); si queda menos para un límite, la siguiente se adelanta.
- Si el fichero falta o está roto, el PC conserva el último dato bueno y lo marca como antiguo; nunca enseña 0 por un fallo de lectura.

## Riesgos y puntos abiertos
- La medición no se puede probar aquí: hay que comparar unos días con «Bienestar digital» en el móvil real.
- El usuario tiene que dar a mano el permiso «Acceso a datos de uso»; sin él la app debe decirlo, no enseñar 0.
- El ahorro de batería puede retrasar la comprobación y, con ella, el aviso. Los 5 min son una estimación sin probar.
- El PC ve el dato con retraso: comprobación del móvil + Syncthing. Por eso el widget dice cuándo se actualizó.
- Android conserva los eventos solo unos días: el historial empieza al instalar, y un hueco largo sin la app no se recupera.
- La lista de apps usadas pasa por OneDrive (carpeta privada del usuario). Nunca va al repo; las pruebas usan apps inventadas.
- Casos que deben tener prueba: medianoche, cambio de hora, pantalla apagada con la app abierta, app sin cierre, límite editado a la vez en PC y móvil, límite de una app desinstalada.

## Siguientes pasos
1. **Móvil, medición** (`Widget Movil`): lógica pura de minutos por app y día con pruebas primero; permiso, pantalla con el uso de hoy y escritura de `uso-movil.json`. Entregar APK.
2. **Comprobar** 2 o 3 días contra «Bienestar digital». No seguir si no cuadra.
3. **PC, lectura**: módulo puro nuevo que sanea `uso-movil.json` (añadirlo a `app.json`), sección «Móvil» del widget Juego y prueba de humo con datos inventados.
4. **Límites**: sincronización en `sync_movil.js` y `TaskSync.kt`, selector en la tarjeta «Horas por día», edición y avisos en el móvil.
5. **Widget del móvil** con lo que queda de cada límite.
6. Actualizar `docs/` de los dos repos, `npm test`, `npm run humo`, reinstalar y publicar versión.

# Plan: límite de Instagram en el widget Juego, igual que Juego (2026-12-31)

## Decisiones
| Decisión | Elegida | Motivo |
|---|---|---|
| Dónde se ve | Bloque «INSTAGRAM» debajo de «JUEGO», con la misma forma: cifra grande, barra de hoy y semana L-D | Cabe en el ancho actual y ocupa el hueco de «Más usadas», que desaparece del widget |
| Quién pide el límite | El PC (tarjeta como la de Juego) y el móvil (notificación que abre el editor) | Si se contesta en uno, el otro deja de preguntar al sincronizar |
| Cada cuánto | La primera vez que se usa cada semana, con el plan anterior ya puesto; si nunca se ha decidido, una vez al día | Igual que Juego |
| Botones − / + | Solo cambian hoy, de 15 en 15 min; mañana vuelve el plan | Igual que Juego |
| Primera propuesta | 1 h todos los días, editable antes de guardar | Elegida por el usuario |
| Al pasarse | El móvil avisa como ahora (5 min antes y al llegar) y el PC saca también su tarjeta, con «Entendido» y «+30 min» | Elegida por el usuario |
| Otras apps y juegos del móvil | Una línea compacta debajo de Instagram, solo si tienen límite | |

## Diseño técnico (propuesto, no preguntado)
- **Límite solo de hoy**: campo opcional `dias: { 'AAAA-MM-DD': minutos }` en cada elemento de `limites_movil`, solo con los días de la semana en curso. El límite de un día es `dias[día]` o, si falta, el del plan. Guardar un plan nuevo quita los sueltos de hoy en adelante, como `ponPlan` en `juego.js`.
- **¿Ya se ha contestado esta semana?** Sin campo nuevo: sí, si el `mod` del límite (o de su borrado, si se eligió «sin límite») es de esta semana. «Ahora no» y lo ya avisado se guardan solo en cada equipo.
- **PC**: la comprobación va en `ticJuego` pero no exige estar jugando; exige una medición de hoy con uso de Instagram. Si coincide con la tarjeta de Juego, espera a que se cierre: nunca la sustituye.
- **Sin medición de hoy**: el bloque conserva la semana y dice cuándo se actualizó; nunca enseña 0 por falta de datos. Los días sin medición salen con «·».
- **Tarjeta**: `aviso_juego.js` recibe también de qué app es, para abrirse ya en Instagram y para que «+30 min» amplíe el límite correcto.

## Riesgos y puntos abiertos
- El uso del móvil llega al PC al sincronizar: la tarjeta del PC puede salir varios minutos tarde.
- Una versión antigua de la otra app ignora `dias`: hay que actualizar PC y móvil juntos. Con el mismo `mod`, la fusión no debe perder `dias` (prueba obligatoria en los dos repos).
- Con un límite muy por debajo del uso habitual habrá aviso casi a diario; si acaba ignorándose, subir el plan.
- La notificación en el móvil real no se puede probar desde el PC.

## Pasos
1. **PC, lógica** (pruebas primero): `uso_movil.js` (semana de Instagram, `dias`, cuándo preguntar y avisar) y fusión en `sync_movil.js`.
2. **PC, interfaz**: bloque en `graficos.js`, botones en `widget.js`, tarjeta en `aviso_juego.js` y `main.js`; humo con datos inventados.
3. **Móvil** (pruebas primero): `dias` en `Limite`, `TaskSync.kt` y `LimitesStore.kt`; límite de hoy en `LimitesUso.minutos`; notificación semanal que abre el editor de Instagram con 1 h propuesta.
4. **Cierre**: `docs/` de los dos repos, todas las pruebas, reinstalar en el PC y publicar las dos versiones.
