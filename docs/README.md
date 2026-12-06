# docs/

Documentación técnica del proyecto, escrita para que Claude (y tú) la consulten antes de tocar cada tema. El `README.md` de la raíz es la guía de uso para personas; esta carpeta es la de mantenimiento.

| Documento | De qué trata |
|---|---|
| `estructura.md` | Qué hace cada fichero de la raíz y cómo encajan |
| `pruebas.md` | Qué cubre cada prueba, el humo y cómo añadir una |
| `widgets.md` | Widgets del escritorio, posición guardada, temas de contraste |
| `datos.md` | Ficheros de datos, sincronización con el móvil, Outlook |
| `publicar.md` | Publicar una versión, instalador y actualizador |
| `flujograma.md` | Cinco diagramas: módulos, alarma, agenda, sincronización y publicación (para personas) |

```mermaid
flowchart TD
    C[CLAUDE.md<br/>reglas e índice] --> E[estructura.md]
    C --> P[pruebas.md]
    C --> W[widgets.md]
    C --> D[datos.md]
    C --> B[publicar.md]
    E --> W
    E --> D
    B --> P
    C -.humanos.-> F[flujograma.md]
```
