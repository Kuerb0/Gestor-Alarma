# Widgets del escritorio

Léelo antes de tocar `widget.*`, `graficos.js`, `vistas_agenda.js`, `posicion_widgets.js`, `tema_fondo.js` o los widgets en `main.js`. El detalle de uso para personas está en el `README.md` de la raíz.

## Qué hay
- Tipos: Tiempo, Sistema, Agenda, Notas, Tareas, Alarmas y Mini (cuadrados con una cifra de puntos). La pestaña «Widgets» es una galería de 43 variantes (`WVARIANTES` en `graficos.js`) con vista previa en vivo; pulsar una la abre con esa configuración y otra vez la quita.
- Se pueden duplicar (⧉), redimensionar por cualquier borde (doble clic: tamaño automático), mover a otro monitor y quitar (×). Van **siempre por debajo** de todas las ventanas (ver «Orden de ventanas») y se esconden en pantalla completa.
- Ajustes por widget en `ajustes.widgets.<id>.cfg` (tamaño, detalle, interruptores, estilo, tema), en `%APPDATA%\panel\ajustes.json`.
- Ctrl+Alt+J los esconde a la vez que los de Consumo y Bancos: se comparte el **estado** en `%LOCALAPPDATA%\Kuerb0\widgets-ocultos.json` (`ocultos.js`), no la tecla. Esconder no cierra nada; sacar uno a mano devuelve todos.

## Orden de ventanas: siempre al fondo
- Electron no tiene «siempre al fondo»: `widgets_fondo.ps1` (lanzado por `vigilarFondoWidgets()` en `main.js`, vive con la app, no en el humo) reenvía a `HWND_BOTTOM` (sin activar) las ventanas visibles del proceso cuyo título empieza por «Widget ·» (el `<title>` de `widget.html`; `tests/test_fondo_widgets.js` vigila que sigan de acuerdo) unas 10 veces por segundo. Un `showInactive`, un clic o Windows pueden subirlas, pero como mucho una décima.
- El panel y el overlay de alarmas siguen `alwaysOnTop`: el script no los toca (su título es otro).
- Los widgets salen en los recortes y grabaciones de pantalla (no llevan `setContentProtection`). `medirFondo` apaga el widget un instante (`setOpacity(0)`, 120 ms) para ver el fondo sin él y lo devuelve en el `finally`; solo mide si se movió o cada 30 min.
- Ojo: `widgets_fondo.ps1` está en la lista de `app.json`.

## Posición y tamaño: lo guardado manda
- Solo el usuario cambia lo guardado: soltar tras arrastrar, soltar un borde, duplicar. Abrir solo marca `abierto: true` (y la posición si no había), cerrar solo `abierto: false`.
- Windows puede mover o reescalar ventanas (pantalla que tarda en detectarse, un juego que cambia la resolución, suspensión). Eso nunca se guarda: `recolocarWidgets()` en `main.js` devuelve cada widget a lo guardado (función pura `destinoWidget` en `posicion_widgets.js`) al cambiar las pantallas, reanudar/desbloquear, salir de pantalla completa y cada 30 s, sin tocar los que se arrastran.
- Si la posición guardada no cae en ninguna pantalla, se usa una provisional **sin guardarla** y se recoloca cuando vuelva.

## Repintado
Los widgets y la galería repintan con `morph(el, html)` de `graficos.js`, que solo toca los nodos que cambian. Con `innerHTML` entero se pierden hover, foco, scroll y transiciones. Los constructores de HTML no llevan `style=` ni `on…=` (CSP): los colores van en clases (`u-rojo`…). Mientras no hay datos se pinta `ESQ` (esqueleto de tres barras que laten, `.vacio.esq` en `widget.css`; en el panel se ve solo «Cargando…»). Lo que `morph` añade o sustituye, incluido lo que reemplaza al esqueleto, entra subiendo 8 px con 55 ms entre bloques (`entra`, con `Element.animate`, que el CSP permite); lo que solo cambia de texto (reloj, cuenta atrás) no se anima. Con «reducir movimiento» de Windows no se anima nada.

## Temas de contraste
- `tema` en `ajustes.widgets.<id>.tema`, por defecto `auto`: claro, oscuro, claroscuro, velado o alto contraste. Es independiente del estilo (nothing, consumo, cristal, fino, flotante, líquido, sólido). Los colores son variables CSS en `panel.css` (`[data-tema=…]`).
- **Automático**: `medirFondo` (en `main.js`) captura la pantalla con `desktopCapturer` y `decidirTema` (`tema_fondo.js`, pura) divide el fondo en 4×4 celdas: todas oscuras → claro, todas claras → oscuro, mezcla → claroscuro, mucho detalle → velado; con histéresis de 0,05. Se mide al abrir, 600 ms tras mover o redimensionar y periódicamente; no en pantalla completa ni en el humo. Si la captura falla, claroscuro y una línea en `panel.log`.
- Ojo: si otro widget tapa parte del fondo, cuenta como fondo. La medida se salta si no se movió más de 8 px.

## Agenda y Alarmas
- Los widgets de Agenda y Alarmas leen el canal `correo` (Outlook). El horizonte lo marca `diasWidgets()` en `main.js`: 364 días si hay un widget de Alarmas abierto; los modos de cuentas atrás, próximos, Mes, Etiquetas y Días leen 45.
- Modo «Por horas»: opción «Horario» Vertical/Horizontal (`cfg.horiz`, falso por defecto). En horizontal (`.wh.hz` dentro de `.wh-sc`, que desplaza de lado) `colorea` intercambia los ejes de `data-y/h/x/w`; no usa la banda viva del móvil. Todos los widgets escalados (Sistema, Agenda, Notas, Tareas, Alarmas) usan la misma base de ancho (260/320/420) y el mismo tope de zoom 1,6 (alto: 1,4× el de ancho), para que a igual ancho el texto tenga el mismo tamaño.
- El widget de Alarmas muestra todo evento cuya categoría contenga «alarma» o «atención» (minúsculas, sin tildes). Recibe también los datos del motor `alarmas.js`.
- «Importante» = categoría entre las etiquetas de la pestaña Alarmas (lista vacía: todos). Urgencia por días: <2 rojo, <5 naranja, <10 amarillo, <15 verde, <30 azul (`Tiempo.urgenciaDias`).
