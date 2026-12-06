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
