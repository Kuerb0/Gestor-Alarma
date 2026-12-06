# tests/

Pruebas sin framework: ficheros `test_*.js` con `assert` de Node que imprimen «TEST OK». Se lanzan con `npm test` (`node --test tests/test_*.js`). Cubren los módulos puros de la raíz; lo que necesita Electron se comprueba con `npm run humo`. Detalle en `docs/pruebas.md`.

| Grupo | Ficheros |
|---|---|
| Tiempo y alarmas | `test_tiempo.js`, `test_burbujas.js`, `test_alarmas_widget.js` |
| Widgets y vistas | `test_vistas_agenda.js`, `test_minis.js`, `test_notas_widget.js`, `test_graficos_uso.js`, `test_tema_fondo.js`, `test_posicion_widgets.js`, `test_ocultos.js`, `test_fuentes.js` |
| Datos y sincronización | `test_sync_movil.js`, `test_tareas.js`, `test_uso.js`, `test_categorias_uso.js` |
| Outlook y servicios | `test_cache_correo.js`, `test_main_correo.js`, `test_outlook_salida.js`, `test_meteo.js`, `test_puente.js` |
| Sistema | `test_actualizar.js`, `test_virtualizacion.js` |
| Estructura del repo | `test_documentacion.js` |

```mermaid
flowchart LR
    N[npm test] --> R[node --test<br/>tests/test_*.js]
    R --> M[módulos puros<br/>de la raíz]
    R --> S[test_documentacion.js<br/>estructura del repo]
    M --> OK{¿todos dicen<br/>TEST OK?}
    S --> OK
    OK -->|sí| H[npm run humo<br/>si tocaste Electron]
    OK -->|no| F[corregir]
```
