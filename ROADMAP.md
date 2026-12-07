# Roadmap de Gestor-Alarma

Hoja de ruta corta. Lo hecho sale de los commits; lo pendiente son propuestas, sin fecha.

## Hecho
- 1.26.0 · Notas anidadas (árbol plegable, mover, orden por carpeta, sync con el móvil).
- 1.27.0 · Fecha opcional en las tareas (las más cercanas primero).
- 1.28.0 · Widget Alarmas en lista (barra y píldora de etiqueta, fila teñida por urgencia).
- 1.30.0 · Tareas y notas con el móvil por la carpeta `OneDrive\NothingSync` + Syncthing (sin GitHub ni token).
- Widgets siempre al fondo (`widgets_fondo.ps1`, `HWND_BOTTOM`) y `medirFondo` sin apagar el widget.

## Siguiente
1. **Comprobar el orden de ventanas en el escritorio real**: que ningún widget flashee delante al actualizarse; si queda algún destello, bajar el intervalo de 100 ms o enganchar eventos de ventana.
2. **Comprobar la exclusión de captura** (`setContentProtection`): que `medirFondo` no mida el propio widget y decidir si el efecto en grabadores de pantalla es aceptable.
3. **Prueba automática del orden** (z-order) en el humo, si se puede hacer sin depender del escritorio.

## Ideas
- Opción por widget para volver a «siempre encima» si alguien lo prefiere.
- Sustituir el script residente de PowerShell por un enlace nativo si el consumo se nota.
- Más variantes en la galería de widgets.

## Fuera de alcance
- Datos privados en el repo, dependencias de ejecución nuevas, build o bundler.
