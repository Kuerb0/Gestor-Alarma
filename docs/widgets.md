# Widgets del escritorio

Léelo antes de tocar `widget.*`, `graficos.js`, `vistas_agenda.js`, `posicion_widgets.js`, `tema_fondo.js` o los widgets en `main.js`. El detalle de uso para personas está en el `README.md` de la raíz.

## Qué hay
- Tipos: Tiempo, Sistema, Agenda, Notas, Tareas, Hábitos, Alarmas y Mini (cuadrados con una cifra de puntos). La pestaña «Widgets» es una galería de 45 variantes (`WVARIANTES` en `graficos.js`) con vista previa en vivo; pulsar una la abre con esa configuración y otra vez la quita.
- Se pueden duplicar (⧉), redimensionar por cualquier borde (doble clic: tamaño automático), mover a otro monitor y quitar (×). Van **siempre por debajo** de todas las ventanas (ver «Orden de ventanas») y se esconden en pantalla completa.
- Ajustes por widget en `ajustes.widgets.<id>.cfg` (tamaño, detalle, interruptores, estilo, tema), en `%APPDATA%\panel\ajustes.json`.
- Ctrl+Alt+J los esconde a la vez que los de Consumo y Bancos: se comparte el **estado** en `%LOCALAPPDATA%\Kuerb0\widgets-ocultos.json` (`ocultos.js`), no la tecla. Esconder no cierra nada; sacar uno a mano devuelve todos.

## Orden de ventanas: siempre al fondo
- Electron no tiene «siempre al fondo»: `widgets_fondo.ps1` (lanzado por `vigilarFondoWidgets()` en `main.js`, vive con la app, no en el humo) reenvía a `HWND_BOTTOM` (sin activar) las ventanas visibles del proceso cuyo título empieza por «Widget ·» (el `<title>` de `widget.html`; `tests/test_fondo_widgets.js` vigila que sigan de acuerdo) unas 10 veces por segundo. Un `showInactive`, un clic o Windows pueden subirlas, pero como mucho una décima.
- El panel sigue `alwaysOnTop`: el script no lo toca (su título es otro).
- Los widgets salen en los recortes y grabaciones de pantalla (no llevan `setContentProtection`). `medirFondo` excluye todos los widgets de la captura con `setContentProtection` (ver Fase 1); solo mide si se movió o cada 30 min.
- Ojo: `widgets_fondo.ps1` está en la lista de `app.json`.

## Posición y tamaño: lo guardado manda
- Solo el usuario cambia lo guardado: soltar tras arrastrar, soltar un borde, duplicar. Abrir solo marca `abierto: true` (y la posición si no había), cerrar solo `abierto: false`.
- Windows puede mover o reescalar ventanas (pantalla que tarda en detectarse, un juego que cambia la resolución, suspensión). Eso nunca se guarda: `recolocarWidgets()` en `main.js` devuelve cada widget a lo guardado (función pura `destinoWidget` en `posicion_widgets.js`) al cambiar las pantallas, reanudar/desbloquear, salir de pantalla completa y cada 30 s, sin tocar los que se arrastran.
- Si la posición guardada no cae en ninguna pantalla, se usa una provisional **sin guardarla** y se recoloca cuando vuelva.

## Repintado
Los widgets y la galería repintan con `morph(el, html)` de `graficos.js`, que solo toca los nodos que cambian. Con `innerHTML` entero se pierden hover, foco, scroll y transiciones. Los constructores de HTML no llevan `style=` ni `on…=` (CSP): los colores van en clases (`u-rojo`…). Mientras no hay datos se pinta `ESQ` (esqueleto de tres barras que laten, `.vacio.esq` en `widget.css`; en el panel se ve solo «Cargando…»). Lo que `morph` añade o sustituye, incluido lo que reemplaza al esqueleto, entra subiendo 8 px con 55 ms entre bloques (`entra`, con `Element.animate`, que el CSP permite); lo que solo cambia de texto (reloj, cuenta atrás) no se anima. Con «reducir movimiento» de Windows no se anima nada.

## Temas de contraste
- `tema` en `ajustes.widgets.<id>.tema`, por defecto `auto`: claro, oscuro, claroscuro, velado o alto contraste. Es independiente del estilo (nothing, consumo, cristal, fino, flotante, líquido, sólido). Los colores son variables CSS en `panel.css` (`[data-tema=…]`).
- **Automático**: el tema es **común** a todos los widgets en automático (`temaComun` en `main.js`): `medirFondo` captura la pantalla del widget con `desktopCapturer`, sin widgets, mide el escritorio entero (no el trozo de cada uno) y el resultado se aplica a todos; `decidirTema` (`tema_fondo.js`, pura) `decidirTema` (`tema_fondo.js`, pura) divide el fondo en 4×4 celdas: todas oscuras → claro, todas claras → oscuro, mezcla → claroscuro, mucho detalle → velado; con histéresis de 0,05. Se mide al abrir, 600 ms tras mover o redimensionar y periódicamente; no en pantalla completa ni en el humo. Si la captura falla, claroscuro y una línea en `panel.log`.
- Ojo: si otro widget tapa parte del fondo, cuenta como fondo. La medida se salta si no se movió más de 8 px.

## Controles visuales por widget (cfg.letra, cfg.opac, cfg.acento) y esquema de ajustes 2
`ajustes_widget.js` (puro) valida tres claves de `ajustes.widgets.<id>.cfg`, y `cfgWidget` (`main.js`) las conserva con `limpiaVisual`:
- `letra`: entero 70-200 en pasos de 5; `null` = automática (sigue al ancho).
- `opac`: entero 30-100, por defecto 85 (se recorta; lo no numérico vale 85).
- `acento`: `#rrggbb` de la lista `ACENTOS` (8 colores); `null` = el acento general de la app.
- Esquema 2 (`esquema` en la raíz de `ajustes.json`; ausente = 1): al arrancar, `migrar` añade `opac: 85` a cada `cfg` existente y no toca nada más (posición, tamaño, tema, estilo). Antes de guardar se copia el original a `ajustes.json.bak-esquema1` (nunca se sobrescribe); si la copia falla no se migra y queda una línea en `panel.log`.
- En el engranaje (`widget.js`): **Letra** (solo Sistema, Agenda, Notas, Tareas y Alarmas): «Auto», «−», «+» en pasos de 5 entre 70 y 200 %; con valor, `escala()` pone `zoom = letra/100` fijo (no sigue al ancho ni al alto; lo que no cabe se desplaza con la rueda en alto fijo y el texto salta de línea gracias a `#w.letra-f`). **Opacidad** (todos): deslizador 30-100; solo afecta al fondo (`--wop` en `#w`, mezclado con `--wfondo` por `color-mix`; borde y texto opacos); en vivo con `input`, se guarda al soltar (`change`). No afecta a los estilos sin fondo (consumo, flotante) ni al velo de los temas velado/contraste. **Acento**: 8 muestras (`.ac-<nombre>`) o «General»; con color propio, `--acento` es ese y el mensaje `tema` del panel no lo pisa. Los colores de urgencia (`--cu`, `--c`) no cambian. La lista `ACENTOS` está copiada en `widget.js`; `tests/test_widget_visual.js` vigila que coincida con `ajustes_widget.js`.

## Capturar widgets
- `scripts\capturar.ps1 [-Carpeta ruta]` (por defecto `scripts\capturas`, ignorada en git) pide a la app **en marcha** que guarde `<id>.png` de cada widget visible aunque lo tapen otras ventanas, y `capturas.json` (versión, fecha, bounds, pantalla, tema, opacidad y `fallos`; se escribe el último, es la señal de «listo»). Solo funciona con la app ya arrancada (si no, avisa y sale con código 2) y con una versión que entienda `--capturar=`.
- Después usa `scripts\orden_z.ps1` y escribe `orden-z.json` (los títulos de otras ventanas salen como «(otra ventana)») e imprime `ORDEN OK` si todos los widgets están por debajo de las 3 primeras ventanas normales, o `ORDEN MAL`.
- `scripts\orden_z.ps1 [-Filtro texto] [-Max n]` imprime en JSON las ventanas visibles en orden Z real (títulos a 40 caracteres, nunca a disco). No cambia ajustes, ni mueve ni cierra nada, y no va en el instalador.

## Agenda y Alarmas
- Los widgets de Agenda y Alarmas leen el canal `correo` (Outlook). El horizonte lo marca `diasWidgets()` en `main.js`: 364 días si hay un widget de Alarmas abierto; los modos de cuentas atrás, próximos, Mes, Etiquetas y Días leen 45.
- Modo «Por horas»: opción «Horario» Vertical/Horizontal (`cfg.horiz`, falso por defecto). En horizontal (`.wh.hz` dentro de `.wh-sc`, que desplaza de lado) `colorea` intercambia los ejes de `data-y/h/x/w`; no usa la banda viva del móvil. Todos los widgets escalados (Sistema, Agenda, Notas, Tareas, Alarmas) usan la misma base de ancho (260/320/420) y el mismo tope de zoom 1,6 (alto: 1,4× el de ancho), para que a igual ancho el texto tenga el mismo tamaño.
- El widget de Alarmas muestra todo evento cuya categoría contenga «alarma» o «atención» (minúsculas, sin tildes). Recibe también los datos del motor `alarmas.js`.
- «Importante» = categoría entre las etiquetas de la pestaña Alarmas (lista vacía: todos). Urgencia por días: <2 rojo, <5 naranja, <10 amarillo, <15 verde, <30 azul (`Tiempo.urgenciaDias`).

## Fase 1 (1.38.0): fondo, tema y reapertura
- `widgets_fondo.ps1` se lee como ANSI (sin BOM) en PowerShell 5.1: dentro del código solo ASCII (`·` para «·»); una prueba lo vigila. Si no, los widgets nunca bajan al fondo.
- `medirFondo` no apaga la ventana: usa `setContentProtection(true)` (+80 ms) solo durante `desktopCapturer` y lo quita en el `finally`. El tema medido se guarda en `ajustes.widgets.<id>.temaMedido` y se reaplica al abrir; el fondo de escritorio (`TranscodedWallpaper`) se vigila cada 30 s y, si cambia, se mide de nuevo.
- Reapertura sin parpadeo: cada widget se muestra al recibir `widget:listo` (primer pintado con datos reales) o a los 1,5 s; `aplicarOcultos`/`aplicarCompleta` no lo muestran antes (`mostrarW`). La meteo se guarda en `widgets-cache.json` (userData) y se carga antes de abrir; sistema (CPU/RAM) no se guarda.

## Notas (fase 3)
- `cfg.vista`: `lista` (por defecto), `arbol` (filas con sangría de `NotasArbol.filas`), `burbujas` (un círculo por nota con hijos y una burbuja por descendiente, máx. 8 por grupo con «+N más»; la disposición es `NotasBurbujas.disponer`, el SVG lo pinta `htmlNotas`; clic en una burbuja abre esa nota en la ventana grande de Notas, con sus padres desplegados: `notas:abrir` → `abrirNotasApp` en `main.js` → canal `nota-abrir`) o `ultima` (la nota con `mod` más reciente). Se elige en el engranaje.
- Ventana grande de Notas (`notas.html`/`notas.js`/`notas.css`): ventana normal maximizada (una sola; también con «⤢ Ampliar» en la pestaña Notas). Árbol a la izquierda (plegar, «+» para subnota, arrastrar para mover, orden de la raíz), burbujas arriba a la derecha y editor debajo (título, texto y tablas) con guardado automático; recibe los cambios por el canal `notas`.
- Clic en una nota la edita en el propio widget (`#wn-edit`): Intro guarda, Esc cancela, perder el foco guarda. Va por `notas:editar` → `guardarNotas` → `smRegistrar`, así que `mod` y la regla de sincronización con el móvil son las de siempre.
- Ctrl+Alt+N (`notasAlFrente`, main.js): los widgets de Notas suben al frente y el primero toma el foco; mientras tanto su título es «Escribiendo · Notas» para que `widgets_fondo.ps1` (solo mueve «Widget ·») no los devuelva al fondo. Al perder el foco vuelven al fondo y recuperan el título.
- Tablas: viven en el panel (nota abierta), no en el widget; en el fichero son texto Markdown dentro de `texto` (`notas_tablas.js`), así que el móvil y la sincronización no cambian. En el widget se ven como líneas con barras.

## Hábitos
- Widget `habitos` (`htmlHabitos` y `htmlHabitoFila` en `graficos.js`, compartidas con la pestaña): una fila por hábito no archivado con nombre, fueguito + n de racha (`cfg.racha`, `title`/`aria-label` «Racha n») y una tabla de 9 cuadrados (ayer + hoy + 7; `Habitos.siete(…, desde, 9)`). Colores fijos por estado, iguales en la pestaña: verde claro = toca (hoy o después), verde con ✓ = hecho, gris oscuro con – = saltado, blanco = no toca, rojo con ✕ = `fallo` (tocaba, ya pasó, sin marca, desde que se creó). Clic izquierdo = hecho, clic derecho = saltado (no abre los ajustes), repetir lo quita; usa los mismos IPC `habitos:*` y el canal `habitos` que la pestaña, y el motivo de un rechazo sale 4 s en `.hb-aviso`. «Hoy» se recalcula cada 60 s y al recuperar el foco. Flechas ‹ › en la cabecera cambian de semana (`hbSem` en `widget.js`, no se guarda; «hoy» vuelve a la actual): la ventana empieza en ayer y se mueve de 7 en 7. Las reglas no cambian: no se completa un día futuro ni se salta uno pasado.
