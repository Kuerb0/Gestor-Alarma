# assets/

Recursos que entran en el instalador: el icono de la app, las fuentes (`fonts/`) y las licencias de esas fuentes (`licenses/`).

| Fichero | Uso |
|---|---|
| `icon.ico` | icono de la ventana, la bandeja y el instalador |
| `icon.png` | el mismo dibujo en PNG |
| `fonts/` | Doto y Space Mono, cargadas desde `widget.css` |
| `licenses/` | licencias OFL de ambas fuentes |

El icono se regenera con `python scripts/icono.py assets` (necesita Pillow); ver `docs/publicar.md`.

```mermaid
flowchart LR
    I[scripts/icono.py] -->|genera| P[icon.png]
    I -->|genera| O[icon.ico]
    O --> V[ventana, bandeja<br/>e instalador]
    F[fonts/] --> CSS[widget.css]
    L[licenses/] -.acompañan a.-> F
```
