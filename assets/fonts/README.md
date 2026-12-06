# assets/fonts/

Fuentes locales (sin internet): `doto.ttf` para las cifras de puntos, `mono.ttf` y `mono_bold.ttf` (Space Mono) para el texto. Se declaran con `@font-face` en `widget.css`; `tests/test_fuentes.js` comprueba que existen y que cuadran con el CSS. Sus licencias están en `../licenses/`.

```mermaid
flowchart LR
    T[doto.ttf<br/>mono.ttf<br/>mono_bold.ttf] --> C[@font-face<br/>en widget.css]
    C --> P[panel y widgets]
    X[test_fuentes.js] -.comprueba.-> T
```
