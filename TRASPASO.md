# Traspaso: widget Plan (2026-12-31)

**Objetivo:** que el usuario tenga en el escritorio el widget Plan (sesión de estudio de cada día), como los demás de Gestor-Alarma.

**Hecho** (rama `widget-plan`, worktree `C:\Github\Gestor-Alarma-plan`, desde 7c56821): `plan_estudio.js` (puro), `htmlPlan` en `graficos.js`, canal `plan` y `plan:accion` en `main.js`, widget, galería (51 variantes), CSS, docs, pruebas y humo. `npm test` 66/66 y `npm run humo` OK (unos 170 s; usar un TEMP propio si otra sesión lo lanza a la vez).

**Decisiones**
- El plan real está solo en `%APPDATA%\panel\plan.json` (ya copiado, 41 sesiones). Nunca en el repo: es privado.
- Las marcas van en `plan_marcas.json`; no se comparten con el artefacto.
- Versión sin subir (sigue 1.52.0): se pone al fusionar.

**Falta**
1. Esperar a que `main` (`C:\Github\Gestor-Alarma`) no tenga cambios sin commitear: otra sesión trabaja ahí en el uso del móvil y toca `main.js`, `graficos.js`, `preload.js`, `panel.css` y docs.
2. Con el OK del usuario, fusionar `refs/heads/widget-plan` en `main`, resolver conflictos, subir la versión y repetir `npm test` y `npm run humo`.
3. Reinstalar la app (según `docs/`), comprobar el widget con el plan real y mandar una captura. Push y Release, solo si los pide.

**Cuidado:** `node_modules` del worktree es un enlace (junction) al del repo principal. Antes de borrar el worktree, quitar solo el enlace con `cmd /c rmdir node_modules`, para no borrar el original.
