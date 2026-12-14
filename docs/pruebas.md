# Pruebas

Léelo antes de añadir o cambiar pruebas.

- `npm test` ejecuta `node --test tests/test_*.js` (sin framework ni dependencias). Cada fichero usa `assert` y acaba imprimiendo «TEST OK»; si falla, lanza.
- Se prueban los **módulos puros** (no necesitan Electron): `tiempo`, `vistas_agenda`, `graficos_uso`, `burbujas`, `tema_fondo` (con bitmaps sintéticos), `posicion_widgets`, `ocultos`, `sync_movil`, `notas_arbol`, `clasificador_correo`, `etiquetas_correo`, `outlook_salida` (incluye `reconciliar`), `meteo`, `uso`, `categorias_uso`, `virtualizacion`, `puente`, `actualizar`, más `test_alarmas_widget`, `test_minis`, `test_notas_widget`, `test_tareas`, `test_franja` (gráfico del Tiempo: tramos de ropa, eje 0–35°, lluvia, iconos), `test_cache_correo`, `test_main_correo` y `test_fuentes` (que las fuentes y licencias existen y cuadran con el CSS).
- `tests/test_documentacion.js` comprueba la estructura: `CLAUDE.md` de 3000-6000 B con la línea «para humanos» y sin `@imports`, todos los `docs/*.md` en su índice, un `README.md` con flujograma Mermaid válido en cada carpeta, `package.json` y `app.json` solo con ficheros que existen, nada privado en los `.md`, `docs/flujograma.md` con al menos cuatro diagramas válidos que nombren cada `.js` de la raíz y nada versionado que use la carpeta antigua de scripts.
- **Humo** (`npm run humo`): arranca Electron con `userData` temporal y datos inventados, abre el panel y el overlay, recorre las pestañas, comprueba el DOM y guarda capturas en `%TEMP%\panel-humo`. Acaba con `HUMO OK` o `HUMO FALLA` (código de salida 1). Los widgets nacen fuera de pantalla y no toca `%APPDATA%\panel` ni el fichero compartido de Ctrl+Alt+J.
- Qué no se puede probar con datos inventados: Outlook real, la captura del fondo para el tema automático, Syncthing y el móvil real, y el instalador. Dilo cuando toque eso.
- Añadir una prueba: `tests/test_<tema>.js`, módulo puro con `ahora` como parámetro, datos inventados y `console.log('TEST OK')` al final. Si el módulo es nuevo en la raíz, añádelo también a `archivos` de `app.json`.
- Antes de dar algo por terminado: `npm test`, y `npm run humo` si tocaste `main.js`, `panel.*`, `widget.*` u `overlay.*`.
