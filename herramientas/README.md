# herramientas/

Scripts de mantenimiento, no entran en el instalador.

| Fichero | Para qué |
|---|---|
| `publicar.ps1` | publica una versión: instalador, etiqueta y Release de GitHub |
| `icono.py` | dibuja el icono de la campana (`python herramientas/icono.py assets`, necesita Pillow) |

Detalle y precauciones en `docs/publicar.md`.

```mermaid
flowchart TD
    A[subir version<br/>en package.json] --> B[commit con npm test en verde]
    B --> C[publicar.ps1]
    C --> D[construir.py exe<br/>~8 min]
    D --> E[etiqueta vX.Y.Z]
    E --> F[git push + tags]
    F --> G[gh release create<br/>con el instalador]
    G --> H[el actualizador de las<br/>instalaciones lo detecta]
```
