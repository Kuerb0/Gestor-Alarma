# Flujogramas

Documento **para humanos**: cinco diagramas del conjunto. Cada carpeta lleva además su propio `README.md` con un diagrama pequeño. Si cambia quién lee o escribe qué, actualiza el diagrama afectado (`tests/test_documentacion.js` comprueba que son válidos y que ningún `.js` de la raíz queda sin aparecer aquí).

## 1. Procesos y módulos

Electron tiene tres tipos de ventana que hablan con `main.js` por `preload.js`. Los módulos «puros» no tocan disco ni red y se prueban sin Electron.

```mermaid
flowchart TD
    subgraph EF[Con efectos]
        CO[correo.js] --> OL[outlook.ps1<br/>outlook_escribir.ps1]
        ME[meteo.js]
        SI[sistema.js] --> DI[dispositivos.ps1]
        PU[puente.js<br/>Post-It, solo lectura]
        AC[actualizar.js]
        VI[virtualizacion.js<br/>AppData de MSIX]
    end
    subgraph PU2[Módulos puros]
        TI[tiempo.js]
        VA[vistas_agenda.js]
        GR[graficos.js<br/>graficos_uso.js]
        BU[burbujas.js]
        TF[tema_fondo.js]
        PW[posicion_widgets.js]
        CU[categorias_uso.js]
        US[uso.js]
        JU[juego.js<br/>tiempo de juego y límites]
        PE[plan_estudio.js<br/>reparto de sesiones y marcas]
        SY[sync_movil.js]
        UM[uso_movil.js<br/>uso de apps del móvil y límites]
        HB[habitos.js<br/>días, estados y racha]
        NA[notas_arbol.js]
        NB[notas_burbujas.js]
        NT[notas_tablas.js]
        NV[notas.js<br/>ventana grande de Notas]
        CC[clasificador_correo.js]
        EC[etiquetas_correo.js]
        OS[outlook_salida.js]
        OC[ocultos.js]
    end
    EF --> M[main.js<br/>proceso principal]
    PU2 --> M
    AL[alarmas.js<br/>motor de alarmas] --> M
    PC[pantalla_completa.ps1<br/>vigía, uso de apps y juegos] --> US
    US --> JU
    JU --> AJ[aviso_juego.js<br/>tarjeta de límite y de pasado]
    M --> PL[preload.js<br/>lista blanca de canales]
    PL --> PA[panel.js<br/>pestana_alarmas.js<br/>pestana_habitos.js]
    PL --> WI[widget.js]
    M --> LE[lectura.ps1<br/>modo lectura]
    M --> IW[inicio_windows.js<br/>tarea al iniciar sesión]
    PL --> OV[overlay.js]
    NA --> PA
    NA --> NB
    NB --> GR
    NT --> PA
    NT --> NV
    NA --> NV
    NB --> NV
    PL --> NV
    GR --> PA
    GR --> WI
    VA --> WI
    BU --> OV
```

## 2. Vida de una alarma

Lo que escribe la persona se interpreta con `tiempo.js` (que nunca lee el reloj) y el motor decide qué se ve y qué suena.

```mermaid
flowchart LR
    T[texto «Pizza 25m»<br/>campo rápido o Ctrl+Alt+A] --> P[tiempo.js<br/>interpreta y da la fase]
    P --> A[alarmas.js<br/>guarda alarmas.json y .bak]
    A -->|cada segundo| F{¿fase?}
    F -->|pendiente| N[ficha del overlay<br/>de blanco a rojo]
    F -->|suena| S[overlay.js<br/>ficha roja y pitido]
    S -->|Ctrl+Alt+D<br/>o descartar| D[descartada]
    A --> O[outlook_salida.js<br/>planifica evento Alarma]
    O -->|aplicar| W[outlook_escribir.ps1]
    W --> OL[Outlook clásico]
    OL -->|Outlook manda:<br/>reconciliar| A
```

## 3. Agenda, correo y tiempo

Todas las lecturas periódicas siguen la misma regla: si falla, se conserva el último dato bueno y se marca `obsoleto`.

```mermaid
flowchart LR
    R[temporizador de main.js] --> C[correo.js<br/>1 a 364 días]
    C -->|powershell| O[outlook.ps1]
    O --> OL[Outlook clásico abierto]
    C --> K{¿lectura<br/>correcta?}
    K -->|sí| CA[caché en disco<br/>con caducidad]
    K -->|no| OB[último dato bueno<br/>marcado obsoleto]
    CA --> V[vistas_agenda.js]
    OB --> V
    R --> ME[meteo.js<br/>Open-Meteo, sin clave]
    R --> SI[sistema.js<br/>CPU, RAM, disco, baterías]
    ME --> PA[panel y widgets]
    SI --> PA
    V --> PA
```

## 4. Sincronización de tareas y notas con el móvil

Cada equipo escribe solo su fichero `nothing-<equipo>.json`; por id gana el `mod` más reciente.

```mermaid
flowchart TD
    L[tareas, notas y hábitos locales<br/>tareas.json, notas.json, habitos.json, habitos_marcas.json] --> S[sync_movil.js<br/>fusiona por id y mod]
    S --> OD[carpeta OneDrive<br/>NothingSync]
    OD <-->|Syncthing| MO[móvil<br/>nothing-agenda]
    OD --> E[escribe solo<br/>nothing-equipo.json]
    MO --> UJ[uso-movil.json<br/>solo lo escribe el móvil] --> U[uso_movil.js<br/>widget Juego y límites del móvil]
    U --> LM[limites_movil.json] --> S
    S --> B[borrados con mod<br/>tareas_borradas, notas_borradas,<br/>habitos_borradas, habitos_marcas_borradas]
```

## 5. Publicar y actualizar

`scripts/publicar.ps1` exige árbol limpio. El actualizador solo descarga en la versión empaquetada; en desarrollo solo comprueba.

```mermaid
flowchart TD
    V[subir version<br/>en package.json] --> CM[commit]
    CM --> PS[scripts/publicar.ps1]
    PS --> L{¿árbol limpio<br/>y etiqueta nueva?}
    L -->|no| X[se detiene]
    L -->|sí| B[construir.py exe<br/>lee app.json]
    B --> I[dist: Instalador.exe]
    I --> T[etiqueta v versión<br/>push y Release de GitHub]
    T --> R[releases/latest]
    R --> AC[actualizar.js<br/>en cada PC]
    AC -->|asset Instalador.exe<br/>con /S| N[versión nueva instalada]
```

> `ajustes_widget.js`: valida `letra`, `opac` y `acento` de cada widget y migra `ajustes.json` (esquema 2, con copia `.bak-esquema1`); lo usa `main.js` al arrancar y al guardar la configuración de un widget.

Fase 3: se quita el overlay (overlay.*, burbujas.js) y sus ajustes; el widget Notas edita por notas:editar -> guardarNotas -> sync movil.
