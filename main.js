const { app, BrowserWindow, Tray, Menu, dialog, ipcMain, globalShortcut, screen, nativeImage, shell, nativeTheme, Notification, clipboard, desktopCapturer, powerMonitor } = require('electron');
const fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
const Act = require('./actualizar'); // versiones nuevas en GitHub Releases
const Salida = require('./outlook_salida'), limpiar = c => c && Array.isArray(c.agenda) ? { ...c, agenda: Salida.sinCopiasAlarma(c.agenda) } : c; // sin las copias «Alarma» que el Gestor exportó
const PosW = require('./posicion_widgets'); // posición/tamaño guardados de los widgets: la función pura que decide a dónde devolverlos
const Ocultos = require('./ocultos'); // estado compartido «widgets escondidos» (Ctrl+Alt+J) con Consumo y Bancos: fichero %LOCALAPPDATA%\Kuerb0\widgets-ocultos.json
const TemaFondo = require('./tema_fondo'); // tema de contraste automático de los widgets (mide el fondo del escritorio)
const SM = require('./sync_movil'); // tareas y notas con la app del móvil por una carpeta de OneDrive
const Hab = require('./habitos'); // lógica pura de la pestaña Hábitos
const InicioWin = require('./inicio_windows'); // tarea programada «al iniciar sesión»
const Alarmas = require('./alarmas'); // motor del antiguo Gestor-Alarmas (datos, Post-It/Outlook)

const HUMO = process.argv.includes('--humo'); // prueba: userData temporal, datos inventados, captura y salir
const ICONO = path.join(__dirname, 'assets', 'icon.png');
const PW = 380; // ancho del panel
let widgetsOcultos = false; // Ctrl+Alt+J: los widgets del escritorio están escondidos (ventanas ocultas, no cerradas)
const widgets = new Map(); // widgets del escritorio abiertos: id -> BrowserWindow (varios por tipo; ver tipoDe)
let AJUSTES, ajustes = { fijado: false, iniciarConWindows: true, lugar: null }, win, raya, tray, anim = 0, acento = '#d71921';
nativeTheme.themeSource = HUMO && process.env.PANEL_TEMA === 'light' ? 'light' : 'system'; // el CSS sigue prefers-color-scheme
const mostrarW = new Map(); // id del webContents de cada widget -> función que lo muestra la primera vez
let diasAgenda = 7, cerradoDesde = 0, extraHumo = [], abierto = false, fuera = 0, ultCorreo = 0, leyendoCorreo = false, tSistema = null, bueno = {}, cache = {};

if (HUMO) app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'panel-humo-')));
const LOG = path.join(app.getPath('userData'), 'panel.log');
const log = m => { try { if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2e5) fs.renameSync(LOG, LOG + '.old'); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch {} };
process.on('uncaughtException', e => log('ERROR ' + (e && e.stack || e)));
process.on('unhandledRejection', e => log('RECHAZO ' + (e && e.stack || e)));
// ---- Virtualización por paquete MSIX (la app de escritorio de Claude): si arrancamos heredando su AppData virtual, nos relanzamos fuera con explorer.
// Lo escrito en %APPDATA%\panel iría a Packages\Claude_…\LocalCache y el resto de Windows no lo vería. Sin registrar nada aquí: escribir crearía la copia virtual.
const RELANZADO = process.argv.includes('--relanzado');
let relanzandoFuera = false;
if (process.platform === 'win32' && !HUMO) {
  try {
    const { detectarVirtualizacion, argumentosRelanzar } = require('./virtualizacion');
    const paquete = detectarVirtualizacion({ userData: app.getPath('userData'), localAppData: process.env.LOCALAPPDATA });
    if (!paquete && RELANZADO) {
      log('relanzado fuera del paquete de Claude (estaba virtualizado)');
    } else if (paquete && RELANZADO) {
      log('sigue virtualizado por un paquete (' + paquete + ') aunque viene relanzado: se continúa sin relanzar');
    } else if (paquete) {
      const comillas = a => (/[\s"]/.test(a) ? '"' + a.replace(/"/g, '\\"') + '"' : a);
      const lnk = path.join(require('os').tmpdir(), 'gestor-alarma-relanzar.lnk');
      const ok = shell.writeShortcutLink(lnk, 'create', { target: process.execPath, args: argumentosRelanzar(process.argv).map(comillas).join(' '), cwd: __dirname });
      if (!ok) throw new Error('no se pudo crear el acceso directo de relanzado');
      spawn('explorer.exe', [lnk], { detached: true, stdio: 'ignore' }).unref();
      relanzandoFuera = true;
      app.exit(0);
    }
  } catch (e) { log('no se pudo relanzar fuera del paquete: ' + (e && e.message)); }
}
if (!relanzandoFuera) {
  log('inicio pid=' + process.pid + ' args=' + process.argv.slice(1).join(' '));
  app.on('quit', (_, c) => log('salida código=' + c));
}
// Instancia única. La copia relanzada reintenta ~5 s: la instancia anterior puede estar terminando de salir.
const bloqueoListo = relanzandoFuera ? Promise.resolve(false) : new Promise(res => {
  if (app.requestSingleInstanceLock()) return res(true);
  if (!RELANZADO || process.argv.some(a => a.startsWith('--capturar='))) { log('ya hay otra instancia: salgo'); app.quit(); return res(false); }
  let n = 0;
  const t = setInterval(() => {
    if (app.requestSingleInstanceLock()) { clearInterval(t); res(true); }
    else if (++n >= 10) { clearInterval(t); log('ya hay otra instancia (tras reintentar): salgo'); app.quit(); res(false); }
  }, 500);
});
// Captura de widgets para el desarrollador: `GestorAlarma.exe --capturar=<carpeta absoluta>` (lo recibe la instancia en marcha). No cambia ajustes ni mueve ventanas.
async function capturarWidgets(carpeta) {
  const fallos = [], lista = [];
  try {
    fs.mkdirSync(carpeta, { recursive: true });
    for (const [id, w] of widgets) {
      if (w.isDestroyed() || !w.isVisible()) continue;
      try {
        fs.writeFileSync(path.join(carpeta, id + '.png'), (await w.webContents.capturePage()).toPNG());
        const b = w.getBounds();
        lista.push({ id, tipo: tipoDe(id), bounds: b, pantalla: screen.getDisplayMatching(b).id, tema: temaEf.get(id) || null, opacidad: w.getOpacity() });
      } catch (e) { fallos.push(id + ': ' + (e && e.message)); }
    }
  } catch (e) { fallos.push('general: ' + (e && e.message)); }
  try { fs.writeFileSync(path.join(carpeta, 'capturas.json'), JSON.stringify({ version: app.getVersion(), fecha: new Date().toISOString(), widgets: lista, fallos }, null, 2)); }
  catch (e) { log('capturar: no pude escribir capturas.json: ' + (e && e.message)); }
}
app.on('second-instance', (_e, argv) => {
  const a = (argv || []).find(x => typeof x === 'string' && x.startsWith('--capturar='));
  if (!a) return abrir();
  const carpeta = a.slice('--capturar='.length).replace(/^"|"$/g, '');
  if (!path.isAbsolute(carpeta)) return log('capturar: ruta no absoluta, la ignoro');
  capturarWidgets(carpeta);
});
app.on('window-all-closed', () => {}); // vive en la bandeja

// fuentes: protegidas para que la app arranque aunque falte alguna
const cargar = n => { try { return require('./' + n); } catch (e) { log('sin módulo ' + n + ': ' + e.message); return null; } };
const Correo = HUMO ? null : cargar('correo'), Meteo = HUMO ? null : cargar('meteo'), Sistema = HUMO ? null : cargar('sistema');

const guardarAjustes = () => { try { fs.writeFileSync(AJUSTES, JSON.stringify(ajustes)); } catch (e) { log('ajustes ' + e.message); } };
const enviar = (canal, dato) => { cache[canal] = dato; if (canal === 'meteo') guardarCacheWidgets(dato); win && !win.isDestroyed() && win.webContents.send(canal, dato); if (canal === 'notas' && notasWin && !notasWin.isDestroyed()) notasWin.webContents.send(canal, dato); widgets.forEach(w => !w.isDestroyed() && w.webContents.send(canal, dato)); };
// ---- seguimiento de uso (uso.js): la pausa solo vive en memoria; al reiniciar vuelve a recoger
let tPausaUso = null;
function pausarUso(hasta) {
  uso && uso.pausar(hasta); tray && tray.setContextMenu(menu());
  clearTimeout(tPausaUso); if (hasta && Number.isFinite(hasta)) tPausaUso = setTimeout(() => tray && tray.setContextMenu(menu()), Math.max(0, hasta - Date.now()) + 1e3); // al caducar, el menú deja de decir «en pausa»
}
const estado = () => enviar('estado', { abierto, fijado: ajustes.fijado });

// ---- lecturas (si falla, se conserva el último dato bueno y se marca `obsoleto`)
const conservar = (canal, r) => { if (r && r.ok) { bueno[canal] = r; if (canal === 'correo') guardarCacheCorreo(r); } enviar(canal, r && r.ok ? r : bueno[canal] ? { ...bueno[canal], obsoleto: r && r.motivo || 'error' } : r || { ok: false, motivo: 'error' }); };
// Los últimos datos de Outlook se guardan en un texto (correo-cache.json, en los datos de la app): al arrancar se ven al instante y siguen ahí aunque Outlook esté cerrado o tarde en abrir.
const CACHE_CORREO = () => path.join(app.getPath('userData'), 'correo-cache.json');
let cacheCorreoTxt = '';
function guardarCacheCorreo(r) {
  if (HUMO) return;
  try { const d = JSON.stringify(r); if (d === cacheCorreoTxt) return; cacheCorreoTxt = d; fs.writeFile(CACHE_CORREO(), JSON.stringify({ guardado: Date.now(), datos: r }), e => e && log('caché correo ' + e.message)); } catch (e) { log('caché correo ' + e.message); }
}
// Último tiempo (meteo) en widgets-cache.json, en los datos de la app: al arrancar los widgets nacen ya con contenido y no hay esqueleto ni parpadeo. El sistema (CPU/RAM en vivo) no se guarda: un valor viejo engañaría; tareas y notas ya salen de su fichero.
const CACHE_WIDGETS = () => path.join(app.getPath('userData'), 'widgets-cache.json');
let cacheWidgetsTxt = '';
function guardarCacheWidgets(meteo) {
  if (HUMO || !meteo || !Array.isArray(meteo.lista) || !meteo.lista.some(x => x && x.r && x.r.ok)) return;
  try { const d = JSON.stringify(meteo); if (d === cacheWidgetsTxt) return; cacheWidgetsTxt = d; fs.writeFile(CACHE_WIDGETS(), JSON.stringify({ guardado: Date.now(), meteo }), e => e && log('caché widgets ' + e.message)); } catch (e) { log('caché widgets ' + e.message); }
}
function cargarCacheWidgets() {
  if (HUMO || cache.meteo) return; // sin pisar datos más nuevos
  try { const m = JSON.parse(fs.readFileSync(CACHE_WIDGETS(), 'utf8')).meteo; if (m && Array.isArray(m.lista) && !cache.meteo) { cache.meteo = m; cacheWidgetsTxt = JSON.stringify(m); m.lista.forEach(x => x && x.r && x.r.ok && !bueno['meteo:' + x.clave] && (bueno['meteo:' + x.clave] = x.r)); } } catch { /* sin caché todavía */ }
}
function cargarCacheCorreo() {
  if (!Correo || HUMO) return;
  try { const c = limpiar(Correo.desdeCache(fs.readFileSync(CACHE_CORREO(), 'utf8'))); if (c && !bueno.correo) { bueno.correo = c; enviar('correo', { ...c, dias: diasAgenda }); } } catch { /* sin caché todavía */ }
}
// Outlook clásico: si no está abierto se abre minimizado al arrancar la app y se espera a que acepte conexiones, para que la primera lectura no falle (ajustes.abrirOutlook = false lo desactiva).
const outlookAbierto = () => new Promise(res => execFile('tasklist', ['/FI', 'IMAGENAME eq OUTLOOK.EXE', '/NH'], { windowsHide: true, timeout: 8000 }, (e, out) => res(e ? true : /OUTLOOK\.EXE/i.test(out || '')))); // si tasklist falla se da por abierto (no se hace nada)
let abriendoOutlook = false;
async function asegurarOutlook() {
  if (HUMO || !Correo || ajustes.abrirOutlook === false || abriendoOutlook) return;
  abriendoOutlook = true; // mientras tanto leerCorreo no lee: se ve la caché
  try {
    if (await outlookAbierto()) return;
    log('Outlook cerrado: se abre');
    // cwd = carpeta de usuario: Outlook se queda abierto y heredaría la carpeta de la app como directorio de trabajo, bloqueándola (el instalador no podría borrarla)
    spawn('cmd', ['/c', 'start', '/min', '', 'outlook'], { detached: true, windowsHide: true, stdio: 'ignore', cwd: require('os').homedir() }).unref();
    for (let i = 0; i < 20 && !(await outlookAbierto()); i++) await new Promise(r => setTimeout(r, 3000)); // hasta 1 min a que aparezca el proceso
    await new Promise(r => setTimeout(r, 8000)); // y unos segundos más hasta que acepta conexiones
  } catch (e) { log('abrir Outlook ' + e.message); }
  finally { abriendoOutlook = false; leerCorreo(); }
}
let pendienteCorreo = false;
async function leerCorreo() { // nunca dos lecturas de Outlook a la vez; si llega otra petición con una en curso, se encadena al acabar
  if (!Correo || abriendoOutlook) return;
  if (leyendoCorreo) { pendienteCorreo = true; return; }
  leyendoCorreo = true;
  try {
    const r = await Correo.leer({ dias: Math.max(diasAgenda, 14, diasWidgets()) }), c = r.ok ? { ...limpiar({ ...r, dias: diasAgenda }), leido: Date.now() } : r; // leido: para el mini «Sincronizar»
    conservar('correo', c);
    if (c.ok && Array.isArray(c.agenda)) try { Alarmas.seguirOutlook(c.agenda); } catch (e) { log('seguir Outlook ' + (e && e.stack || e)); } // las alarmas ligadas a un evento siguen sus cambios en Outlook
  } // se leen ≥14 días; la pestaña pinta solo `dias`
  catch (e) { log('correo ' + e.message); conservar('correo', { ok: false, motivo: 'error' }); }
  finally { leyendoCorreo = false; ultCorreo = Date.now(); if (pendienteCorreo) { pendienteCorreo = false; leerCorreo(); } }
}
// Ciudades del tiempo: ajustes.lugares (hasta 6). `meteo` viaja como { lista: [{ clave, nombre, r }] } con el resultado de cada una.
const MAX_LUGARES = 6;
const claveLugar = l => `${l.nombre}|${Number(l.lat).toFixed(2)}|${Number(l.lon).toFixed(2)}`;
const lugares = () => Array.isArray(ajustes.lugares) ? ajustes.lugares : ajustes.lugar ? [ajustes.lugar] : []; // `lugar` = formato anterior (una sola ciudad)
const lugarValido = l => l && typeof l.nombre === 'string' && l.nombre.trim() && Number.isFinite(l.lat) && Number.isFinite(l.lon) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180;
const limpiarLugar = l => ({ nombre: l.nombre.trim().slice(0, 60), lat: Number(l.lat.toFixed(4)), lon: Number(l.lon.toFixed(4)) });
let leyendoMeteo = false;
async function leerMeteo() {
  if (!Meteo || leyendoMeteo) return;
  leyendoMeteo = true;
  try {
    if (!lugares().length) { // primera vez: ciudad por la IP
      const r0 = await Meteo.leer(undefined);
      if (!r0.ok) { enviar('meteo', { lista: [{ clave: '?', nombre: '', r: r0 }] }); return; }
      ajustes.lugares = [r0.lugar]; delete ajustes.lugar; guardarAjustes();
    }
    const ls = lugares();
    const rs = await Promise.all(ls.map(l => Meteo.leer(l)));
    enviar('meteo', { lista: ls.map((l, i) => {
      const k = claveLugar(l), r = rs[i];
      if (r && r.ok) bueno['meteo:' + k] = r;
      return { clave: k, nombre: l.nombre, r: r && r.ok ? r : bueno['meteo:' + k] ? { ...bueno['meteo:' + k], obsoleto: r && r.motivo || 'error' } : r || { ok: false, motivo: 'error' } };
    }) });
  } catch (e) { log('meteo ' + e.message); }
  finally { leyendoMeteo = false; }
}
async function leerSistema() { if (!Sistema) return; try { enviar('sistema', await Sistema.leer()); } catch (e) { log('sistema ' + e.message); } }
const actualizar = () => { leerCorreo(); leerMeteo(); if (abierto || abiertosDe('sistema').length) leerSistema(); };
function vigilarSistema() { // CPU/RAM/disco cada 2 s solo si alguien los está mirando: el panel abierto o el widget de Sistema
  clearInterval(tSistema); tSistema = null;
  if (abierto || abiertosDe('sistema').length) { leerSistema(); tSistema = setInterval(leerSistema, 2000); }
}

// ---- ventana: acrílico nativo (cubre toda la ventana), así que escondida se oculta; la «raya» del borde es otra ventanita aparte
const pantallaHumo = () => screen.getAllDisplays().find(d => d.bounds.x < 0) || screen.getPrimaryDisplay(); // la prueba de humo usa la pantalla de la izquierda (no la principal)
const area = () => (HUMO ? pantallaHumo() : screen.getPrimaryDisplay()).workArea;
const xAbierto = () => { const a = area(); return a.x + a.width - PW; };
function crearVentana() {
  const a = area();
  win = new BrowserWindow({
    x: a.x + a.width, y: a.y, width: PW, height: a.height, frame: false, backgroundMaterial: 'acrylic', backgroundColor: '#00000000', roundedCorners: false, resizable: false, skipTaskbar: true, focusable: true, show: false, icon: ICONO,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: ['--version-app=' + app.getVersion()] },
  });
  win.setTitle('Gestor-Alarma v' + app.getVersion()); win.on('page-title-updated', e => e.preventDefault()); // la versión (package.json) siempre en el título
  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.loadFile('panel.html');
  win.webContents.on('did-finish-load', () => Object.entries(cache).forEach(([c, d]) => win.webContents.send(c, d)));
}
const rayaUrl = () => 'data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="margin:0;background:transparent;overflow:hidden"><div style="height:100vh;border-radius:2px 0 0 2px;background:${acento};opacity:.6"></div>`);
function crearRaya() { // 3 px × tercio central del borde derecho: transparente, click-through, sin foco
  raya = new BrowserWindow({ width: 3, height: 100, frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, thickFrame: false, webPreferences: { sandbox: true, backgroundThrottling: false } });
  raya.setAlwaysOnTop(true, 'pop-up-menu'); raya.setIgnoreMouseEvents(true);
  colocar(); raya.loadURL(rayaUrl());
  raya.once('ready-to-show', () => { if (!abierto) raya.showInactive(); });
}
function colocar() {
  const a = area();
  if (raya && !raya.isDestroyed()) raya.setBounds({ x: a.x + a.width - 3, y: a.y + Math.round(a.height / 3), width: 3, height: Math.round(a.height / 3) });
  if (abierto) win.setBounds({ x: xAbierto(), y: a.y, width: PW, height: a.height });
}
function deslizar(v) { // setBounds animado ~180 ms, ease-out; una animación nueva anula la anterior
  const id = ++anim, a = area(), N = 13, fuera = a.x + a.width, x0 = win.isVisible() ? win.getBounds().x : fuera, x1 = v ? xAbierto() : fuera;
  win.setBounds({ x: x0, y: a.y, width: PW, height: a.height });
  if (v && !win.isVisible()) win.showInactive();
  let i = 0;
  (function paso() {
    if (id !== anim || win.isDestroyed()) return;
    i++; const t = 1 - Math.pow(1 - i / N, 3);
    win.setBounds({ x: Math.round(x0 + (x1 - x0) * t), y: a.y, width: PW, height: a.height });
    if (i < N) setTimeout(paso, 14); else if (!v) win.hide();
  })();
}
function poner(v) { // abre/cierra de verdad
  if (v === abierto) return; abierto = v; fuera = 0;
  deslizar(v);
  if (raya && !raya.isDestroyed()) v ? raya.hide() : raya.showInactive();
  estado();
  if (!v) cerradoDesde = Date.now(); else if (diasAgenda > 7 && Date.now() - cerradoDesde > 6e5) { diasAgenda = 7; if (!HUMO) leerCorreo(); } // tras 10 min cerrado, la agenda vuelve a 7 días
  vigilarSistema();
  if (v && !HUMO && Date.now() - ultCorreo > 15e3) leerCorreo();
}
// estilo Nothing: acento rojo fijo (ya no se lee el de Windows); va al panel y widgets
function enviarTema() {
  enviar('tema', { acento });
  if (raya && !raya.isDestroyed()) raya.loadURL(rayaUrl());
}
const abrir = () => poner(true);
function cerrar() { ajustes.fijado = false; guardarAjustes(); poner(false); estado(); }
// Ctrl+Alt+A: abre fijado en la pestaña Alarmas (con foco); si ya está en Alarmas, cierra
const pestanaActual = () => win.webContents.executeJavaScript(`document.querySelector('[data-tab][aria-selected="true"]')?.dataset.tab`).catch(() => null);
function abrirAlarmas() { fijar(true); win.focus(); win.webContents.send('pestana', 'alarmas'); Alarmas.sincronizar(); }
function nuevoEvento() { fijar(true); win.focus(); win.webContents.send('nuevo-evento'); } // Alt+C: abre la Agenda con el formulario de nuevo evento listo para escribir
async function atajoAlarmas() { if (abierto && await pestanaActual() === 'alarmas') cerrar(); else abrirAlarmas(); }
function fijar(b) { ajustes.fijado = !!b; guardarAjustes(); if (b) abrir(); estado(); tray && tray.setContextMenu(menu()); }
function alternar() { // Ctrl+Alt+P: abre fijado / cierra
  if (abierto) cerrar(); else fijar(true);
}

// sondeo del cursor cada 80 ms: borde derecho -> abre; 700 ms fuera -> cierra (si no está fijado)
function sondear() {
  if (HUMO) return;
  const p = screen.getCursorScreenPoint(), a = area(), enY = p.y >= a.y && p.y < a.y + a.height;
  if (!abierto) { if (!completa && enY && p.x >= a.x + a.width - 2) abrir(); return; }
  if (ajustes.fijado || (enY && p.x >= a.x + a.width - PW)) { fuera = 0; return; }
  if (!fuera) fuera = Date.now(); else if (Date.now() - fuera >= 700) poner(false);
}

// ---- pantalla completa (juego, vídeo, presentación): ni la rayita, y el borde no abre el panel (los atajos sí)
let completa = false, vigia = null, uso = null;
function aplicarCompleta() {
  if (completa && abierto && !ajustes.fijado) poner(false);
  if (raya && !raya.isDestroyed()) completa || abierto ? raya.hide() : raya.showInactive();
  if (!completa) { medirTodos(); programarRecolocar(); } // los widgets no se esconden (van por debajo de todo: la app ya los tapa); al salir se mide el fondo y se devuelven a su sitio, porque los juegos cambian la resolución
  pintarAct();
}
function vigilarCompleta() {
  try {
    vigia = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'pantalla_completa.ps1'), '-Excluir', String(process.pid), '-Propio', process.execPath], { windowsHide: true });
    let resto = ''; // el vigía escribe por líneas: «0»/«1» (pantalla completa) y «U {json}» (uso de apps); un trozo puede partir una línea
    vigia.stdout.setEncoding('utf8');
    vigia.stdout.on('data', d => {
      const ls = (resto + d).split('\n'); resto = ls.pop();
      for (const l0 of ls) {
        const l = l0.trim();
        if (l.startsWith('U ')) { try { uso && uso.entrada(l.slice(2), Date.now()); } catch (e) { log('uso ' + e.message); } continue; }
        if (l !== '0' && l !== '1') continue;
        const v = l === '1'; if (v !== completa) { completa = v; log('pantalla completa ' + v); aplicarCompleta(); }
      }
    });
    vigia.on('exit', c => { log('vigía de pantalla completa salió ' + c); vigia = null; uso && uso.cerrar(); if (completa) { completa = false; aplicarCompleta(); } });
  } catch (e) { log('vigía ' + e.message); }
}
// ---- widgets siempre al fondo: widgets_fondo.ps1 reenvía a HWND_BOTTOM las ventanas «Widget ·» unas 10 veces por segundo (showInactive, Windows o un clic las suben un instante)
let fondoW = null;
function vigilarFondoWidgets() {
  if (HUMO) return;
  try {
    fondoW = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'widgets_fondo.ps1'), '-Pid_', String(process.pid)], { windowsHide: true, stdio: 'ignore' });
    fondoW.on('exit', c => { log('widgets al fondo: el script salió ' + c); fondoW = null; });
  } catch (e) { log('widgets al fondo ' + e.message); }
}
app.on('will-quit', () => { try { uso && uso.cerrar(); } catch {} try { vigia && vigia.kill(); } catch {} try { fondoW && fondoW.kill(); } catch {} try { lecturaP && lecturaP.kill(); } catch {} });

// ---- modo lectura: lectura.ps1 minimiza todo menos WhatsApp, ZapFast, YouTube Music y esta app. No se guarda: al reabrir la app siempre está apagado
const APPS_LECTURA = { whatsapp: 'WhatsApp', zapfast: 'ZapFast', ytmusic: 'YouTube Music' };
let lecturaP = null; // proceso que vigila
const lecturaPs = args => spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'lectura.ps1'), ...args], { windowsHide: true, stdio: 'ignore' });
function pintarLectura(desde) { enviar('lectura', { desde }); tray && tray.setContextMenu(menu()); }
function ponerLectura(v) {
  if (!v) { const p = lecturaP; lecturaP = null; if (p) p.kill(); pintarLectura(null); return; }
  if (lecturaP) return;
  if (!HUMO) { // la prueba no minimiza las ventanas de verdad
    const p = lecturaP = lecturaPs(['-Excluir', String(process.pid), '-Propio', process.execPath]);
    const fin = m => { if (lecturaP !== p) return; log('modo lectura: el script salió (' + m + ')'); lecturaP = null; pintarLectura(null); }; // si se cae, el botón no miente
    p.on('exit', fin); p.on('error', e => fin(e.message));
  }
  pintarLectura(Date.now());
}
ipcMain.on('lectura:poner', (_, v) => ponerLectura(v === true));
ipcMain.handle('lectura:abrir', (_, k) => new Promise(res => {
  const n = Object.hasOwn(APPS_LECTURA, k) ? APPS_LECTURA[k] : null; if (!n || HUMO) return res('');
  const p = lecturaPs(['-Abrir', n]);
  p.on('error', e => { log('lectura ' + e.message); res('No se pudo abrir ' + n); });
  p.on('exit', c => res(!c ? '' : c === 3 ? n + ' no está en el menú Inicio' : 'No se pudo abrir ' + n));
}));

// ---- widgets del escritorio: la gráfica del Tiempo, Sistema, Agenda o Notas en su propia ventanita transparente, arrastrable y sin ser «siempre encima»
// (se queda con las demás ventanas). Puede haber varios del mismo tipo (también duplicados): cada uno tiene su id y su entrada en ajustes.widgets[id]
// ({ tipo, cfg, estilo, x, y, ancho, alto, abierto }). El primero de cada tipo usa el propio tipo como id (así siguen valiendo los ajustes de antes).
const WIDGETS = { tiempo: { ancho: { p: 300, m: 380, g: 520 }, nombre: 'Tiempo' }, sistema: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Sistema' }, agenda: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Agenda' }, notas: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Notas' }, tareas: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Tareas' }, habitos: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Hábitos' }, juego: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Juego' }, lectura: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Lectura' }, plan: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Plan' }, alarmas: { ancho: { p: 260, m: 320, g: 420 }, nombre: 'Alarmas' }, mini: { ancho: { p: 130, m: 160, g: 200 }, nombre: 'Mini' } };
const CFG_BOOL = { tiempo: ['ciu', 'graf', 'ico', 'lluvia', 'tmp', 'res', 'det', 'dias'], sistema: ['cpu', 'ram', 'disco', 'disp', 'bat'], agenda: ['todo', 'lugar'], notas: ['fecha', 'nueva'], tareas: ['hechas', 'nueva'], habitos: ['racha'], juego: ['semana', 'juegos', 'ajustar', 'movil'], lectura: ['apps'], plan: ['pasos', 'sig'], alarmas: [], mini: [] }; // qué se puede mostrar/ocultar en cada widget
const MODOS_AG = ['eventos', 'horas', 'siguiente', 'cuenta', 'cuentas', 'proximos', 'libre', 'reloj', 'anio', 'semana', 'mes', 'carga', 'etiquetas', 'semanah', 'dias'];
const MINIS = require('./vistas_agenda').MINIS.map(m => m[0]); // widgets mini: cfg.que
const pide45 = id => { const c = cfgWidget(id); return tipoDe(id) === 'alarmas' || (tipoDe(id) === 'agenda' ? ['cuenta', 'cuentas', 'proximos', 'mes', 'etiquetas'].includes(c.modo) : tipoDe(id) === 'mini' && c.que === 'dias'); }; // estos miran 45 días (Alarmas, 364: agenda de eventos con etiqueta alarma/atención)
const diasWidgets = () => { const k = [...widgets.keys()]; return k.some(id => tipoDe(id) === 'alarmas') ? 364 : k.some(pide45) ? 45 : 0; };
const WMIN = { ancho: 160, alto: 80 }, WMAX = 1400; // límites del tamaño a mano
const gw = id => (ajustes.widgets && ajustes.widgets[id]) || {};
const ponGw = (id, v) => { ajustes.widgets = { ...ajustes.widgets, [id]: { ...gw(id), ...v } }; };
// Tema de contraste (ajustes.widgets.<id>.tema): auto | claro | oscuro | claroscuro | velado | contraste. En 'auto', medirFondo() mide el escritorio detrás del widget y decide (temaEf: id -> último tema efectivo).
const TEMAS = ['auto', 'claro', 'oscuro', 'claroscuro', 'velado', 'contraste'], temaEf = new Map(), medirT = new Map(), medido = new Map(); // medido: id -> bounds donde se midió el fondo por última vez
const temaDe = id => TEMAS.includes(gw(id).tema) ? gw(id).tema : 'auto';
const efectivoDe = id => { const t = temaDe(id); return t === 'auto' ? temaEf.get(id) || 'claroscuro' : t; }; // sin medir todavía: claroscuro, el más seguro
const enviarTemaW = id => { const w = widgets.get(id); w && !w.isDestroyed() && w.webContents.send('widget:tema', { tema: temaDe(id), efectivo: efectivoDe(id) }); };
const tipoDe = id => { const t = gw(id).tipo || id; return WIDGETS[t] ? t : null; };
const abiertosDe = tipo => [...widgets.keys()].filter(id => tipoDe(id) === tipo);
function cfgWidget(id, c = gw(id).cfg) { // configuración saneada: tamaño (p/m/g) + interruptores (todos activos por defecto)
  const tipo = tipoDe(id);
  c = c && typeof c === 'object' ? c : {};
  const n = { tam: ['p', 'm', 'g'].includes(c.tam) ? c.tam : 'm' };
  CFG_BOOL[tipo].forEach(k => n[k] = c[k] !== false);
  if (tipo === 'mini') { n.que = MINIS.includes(c.que) ? c.que : 'hoy'; if (typeof c.ciudad === 'string' && c.ciudad) n.ciudad = c.ciudad.slice(0, 120); }
  if (tipo === 'notas') n.vista = ['lista', 'arbol', 'burbujas', 'ultima'].includes(c.vista) ? c.vista : 'lista';
  if (tipo === 'tiempo') { n.ndias = [3, 5, 7].includes(c.ndias) ? c.ndias : 5; if (typeof c.ciudad === 'string' && c.ciudad) n.ciudad = c.ciudad.slice(0, 120); } // cada widget del Tiempo recuerda su ciudad
  if (tipo === 'alarmas') n.n = require('./vistas_agenda').numEventos(c.n), n.solo = c.solo === 'atencion' ? 'atencion' : ''; // cuántos eventos se enseñan (los valores viejos crear/externas se ignoran)
  if (tipo === 'agenda') { n.modo = MODOS_AG.includes(c.modo) ? c.modo : 'eventos'; n.n = [3, 5].includes(c.n) ? c.n : 5; n.ndias = require('./vistas_agenda').nDias(c.ndias); n.horiz = c.horiz === true; }
  { const d0 = tipo === 'agenda' ? 8 : 0, d1 = tipo === 'agenda' ? 20 : 24; if (tipo === 'tiempo' || tipo === 'agenda') { n.h0 = Number.isInteger(c.h0) ? Math.max(0, Math.min(22, c.h0)) : d0; n.h1 = Math.max(n.h0 + 2, Math.min(24, Number.isInteger(c.h1) ? c.h1 : d1)); } } // rango de horas editable: eje del gráfico del Tiempo / línea de tiempo de la Agenda
  Object.assign(n, require('./ajustes_widget').limpiaVisual(c)); // letra (null = automática), opac, acento (null = el general)
  return n;
}
// Tamaño a mano (arrastrando bordes o esquinas): ancho/alto guardados en ajustes.widgets[id]; sin ellos, el ancho sale del tamaño p/m/g y el alto del contenido
const anchoWidget = id => { const g = gw(id); return Number.isFinite(g.ancho) ? Math.round(Math.max(WMIN.ancho, Math.min(WMAX, g.ancho))) : WIDGETS[tipoDe(id)].ancho[cfgWidget(id).tam] * (tipoDe(id) === 'mini' && cfgWidget(id).que === 'siguiente2' ? 2 : 1) - (tipoDe(id) === 'mini' && cfgWidget(id).que === 'siguiente2' ? 32 : 0); }; // el mini «siguiente» es 2×1: el doble menos los márgenes
const altoFijo = id => { const g = gw(id); return Number.isFinite(g.alto) ? Math.round(Math.max(WMIN.alto, Math.min(WMAX, g.alto))) : 0; };
const sinTamanoManual = id => { const { ancho, alto, ...resto } = gw(id); ajustes.widgets = { ...ajustes.widgets, [id]: resto }; };
const pintarWidgets = () => { const ids = [...widgets.keys()]; enviar('widgets', ids.map(tipoDe)); enviar('widgetsCfg', ids.map(id => ({ tipo: tipoDe(id), cfg: cfgWidget(id), tema: efectivoDe(id) }))); tray && tray.setContextMenu(menu()); };
const areasPantallas = () => screen.getAllDisplays().map(d => d.workArea);
function posicionWidget(id) { // la guardada si sigue dentro de alguna pantalla; si no, arriba a la izquierda del monitor principal (en cascada si ya hay otros del mismo tipo)
  const g = gw(id), a = area(), tipo = tipoDe(id), w = anchoWidget(id), cascada = abiertosDe(tipo).filter(x => x !== id).length * 30;
  if (PosW.posicionValida(g, areasPantallas())) return { x: Math.round(g.x), y: Math.round(g.y) };
  return { x: a.x + 40 + Object.keys(WIDGETS).indexOf(tipo) * (w + 20) + cascada, y: a.y + 60 + cascada };
}
// Lo guardado manda: la posición solo se guarda cuando el usuario suelta el widget (widget:mover / widget:tam con fin) o al duplicar; abrir y cerrar solo tocan «abierto».
function guardarPosWidget(id) { const w = widgets.get(id); if (!w || w.isDestroyed()) return; const b = w.getBounds(); ponGw(id, { x: b.x, y: b.y }); guardarAjustes(); }
// Devuelve cada widget vivo a su posición y tamaño guardados (Windows los mueve/reescala al cambiar pantallas, resolución o al despertar). No toca ajustes.
// ---- Ctrl+Alt+J: esconde o devuelve los widgets del escritorio a la vez que los de Consumo y Bancos (lo que se comparte es el estado, en un fichero)
function aplicarOcultos(v) { // poner (no alternar): idempotente
  widgetsOcultos = !!v;
  widgets.forEach(w => !w.isDestroyed() && (widgetsOcultos ? w.hide() : mostrarW.has(w.webContents.id) || w.showInactive())); // los que aún esperan su primer pintado los muestra `mostrar`
  if (!widgetsOcultos && !completa) medirTodos();
  tray && tray.setContextMenu(menu());
}
function ponerOcultos(v) { Ocultos.escribir(v, 'gestoralarma'); aplicarOcultos(v); } // escribe el estado compartido y lo aplica
function iniciarOcultos() {
  if (HUMO) Ocultos.fijarRuta(path.join(app.getPath('userData'), 'widgets-ocultos.json')); // la prueba no toca el fichero real
  Ocultos.vigilar(v => { if (v !== widgetsOcultos) aplicarOcultos(v); }, 300);
  if (HUMO) return;
  let avisado = false;
  const registrar = () => {
    if (globalShortcut.register('CommandOrControl+Alt+J', () => ponerOcultos(!Ocultos.leer()))) return;
    if (!avisado) { avisado = true; log('Ctrl+Alt+J lo tiene otra app: se reintenta cada 5 s (el estado se sigue compartiendo por fichero)'); }
    setTimeout(registrar, 5000);
  };
  registrar();
}
function recolocarWidgets(forzar) {
  if (HUMO && !forzar) return;
  const areas = areasPantallas();
  widgets.forEach((w, id) => {
    if (w.isDestroyed() || origenMov.has(id) || anclas.has(id)) return; // no mientras el usuario lo arrastra o redimensiona
    const g = gw(id), d = PosW.destinoWidget({ x: g.x, y: g.y, ancho: anchoWidget(id), alto: altoFijo(id) || undefined }, w.getBounds(), areas, anchoWidget(id));
    if (d) { log('widget «' + id + '» recolocado: ' + JSON.stringify(w.getBounds()) + ' -> ' + JSON.stringify(d)); w.setBounds(d); medirLuego(id); }
  });
}
let recolocarT1 = null, recolocarT2 = null;
function programarRecolocar() { // tras un cambio de pantallas o de sesión: Windows tarda en asentarse, así que a los ~1,5 s y otra vez a los ~5 s
  clearTimeout(recolocarT1); clearTimeout(recolocarT2);
  recolocarT1 = setTimeout(recolocarWidgets, 1500); recolocarT2 = setTimeout(recolocarWidgets, 5000);
}
// Una línea en panel.log con lo que tardan en verse los widgets al arrancar (desde que nace el proceso): sirve para notar si algo vuelve a frenar el inicio.
let arranqueMedido = HUMO, widgetsVistos = null;
function medirArranque() {
  if (arranqueMedido || mostrarW.size) return; arranqueMedido = true; if (widgetsVistos) widgetsVistos();
  log('arranque: ' + widgets.size + ' widgets a la vista en ' + Math.round(Date.now() - process.getCreationTime()) + ' ms');
}
const cargarWidget = (w, id) => w.loadFile('widget.html', { query: { tipo: tipoDe(id), cfg: JSON.stringify(cfgWidget(id)), estilo: gw(id).estilo || 'nothing', tema: temaDe(id), ef: efectivoDe(id), fijo: altoFijo(id) ? '1' : '' } });
function ponerWidget(id, v, c) { // abre (v) o quita el widget `id`; `c` (opcional): configuración que se aplica al abrirlo; si ya está abierto se recarga con ella
  if (!tipoDe(id)) return;
  const w0 = widgets.get(id);
  if (v && c && typeof c === 'object') {
    ponGw(id, { cfg: cfgWidget(id, { ...require('./ajustes_widget').limpiaVisual(gw(id).cfg), ...c }) }); guardarAjustes(); // una variante de la galería solo cambia el contenido: letra, opacidad y acento se conservan
    if (pide45(id) && !HUMO) leerCorreo(); // desde la galería: estos modos necesitan 45 días ya
    if (w0 && !w0.isDestroyed()) { const b = w0.getBounds(); w0.setBounds({ x: b.x, y: b.y, width: anchoWidget(id), height: b.height }); cargarWidget(w0, id); pintarWidgets(); return; }
  }
  if (!v) {
    if (!w0) return; ponGw(id, { abierto: false }); guardarAjustes(); widgets.delete(id); if (!w0.isDestroyed()) w0.destroy();
    if (id !== tipoDe(id)) { const { [id]: _, ...resto } = ajustes.widgets; ajustes.widgets = resto; guardarAjustes(); } // las copias no dejan rastro; el primero de cada tipo recuerda posición y ajustes
    clearTimeout(medirT.get(id)); medirT.delete(id); temaEf.delete(id); medido.delete(id);
    pintarWidgets(); vigilarSistema(); return;
  }
  if (w0 && !w0.isDestroyed()) return;
  const p = HUMO ? { x: -30000, y: -30000 } : posicionWidget(id); // en la prueba de humo los widgets nacen fuera de pantalla: no se ven ni mueven los de verdad
  const w = new BrowserWindow({ ...p, width: anchoWidget(id), height: altoFijo(id) || 200, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, show: false, icon: ICONO,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  widgets.set(id, w);
  cargarWidget(w, id);
  if (!HUMO && temaDe(id) === 'auto' && (temaComun || TEMAS.includes(gw(id).temaMedido))) temaEf.set(id, temaComun || gw(id).temaMedido); // abrir ya con el último tema medido
  w.webContents.on('did-finish-load', () => { ['juego', 'lectura', 'plan', 'tema', 'meteo', 'sistema', 'correo', 'notas', 'tareas', 'habitos'].forEach(c => cache[c] !== undefined && w.webContents.send(c, cache[c])); enviarTemaW(id); });
  // La ventana se muestra cuando el widget avisa (widget:listo) de que ya pintó datos reales; si no llega en 1,5 s, se muestra igual.
  const wcId = w.webContents.id; let tSeg = null;
  const mostrar = () => { if (!mostrarW.delete(wcId)) return; clearTimeout(tSeg); medirArranque(); if (!w.isDestroyed() && !widgetsOcultos) { w.showInactive(); medirLuego(id, 300); } };
  tSeg = setTimeout(mostrar, 1500); mostrarW.set(wcId, mostrar);
  w.once('closed', () => { clearTimeout(tSeg); mostrarW.delete(wcId); });
  w.on('moved', () => { if (widgets.get(id) === w) medirLuego(id); }); // no se guarda: puede haberla movido Windows; el arrastre del usuario se guarda en widget:mover
  w.on('resized', () => { if (widgets.get(id) === w) medirLuego(id); });
  w.on('closed', () => { if (widgets.get(id) === w) { widgets.delete(id); pintarWidgets(); } });
  const g = gw(id); // al abrir solo se marca «abierto»; la posición solo si no había ninguna guardada (una guardada no válida no se pisa: recolocar la llevará a su sitio)
  ponGw(id, Number.isFinite(g.x) && Number.isFinite(g.y) || HUMO ? { abierto: true } : { abierto: true, x: p.x, y: p.y }); guardarAjustes();
  pintarWidgets(); vigilarSistema();
}
// Ctrl+Alt+N: los widgets de Notas suben al frente y toman el foco para escribir; al perderlo vuelven al fondo.
// widgets_fondo.ps1 solo manda al fondo las ventanas cuyo título empieza por «Widget ·»: mientras escriben llevan otro título.
const TITULO_W = 'Widget · Gestor-Alarma';
function notasAlFrente() {
  const ws = [...widgets].filter(([id, w]) => tipoDe(id) === 'notas' && !w.isDestroyed());
  if (!ws.length) return;
  ws.forEach(([, w], i) => {
    w.setTitle('Escribiendo · Notas'); if (!w.isVisible()) w.showInactive(); w.setAlwaysOnTop(true, 'floating'); w.moveTop();
    if (i === 0) { w.focus(); w.webContents.executeJavaScript("(document.getElementById('wn-texto')||{focus(){}}).focus()").catch(() => {}); }
    const volver = () => setTimeout(() => { // el foco pasó a otra ventana que no es un widget de Notas
      if (w.isDestroyed() || [...widgets].some(([id, x]) => tipoDe(id) === 'notas' && !x.isDestroyed() && x.isFocused())) return;
      ws.forEach(([, x]) => { if (!x.isDestroyed()) { x.setAlwaysOnTop(false); x.setTitle(TITULO_W); } });
    }, 150);
    w.once('blur', volver);
  });
}
// Un widget recién sacado (galería o bandeja) sale en el centro del monitor principal y por delante de todo, para encontrarlo. Esa posición se guarda (la pidió el usuario al sacarlo).
// Se queda delante mientras el foco siga en esta app (así se puede arrastrar a su sitio, o sacar varios); al pasar a otra ventana vuelve al fondo como los demás.
// Tope de 60 s: si Windows no llegó a darle el foco, Electron no avisa de que se pierde.
const delante = new Set(); let tDelante = null;
function alFondo() { clearTimeout(tDelante); delante.forEach(w => { if (!w.isDestroyed()) { w.setAlwaysOnTop(false); w.setTitle(TITULO_W); } }); delante.clear(); }
function alCentro(id) {
  const w = widgets.get(id); if (HUMO || !w || w.isDestroyed()) return;
  w.once('show', () => { // ya con su alto real y con el <title> de widget.html cargado
    const b = w.getBounds(), p = PosW.centrado(area(), b.width, b.height, delante.size); delante.add(w);
    w.setBounds({ ...b, ...p }); ponGw(id, p); guardarAjustes();
    w.setTitle('Nuevo · Gestor-Alarma'); w.setAlwaysOnTop(true, 'floating'); w.moveTop(); w.focus(); // otro título: widgets_fondo.ps1 no lo hunde
    clearTimeout(tDelante); tDelante = setTimeout(alFondo, 6e4);
  });
  w.once('closed', () => delante.delete(w));
}
app.on('browser-window-blur', () => setTimeout(() => { if (!BrowserWindow.getFocusedWindow()) alFondo(); }, 150));
function nuevoWidget(tipo, c, desde) { // añade otro widget de `tipo`; `desde`: id del que se duplica (copia ajustes, estilo y tamaño, y sale desplazado)
  if (!WIDGETS[tipo]) return;
  if (widgetsOcultos) ponerOcultos(false); // sacar uno a mano con los widgets escondidos: vuelven todos (aquí y en las otras apps)
  const id = !widgets.has(tipo) ? tipo : tipo + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  if (id !== tipo) ajustes.widgets = { ...ajustes.widgets, [id]: { tipo } };
  if (desde && widgets.has(desde)) { const o = gw(desde), b = widgets.get(desde).getBounds(); ponGw(id, { cfg: o.cfg, estilo: o.estilo, tema: o.tema, ancho: o.ancho, alto: o.alto, x: b.x + 28, y: b.y + 28 }); }
  ponerWidget(id, true, c);
  if (!desde) alCentro(id); // la copia sale junto al original
  return id;
}
const idWidget = wc => [...widgets].find(([, w]) => !w.isDestroyed() && w.webContents === wc)?.[0];
ipcMain.on('widget:poner', (_, tipo, v, c) => v === true ? nuevoWidget(tipo, c) : abiertosDe(tipo).forEach(id => ponerWidget(id, false))); // desde el panel: añadir otro / quitar los de ese tipo
ipcMain.on('widget:duplicar', e => { const id = idWidget(e.sender); if (id) nuevoWidget(tipoDe(id), undefined, id); });
ipcMain.on('widget:estilo', (e, est) => { const id = idWidget(e.sender); if (!id || !['nothing', 'consumo', 'cristal', 'fino', 'flotante', 'liquido', 'solido'].includes(est)) return; ponGw(id, { estilo: est }); guardarAjustes(); });
ipcMain.on('widget:tema', (e, t) => {
  const id = idWidget(e.sender); if (!id || !TEMAS.includes(t)) return;
  ponGw(id, { tema: t }); guardarAjustes(); enviarTemaW(id); pintarWidgets();
  if (t === 'auto') medirLuego(id, 150, true); // al volver a automático, se mide ya
});
ipcMain.on('widget:cfg', (e, c) => {
  const id = idWidget(e.sender); if (!id || !c || typeof c !== 'object') return;
  const tamAntes = cfgWidget(id).tam;
  ponGw(id, { cfg: cfgWidget(id, c) });
  if (cfgWidget(id).tam !== tamAntes) sinTamanoManual(id); // elegir Pequeño/Mediano/Grande vuelve al tamaño automático
  guardarAjustes();
  const w = widgets.get(id), b = w.getBounds(); w.setBounds({ x: b.x, y: b.y, width: anchoWidget(id), height: b.height }); pintarWidgets();
  if (pide45(id)) leerCorreo();
});
// Tamaño a mano. Con `ancla` (arrastre de un borde o esquina: 'n','s','e','w' y combinaciones) llegan dx/dy en px desde que se pulsó, y se aplican a los límites
// que tenía la ventana entonces: con 'w'/'n' el borde contrario se queda quieto (con el escalado de pantalla, innerWidth no coincide con getBounds: no se usa).
// Sin `ancla`: ancho y alto directos. ancho null = doble clic: vuelve al tamaño automático. fin = soltó: se guarda.
const anclas = new Map(); // id -> límites de la ventana al empezar a arrastrar
ipcMain.on('widget:tam', (e, ancho, alto, fin, ancla) => {
  const id = idWidget(e.sender); if (!id) return;
  const w = widgets.get(id), b = w.getBounds();
  if (ancho === null) { sinTamanoManual(id); guardarAjustes(); w.setBounds({ x: b.x, y: b.y, width: anchoWidget(id), height: b.height }); return; }
  if (!Number.isFinite(ancho) || !Number.isFinite(alto)) return;
  const an = typeof ancla === 'string' ? ancla : '', o = an ? anclas.get(id) || anclas.set(id, b).get(id) : b;
  if (an) { ancho = o.width + (an.includes('e') ? ancho : an.includes('w') ? -ancho : 0); alto = o.height + (an.includes('s') ? alto : an.includes('n') ? -alto : 0); }
  const a = screen.getDisplayMatching(b).workArea, W = Math.round(Math.max(WMIN.ancho, Math.min(WMAX, a.width, ancho))), H = Math.round(Math.max(WMIN.alto, Math.min(WMAX, a.height, alto)));
  const x = an.includes('w') ? o.x + o.width - W : o.x, y = an.includes('n') ? o.y + o.height - H : o.y;
  w.setBounds({ x, y, width: W, height: H });
  if (fin === true) { anclas.delete(id); ponGw(id, { ancho: W, alto: H, x, y }); guardarAjustes(); medirLuego(id); }
});
const origenMov = new Map(); // id -> posición al empezar a mover (dx/dy llegan desde ahí)
ipcMain.on('widget:mover', (e, dx, dy, fin) => {
  const id = idWidget(e.sender); if (!id || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const w = widgets.get(id); if (!origenMov.has(id)) origenMov.set(id, w.getBounds());
  const o = origenMov.get(id); w.setBounds({ ...o, x: Math.round(o.x + dx), y: Math.round(o.y + dy) }); // setPosition agranda la ventana con el escalado de pantalla
  if (fin === true) { origenMov.delete(id); guardarPosWidget(id); medirLuego(id); }
});
ipcMain.on('widget:listo', e => { const f = mostrarW.get(e.sender.id); if (f) f(); });
ipcMain.on('widget:cerrar', e => { const id = idWidget(e.sender); if (id) ponerWidget(id, false); });
ipcMain.on('widget:alto', (e, h) => { // el widget mide su contenido; la ventana se ajusta (80–900 px)
  const id = idWidget(e.sender); if (!id || !Number.isFinite(h) || altoFijo(id)) return; // con alto a mano, no se ajusta al contenido
  const w = widgets.get(id), b = w.getBounds(); w.setBounds({ x: b.x, y: b.y, width: anchoWidget(id), height: Math.round(Math.min(900, Math.max(80, h))) });
});

// ---- tema automático: mide el escritorio detrás del widget. Durante la captura la ventana del widget se excluye con setContentProtection (si no, se vería a sí mismo) sin apagarla,
// se captura la pantalla donde está, se recorta el rectángulo del cuadro y TemaFondo.decidirTema elige el tema (con histéresis respecto al anterior). Cuándo: al abrirse, al terminar
// de moverlo o cambiarle el tamaño (600 ms de calma), cada 30 min (escalonados) y al cambiar el fondo de pantalla. El tema medido se guarda (temaMedido) para abrir con el bueno.
// No en pantalla completa ni en la prueba de humo. Si la captura falla: se conserva el tema anterior (o claroscuro, que se lee sobre cualquier fondo) y no se guarda nada.
let temaComun = null; // tema efectivo compartido por todos los widgets en automático
let midiendo = Promise.resolve(); // las mediciones van de una en una (comparten la captura de pantalla y la protección de contenido de las ventanas)
const cercano = (a, b) => ['x', 'y', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) <= 8);
function medirLuego(id, ms = 600, forzar = false) { // debounce por widget; solo los que están en automático. si no se movió respecto a la última medida, se salta (salvo `forzar`)
  clearTimeout(medirT.get(id));
  if (HUMO || widgetsOcultos || temaDe(id) !== 'auto') { medirT.delete(id); return; } // escondidos no se miden (medir los enseñaría un instante)
  medirT.set(id, setTimeout(() => { medirT.delete(id); const w = widgets.get(id), m = medido.get(id); if (!forzar && m && w && !w.isDestroyed() && cercano(m, w.getBounds())) return; midiendo = midiendo.then(() => medirFondo(id)).catch(e => log('tema: ' + (e && e.message || e))); }, ms));
}
async function medirFondo(id) {
  const w = widgets.get(id);
  if (HUMO || completa || widgetsOcultos || !w || w.isDestroyed() || temaDe(id) !== 'auto' || !w.isVisible()) return;
  let tema = null;
  try {
    // los widgets SÍ salen en los recortes de pantalla; solo durante la captura se activa la protección de contenido (la ventana queda fuera de la captura, sin parpadear) y se quita en el finally
    const b = w.getBounds(); medido.set(id, b); const d = screen.getDisplayMatching(b), pantallas = screen.getAllDisplays();
    const todos = [...widgets.values()].filter(x => !x.isDestroyed()); todos.forEach(x => x.setContentProtection(true)); // todos fuera de la captura: el tema es común y mide solo el escritorio
    await new Promise(res => setTimeout(res, 80)); // DWM aplica la exclusión en la siguiente composición
    const fuentes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
    const f = fuentes.find(s => s.display_id === String(d.id)) || (fuentes.length === pantallas.length ? fuentes[pantallas.findIndex(x => x.id === d.id)] : null) || (fuentes.length === 1 ? fuentes[0] : null);
    if (!f || f.thumbnail.isEmpty()) throw new Error('sin captura de la pantalla ' + d.id);
    const m = 10; // m: margen transparente de la ventana (10 px) alrededor del cuadro
    if (b.x + b.width - m <= d.bounds.x || b.y + b.height - m <= d.bounds.y || b.x + m >= d.bounds.x + d.bounds.width || b.y + m >= d.bounds.y + d.bounds.height) throw new Error('widget fuera de la pantalla');
    const { width, height } = f.thumbnail.getSize(); // tema común: se mide el escritorio entero de la pantalla del widget, no su trozo
    tema = TemaFondo.decidirTema(f.thumbnail.toBitmap(), width, height, temaComun).tema;
  } catch (e) { log('tema: no se pudo medir el fondo de «' + id + '» (' + (e && e.message || e) + '); se conserva el tema anterior'); }
  finally { [...widgets.values()].forEach(x => !x.isDestroyed() && x.setContentProtection(false)); }
  if (!widgets.has(id) || temaDe(id) !== 'auto') return; // lo quitaron o cambió a mano mientras se medía
  const antes = temaComun, ok = tema !== null;
  if (!ok) tema = antes || gw(id).temaMedido || 'claroscuro';
  temaComun = tema; // un solo tema para todos los widgets en automático
  let guardar = false;
  for (const x of [...widgets.keys()].filter(k => temaDe(k) === 'auto')) { if (ok && gw(x).temaMedido !== tema) { ponGw(x, { temaMedido: tema }); guardar = true; } temaEf.set(x, tema); enviarTemaW(x); }
  if (guardar) guardarAjustes();
  if (antes !== tema) { log('tema común de los widgets: ' + (antes || '—') + ' -> ' + tema); pintarWidgets(); }
}
function medirTodos() { [...widgets.keys()].filter(id => temaDe(id) === 'auto').forEach((id, i) => medirLuego(id, 1000 + i * 8000, true)); } // cada 30 min (por si cambia el fondo de pantalla), uno cada 8 s
setInterval(medirTodos, 18e5);
if (!HUMO && process.env.APPDATA) { // cambio de fondo de pantalla: Windows reescribe este fichero; si no existe, watchFile no da error
  fs.watchFile(path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper'), { interval: 30000, persistent: false }, (a, b) => { if (b.mtimeMs && a.mtimeMs !== b.mtimeMs) medirTodos(); });
}

// ---- actualización: pastilla en el panel y entradas en la bandeja; en pantalla completa no se enseña nada nuevo
let nueva = null, estAct = 'disponible', msgAct = '', ocupado = false;
const aviso = body => new Notification({ title: 'Gestor-Alarma', body, silent: true }).show();
function pintarAct() {
  enviar('actualizacion', nueva && !completa && ajustes.masTarde !== nueva.version ? { version: nueva.version, estado: estAct, mensaje: msgAct } : null);
  tray && tray.setContextMenu(menu());
}
const estadoAct = (e, m = '') => { estAct = e; msgAct = m; pintarAct(); };
async function buscar(aMano) {
  if (ocupado) return;
  const r = await Act.comprobar();
  if (r.error) { log('actualización: ' + r.error); if (aMano) aviso('No se pudo comprobar las actualizaciones.'); return; }
  if (ocupado) return;
  nueva = r.nueva ? r : null; estAct = 'disponible'; msgAct = '';
  if (nueva && aMano && ajustes.masTarde) { delete ajustes.masTarde; guardarAjustes(); }
  pintarAct();
  if (aMano && !nueva) aviso(`Tienes la última versión (${Act.VERSION}).`);
}
async function instalarAct() {
  if (!nueva || ocupado) return;
  if (!LANZADOR) { aviso('Versión de desarrollo: actualiza con git pull'); return; }
  ocupado = true; estadoAct('descargando');
  try { const f = await Act.descargar(nueva); estadoAct('instalando'); Act.instalar(f); setTimeout(() => app.quit(), 500); } // el instalador cierra y reabre la app
  catch (e) { log('actualizar ' + e.message); ocupado = false; estadoAct('error', 'No se pudo actualizar'); aviso('No se pudo actualizar: ' + e.message); }
}

// ---- inicio con Windows y bandeja
// Copia instalada = la del instalador de herramientas-apps (<carpeta>\GestorAlarma.exe + <carpeta>\app\). Corre con un electron.exe normal,
// así que app.isPackaged es siempre false: no sirve para distinguirla de la copia de desarrollo.
const LANZADOR = (f => fs.existsSync(f) ? f : null)(path.join(__dirname, '..', 'GestorAlarma.exe'));
const LNK = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Gestor-Alarma.lnk');
async function aplicarInicio() { // tarea «al iniciar sesión» (inicio_windows.js); si no se puede registrar, acceso directo en la carpeta Inicio, que Windows atiende minutos después
  if (HUMO || process.env.PANEL_SIN_INICIO === '1') return;
  try {
    app.setLoginItemSettings({ openAtLogin: false, name: 'Panel', path: process.execPath, args: [__dirname] }); // borra la entrada antigua de Run
    fs.rmSync(path.join(path.dirname(LNK()), 'Panel.lnk'), { force: true }); // acceso directo del nombre anterior
    const exe = LANZADOR || process.execPath, args = LANZADOR ? '' : `"${__dirname}"`;
    const r = await InicioWin.aplicar({ activo: !!ajustes.iniciarConWindows, exe, args, cwd: __dirname, usuario: process.env.USERDOMAIN + '\\' + process.env.USERNAME, tmp: require('os').tmpdir() });
    if (r.cambio || !r.ok) log('inicio con Windows: tarea ' + (r.ok ? (ajustes.iniciarConWindows ? 'registrada' : 'quitada') : 'no aplicada (' + r.error + ')'));
    if (r.ok || !ajustes.iniciarConWindows) fs.rmSync(LNK(), { force: true }); // con los dos se abriría dos veces
    else shell.writeShortcutLink(LNK(), 'create', { target: exe, args, cwd: __dirname, icon: path.join(__dirname, 'assets', 'icon.ico') });
  } catch (e) { log('inicio ' + e.message); }
}
const menu = () => Menu.buildFromTemplate([
  { label: 'Abrir panel', click: abrir },
  { label: 'Fijar abierto', type: 'checkbox', checked: !!ajustes.fijado, click: i => fijar(i.checked) },
  { label: 'Actualizar ahora', click: actualizar },
  ...(nueva ? [{ label: `Actualizar a la ${nueva.version}…`, click: instalarAct }] : []),
  { label: 'Buscar actualizaciones…', click: () => buscar(true) },
  { label: 'Abrir Outlook al iniciar', type: 'checkbox', checked: ajustes.abrirOutlook !== false, click: i => { ajustes.abrirOutlook = i.checked; guardarAjustes(); } },
  { type: 'separator' },
  ...Alarmas.menuItems(),
  { label: 'Tareas y notas con el móvil', submenu: [
    { label: smCarpeta() ? 'Carpeta: ' + smCarpeta() : 'Sin carpeta (OneDrive no encontrado)', enabled: false },
    { label: 'Estado: ' + smEstadoTxt + (smUlt ? ' · ' + new Date(smUlt).toLocaleTimeString() : ''), enabled: false },
    { label: 'Sincronizar ahora', enabled: !!smCarpeta(), click: sincronizarMovil },
    { label: 'Elegir carpeta…', click: elegirCarpetaSync },
    { label: 'Sincronización activa', type: 'checkbox', checked: ajustes.sincMovil !== false, click: i => { ajustes.sincMovil = i.checked ? undefined : false; guardarAjustes(); tray && tray.setContextMenu(menu()); if (i.checked) sincronizarMovil(); } },
  ] },
  { label: 'Esconder widgets (Ctrl+Alt+J)', type: 'checkbox', checked: widgetsOcultos, click: i => ponerOcultos(i.checked) },
  { type: 'separator' },
  { label: uso && uso.pausado() ? 'Seguimiento de uso · en pausa' : 'Seguimiento de uso', submenu: [
    { label: 'Pausar 1 hora', click: () => pausarUso(Date.now() + 36e5) },
    { label: 'Pausar hasta reanudar', click: () => pausarUso(Infinity) },
    ...(uso && uso.pausado() ? [{ type: 'separator' }, { label: 'Reanudar', click: () => pausarUso(0) }] : []),
  ] },
  { label: 'Modo lectura (solo WhatsApp, ZapFast y YouTube Music)', type: 'checkbox', checked: !!(cache.lectura && cache.lectura.desde), click: i => ponerLectura(i.checked) },
  { label: 'Horas de juego por día…', click: () => avisoJuego('limite') },
  { label: 'Widgets en el escritorio', submenu: [...Object.entries(WIDGETS).map(([t, w]) => { const n = abiertosDe(t).length; return { label: 'Añadir ' + w.nombre + (n ? ` (${n} en el escritorio)` : ''), click: () => nuevoWidget(t) }; }),
    { type: 'separator' }, { label: 'Quitar todos', enabled: widgets.size > 0, click: () => [...widgets.keys()].forEach(id => ponerWidget(id, false)) }] },
  { label: 'Iniciar con Windows', type: 'checkbox', checked: !!ajustes.iniciarConWindows, click: i => { ajustes.iniciarConWindows = i.checked; guardarAjustes(); aplicarInicio(); } },
  { label: 'Salir', click: () => app.quit() },
]);
function crearBandeja() {
  tray = new Tray(nativeImage.createFromPath(ICONO).resize({ width: 16, height: 16 }));
  tray.setToolTip('Gestor-Alarma · Ctrl+Alt+P abrir/cerrar · Ctrl+Alt+A nueva alarma · Ctrl+Alt+D descartar · Ctrl+Alt+H ocultar alarmas · Ctrl+Alt+J esconder widgets');
  tray.setContextMenu(menu());
  tray.on('click', () => abierto ? cerrar() : abrir());
}

// ---- IPC
ipcMain.on('abrir-correo', (_, id) => { if (Correo && typeof id === 'string') Promise.resolve(Correo.abrir(id)).catch(e => log('abrir correo ' + e.message)); });
ipcMain.on('agenda-mas', () => { // +2 semanas de agenda (tope 364 días)
  if (diasAgenda >= 364) return;
  diasAgenda = Math.min(364, diasAgenda + 14);
  if (HUMO) { const c = cache.correo; if (c && c.agenda) { c.dias = diasAgenda; c.agenda.push(...extraHumo.filter(x => x[0] < diasAgenda).map(x => x[1])); extraHumo = extraHumo.filter(x => x[0] >= diasAgenda); enviar('correo', c); } return; }
  leerCorreo();
});
ipcMain.on('marcar-leidos', (_, ids) => {
  if (!Array.isArray(ids) || !ids.every(i => typeof i === 'string' && i)) return;
  if (HUMO) { const c = cache.correo; if (c && c.correos) { c.correos.forEach(x => { if (ids.includes(x.id)) x.leido = true; }); c.noLeidos = c.correos.filter(x => !x.leido).length; enviar('correo', c); } return; }
  if (Correo) Correo.marcarLeidos(ids).then(r => { if (!r.ok) log('marcar leídos falló'); leerCorreo(); }).catch(e => log('marcar leídos ' + e.message));
});
ipcMain.handle('crear-evento', async (_, ev) => {
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
  if (HUMO) { // sin Outlook: el evento se añade a los datos inventados
    const c = cache.correo;
    if (!ev || typeof ev.titulo !== 'string' || !iso.test(ev.inicio) || !iso.test(ev.fin) || !c || !c.agenda) return { ok: false, motivo: 'evento no válido' };
    const k = (c.categorias || []).find(x => x.nombre === ev.categoria);
    c.agenda.push({ titulo: ev.titulo, inicio: ev.inicio, fin: ev.fin, todoDia: !!ev.todoDia, lugar: ev.lugar || '', categoria: k ? k.nombre : '', color: k ? k.color : null });
    enviar('correo', c); return { ok: true, id: 'humo' };
  }
  if (!Correo) return { ok: false, motivo: 'Outlook no disponible' };
  try { const r = await Correo.crearEvento(ev); if (r.ok) leerCorreo(); return r; } catch (e) { log('crear evento ' + e.message); return { ok: false, motivo: 'No se pudo crear el evento' }; }
});
ipcMain.handle('buzon:contar', async () => {
  if (HUMO) return { ok: true, total: (cache.correo && cache.correo.noLeidos) || 0 };
  return Correo ? Correo.contarBuzon() : { ok: false, motivo: 'error' };
});
// ---- etiquetado de correos para el clasificador: tus etiquetas (importante / no) en etiquetas-correo.json, fuera del repo
const Etiq = require('./etiquetas_correo.js');
const ETIQ = () => path.join(app.getPath('userData'), 'etiquetas-correo.json');
let todosCorreo = []; // última lectura de toda la bandeja (solo en memoria)
const leerEtiq = () => { try { return Etiq.limpiar(JSON.parse(fs.readFileSync(ETIQ(), 'utf8'))); } catch { return {}; } };
const vistaEtiq = () => {
  const e = leerEtiq();
  return { ok: true, total: todosCorreo.length, progreso: Etiq.progreso(e), pendientes: Etiq.pendientes(todosCorreo, e).map(({ id, de, email, asunto, fecha }) => ({ id, de, email, asunto, fecha })) };
};
const CORREOS_HUMO = [['Ana Pérez', 'ana@ejemplo.es', 'Reunión mañana: confirmar hora'], ['Tienda Ejemplo', 'no-reply@tienda.ejemplo', 'Oferta de verano -30%'], ['Luis Gómez', 'luis@ejemplo.es', 'RE: Factura de marzo']]
  .map(([de, email, asunto], i) => ({ id: 'h' + i, de, email, asunto, fecha: `2026-03-0${i + 1}T09:00:00`, leido: false, importancia: 1, bandera: false, paraMi: true, adjuntos: 0 }));
ipcMain.handle('etiquetas:leer', async () => {
  if (HUMO) todosCorreo = CORREOS_HUMO;
  else {
    if (!Correo) return { ok: false, motivo: 'error' };
    const r = await Correo.leerTodos(); if (!r.ok) return { ok: false, motivo: r.motivo };
    todosCorreo = r.correos;
  }
  return vistaEtiq();
});
ipcMain.handle('etiquetas:poner', (_, id, valor) => { // valor: true / false / null (quitar la etiqueta)
  if (typeof id !== 'string' || !id || ![true, false, null].includes(valor)) return { ok: false };
  try { escribirJson(ETIQ(), Etiq.etiquetar(leerEtiq(), todosCorreo.find(c => c.id === id) || { id }, valor, Date.now())); return { ok: true, progreso: Etiq.progreso(leerEtiq()) }; }
  catch (e) { log('etiquetas ' + e.message); return { ok: false }; }
});
ipcMain.handle('etiquetas:evaluar', () => { // cómo de bien acierta el clasificador con tus etiquetas + remitentes que siempre etiquetaste igual
  const e = leerEtiq(), ev = Etiq.evaluar(e, ajustes.reglasCorreo);
  return { ok: true, ...ev, fallos: ev.fallos.slice(0, 30), sugerencias: Etiq.sugerirListas(e) };
});
ipcMain.handle('buzon:marcar', async () => {
  if (HUMO) { const c = cache.correo; if (c && c.correos) { c.correos.forEach(x => { x.leido = true; }); c.noLeidos = 0; enviar('correo', c); } return { ok: true, hechos: 0, fallos: 0 }; }
  if (!Correo) return { ok: false, hechos: 0, fallos: 0 };
  const r = await Correo.marcarBuzon(); if (!r.ok) log('marcar buzón falló'); leerCorreo(); return r;
});
ipcMain.handle('agenda:editar', async (_, ev) => {
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
  if (!ev || typeof ev.id !== 'string' || !ev.id || !iso.test(ev.inicioOriginal) || typeof ev.titulo !== 'string' || !iso.test(ev.inicio) || !iso.test(ev.fin)) return { ok: false, motivo: 'evento no válido' };
  if (HUMO) {
    const c = cache.correo, x = c && c.agenda && c.agenda.find(y => y.id === ev.id && y.inicio === ev.inicioOriginal); if (!x) return { ok: false, motivo: 'evento no válido' };
    Object.assign(x, { titulo: ev.titulo, inicio: ev.inicio, fin: ev.fin, todoDia: !!ev.todoDia, lugar: ev.lugar || '' });
    if (typeof ev.categoria === 'string') { const k = (c.categorias || []).find(z => z.nombre === ev.categoria); x.categoria = k ? k.nombre : ''; x.color = k ? k.color : null; }
    enviar('correo', c); return { ok: true };
  }
  if (!Correo) return { ok: false, motivo: 'Outlook no disponible' };
  const r = await Correo.editarEvento(ev); leerCorreo(); return r; // relee siempre: si falló, la agenda vuelve a lo que hay en Outlook
});
ipcMain.handle('agenda:borrar', async (_, ev) => {
  if (!ev || typeof ev.id !== 'string' || !ev.id) return { ok: false, motivo: 'evento no válido' };
  if (HUMO) { const c = cache.correo; if (c && c.agenda) { c.agenda = c.agenda.filter(x => !(x.id === ev.id && (ev.serie || x.inicio === ev.inicio))); enviar('correo', c); } return { ok: true }; }
  if (!Correo) return { ok: false, motivo: 'Outlook no disponible' };
  const r = await Correo.borrarEvento(ev); leerCorreo(); return r; // relee siempre: si falló, la agenda vuelve a lo que hay en Outlook
});

// ---- ciudades del tiempo (buscar, añadir, quitar)
ipcMain.handle('lugares:buscar', async (_, texto) => {
  if (typeof texto !== 'string') return { ok: false, motivo: 'texto no válido' };
  if (HUMO) return { ok: true, lugares: /alcal/i.test(texto) ? [{ nombre: 'Alcalá de Henares', detalle: 'Comunidad de Madrid, España', lat: 40.4821, lon: -3.3635 }, { nombre: 'Alcalá la Real', detalle: 'Andalucía, España', lat: 37.4608, lon: -3.9235 }] : [] };
  return Meteo ? Meteo.buscar(texto) : { ok: false, motivo: 'error' };
});
ipcMain.handle('lugares:anadir', (_, l) => {
  if (!lugarValido(l)) return { ok: false, motivo: 'ciudad no válida' };
  const nuevo = limpiarLugar(l), ls = lugares();
  if (ls.some(x => claveLugar(x) === claveLugar(nuevo))) return { ok: true };
  if (ls.length >= MAX_LUGARES) return { ok: false, motivo: 'máximo ' + MAX_LUGARES + ' ciudades' };
  ajustes.lugares = [...ls, nuevo]; delete ajustes.lugar; guardarAjustes();
  if (HUMO) { const c = cache.meteo, base = c && c.lista && c.lista[0]; if (base) { c.lista.push({ clave: claveLugar(nuevo), nombre: nuevo.nombre, r: { ...base.r, lugar: { ...nuevo } } }); enviar('meteo', c); } } else leerMeteo();
  return { ok: true };
});
ipcMain.handle('lugares:quitar', (_, clave) => {
  const ls = lugares();
  if (typeof clave !== 'string' || ls.length < 2 || !ls.some(x => claveLugar(x) === clave)) return { ok: false, motivo: 'no se puede quitar' };
  ajustes.lugares = ls.filter(x => claveLugar(x) !== clave); delete ajustes.lugar; guardarAjustes();
  if (HUMO) { const c = cache.meteo; if (c && c.lista) { c.lista = c.lista.filter(x => x.clave !== clave); enviar('meteo', c); } } else leerMeteo();
  return { ok: true };
});

// ---- notas rápidas: una lista en %APPDATA%\panel\notas.json; cada cambio manda la lista entera
const NOTAS = () => path.join(app.getPath('userData'), 'notas.json');
const escribirJson = (f, d) => { fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); };
// ---- sincronización con el móvil: ver sync_movil.js. Los borrados (con su hora) se guardan en sync_movil.json; cada cambio local pone `mod` a lo tocado
const SMF = () => path.join(app.getPath('userData'), 'sync_movil.json');
let smEstado = null, smTimer = null;
const smLeer = () => smEstado || (smEstado = (() => { try { const j = JSON.parse(fs.readFileSync(SMF(), 'utf8')); return { tareas: j.tareas || [], notas: j.notas || [], habitos: j.habitos || [], habitos_marcas: j.habitos_marcas || [], limites_movil: j.limites_movil || [] }; } catch { return { tareas: [], notas: [], habitos: [], habitos_marcas: [], limites_movil: [] }; } })());
const smCarpeta = () => ajustes.sincMovil === false ? null : ajustes.sincMovil || ((process.env.OneDriveConsumer || process.env.OneDrive) ? path.join(process.env.OneDriveConsumer || process.env.OneDrive, 'NothingSync') : null); // personal primero: OneDrive puede ser el de la universidad
function smRegistrar(tipo, antes, despues) { const r = SM.registrar(antes, despues, smLeer()[tipo]); smLeer()[tipo] = r.borrados; try { escribirJson(SMF(), smLeer()); } catch (e) { log('sync_movil ' + e.message); } return r.lista; }
const smPronto = () => { clearTimeout(smTimer); smTimer = setTimeout(sincronizarMovil, 2000); }; // tras un cambio local, sube enseguida
// Fusiona lo remoto con lo local (tareas y notas) y devuelve lo que debe subir este equipo.
function smFusionar(rem) {
  const e = smLeer(), mio = {}; let cambioHab = false, cambioLim = false;
  const tipos = { tareas: [TAREAS(), leerTareas, limpiaTarea], notas: [NOTAS(), leerNotas, n => limpiaNota(n)], habitos: [HABITOS(), leerHabitos, Hab.limpiaHabito], habitos_marcas: [MARCAS(), leerMarcas, Hab.limpiaMarca], limites_movil: [LIMITES_MOVIL(), leerLimitesMovil, UsoMovil.limpiaLimite] };
  for (const [k, [f, leer, limpia]] of Object.entries(tipos)) {
    const l0 = leer(), r = SM.fusionar(l0, e[k] || [], rem.map(x => ({ items: (x[k] || []).map(limpia).filter(Boolean), borrados: x[k + '_borradas'] || [] })), k === 'habitos_marcas' ? 20000 : k === 'habitos' ? 100 : k === 'limites_movil' ? MAX_LIMITES : undefined); // sin esto las marcas se recortarían a 500
    if (JSON.stringify(r.lista) !== JSON.stringify(l0)) {
      escribirJson(f, r.lista);
      if (k === 'habitos' || k === 'habitos_marcas') cambioHab = true; else if (k === 'limites_movil') cambioLim = true; else { cache[k] = r.lista; enviar(k, r.lista); }
    }
    e[k] = r.borrados; mio[k] = r.lista; mio[k + '_borradas'] = r.borrados;
  }
  { const vivos = new Set(mio.habitos.map(x => x.id)), ok = mio.habitos_marcas.filter(x => vivos.has(x.h)); // marcas de hábitos ya borrados (p. ej. en otro equipo): fuera
    if (ok.length !== mio.habitos_marcas.length) { mio.habitos_marcas = ok; escribirJson(MARCAS(), ok); cambioHab = true; } }
  if (cambioHab) { const d = { habitos: mio.habitos, marcas: mio.habitos_marcas }; cache.habitos_marcas = d.marcas; enviar('habitos', d); }
  if (cambioLim) enviar('juego', resumenJuego());
  { let mod = 0; try { mod = fs.statSync(CATS_USO()).mtimeMs; } catch { /* sin fichero: son las de serie */ } mio.uso_categorias = CatUso.paraMovil(leerCatsUso(), mod); } // el móvil las ofrece como etiquetas de sus apps
  escribirJson(SMF(), e); return mio;
}
// Uso de apps del móvil (uso_movil.js). `uso-movil.json` de la carpeta lo escribe solo el móvil; aquí se guarda la última lectura buena (uso_movil.json) por si falta o llega a medias.
const UsoMovil = require('./uso_movil'), USO_MOVIL = () => path.join(app.getPath('userData'), 'uso_movil.json'), LIMITES_MOVIL = () => path.join(app.getPath('userData'), 'limites_movil.json'), MAX_LIMITES = 50;
const leerLimitesMovil = () => leerLista(LIMITES_MOVIL(), UsoMovil.limpiaLimite, MAX_LIMITES);
let umDatos, umFirma = '';
const leerUsoMovil = () => umDatos !== undefined ? umDatos : (umDatos = (() => { try { return UsoMovil.sanear(JSON.parse(fs.readFileSync(USO_MOVIL(), 'utf8'))); } catch { return null; } })());
function cargarUsoMovil(dir) { // true si hay una medición nueva; solo relee si cambió la fecha o el tamaño
  try {
    const f = path.join(dir, 'uso-movil.json'), st = fs.statSync(f), firma = st.mtimeMs + ':' + st.size;
    if (firma === umFirma) return false;
    const txt = fs.readFileSync(f, 'utf8'); umFirma = firma;
    const d = UsoMovil.sanear(JSON.parse(txt)); if (!d) return false;
    umDatos = d; escribirJson(USO_MOVIL(), { v: 1, ...d }); return true;
  } catch (e) { if (e.code !== 'ENOENT') log('uso_movil ' + e.message); return false; }
}
// Estado para el menú de la bandeja. Lo que quede de la antigua sincronización por GitHub (1.29: userData\github.bin con el token cifrado) se borra al arrancar.
let smEstadoTxt = 'pendiente', smUlt = 0, smOcupado = false;
const smMenu = () => tray && tray.setContextMenu(menu());
const smPoner = t => { const ant = smEstadoTxt; smEstadoTxt = t; if (t === 'OK') smUlt = Date.now(); if (t !== ant || t === 'OK') smMenu(); };
async function sincronizarMovil() {
  if (HUMO || ajustes.sincMovil === false || smOcupado) return;
  smOcupado = true;
  try {
    const dir = smCarpeta(); if (!dir) return smPoner('sin carpeta');
    if (!fs.existsSync(dir) && fs.existsSync(path.dirname(dir))) fs.mkdirSync(dir); // la crea solo si existe la carpeta de arriba (OneDrive montado)
    if (cargarUsoMovil(dir)) enviar('juego', resumenJuego()); // no lanza: un uso ilegible no impide sincronizar lo demás
    const rem = SM.leerRemotos(dir); if (!rem) return smPoner('carpeta no disponible'); // carpeta sin montar: no tocar nada
    SM.escribir(dir, smFusionar(rem)); smPoner('OK');
  } catch (err) { log('sync_movil ' + err.message); smPoner('error (ver registro)'); }
  finally { smOcupado = false; }
}
async function elegirCarpetaSync() {
  const r = await dialog.showOpenDialog({ title: 'Carpeta de sincronización con el móvil (OneDrive + Syncthing)', properties: ['openDirectory', 'createDirectory'], defaultPath: smCarpeta() || undefined });
  if (r.canceled || !r.filePaths[0]) return; ajustes.sincMovil = r.filePaths[0]; guardarAjustes(); sincronizarMovil(); smMenu();
}
// Campos opcionales de notas anidadas (`titulo`, `padre`, `orden`): una app móvil antigua los ignora; aquí se conservan siempre (ver notas_arbol.js)
const limpiaNota = (n, conMod = true) => n && typeof n.id === 'string' && n.id && n.id.length <= 64 && typeof n.texto === 'string' ? {
  id: n.id, texto: n.texto.slice(0, 5000), creada: String(n.creada || '').slice(0, 40),
  ...(typeof n.titulo === 'string' && n.titulo.trim() ? { titulo: n.titulo.trim().slice(0, 200) } : {}),
  ...(typeof n.padre === 'string' && n.padre && n.padre.length <= 64 ? { padre: n.padre } : {}),
  ...(typeof n.orden === 'string' && /^(crea|mod|visto|alfa)-(asc|desc)$/.test(n.orden) ? { orden: n.orden } : {}),
  ...(conMod && Number.isFinite(n.mod) ? { mod: n.mod } : {}) } : null;
function leerNotas() {
  try { const j = JSON.parse(fs.readFileSync(NOTAS(), 'utf8')); return Array.isArray(j) ? j.map(n => limpiaNota(n)).filter(Boolean) : []; }
  catch { return []; }
}
function guardarNotas(lista) {
  if (!Array.isArray(lista) || lista.length > 500) return { ok: false, motivo: 'lista no válida' };
  const limpias = lista.map(n => limpiaNota(n, false));
  if (limpias.some(n => !n)) return { ok: false, motivo: 'nota no válida' };
  try { escribirJson(NOTAS(), smRegistrar('notas', leerNotas(), limpias)); smPronto(); return { ok: true }; }
  catch (e) { log('notas ' + e.message); return { ok: false, motivo: 'error' }; }
}
// Ventana grande de Notas (notas.html): maximizada, normal (no siempre encima), una sola; `id` = la nota que debe quedar abierta (opcional)
let notasWin = null;
function abrirNotasApp(id) {
  if (notasWin && !notasWin.isDestroyed()) { if (notasWin.isMinimized()) notasWin.restore(); notasWin.show(); notasWin.focus(); if (id) notasWin.webContents.send('nota-abrir', id); return; }
  const a = (HUMO ? pantallaHumo() : screen.getPrimaryDisplay()).workArea;
  notasWin = new BrowserWindow({ x: a.x, y: a.y, width: a.width, height: a.height, minWidth: 720, minHeight: 480, backgroundColor: '#0d0d0f', autoHideMenuBar: true, show: false, icon: ICONO,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: ['--version-app=' + app.getVersion()] } });
  notasWin.removeMenu();
  notasWin.setTitle('Notas · Gestor-Alarma v' + app.getVersion()); notasWin.on('page-title-updated', e => e.preventDefault());
  notasWin.once('ready-to-show', () => { if (!HUMO) notasWin.maximize(); notasWin.show(); notasWin.focus(); });
  notasWin.webContents.on('did-finish-load', () => { if (id) notasWin.webContents.send('nota-abrir', id); });
  notasWin.on('closed', () => { notasWin = null; });
  notasWin.loadFile('notas.html');
}
ipcMain.on('notas:abrir', (_, id) => { if (id != null && (typeof id !== 'string' || id.length > 64)) return; abrirNotasApp(id || null); }); // clic en una burbuja del widget / botón «Ampliar» del panel
ipcMain.handle('notas:leer', leerNotas);
ipcMain.handle('notas:guardar', (_, lista) => { const r = guardarNotas(lista); if (r.ok) enviar('notas', leerNotas()); return r; });
ipcMain.handle('notas:editar', (_, id, texto) => { // edición desde el widget: solo cambia el texto; smRegistrar pone `mod` y gana el más reciente al sincronizar
  if (typeof id !== 'string' || typeof texto !== 'string') return { ok: false, motivo: 'no válido' };
  const l = leerNotas(), n = l.find(x => x.id === id); if (!n) return { ok: false, motivo: 'no existe' };
  texto = texto.slice(0, 5000); if (texto === n.texto) return { ok: true }; n.texto = texto;
  const r = guardarNotas(l); if (r.ok) enviar('notas', leerNotas()); return r;
});
ipcMain.handle('notas:anadir', (_, texto) => { // desde el widget de Notas: la nota nueva va la primera
  if (typeof texto !== 'string') return { ok: false, motivo: 'texto no válido' };
  texto = texto.trim().slice(0, 5000); if (!texto) return { ok: false, motivo: 'vacía' };
  const l = leerNotas(); l.unshift({ id: crypto.randomUUID(), texto, creada: new Date().toISOString() });
  const r = guardarNotas(l); if (r.ok) enviar('notas', leerNotas()); return r;
});
// ---- tareas del widget Tareas: %APPDATA%\panel\tareas.json [{ id, texto, hecha, creada, fecha? }] (con `mod` para sincronizar con el móvil)
const TAREAS = () => path.join(app.getPath('userData'), 'tareas.json');
const fechaTarea = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(+new Date(f + 'T12:00')); // día opcional de la tarea; no va a Outlook
const limpiaTarea = t => t && typeof t.id === 'string' && t.id && typeof t.texto === 'string' && t.texto.trim() ? { id: t.id.slice(0, 64), texto: t.texto.trim().slice(0, 200), hecha: t.hecha === true, creada: String(t.creada || '').slice(0, 40), ...(fechaTarea(t.fecha) ? { fecha: t.fecha } : {}), ...(Number.isFinite(t.mod) ? { mod: t.mod } : {}) } : null;
function leerTareas() {
  try { const j = JSON.parse(fs.readFileSync(TAREAS(), 'utf8')); return Array.isArray(j) ? j.map(limpiaTarea).filter(Boolean).slice(0, 500) : []; }
  catch { return []; }
}
function cambiarTareas(f) { // f recibe la lista y devuelve la nueva (o un motivo de error en texto)
  const antes = leerTareas(), r = f(antes); if (typeof r === 'string') return { ok: false, motivo: r };
  let n; try { n = smRegistrar('tareas', antes, r); escribirJson(TAREAS(), n); }
  catch (e) { log('tareas ' + e.message); return { ok: false, motivo: 'error' }; }
  cache.tareas = n; enviar('tareas', n); smPronto(); return { ok: true };
}
const textoTarea = t => typeof t === 'string' && t.trim() && t.trim().length <= 200 ? t.trim() : null;
const idTarea = id => typeof id === 'string' && id.length <= 64;
ipcMain.handle('tareas:leer', leerTareas);
ipcMain.handle('tareas:anadir', (_, texto) => cambiarTareas(l => !textoTarea(texto) ? 'texto no válido' : l.length >= 500 ? 'demasiadas tareas' : [...l, { id: crypto.randomUUID(), texto: textoTarea(texto), hecha: false, creada: new Date().toISOString() }]));
ipcMain.handle('tareas:alternar', (_, id) => cambiarTareas(l => !idTarea(id) ? 'id no válido' : l.map(t => t.id === id ? { ...t, hecha: !t.hecha } : t)));
ipcMain.handle('tareas:editar', (_, id, texto) => cambiarTareas(l => !idTarea(id) || !textoTarea(texto) ? 'datos no válidos' : l.map(t => t.id === id ? { ...t, texto: textoTarea(texto) } : t)));
ipcMain.handle('tareas:fecha', (_, id, f) => cambiarTareas(l => !idTarea(id) || (f !== null && !fechaTarea(f)) ? 'datos no válidos' : l.map(t => { if (t.id !== id) return t; const { fecha, ...r } = t; return f === null ? r : { ...r, fecha: f }; })));
ipcMain.handle('tareas:borrar', (_, id) => cambiarTareas(l => !idTarea(id) ? 'id no válido' : l.filter(t => t.id !== id)));
ipcMain.handle('tareas:limpiar', () => cambiarTareas(l => l.filter(t => !t.hecha)));
// ---- hábitos: %APPDATA%\panel\habitos.json y habitos_marcas.json (formato y reglas en habitos.js); `mod` para sincronizar con el móvil
const HABITOS = () => path.join(app.getPath('userData'), 'habitos.json'), MARCAS = () => path.join(app.getPath('userData'), 'habitos_marcas.json');
const leerLista = (f, limpia, tope) => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(j) ? j.map(limpia).filter(Boolean).slice(0, tope) : []; } catch { return []; } };
const leerHabitos = () => leerLista(HABITOS(), Hab.limpiaHabito, 1000), leerMarcas = () => leerLista(MARCAS(), Hab.limpiaMarca, 20000);
const hoyLocal = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function cambiarHabitos(f) { // f recibe hábitos y marcas y devuelve { habitos, marcas? } o un motivo de error en texto; borrar un hábito borra sus marcas en el mismo guardado
  const h0 = leerHabitos(), m0 = leerMarcas(), r = f(h0, m0); if (typeof r === 'string') return { ok: false, motivo: r };
  try {
    const hn = smRegistrar('habitos', h0, r.habitos), vivos = new Set(hn.map(x => x.id)), quitados = new Set(h0.filter(x => !vivos.has(x.id)).map(x => x.id));
    const mn = smRegistrar('habitos_marcas', m0, (r.marcas || m0).filter(x => !quitados.has(x.h)));
    escribirJson(HABITOS(), hn); escribirJson(MARCAS(), mn);
    const d = { habitos: hn, marcas: mn }; cache.habitos_marcas = mn; enviar('habitos', d);
  } catch (e) { log('habitos ' + e.message); return { ok: false, motivo: 'error' }; }
  smPronto(); return { ok: true };
}
ipcMain.handle('habitos:leer', () => ({ habitos: leerHabitos(), marcas: leerMarcas(), hoy: hoyLocal() }));
ipcMain.handle('habitos:guardar', (_, h) => {
  if (!h || typeof h !== 'object' || typeof h.nombre !== 'string' || (h.id != null && (typeof h.id !== 'string' || h.id.length > 64)) || (h.archivado != null && typeof h.archivado !== 'boolean') || (h.objetivo != null && !(Number.isInteger(h.objetivo) && h.objetivo >= 2 && h.objetivo <= 99))) return { ok: false, motivo: 'datos no válidos' };
  return cambiarHabitos(l => {
    const ex = h.id ? l.find(x => x.id === h.id) : null;
    if (h.id && !ex) return 'no existe';
    if (!ex && l.length >= 100) return 'demasiados hábitos';
    const base = { ...(ex || { id: crypto.randomUUID(), creada: hoyLocal() + 'T12:00:00.000Z' }), nombre: h.nombre, periodo: h.periodo, ...(h.archivado == null ? {} : { archivado: h.archivado }) };
    if (h.objetivo == null) delete base.objetivo; else base.objetivo = h.objetivo; // el formulario manda: sin objetivo = hábito de sí/no
    const n = Hab.limpiaHabito(base);
    if (!n) return 'datos no válidos';
    return { habitos: ex ? l.map(x => x.id === ex.id ? n : x) : [...l, n] };
  });
});
ipcMain.handle('habitos:borrar', (_, id) => cambiarHabitos(l => !idTarea(id) ? 'id no válido' : { habitos: l.filter(x => x.id !== id) }));
ipcMain.handle('habitos:marcar', (_, id, dia, e) => {
  if (!idTarea(id) || typeof dia !== 'string' || typeof e !== 'string') return { ok: false, motivo: 'datos no válidos' };
  return cambiarHabitos((l, m) => { const h = l.find(x => x.id === id); if (!h) return 'no existe'; const r = Hab.alternar(m, h, dia, e, hoyLocal(), Date.now()); return r.ok ? { habitos: l, marcas: r.marcas } : r.motivo; });
});
// ---- categorías del uso (reglas en categorias_uso.json; se aplican al leer)
const CatUso = require('./categorias_uso'), CATS_USO = () => path.join(app.getPath('userData'), 'categorias_uso.json');
let catsUso = null;
function leerCatsUso() { if (catsUso) return catsUso; try { catsUso = CatUso.sanear(JSON.parse(fs.readFileSync(CATS_USO(), 'utf8'))); } catch { catsUso = CatUso.porDefecto(); } return catsUso; }
function guardarCatsUso(cfg) { catsUso = CatUso.sanear(cfg); try { fs.writeFileSync(CATS_USO() + '.tmp', JSON.stringify(catsUso)); fs.renameSync(CATS_USO() + '.tmp', CATS_USO()); } catch (e) { log('categorias_uso ' + e.message); } smPronto(); return catsUso; }
const diaUso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const sinClasUso = dias => { if (!uso) return []; const h = Date.now(); try { return CatUso.sinClasificar(uso.leerDias(diaUso(h - dias * 864e5), diaUso(h)), leerCatsUso()); } catch (e) { log('uso ' + e.message); return []; } };
ipcMain.handle('uso:categorias', leerCatsUso);
ipcMain.handle('uso:guardarCategorias', (_, cfg) => guardarCatsUso(cfg));
ipcMain.handle('uso:sinClasificar', () => sinClasUso(7));
ipcMain.handle('uso:sugerencias', () => { const l = sinClasUso(30); clipboard.writeText(CatUso.textoSugerencias(l, leerCatsUso())); return { ok: true, n: l.length }; });
ipcMain.handle('uso:datos', (_, desde, hasta) => { // tramos de [desde, hasta] (AAAA-MM-DD) ya clasificados, con lo que está abierto ahora; máx. 60 días
  const vacio = { cats: [], tramos: [] };
  try {
    const re = /^\d{4}-\d{2}-\d{2}$/; if (!uso || !re.test(desde) || !re.test(hasta)) return vacio;
    const cfg = leerCatsUso(), p = s => { const [y, m_, d] = s.split('-').map(Number); return new Date(y, m_ - 1, d).getTime(); };
    const a = p(desde), b = Math.min(p(hasta) + 864e5, a + 60 * 864e5), hoy = diaUso(Date.now());
    let l = uso.leerDias(desde, hasta); if (hasta >= hoy) l = l.concat(uso.abiertos());
    return { cats: cfg.categorias, tramos: l.filter(t => t && t.f > a && t.i < b).map(t => ({ i: t.i, f: t.f, n: t.n, c: CatUso.clasificar(t, cfg), d: t.d })) };
  } catch (e) { log('uso ' + e.message); return vacio; }
});
// ---- plan de estudio (plan_estudio.js): plan.json lo escribe el usuario y aquí solo se lee; las marcas van aparte, en plan_marcas.json
const Plan = require('./plan_estudio'), rutaPlan = f => path.join(app.getPath('userData'), f);
const leerPlanF = f => { try { return JSON.parse(fs.readFileSync(rutaPlan(f), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { if (e.code !== 'ENOENT') log(f + ' ' + e.message); return null; } };
let planPrev = '';
function pintarPlan() { // cada minuto y tras cada botón: así nota la medianoche y un plan.json nuevo; si no cambia nada, no se envía
  const r = Plan.resumen(Plan.sanearPlan(leerPlanF('plan.json')), Plan.sanearMarcas(leerPlanF('plan_marcas.json')), diaUso(Date.now())), k = JSON.stringify(r);
  if (k !== planPrev) { planPrev = k; enviar('plan', r); }
}
ipcMain.on('plan:accion', (_, que, id) => {
  const hoy = diaUso(Date.now()), p = Plan.sanearPlan(leerPlanF('plan.json')), m = Plan.sanearMarcas(leerPlanF('plan_marcas.json'));
  if (que === 'abrir') { const s = p && p.sesiones.find(x => x.id === id); if (s && s.url && !HUMO) shell.openExternal(s.url).catch(e => log('plan ' + e.message)); return; } // la dirección sale del plan ya saneado (solo https), no del widget
  const n = que === 'hecho' ? Plan.marcar(p, m, id, hoy) : que === 'deshacer' ? Plan.deshacer(m, id, hoy) : que === 'salto' ? Plan.saltar(m, hoy) : m;
  if (n !== m) try { escribirJson(rutaPlan('plan_marcas.json'), n); } catch (e) { log('plan ' + e.message); }
  pintarPlan();
});
// ---- tiempo de juego (juego.js): sale de los tramos de uso ya clasificados; límites en %APPDATA%\panel\juego.json
const Juego = require('./juego'), JUEGO = () => path.join(app.getPath('userData'), 'juego.json');
let juegoEst = null, juegoPrev = { k: '', cfg: null, l: [] }, avisoW = null, tAviso = null;
const leerJuego = () => juegoEst || (juegoEst = (() => { try { return Juego.sanear(JSON.parse(fs.readFileSync(JUEGO(), 'utf8'))); } catch { return Juego.sanear(null); } })());
function guardarJuego(e) { if (JSON.stringify(e) === JSON.stringify(leerJuego())) return; juegoEst = e; try { escribirJson(JUEGO(), e); } catch (x) { log('juego ' + x.message); } }
function resumenJuego(ahora = Date.now()) {
  const cfg = leerCatsUso(), { d, s } = Juego.claves(ahora), solo = l => l.filter(t => Juego.esJuego(t, CatUso.clasificar(t, cfg))), ayer = new Date(ahora); ayer.setDate(ayer.getDate() - 1);
  const k = d + diaUso(ahora - 6e5); // cambia a medianoche y otra vez a las 0:10, cuando ya está escrito el tramo que la cruzó
  if (juegoPrev.k !== k || juegoPrev.cfg !== cfg) juegoPrev = { k, cfg, l: uso && s < d ? solo(uso.leerDias(s, diaUso(ayer.getTime()))) : [] }; // los días pasados (≈1 MB cada uno) se leen una vez; cambiar una regla los relee
  const ab = uso && uso.vivo(ahora) ? solo(uso.abiertos(ahora)) : [];
  return { ...Juego.resumen([...juegoPrev.l, ...(uso ? solo(uso.leerDias(d, d)) : []), ...ab], leerJuego(), ahora, ab[0]), pausado: !!(uso && uso.pausado()), movil: UsoMovil.resumen(leerUsoMovil(), leerLimitesMovil(), ahora) };
}
// Instagram (medido en el móvil): qué se ha avisado ya en este PC, en %APPDATA%\panel\instagram.json; solo se guarda si la tarjeta se enseña
const IG = UsoMovil.INSTAGRAM, IG_F = () => path.join(app.getPath('userData'), 'instagram.json');
let igEst;
const borradoMovil = id => { const b = smLeer().limites_movil.find(x => x.id === id); return b && b.mod; };
const leerIg = () => igEst !== undefined ? igEst : (igEst = (() => { try { return JSON.parse(fs.readFileSync(IG_F(), 'utf8')); } catch { return null; } })());
function avisaInstagram(r, ahora) {
  const v = UsoMovil.revisarInstagram(r.movil, leerLimitesMovil().find(x => x.id === IG) || null, borradoMovil(IG), leerIg(), ahora); if (!v.aviso) return;
  igEst = v.est; try { escribirJson(IG_F(), igEst); } catch (x) { log('instagram ' + x.message); }
  const w = avisoJuego(v.aviso, IG, !!r.jugando); w.automatica = true; return w;
}
function ticJuego() {
  try {
    const ahora = Date.now(), r = resumenJuego(ahora); enviar('juego', r);
    if (avisoW && !avisoW.isDestroyed() && avisoW.automatica) return; // el aviso de Juego espera a que se cierre la de Instagram (1 min sin tocarla): no la pisa
    const v = Juego.revisar(r, leerJuego(), ahora); guardarJuego(v.est);
    if (v.avisos.length) avisoJuego(v.avisos.includes('dia') ? 'dia' : 'limite');
    else if (!HUMO && !(avisoW && !avisoW.isDestroyed()) && powerMonitor.getSystemIdleTime() < 120) avisaInstagram(r, ahora); // una tarjeta cada vez y con alguien delante
  } catch (e) { log('juego ' + e.message); }
}
// Tarjeta abajo a la derecha, por encima del juego y sin quitarle el foco (Windows calla sus notificaciones con un juego a pantalla completa). Se cierra sola al minuto sin tocarla.
const cierraAviso = () => { clearTimeout(tAviso); const w = avisoW; tAviso = setTimeout(() => { if (w && !w.isDestroyed()) w.destroy(); }, 6e4); };
function avisoJuego(que, id, mudo) { // id = app del móvil (sin él, el PC); mudo = sin pitido
  if (avisoW && !avisoW.isDestroyed()) avisoW.destroy();
  const a = area(), W = que === 'limite' ? 430 : 340, H = que !== 'limite' ? 146 : UsoMovil.resumen(leerUsoMovil(), leerLimitesMovil(), Date.now()) ? 292 : 256; // con datos del móvil, sitio para el selector
  const w = avisoW = new BrowserWindow({ x: HUMO ? -30000 : a.x + a.width - W - 16, y: a.y + a.height - H - 16, width: W, height: H, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, icon: ICONO,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  w.setAlwaysOnTop(true, 'screen-saver'); w.loadFile('aviso_juego.html', { query: id ? { que, app: id } : { que } });
  w.once('ready-to-show', () => { if (w.isDestroyed()) return; w.showInactive(); w.moveTop(); if (que === 'dia' && !mudo && !HUMO) shell.beep(); });
  cierraAviso();
  return w;
}
const cambiaJuego = e => { guardarJuego(e); const r = resumenJuego(); enviar('juego', r); return r; };
ipcMain.on('juego:cerrar-aviso', () => { if (avisoW && !avisoW.isDestroyed()) avisoW.destroy(); });
ipcMain.handle('juego:leer', () => resumenJuego());
ipcMain.handle('juego:limite', (_, min) => cambiaJuego(Juego.ponLimite(leerJuego(), min, Date.now())));
ipcMain.handle('juego:plan', (_, p) => cambiaJuego(Juego.ponPlan(leerJuego(), p, Date.now())));
function guardaLimitesMovil(antes, despues) { // se sincroniza con el móvil; devuelve y envía el resumen
  try { escribirJson(LIMITES_MOVIL(), smRegistrar('limites_movil', antes, despues)); smPronto(); } catch (e) { log('limites_movil ' + e.message); }
  const r = resumenJuego(); enviar('juego', r); return r;
}
function ponLimiteMovil(antes, l) { // añade o sustituye, sin pasar del tope
  const ya = antes.some(x => x.id === l.id);
  return !ya && antes.length >= MAX_LIMITES ? resumenJuego() : guardaLimitesMovil(antes, ya ? antes.map(x => x.id === l.id ? l : x) : [...antes, l]);
}
const nuevoLimiteMovil = (id, nombre, plan) => typeof nombre === 'string' ? UsoMovil.limpiaLimite({ id, nombre, plan }) : null;
ipcMain.handle('juego:planMovil', (_, id, nombre, plan) => { // plan de la semana; siete ceros borran el límite
  const l = nuevoLimiteMovil(id, nombre, plan); if (!l) return resumenJuego();
  const antes = leerLimitesMovil(), previo = antes.find(x => x.id === l.id);
  if (l.plan.some(m => m)) return ponLimiteMovil(antes, UsoMovil.conPlan(previo, l, Date.now()));
  if (previo) return guardaLimitesMovil(antes, antes.filter(x => x !== previo));
  return l.id === IG ? guardaLimitesMovil([...antes, l], antes) : resumenJuego(); // «sin límite» en Instagram también cuenta como contestado: queda su borrado
});
ipcMain.handle('juego:limiteMovil', (_, id, nombre, min) => { // solo hoy
  const antes = leerLimitesMovil(), base = antes.find(x => x.id === id) || nuevoLimiteMovil(id, nombre, [0, 0, 0, 0, 0, 0, 0]), l = UsoMovil.conHoy(base, min, Date.now(), borradoMovil(id));
  return l === base ? resumenJuego() : ponLimiteMovil(antes, l); // igual = id o minutos no válidos
});
ipcMain.on('juego:sigue', cierraAviso);
ipcMain.on('juego:elegir', (_, id) => avisoJuego('limite', typeof id === 'string' ? id : undefined));
ipcMain.handle('uso:importar', (_, texto) => { const r = CatUso.importar(String(texto || '').slice(0, 2e5), leerCatsUso()); if (r.n) guardarCatsUso(r.cfg); return { n: r.n, errores: r.errores, cfg: leerCatsUso() }; });

ipcMain.on('abrir-outlook', () => { try { spawn('cmd', ['/c', 'start', '', 'outlook'], { detached: true, windowsHide: true, stdio: 'ignore', cwd: require('os').homedir() }).unref(); } catch (e) { log('outlook ' + e.message); } });
ipcMain.on('fijar', (_, b) => fijar(b === true));
ipcMain.on('actualizar', actualizar);
ipcMain.on('cerrar', cerrar);
ipcMain.on('actualizacion:instalar', instalarAct);
ipcMain.on('actualizacion:tarde', () => { if (nueva && !ocupado) { ajustes.masTarde = nueva.version; guardarAjustes(); pintarAct(); } });

function cargarDatosWidgets() { // lo guardado, antes de abrir los widgets (no pisa datos más nuevos): así nacen ya con contenido
  cargarCacheWidgets(); cargarCacheCorreo();
  cache.tareas = leerTareas(); cache.notas = leerNotas(); cache.habitos = { habitos: leerHabitos(), marcas: leerMarcas() };
}
function restaurarWidgets() { // abre los widgets guardados y espera a que estén a la vista (cada uno tiene su tope de 1,5 s en ponerWidget)
  cargarDatosWidgets();
  widgetsOcultos = !!Ocultos.leer(); // si el estado compartido está en «escondidos», nacen escondidos
  return new Promise(res => {
    widgetsVistos = res;
    Object.keys(ajustes.widgets || {}).forEach(id => gw(id).abierto && ponerWidget(id, true));
    if (!mostrarW.size) { arranqueMedido = true; res(); }
  });
}
app.whenReady().then(async () => {
  if (!(await bloqueoListo)) return; // relanzando fuera del paquete, o ya hay otra instancia
  AJUSTES = path.join(app.getPath('userData'), 'ajustes.json');
  let leidoOk = false;
  try { ajustes = { ...ajustes, ...JSON.parse(fs.readFileSync(AJUSTES, 'utf8')) }; leidoOk = true; } catch {}
  if (leidoOk) { // migración del esquema de ajustes: antes de guardar, copia de seguridad que nunca se sobrescribe
    try {
      const m = require('./ajustes_widget').migrar(ajustes);
      if (m.cambiado) {
        const bak = AJUSTES + '.bak-esquema' + m.desde;
        if (!fs.existsSync(bak)) fs.copyFileSync(AJUSTES, bak, fs.constants.COPYFILE_EXCL);
        ajustes = m.ajustes; guardarAjustes();
        log('ajustes migrados del esquema ' + m.desde + ' al ' + m.ajustes.esquema + ' (copia: ' + path.basename(bak) + ')');
      }
    } catch (e) { log('ajustes: migración omitida, sin copia de seguridad (' + e.message + ')'); }
  }
  Alarmas.iniciar({ app, log, HUMO, alAbrir: abrirAlarmas, ventanas: () => [win, ...abiertosDe('alarmas').map(id => widgets.get(id)), ...abiertosDe('agenda').map(id => widgets.get(id)), ...abiertosDe('mini').map(id => widgets.get(id))] }); // el panel y los widgets de Alarmas reciben los cambios del motor
  uso = require('./uso').crear({ dir: path.join(app.getPath('userData'), 'uso') });
  if (!HUMO) await restaurarWidgets(); // lo primero que se ve; todo lo demás (panel, bandeja, vigías, correo) espera a que estén pintados
  crearVentana();
  uso.limpiar(); setInterval(() => uso.limpiar(), 864e5);
  if (HUMO) { // datos de uso inventados de ayer y hoy, para que los gráficos tengan algo que enseñar
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const H = 36e5, M = 6e4, udir = path.join(app.getPath('userData'), 'uso'); fs.mkdirSync(udir, { recursive: true });
    [[-1, [[9, 0, 120, 'a', 'code.exe', 'Visual Studio Code', 'panel.js'], [11, 30, 45, 'a', 'discord.exe', 'Discord', 'Discord'], [14, 0, 90, 'a', 'opera.exe', 'Opera', 'YouTube - música'], [16, 0, 60, 'a', 'winword.exe', 'Word', 'Apuntes']]],
     [0, [[8, 30, 100, 'a', 'code.exe', 'Visual Studio Code', 'main.js'], [10, 15, 25, 'a', 'discord.exe', 'Discord', 'Discord'], [10, 40, 20, 'i', '', '', ''], [11, 0, 70, 'a', 'opera.exe', 'Opera', 'YouTube - vídeo'], [12, 15, 40, 'a', 'winword.exe', 'Word', 'Informe'], [13, 0, 35, 'a', 'foo.exe', 'Foo', 'Algo'], [8, 30, 280, 'v', 'opera.exe', 'Opera', 'YouTube - vídeo']]]].forEach(([dd, l]) => {
      const b = d0.getTime() + dd * 864e5, nm = new Date(b); const fn = diaUso(nm.getTime()) + '.jsonl';
      fs.writeFileSync(path.join(udir, fn), l.map(([h, m, dur, n, exe, d, t]) => JSON.stringify({ i: b + h * H + m * M, f: b + h * H + (m + dur) * M, n, exe, d, ...(t ? { t } : {}) })).join('\n') + '\n');
    });
  }
  crearBandeja(); aplicarInicio();
  if (!globalShortcut.register('CommandOrControl+Alt+P', alternar)) log('no se pudo registrar Ctrl+Alt+P');
  if (!globalShortcut.register('CommandOrControl+Alt+A', atajoAlarmas)) log('no se pudo registrar Ctrl+Alt+A');
  if (!globalShortcut.register('CommandOrControl+Alt+D', Alarmas.descartar)) log('no se pudo registrar Ctrl+Alt+D');
  if (!globalShortcut.register('Alt+C', nuevoEvento)) log('no se pudo registrar Alt+C');
  if (!globalShortcut.register('CommandOrControl+Alt+N', notasAlFrente)) log('no se pudo registrar Ctrl+Alt+N');
  screen.on('display-metrics-changed', colocar);
  ['display-added', 'display-removed', 'display-metrics-changed'].forEach(ev => screen.on(ev, programarRecolocar));
  powerMonitor.on('resume', programarRecolocar); powerMonitor.on('unlock-screen', programarRecolocar);
  setInterval(recolocarWidgets, 30000);
  setInterval(sondear, 80);
  if (HUMO) { cargarDatosWidgets(); iniciarOcultos(); return humo().catch(e => { console.log('HUMO FALLA\nexcepción: ' + (e && e.stack || e)); app.exit(1); }); } // si la prueba lanza, sale en vez de quedarse colgada
  vigilarCompleta(); vigilarFondoWidgets(); ticJuego(); setInterval(ticJuego, 15e3); pintarPlan(); setInterval(pintarPlan, 6e4);
  iniciarOcultos(); pintarWidgets();
  estado(); if (ajustes.fijado) abrir();
  asegurarOutlook(); // lo guardado ya se cargó arriba; ahora se abre Outlook si hace falta (esa función ya hace la primera lectura al terminar)
  actualizar();
  setTimeout(() => buscar(false), 20e3); setInterval(() => buscar(false), 6 * 36e5);
  setInterval(leerCorreo, 6e4); setInterval(leerMeteo, 18e5);
  if (!HUMO) { try { fs.rmSync(path.join(app.getPath('userData'), 'github.bin'), { force: true }); } catch {} if ('githubRepo' in ajustes) { delete ajustes.githubRepo; guardarAjustes(); } } // restos de la sync por GitHub (≤ 1.29)
  sincronizarMovil(); setInterval(sincronizarMovil, 3e4);
});
app.on('will-quit', () => globalShortcut.unregisterAll());

// ---- prueba de humo
async function humo() {
  const ahora = Date.now(), iso = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
  const h = 36e5, d = 864e5, fallos = [], h0 = new Date().setHours(0, 0, 0, 0);
  const de = ['Ana García', 'Banco Norte', 'Equipo de Proyectos', 'Luis Pérez', 'GitHub', 'Marta Ruiz', 'Newsletter Semanal', 'Carlos Vega'];
  const as = ['Reunión de mañana: confirmar asistencia y orden del día', 'Resumen de tu cuenta', 'Planificación del trimestre', 'Re: presupuesto', 'Nuevo inicio de sesión', 'Cena del viernes', 'Las novedades de la semana', 'Factura 2026-114'];
  enviar('correo', { ok: true, dias: 7, noLeidos: 3, correos: de.map((x, i) => ({ id: 'c' + i, de: x, asunto: as[i], fecha: iso(ahora - i * 7 * h), leido: i > 2 })),
    categorias: [{ nombre: 'Trabajo', color: '#e5533d' }, { nombre: 'Salud', color: '#3a86ff' }, { nombre: 'Proyectos', color: '#3fa34d' }, { nombre: 'Urgente', color: '#f08c2e' }, { nombre: 'Personal', color: '#a06bff' }],
    agenda: [ // 9 eventos en 7 días: hoy 3 (uno de todo el día), mañana 1, +2 vacío, +3 2, +4 1, +5 vacío, +6 2
      { titulo: 'Cumpleaños de Marta', inicio: iso(h0), fin: iso(h0 + d), todoDia: true, lugar: '' },
      { titulo: 'Reunión de equipo', inicio: iso(ahora - h / 3), fin: iso(ahora + 35 * 6e4), todoDia: false, lugar: '', categoria: 'Trabajo', color: '#e5533d' },
      { titulo: 'Llamada con el banco', inicio: iso(h0 + 0 * d + 17 * h), fin: iso(h0 + 0 * d + 18 * h), todoDia: false, lugar: '' },
      { titulo: 'Dentista', inicio: iso(h0 + 1 * d + 10 * h), fin: iso(h0 + 1 * d + 11 * h), todoDia: false, lugar: 'Clínica', categoria: 'Salud', color: '#3a86ff' },
      { titulo: 'Revisión de proyecto', inicio: iso(h0 + 3 * d + 9 * h), fin: iso(h0 + 3 * d + 10.5 * h), todoDia: false, lugar: 'Sala 2', categoria: 'Proyectos', color: '#3fa34d' },
      { titulo: 'Comida con Luis', inicio: iso(h0 + 3 * d + 13.5 * h), fin: iso(h0 + 3 * d + 15 * h), todoDia: false, lugar: 'Restaurante' },
      { titulo: 'Entrega de informe', inicio: iso(h0 + 4 * d + 16 * h), fin: iso(h0 + 4 * d + 17 * h), todoDia: false, lugar: '', categoria: 'Urgente', color: '#f08c2e' },
      { titulo: 'Visita al médico', inicio: iso(h0 + 6 * d + 11 * h), fin: iso(h0 + 6 * d + 12 * h), todoDia: false, lugar: 'Centro de salud' },
      { titulo: 'Cena de cumpleaños', inicio: iso(h0 + 6 * d + 19 * h), fin: iso(h0 + 6 * d + 21 * h), todoDia: false, lugar: 'Casa de Ana' }] });
  const ex = (i, hh, t, extra) => [i, { titulo: t, inicio: iso(h0 + i * d + hh * h), fin: iso(h0 + i * d + (hh + 1) * h), todoDia: false, lugar: '', ...extra }]; // eventos inventados más allá de 7 días: salen al «Cargar más»
  extraHumo = [ex(8, 10, 'Reunión de planificación', { categoria: 'Trabajo', color: '#e5533d' }), ex(10, 18, 'Gimnasio'), ex(15, 9, 'Revisión médica', { categoria: 'Salud', color: '#3a86ff' }), ex(15, 16, 'Entrega de proyecto', { categoria: 'Proyectos', color: '#3fa34d' }), ex(18, 20, 'Cena con amigos', { categoria: 'Personal', color: '#a06bff' }), ex(25, 11, 'Dentista'), ex(30, 12, 'Comida de empresa'), ex(33, 9, 'Vuelo a Lisboa', { categoria: 'Urgente', color: '#f08c2e' })];
  cache.correo.agenda.forEach((e, i) => { e.id = 'h' + i; }); // ids inventados: así la agenda enseña el botón de borrar
  const nd = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'], ic = ['☀️', '⛅', '🌧️', '☁️', '🌤️'];
  // horas con los mismos campos que meteo.js (viento, humedad, sensación, presión, nubes, UV) y puntos cada 15 min
  const hora = (k, t, i) => ({ hora: String(k).padStart(2, '0') + ':00', temp: t, icono: ic[(k / 3 | 0) % 5], lluvia: (k * 5 + i * 9) % 50, viento: 8 + (k * 3) % 14, humedad: 40 + (k * 4) % 50, sens: t - 1, presion: 1012 + i, nubes: (k * 9) % 100, uv: Math.max(0, Math.round(6 * Math.sin((k - 6) / 12 * Math.PI))) });
  const puntos = (i, horas) => Array.from({ length: 96 }, (_, q) => { const k = Math.floor(q / 4), hd = q / 4, f = horas[k] || horas[0]; return { hora: String(k).padStart(2, '0') + ':' + String(q % 4 * 15).padStart(2, '0'), hd, temp: Math.round(f.temp + (q % 4) * .25), lluvia: (q * 3 + i * 7) % 60, icono: q % 4 ? '' : f.icono }; });
  const hHoy = Array.from({ length: 24 }, (_, k) => hora(k, Math.round(13 + 6 * Math.cos((k - 15) / 24 * 2 * Math.PI)), 0));
  const dHoras = nd.map((n, i) => Array.from({ length: 24 }, (_, k) => hora(k, Math.round(13 + i * 1.5 + 6 * Math.cos((k - 15) / 24 * 2 * Math.PI)), i)));
  ajustes.lugares = [{ nombre: 'Madrid', lat: 40.4, lon: -3.7 }];
  const meteoHumo = { ok: true, lugar: { nombre: 'Madrid', lat: 40.4, lon: -3.7 }, actual: { temp: 18, codigo: 1, texto: 'Mayormente despejado', icono: '🌤️', viento: 14, humedad: 58, sens: 17, presion: 1016, nubes: 30 },
    horas: hHoy, puntos: puntos(0, hHoy),
    ahora: new Date().getHours() + new Date().getMinutes() / 60,
    dias: nd.map((n, i) => ({ fecha: iso(ahora + i * d).slice(0, 10), nombre: n, max: 20 + i, min: 9 + i, icono: ic[i], texto: 'Soleado', lluvia: i * 15,
      horas: dHoras[i], puntos: puntos(i, dHoras[i]) })) };
  enviar('meteo', { lista: [{ clave: claveLugar(meteoHumo.lugar), nombre: 'Madrid', r: meteoHumo }] });
  Alarmas.datosHumo();
  enviar('sistema', { cpu: 23, ramUsada: 9.5e9, ramTotal: 16e9, discoLibre: 180e9, discoTotal: 500e9, dispositivos: [{ nombre: 'Ratón', nivel: 72, aprox: false }, { nombre: 'Mando Xbox', nivel: 60, aprox: true }, { nombre: 'Teclado', nivel: 15, aprox: false }] });
  nueva = { version: '9.9.9' }; pintarAct(); // pastilla de «versión nueva» inventada
  { // hábitos inventados (carpeta temporal): diaria, L-X-V y cada 3 días, con marcas ok y skip
    const fd = k => hoyLocal(new Date(h0 + k * d + 12 * h)), cr = new Date(h0 - 9 * d + 12 * h).toISOString(), mk = (hid, k, e) => ({ id: hid + '|' + fd(k), h: hid, d: fd(k), e, mod: ahora });
    fs.writeFileSync(HABITOS(), JSON.stringify([{ id: 'hh-diaria', nombre: 'Beber agua', periodo: { tipo: 'diaria' }, creada: cr, mod: ahora }, { id: 'hh-semana', nombre: 'Gimnasio', periodo: { tipo: 'semana', dias: [0, 2, 4] }, creada: cr, mod: ahora }, { id: 'hh-cada', nombre: 'Regar las plantas', periodo: { tipo: 'cada', n: 3 }, creada: cr, mod: ahora }]));
    fs.writeFileSync(MARCAS(), JSON.stringify([mk('hh-diaria', -3, 'ok'), mk('hh-diaria', -2, 'ok'), mk('hh-diaria', -1, 'ok'), mk('hh-diaria', 2, 'skip'), mk('hh-cada', -3, 'ok'), mk('hh-semana', 1, 'skip')]));
  }
  abrir();
  await new Promise(r => setTimeout(r, 1500));
  const salida = path.join(require('os').tmpdir(), 'panel-humo'); fs.mkdirSync(salida, { recursive: true });
  const js = (w, c) => w.webContents.executeJavaScript(c), esp = ms => new Promise(r => setTimeout(r, ms));
  const captura = async (n, w) => { try { fs.writeFileSync(path.join(salida, n + '.png'), (await w.webContents.capturePage()).toPNG()); } catch (e) { fallos.push('captura ' + n + ': ' + e.message); } };
  for (const tema of ['', '-claro']) for (const t of ['inicio', 'alarmas', 'correo', 'agenda', 'tiempo', 'notas', 'habitos', 'sistema', 'uso', 'widgets']) {
    if (tema && t === 'inicio') { nativeTheme.themeSource = 'light'; await esp(400); }
    if (!await js(win, `(b => b ? (b.click(), true) : false)(document.querySelector('button[data-tab="${t}"]'))`)) { fallos.push('falta el botón de la pestaña ' + t); continue; }
    if (t === 'alarmas' && !tema) { // el botón de sincronizar responde (en humo, sin leer nada real)
      await js(win, `document.getElementById('al-refrescar')?.click()`); await esp(500);
      const est = await js(win, `document.getElementById('al-estado')?.textContent || ''`);
      if (!/humo/.test(est)) fallos.push('botón sincronizar: ' + est);
      const vd = await js(win, `document.getElementById('al-ventana')?.value`);
      if (vd !== '14') fallos.push('ventana en días: ' + vd + ' (esperada 14)');
      // etiquetas de Outlook: lo que se cambia en la lista llega al disco y la lista lo conserva al repintarse
      const cambia = `(async () => { const f = document.querySelector('#al-etq-l .etq'); if (!f) return 'sin filas';
        const ck = f.querySelector('.e-al'); ck.checked = true; ck.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300));
        const g = document.querySelector('#al-etq-l .etq'), an = g.querySelector('.e-an'), au = g.querySelector('.e-au'); au.value = '1440'; an.value = '3'; an.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); return f.dataset.n; })()`;
      const nombreE = await js(win, cambia); await esp(600);
      let guardado = null; try { guardado = (JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'ajustes.json'), 'utf8')).etiquetas || []).find(e => e.nombre === nombreE); } catch {}
      if (!guardado || guardado.alarma !== true || guardado.antes !== 4320) fallos.push('etiquetas: no se guardan en disco (' + nombreE + ' → ' + JSON.stringify(guardado) + ')');
      const vuelta = await js(win, `(() => { const f = document.querySelector('#al-etq-l .etq'); return f ? [f.querySelector('.e-al').checked, f.querySelector('.e-an').value, f.querySelector('.e-au').value].join() : 'sin filas'; })()`);
      if (vuelta !== 'true,3,1440') fallos.push('etiquetas: la lista no conserva lo elegido (' + vuelta + ')');
      await js(win, `window.alarmas.syncEtiquetas([])`); await esp(200); // deja las etiquetas como estaban
    }
    if (t === 'uso' && !tema) { // los gráficos con datos de uso inventados (escritos en el userData temporal antes de abrir la ventana)
      await esp(500);
      const gr = await js(win, `(() => { const g = document.getElementById('uso-graficos'); return { svg: g.querySelectorAll('svg').length, activas: /activas/.test(g.textContent) }; })()`);
      if (!(gr.svg > 0)) fallos.push('pestaña Uso: sin gráficos (svg ' + gr.svg + ')');
      if (!gr.activas) fallos.push('pestaña Uso: falta el total «activas»');
    }
    if (t === 'uso' && !tema) { // la pestaña Uso: tarjeta de reglas con alguna regla y el botón de sugerencias
      await esp(300);
      const nr = await js(win, `document.querySelectorAll('#uso-reglas-t .uso-regla').length`);
      if (!(nr > 0)) fallos.push('pestaña Uso: sin reglas (' + nr + ')');
      if (!await js(win, `/Pedir sugerencias/.test(document.getElementById('uso-pedir')?.textContent || '')`)) fallos.push('pestaña Uso: falta «Pedir sugerencias»');
    }
    if (t === 'habitos' && !tema) { // pestaña Hábitos: 3 filas × 7 días, estados, clic izquierdo = hecho y derecho = saltar (alterna)
      await esp(500);
      const q = s => js(win, `document.querySelectorAll('#hb-lista ${s}').length`);
      if (await q('.hb-fila') !== 3) fallos.push('Hábitos: filas ' + await q('.hb-fila') + ' (esperadas 3)');
      if (await q('.hb-d') !== 21) fallos.push('Hábitos: botones de día ' + await q('.hb-d') + ' (esperados 21)');
      if (!(await q('.hb-skip') > 0)) fallos.push('Hábitos: ningún día saltado'); // la rejilla enseña 3 días atrás, hoy y 3 adelante
      if (!(await q('.hb-plazo') > 0)) fallos.push('Hábitos: sin recuadro en los días de «cada 3 días»');
      { // un día pasado se corrige: hecho → sin marca → saltado → como estaba
        const ay = `#hb-lista [data-h="hh-diaria"][data-d="${hoyLocal(new Date(h0 - d + 12 * h))}"]`, ver = () => js(win, `document.querySelector('${ay}').className.match(/hb-(ok|skip|fallo)/)?.[1]`);
        const toque = async ev => { await js(win, `document.querySelector('${ay}').dispatchEvent(new MouseEvent('${ev}', { bubbles: true, cancelable: true }))`); await esp(300); return ver(); };
        const v = [await ver(), await toque('click'), await toque('contextmenu'), await toque('click')].join();
        if (v !== 'ok,fallo,skip,ok') fallos.push('Hábitos: ayer no se puede corregir (' + v + ')');
      }
      const hoyD = `#hb-lista [data-h="hh-diaria"].hb-hoy`, est = () => js(win, `(b => b ? b.className.match(/hb-(ok|skip|fallo|pendiente|notoca)/)[1] : 'sin botón')(document.querySelector('${hoyD}'))`);
      const der = () => js(win, `document.querySelector('${hoyD}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
      const e0 = await est(); if (e0 !== 'pendiente') fallos.push('Hábitos: hoy empieza ' + e0 + ' (esperado pendiente)');
      await der(); await esp(300); if (await est() !== 'skip') fallos.push('Hábitos: clic derecho no salta hoy');
      await der(); await esp(300); if (await est() !== 'pendiente') fallos.push('Hábitos: segundo clic derecho no quita el salto');
      await js(win, `document.querySelector('${hoyD}').click()`); await esp(300); if (await est() !== 'ok') fallos.push('Hábitos: clic izquierdo no marca hecho');
      if (!(await q('.hb-ok') > 0)) fallos.push('Hábitos: ningún día hecho');
      if (await js(win, `document.querySelector('${hoyD}').getAttribute('aria-pressed')`) !== 'true') fallos.push('Hábitos: aria-pressed no es true en un día hecho');
      await js(win, `document.querySelector('#hb-lista [data-h="hh-diaria"][data-d]:not(.hb-hoy):nth-of-type(7)').click()`); await esp(300); // un día futuro no se completa: sale el motivo
      if (!await js(win, `document.getElementById('hb-msg').textContent.length > 0`)) fallos.push('Hábitos: sin motivo al completar un día futuro');
    }
    await esp(700); await captura('panel-' + t + tema, win); // 700: deja acabar la gota de la pestaña
  }
  const n = (w, s) => js(w, `document.querySelectorAll('${s}').length`);
  for (const [s, esperadas] of [['.fila', 12], ['.fila-correo', 3], ['.evento', 9]]) { const v = await n(win, s); if (v !== esperadas) fallos.push(`${s}: ${v} (esperadas ${esperadas})`); }
  await js(win, `document.getElementById('c-ocultar').click()`); await esp(150); // el interruptor enseña también los leídos
  { const v = await n(win, '.fila-correo'); if (v !== 8) fallos.push(`.fila-correo con leídos: ${v} (esperadas 8)`); }
  await js(win, `document.getElementById('c-ocultar').click()`); await esp(150);
  // chincheta de la Agenda: primer evento futuro con hora -> alarma nueva (.fila +1, aria-pressed) y alternar de vuelta
  await js(win, `document.querySelector('button[data-tab="agenda"]').click()`); await esp(300);
  const pin = `[...document.querySelectorAll('#agenda .evento')].find(e => +e.dataset.ms > Date.now() && e.querySelector('.h').textContent !== 'Todo el día').querySelector('.pin-ev')`;
  const f0 = await n(win, '.fila'); await js(win, `${pin}.click()`); await esp(600);
  if (await n(win, '.fila') !== f0 + 1) fallos.push('chincheta: no aparece la alarma en Alarmas');
  if (await js(win, `${pin}.getAttribute('aria-pressed')`) !== 'true') fallos.push('chincheta: no queda activa');
  await captura('panel-agenda-chincheta-claro', win);
  nativeTheme.themeSource = 'system'; await esp(400); await captura('panel-agenda-chincheta', win);
  nativeTheme.themeSource = 'light'; await esp(300);
  await js(win, `${pin}.click()`); await esp(600);
  if (await n(win, '.fila') !== f0) fallos.push('chincheta: no se quita la alarma');
  if (await js(win, `${pin}.getAttribute('aria-pressed')`) !== 'false') fallos.push('chincheta: sigue activa tras quitar');

  // nuevo evento: abrir formulario, escribir, elegir la primera etiqueta, capturas (claro y oscuro) y crear
  await js(win, `document.querySelector('button[data-tab="agenda"]').click()`); await esp(300);
  await js(win, `document.getElementById('ev-abrir').click()`);
  if (!await js(win, `document.activeElement && document.activeElement.id === 'ev-texto'`)) fallos.push('el texto del evento no recibe el foco');
  await js(win, `(t => { t.value = 'Prueba humo mañana 10:00'; t.dispatchEvent(new Event('input')); document.querySelector('.ev-chip')?.click(); })(document.getElementById('ev-texto'))`);
  if (!/Prueba humo/.test(await js(win, `document.getElementById('ev-vista').textContent`))) fallos.push('sin vista previa del evento');
  if (await js(win, `document.querySelector('.ev-chip[aria-pressed="true"]') ? 1 : 0`) !== 1) fallos.push('no se pudo elegir la etiqueta');
  await esp(400); await captura('panel-agenda-nuevo-claro', win);
  nativeTheme.themeSource = 'system'; await esp(400); await captura('panel-agenda-nuevo', win);
  await js(win, `document.getElementById('ev-crear').click()`); await esp(600);
  if (await js(win, `document.getElementById('ev-form').hidden`) !== true) fallos.push('el formulario no se cerró tras crear');
  if (!/Añadido/.test(await js(win, `document.getElementById('ev-aviso')?.textContent || ''`))) fallos.push('sin aviso «Añadido a Outlook»');
  const nev = await n(win, '.evento'); if (nev !== 10) fallos.push(`.evento tras crear: ${nev} (esperadas 10)`);
  await js(win, `document.querySelector('.diah[data-i="2"]').click()`);
  await js(win, `document.getElementById('ev-cancelar').click()`);
  // «Cargar 2 semanas más»: más eventos y cabecera de 21 días; capturas; y la carga automática al llegar al fondo (35 días)
  await js(win, `document.querySelector('button[data-tab="agenda"]').click()`); await esp(300);
  await js(win, `document.getElementById('ag-mas').click()`); await esp(600);
  const nev2 = await n(win, '.evento'); if (nev2 <= nev) fallos.push(`.evento tras cargar más: ${nev2} (esperadas más de ${nev})`);
  const cab = await js(win, `document.querySelector('#p-agenda h2').textContent`); if (!/21 días/.test(cab)) fallos.push('cabecera de la Agenda: ' + cab);
  if (await js(win, `document.querySelectorAll('.semh').length`) < 1) fallos.push('sin separadores de semana/mes');
  if (await js(win, `document.querySelectorAll('#agenda .diah[data-i="14"], #agenda .pin-ev').length`) < 1) fallos.push('faltan elementos de los días nuevos');
  nativeTheme.themeSource = 'light'; await esp(300);
  await js(win, `document.getElementById('p-agenda').scrollTop = 420`); await esp(300);
  await captura('panel-agenda-mas-claro', win);
  nativeTheme.themeSource = 'system'; await esp(400); await captura('panel-agenda-mas', win);
  await js(win, `document.getElementById('p-agenda').scrollTop = 1e5`); await esp(900);
  const cab2 = await js(win, `document.getElementById('ag-dias').textContent`); if (cab2 !== '35') fallos.push('carga automática al llegar al fondo: ' + cab2 + ' días (esperados 35)');
  await js(win, `document.getElementById('p-agenda').scrollTop = 0`);
  await js(win, `document.querySelector('.diah[data-i="2"]').click()`);
  if (!/Día:/.test(await js(win, `document.getElementById('ev-vista').textContent`))) fallos.push('clic en el día no abre el formulario con ese día');
  if (await js(win, `document.getElementById('nueva')?.hidden`) !== false) fallos.push('la pastilla de versión nueva no se ve');
  completa = true; pintarAct(); await esp(200);
  if (await js(win, `document.getElementById('nueva')?.hidden`) !== true) fallos.push('la pastilla sigue en pantalla completa');
  completa = false;
  await js(win, `document.querySelector('button[data-tab="tiempo"]').click()`); await esp(300);
  await js(win, `document.querySelector('.fr-b[data-d="1"]').click()`); await esp(200);
  if (await n(win, '.fr-hoy') !== 1) fallos.push('mañana: falta la curva translúcida de hoy');
  if (await n(win, '.fr-ya') !== 0) fallos.push('mañana: no debería haber línea de «ahora»');
  await captura('panel-tiempo-manana', win);
  await js(win, `document.querySelector('.fr-b[data-d="-1"]').click()`); await esp(100);
  if (await n(win, '.fr-hoy') !== 0 || await n(win, '.fr-ya') !== 1) fallos.push('volver a hoy: gráfico incorrecto');
  // widgets del escritorio: se abren, pintan el mismo gráfico/barras que la pestaña, se ajustan de alto y se quitan con la ×
  // galería: 7 variantes con vista previa; pulsar una abre el widget con esa configuración
  await js(win, `document.querySelector('button[data-tab="widgets"]').click()`); await esp(500);
  if (await js(win, `document.querySelectorAll('.wg').length`) !== 51 || await js(win, `document.querySelectorAll('.wg-v .fr-g, .wg-v .barra').length`) < 3) fallos.push('galería: faltan tarjetas o vistas previas');
  await captura('panel-widgets-galeria', win);
  { // auditoría: cada una de las 45 variantes se abre y no debe cortar su contenido (a lo ancho) ni dejar elementos fuera del widget
    const vs = JSON.parse(await js(win, `JSON.stringify(WVARIANTES)`)); const cortes = [];
    for (const v of vs) {
      const id = nuevoWidget(v.tipo, v.cfg); await esp(1100); const w = widgets.get(id); if (!w || w.isDestroyed()) { cortes.push(v.nombre + ': no abre'); continue; }
      const r = await js(w, `(() => { const c = document.getElementById('w-c'), W = document.getElementById('w').getBoundingClientRect(); let fuera = 0; c.querySelectorAll('*').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && (b.right > W.right + 2 || b.left < W.left - 2)) fuera++; }); return { ax: c.scrollWidth - c.clientWidth, fuera }; })()`);
      if (r.ax > 2 || r.fuera) cortes.push(v.nombre + ' (ancho ' + r.ax + ', fuera ' + r.fuera + ')');
      if (process.env.HUMO_VARIANTES) await captura('var-' + v.nombre.replace(/[^a-z0-9]+/gi, '_'), w);
      ponerWidget(id, false); await esp(150);
    }
    if (cortes.length) fallos.push('variantes que cortan su contenido: ' + cortes.join(' | '));
  }
  await js(win, `document.querySelectorAll('.wg')[0].click()`); await esp(1200);
  if (!widgets.has('tiempo') || cfgWidget('tiempo').dias !== false || cfgWidget('tiempo').tam !== 'p') fallos.push('galería: pulsar una variante no abre el widget con su configuración');
  else if (await js(win, `document.querySelectorAll('.wg')[0].getAttribute('aria-pressed')`) !== 'true') fallos.push('galería: no marca la variante abierta');
  ponerWidget('tiempo', false); delete ajustes.widgets.tiempo.cfg; await esp(200);
  await js(win, `document.querySelector('button[data-tab="sistema"]').click()`); await esp(300); // la galería se vacía al salir de su pestaña
  ponerWidget('tiempo', true); ponerWidget('sistema', true); await esp(1200);
  const wt = widgets.get('tiempo'), ws = widgets.get('sistema');
  completa = true; aplicarCompleta(); await esp(200); // una app a pantalla completa los tapa, pero no los esconde
  if ([...widgets.values()].some(w => !w.isVisible())) fallos.push('pantalla completa: esconde los widgets');
  completa = false; aplicarCompleta(); await esp(100);
  { // Ctrl+Alt+J: poner escondidos oculta los widgets sin cerrarlos; devolver los enseña; también por el fichero compartido (ruta temporal)
    aplicarOcultos(true);
    if (!widgetsOcultos || [...widgets.values()].some(w => w.isVisible())) fallos.push('Ctrl+Alt+J: esconder no oculta los widgets');
    if (widgets.size < 2) fallos.push('Ctrl+Alt+J: esconder cierra widgets');
    aplicarOcultos(false);
    if (widgetsOcultos || [...widgets.values()].some(w => !w.isVisible())) fallos.push('Ctrl+Alt+J: devolver no enseña los widgets');
    Ocultos.escribir(true, 'humo'); await esp(900);
    if (!widgetsOcultos || [...widgets.values()].some(w => w.isVisible())) fallos.push('Ctrl+Alt+J: el fichero compartido no esconde los widgets');
    nuevoWidget('tiempo'); await esp(900); // sacar uno a mano con el estado escondido: escribe false y devuelve todos
    if (widgetsOcultos || Ocultos.leer() || [...widgets.values()].some(w => !w.isVisible())) fallos.push('Ctrl+Alt+J: sacar un widget a mano no devuelve los demás');
    abiertosDe('tiempo').filter(id => id !== 'tiempo').forEach(id => ponerWidget(id, false)); await esp(200);
  }
  if (!wt || !ws) fallos.push('widgets: no se abren');
  else {
    if (await n(wt, '.fr-g') !== 1) fallos.push('widget Tiempo: sin gráfico');
    if (await n(ws, '.barra') < 3) fallos.push('widget Sistema: faltan barras');
    if (wt.getBounds().height <= 100 || ws.getBounds().height <= 100) fallos.push('widgets: el alto no se ajusta al contenido');
    // tamaño a mano: arrastrar la esquina fija ancho y alto (se guardan); doble clic vuelve al automático
    await js(wt, `api.widgetTam(470, 420, true)`); await esp(250);
    if (Math.abs(wt.getBounds().width - 470) > 2 || Math.abs(wt.getBounds().height - 420) > 2 || ajustes.widgets.tiempo.ancho !== 470 || ajustes.widgets.tiempo.alto !== 420) fallos.push('widget Tiempo: el tamaño a mano no se aplica/guarda (' + wt.getBounds().width + '×' + wt.getBounds().height + ')');
    await js(wt, `document.getElementById('w-r').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await esp(500);
    if (ajustes.widgets.tiempo.ancho !== undefined || ajustes.widgets.tiempo.alto !== undefined || Math.abs(wt.getBounds().width - 380) > 2 || wt.getBounds().height === 420) fallos.push('widget Tiempo: el doble clic en la esquina no vuelve al tamaño automático (' + wt.getBounds().width + '×' + wt.getBounds().height + ')');
    // tirar del borde izquierdo/superior: cambia el tamaño y el borde contrario (derecho/inferior) se queda quieto
    { wt.setPosition(-20000, -20000); await esp(100); const b0 = wt.getBounds(); await js(wt, `api.widgetTam(-60, -40, true, 'nw')`); await esp(250); const b1 = wt.getBounds();
      if (Math.abs(b1.x + b1.width - b0.x - b0.width) > 2 || Math.abs(b1.y + b1.height - b0.y - b0.height) > 2 || Math.abs(b1.width - b0.width - 60) > 2) fallos.push('widget: el borde de arriba a la izquierda no ancla el contrario ' + JSON.stringify([b0, b1]));
      await js(wt, `api.widgetTam(10, 10, true)`); await esp(250); if (Math.abs(wt.getBounds().width - 160) > 2 || Math.abs(wt.getBounds().height - 80) > 2) fallos.push('widget: el tamaño mínimo no es 160×80 (' + wt.getBounds().width + '×' + wt.getBounds().height + ')');
      await js(wt, `document.getElementById('w-r').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`); await esp(400); }
    // varios del mismo tipo: duplicar crea otro con los mismos ajustes; la galería añade otro más; quitar una copia no toca al original
    await js(wt, `document.getElementById('w-d').click()`); await esp(900);
    { const copias = abiertosDe('tiempo').filter(id => id !== 'tiempo');
      if (copias.length !== 1 || JSON.stringify(cfgWidget(copias[0])) !== JSON.stringify(cfgWidget('tiempo'))) fallos.push('widget: duplicar no crea una copia igual (' + copias.length + ')');
      else if (await n(widgets.get(copias[0]), '.fr-g') !== 1) fallos.push('widget duplicado: sin gráfico');
      nuevoWidget('tiempo', { tam: 'p' }); await esp(900);
      if (abiertosDe('tiempo').length !== 3) fallos.push('widget: no se pueden tener 3 del mismo tipo');
      abiertosDe('tiempo').filter(id => id !== 'tiempo').forEach(id => ponerWidget(id, false)); await esp(200);
      if (abiertosDe('tiempo').length !== 1 || !widgets.has('tiempo') || Object.keys(ajustes.widgets).some(id => id.startsWith('tiempo-'))) fallos.push('widget: quitar las copias deja rastro o quita el original'); }
    await js(wt, `document.querySelector('.fr-b[data-d="1"]').click()`); await esp(150);
    if (await n(wt, '.fr-hoy') !== 1) fallos.push('widget Tiempo: las flechas de día no funcionan');
    await js(wt, `document.querySelector('.fr-b[data-d="-1"]').click()`); await esp(150); // de vuelta a hoy: el único texto del gráfico es el de «ahora»
    // configuración: tamaño grande (más ancho) y ocultar partes
    await js(wt, `document.getElementById('w-g').click()`); await esp(100);
    await js(wt, `document.querySelector('[data-tam=g]').click()`); await esp(300);
    if (Math.abs(wt.getBounds().width - 520) > 2 || (ajustes.widgets.tiempo.cfg || {}).tam !== 'g') fallos.push('widget Tiempo: el tamaño no cambia/guarda (' + wt.getBounds().width + ')');
    await js(wt, `document.querySelector('[data-niv=Mínimo]').click()`); await esp(200);
    if (await n(wt, '.dias') !== 0 || await n(wt, '.ahora') !== 0 || await n(wt, '.fr-g') !== 1) fallos.push('widget Tiempo: el nivel Mínimo no oculta partes');
    await js(wt, `document.querySelector('[data-niv=Completo]').click()`); await esp(150);
    await js(wt, `document.querySelector('[data-tam=m]').click()`); await esp(300);
    if (await n(wt, '.dias') !== 1 || await n(wt, '.det') < 1) fallos.push('widget Tiempo: el nivel Completo no muestra todo');
    await js(wt, `document.getElementById('w-g').click()`); await esp(100);
    await js(ws, `document.getElementById('w-g').click(); document.querySelector('[data-niv=Mínimo]').click()`); await esp(200);
    if (await n(ws, '.barra') !== 2) fallos.push('widget Sistema: el nivel Mínimo no deja CPU y RAM');
    await js(ws, `document.querySelector('[data-niv=Completo]').click(); document.getElementById('w-g').click()`); await esp(200);
    for (const est of ['consumo', 'cristal', 'fino', 'flotante', 'liquido', 'solido']) {
      await js(wt, `document.getElementById('w').dataset.estilo !== '${est}' && document.getElementById('w-e').click()`); await js(ws, `document.getElementById('w').dataset.estilo !== '${est}' && document.getElementById('w-e').click()`); await esp(300);
      await captura('widget-tiempo-' + est, wt); await captura('widget-sistema-' + est, ws);
    }
    if ((ajustes.widgets.tiempo || {}).estilo !== 'solido') fallos.push('widget: el estilo no se guarda');
    await js(wt, `document.getElementById('w-e').click()`); await esp(150); // vuelve a cristal
    await captura('widget-tiempo', wt); await captura('widget-sistema', ws);
    nativeTheme.themeSource = 'system'; await esp(400);
    // temas de contraste: por defecto 'auto' (en humo no se mide: claroscuro); cada tema cambia data-tema y se guarda; el selector del panel de ajustes los ofrece
    { const dt = w => js(w, `document.getElementById('w').dataset.tema`);
      if (temaDe('tiempo') !== 'auto' || await dt(wt) !== 'claroscuro') fallos.push('widget: el tema por defecto no es automático (claroscuro sin medir): ' + temaDe('tiempo') + '/' + await dt(wt));
      await js(wt, `document.getElementById('w-g').click()`); await esp(150);
      if (await js(wt, `document.querySelectorAll('#w-tema option').length`) !== 6) fallos.push('widget: el selector de tema no tiene las 6 opciones');
      if (!/Automático \(claroscuro\)/.test(await js(wt, `document.getElementById('w-g').title`))) fallos.push('widget: el título del botón no dice el tema efectivo');
      for (const t of ['claro', 'oscuro', 'claroscuro', 'velado', 'contraste']) {
        await js(wt, `api.widgetTema('${t}')`); await js(ws, `api.widgetTema('${t}')`); await esp(250);
        if (await dt(wt) !== t || temaDe('tiempo') !== t || (ajustes.widgets.tiempo || {}).tema !== t) fallos.push('widget: el tema ' + t + ' no se aplica/guarda (' + await dt(wt) + ')');
        if (t === 'claroscuro' && !(await js(wt, `getComputedStyle(document.querySelector('.fr-t')).strokeWidth`)).startsWith('3')) fallos.push('widget: el claroscuro no contornea el texto SVG');
        await captura('widget-tiempo-tema-' + t, wt); await captura('widget-sistema-tema-' + t, ws);
      }
      await js(wt, `api.widgetTema('inventado')`); await esp(100); if (temaDe('tiempo') !== 'contraste') fallos.push('widget: acepta un tema inválido');
      await js(wt, `api.widgetTema('auto')`); await js(ws, `api.widgetTema('auto')`); await esp(250);
      if (temaDe('tiempo') !== 'auto' || await dt(wt) !== 'claroscuro') fallos.push('widget: volver a automático falla');
      await js(wt, `document.getElementById('w-g').click()`); }
    await js(wt, `document.getElementById('w-x').click()`); await esp(300);
    if (widgets.has('tiempo')) fallos.push('widget Tiempo: la × no lo quita');
    { // «como Windows»: la ventana de Sistema se mueve y reescala ×1,2 sin que el usuario haga nada -> recolocarWidgets la devuelve y ajustes no cambia
      const a = screen.getPrimaryDisplay().workArea; ponGw('sistema', { x: a.x + 100, y: a.y + 100 });
      const bw = ws.getBounds(), antes = JSON.stringify(ajustes.widgets.sistema);
      ws.setBounds({ x: a.x + 500, y: a.y + 400, width: Math.round(bw.width * 1.2), height: Math.round(bw.height * 1.2) }); await esp(150);
      recolocarWidgets(true); await esp(150);
      const b2 = ws.getBounds();
      if (Math.abs(b2.x - (a.x + 100)) > 2 || Math.abs(b2.y - (a.y + 100)) > 2 || Math.abs(b2.width - anchoWidget('sistema')) > 2) fallos.push('widget: recolocarWidgets no devuelve la ventana a lo guardado ' + JSON.stringify(b2));
      if (JSON.stringify(ajustes.widgets.sistema) !== antes) fallos.push('widget: recolocarWidgets cambió ajustes');
      delete ajustes.widgets.sistema.x; delete ajustes.widgets.sistema.y; }
    ponerWidget('sistema', false); await esp(200);
    // widget Agenda: modo eventos (lista) y modo horas (línea de tiempo) con datos inventados
    {
      const d = new Date(), previo = cache.correo, hh = Math.min(d.getHours(), 22); // eventos desde esta hora, para que caigan dentro de la línea de tiempo
      const f = (h, mi) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi); const p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:00`; };
      enviar('correo', { ok: true, dias: 14, correos: [], categorias: [], agenda: [
        { titulo: 'Reunión', inicio: f(hh, 0), fin: f(23, 59), todoDia: false, lugar: 'Sala 2', categoria: 'Trabajo', color: '#4a9eff', id: 'x1' },
        { titulo: 'Solapado', inicio: f(hh, 30), fin: f(23, 59), todoDia: false, lugar: '', categoria: '', color: null, id: 'x2' },
        { titulo: 'Festivo', inicio: f(0, 0), fin: f(0, 0), todoDia: true, lugar: '', categoria: '', color: '#ff9500', id: 'x3' }] });
      ponerWidget('agenda', true, { tam: 'm', modo: 'eventos', ndias: 3, todo: true, lugar: true }); await esp(900);
      const wa = widgets.get('agenda');
      if (!wa) fallos.push('widget Agenda: no se abre');
      else {
        if (await n(wa, '.wev') < 2) fallos.push('widget Agenda: el modo eventos no pinta eventos');
        await captura('widget-agenda-eventos', wa);
        ponerWidget('agenda', true, { tam: 'm', modo: 'horas', h0: Math.max(0, hh - 1), h1: Math.min(24, Math.max(0, hh - 1) + 6), todo: true, lugar: false, ndias: 3 }); await esp(900);
        if (await n(wa, '.wh-b') < 2 || await n(wa, '.wchip') !== 1) fallos.push('widget Agenda: el modo horas no pinta bloques');
        await captura('widget-agenda-horas', wa);
        ponerWidget('agenda', true, { tam: 'm', modo: 'horas', horiz: true, h0: Math.max(0, hh - 1), h1: Math.min(24, Math.max(0, hh - 1) + 6), todo: true, lugar: false, ndias: 3 }); await esp(900);
        if (await n(wa, '.wh.hz .wh-b') < 2) fallos.push('widget Agenda: el modo horas en horizontal no pinta bloques');
        if (await wa.webContents.executeJavaScript("(() => { const r = [...document.querySelectorAll('.wh.hz .wh-b')].map(b => b.getBoundingClientRect()); return r.some(q => q.width < 8 || q.height < 8); })()")) fallos.push('widget Agenda: bloques del horario horizontal sin tamaño');
        await captura('widget-agenda-horas-horizontal', wa);
        ponerWidget('agenda', true, { tam: 'p', modo: 'horas', horiz: true, h0: Math.max(0, hh - 1), h1: Math.min(24, Math.max(0, hh - 1) + 6), todo: true, lugar: false, ndias: 3 }); await esp(900);
        await captura('widget-agenda-horas-horizontal-p', wa);
        ponerWidget('agenda', true, { tam: 'm', modo: 'reloj' }); await esp(900);
        if (await n(wa, '.va-reloj') !== 1) fallos.push('widget Agenda: el modo reloj no pinta la hora');
        await captura('widget-agenda-reloj', wa);
        ponerWidget('agenda', true, { tam: 'm', modo: 'cuentas', n: 3 }); await esp(900);
        if (await n(wa, '.va-card') < 1) fallos.push('widget Agenda: el modo cuentas atrás no pinta tarjetas');
        await captura('widget-agenda-cuentas', wa);
        ponerWidget('agenda', true, { tam: 'm', modo: 'mes' }); await esp(900);
        if (await n(wa, '.va-mc') < 28) fallos.push('widget Agenda: el modo mes no pinta el calendario');
        await captura('widget-agenda-mes', wa);
        ponerWidget('agenda', true, { tam: 'g', modo: 'semanah', h0: Math.max(0, hh - 1), h1: Math.min(24, Math.max(0, hh - 1) + 8) }); await esp(900);
        if (await n(wa, '.va-hc') !== 7) fallos.push('widget Agenda: el modo semana en horas no pinta 7 columnas');
        await captura('widget-agenda-semanah', wa);
      }
      ponerWidget('agenda', false); await esp(200);
      enviar('correo', previo); // deja los datos de la prueba como estaban
    }
    if (widgets.size) fallos.push('widgets: quedan abiertos');
  }
  // varias ciudades: buscar «Alcalá», añadirla, cambiar de ciudad con las pestañitas y quitarla
  if (await n(win, '.ciu') !== 0) fallos.push('ciudades: con una sola no debería haber pestañitas');
  await js(win, `document.getElementById('ci-abrir').click()`);
  await js(win, `(t => { t.value = 'Alcalá'; })(document.getElementById('ci-texto')); document.getElementById('ci-form').requestSubmit()`); await esp(400);
  if (await n(win, '.ci-op') !== 2) fallos.push('ciudades: la búsqueda no da resultados');
  await js(win, `document.querySelector('.ci-op').click()`); await esp(400);
  if (await n(win, '.ciu-n') !== 2) fallos.push('ciudades: no se añade la ciudad');
  if (!/Alcal/.test(await js(win, `document.querySelector('.ciu.on .ciu-n')?.textContent || ''`))) fallos.push('ciudades: la nueva no queda elegida');
  await captura('panel-tiempo-ciudades', win);
  await js(win, `document.querySelector('.ciu:not(.on) .ciu-n').click()`); await esp(150);
  if (!/Madrid/.test(await js(win, `document.querySelector('.ciu.on .ciu-n')?.textContent || ''`))) fallos.push('ciudades: no cambia de ciudad');
  await js(win, `document.querySelector('.ciu:not(.on) .ciu-n').click()`); await esp(150);
  await js(win, `document.querySelector('.ciu.on .ciu-q').click()`); await esp(400);
  if (await n(win, '.ciu') !== 0) fallos.push('ciudades: no se quita');
  // nuevo: borrar un evento de la agenda (con confirmación), marcar todo el buzón y la página de notas
  await js(win, `document.querySelector('button[data-tab="agenda"]').click()`); await esp(300);
  const evAntes = await n(win, '.evento');
  // editar: lápiz del primer evento con hora -> formulario precargado, cambiar título y 15 min, guardar
  await js(win, `[...document.querySelectorAll('#agenda .evento')].find(e => e.querySelector('.h').textContent !== 'Todo el día').querySelector('.editar-ev').click()`); await esp(200);
  if (await js(win, `document.getElementById('ev-crear').textContent`) !== 'Guardar cambios') fallos.push('editar evento: el formulario no pasa a modo edición');
  await js(win, `(() => { \document.querySelector('.ev-\dur[\data-m="15"]').click(); const t = \document.getElementByI\d('ev-texto'); t.value = 'E\dita\do humo ' + t.value.match(/\\d{1,2}:\\d{2}/)[0]; t.\dispatchEvent(new Event('input')); })()`);
  await js(win, `document.getElementById('ev-crear').click()`); await esp(400);
  if (!await js(win, `[...document.querySelectorAll('#agenda .evento .tt')].some(t => t.textContent.startsWith('Editado humo'))`)) fallos.push('editar evento: el cambio no sale en la agenda');
  await js(win, `document.querySelector('#agenda .borrar-ev').click()`); await esp(200);
  if (!await n(win, '.ev-conf')) fallos.push('borrar evento: no aparece la confirmación');
  await js(win, `document.querySelector('.ev-conf [data-act="una"]').click()`); await esp(600);
  if (await n(win, '.evento') !== evAntes - 1) fallos.push('borrar evento: no desaparece de la agenda');
  await js(win, `document.querySelector('button[data-tab="correo"]').click()`); await esp(300);
  await js(win, `document.getElementById('c-buzon').click()`); await esp(300);
  if (!/3 correos/.test(await js(win, `document.getElementById('c-conf-t').textContent`))) fallos.push('buzón: no pregunta cuántos correos');
  await js(win, `document.getElementById('c-conf-ok').click()`); await esp(500);
  if (await n(win, '.fila-correo.nl') !== 0) fallos.push('buzón: quedan correos sin leer');
  await js(win, `document.querySelector('button[data-tab="notas"]').click()`); await esp(300);
  await js(win, `(t => { t.value = 'Nota de prueba'; t.dispatchEvent(new Event('input')); document.getElementById('nt-form').requestSubmit(); })(document.getElementById('nt-texto'))`); await esp(300);
  if (await n(win, '.nt-fila') !== 1) fallos.push('notas: no se añade la nota');
  await captura('panel-notas-nueva', win);
  // tablas dentro de una nota: abrir, «+ Tabla», escribir en una celda, guardar y que quede como Markdown
  await js(win, `document.querySelector('.nt-tit').click()`); await esp(200);
  await js(win, `document.querySelector('[data-act="t-nueva"]').click()`); await esp(200);
  if (await n(win, '.nt-tabla .nt-cel') !== 6) fallos.push('notas: «+ Tabla» no crea la cuadrícula 2×2 con cabecera');
  else {
    await js(win, `(c => { c.value = 'Pieza'; c.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('.nt-tabla .nt-cel'))`); await esp(100);
    await js(win, `document.querySelector('[data-act="t-fila"]').click()`); await esp(200);
    if (await n(win, '.nt-tabla .nt-cel') !== 8 || await js(win, `document.querySelector('.nt-tabla .nt-cel').value`) !== 'Pieza') fallos.push('notas: «+ Fila» pierde lo escrito o no añade la fila');
    await js(win, `document.querySelector('[data-act="guardar"]').click()`); await esp(300);
    await js(win, `document.querySelector('.nt-tit').click()`); await esp(200);
    if (await n(win, '.nt-tabla .nt-cel') !== 8) fallos.push('notas: la tabla no se guarda en la nota');
    await js(win, `document.querySelector('[data-act="cancelar"]').click()`); await esp(200);
  }
  // clic en una burbuja del widget abre esa nota en el panel
  ponerWidget('notas', true, { tam: 'm', vista: 'burbujas', nueva: false }); await esp(900);
  { const wb = widgets.get('notas');
    if (!wb) fallos.push('widget Notas (burbujas): no se abre');
    else {
      if (await n(wb, '.wb-b') < 1) fallos.push('widget Notas (burbujas): no pinta burbujas');
      else { const notasAntes = await js(win, `api.notasLeer().then(l => JSON.stringify(l))`);
        await js(wb, `(b => { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); document.getElementById('w').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 })); })(document.querySelector('.wb-b'))`); await esp(1500);
        if (!notasWin || notasWin.isDestroyed()) fallos.push('widget Notas (burbujas): el clic no abre la ventana de Notas');
        else {
          if (await n(notasWin, '#b-svg .wb-b') < 1 || await n(notasWin, '.fila') < 1) fallos.push('ventana Notas: no pinta árbol y burbujas');
          if (await n(notasWin, '#edit .nt-titulo') !== 1) fallos.push('ventana Notas: el clic no abre la nota en el editor');
          else {
            const celAntes = await n(notasWin, '.nt-cel');
            await js(notasWin, `document.querySelector('[data-act="t-nueva"]').click()`); await esp(200);
            await js(notasWin, `(c => { c.value = 'Pieza'; c.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector('.nt-tabla:last-of-type .nt-cel'))`); await esp(900);
            if (await n(notasWin, '.nt-cel') !== celAntes + 6) fallos.push('ventana Notas: «+ Tabla» no crea la cuadrícula (' + await js(notasWin, `document.querySelectorAll('.nt-cel').length + '|' + document.querySelectorAll('.nt-bt').length + '|' + document.getElementById('edit').innerText.slice(0,80)`) + ')');
            const guardadas = await js(win, `api.notasLeer().then(l => JSON.stringify(l))`);
            if (!String(guardadas).includes('Pieza')) fallos.push('ventana Notas: la tabla no se guarda sola');
            await js(notasWin, `document.getElementById('n-nueva').click()`); await esp(300);
            if (await n(notasWin, '.fila') !== 2 || await n(notasWin, '.fila.sel') !== 1) fallos.push('ventana Notas: «+ Nota» no crea y selecciona una nota');
          }
          await captura('ventana-notas', notasWin); notasWin.destroy(); notasWin = null;
        }
        await js(win, `api.notasGuardar(${notasAntes})`); await esp(300); }
    }
    ponerWidget('notas', false); await esp(200); }
  await js(win, `document.querySelector('button[data-tab="notas"]').click()`); await esp(200);
  await js(win, `document.querySelector('[data-act="cancelar"]')?.click()`); await esp(200); // cierra la nota que abrió la burbuja
  // widget de Notas: pinta la lista, y una nota escrita en él (Intro) llega al panel
  ponerWidget('notas', true, { tam: 'm', fecha: true, nueva: true }); await esp(900);
  { const wn = widgets.get('notas');
    if (!wn) fallos.push('widget Notas: no se abre');
    else {
      if (!(await js(wn, `document.getElementById('w-c').textContent.includes('Nota de prueba')`))) fallos.push('widget Notas: no enseña la nota');
      await captura('widget-notas', wn);
      await js(wn, `(t => { t.value = 'Nota desde el widget'; t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })(document.getElementById('wn-texto'))`); await esp(500);
      if (await n(win, '.nt-fila') !== 2) fallos.push('widget Notas: la nota escrita no llega al panel');
      if (await n(wn, '.wn-nota') !== 2) fallos.push('widget Notas: no se actualiza tras añadir');
      await js(wn, `document.querySelector('.wn-nota').click()`); await esp(200); // editar en el propio widget: clic abre el cuadro, Intro guarda
      if (await n(wn, '#wn-edit') !== 1) fallos.push('widget Notas: el clic no abre la edición');
      else { await js(wn, `(t => { t.value = 'Editada en el widget'; t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })(document.getElementById('wn-edit'))`); await esp(500);
        if (!(await js(wn, `document.getElementById('w-c').textContent.includes('Editada en el widget')`)) || await n(wn, '#wn-edit') !== 0) fallos.push('widget Notas: la edición no se guarda'); }
    }
    ponerWidget('notas', false); await esp(200); }
  // widget de Tareas: añadir una (Intro), marcarla (sale tachada) y verlo en el widget
  ponerWidget('tareas', true, { tam: 'm', hechas: true, nueva: true }); await esp(900);
  { const wt = widgets.get('tareas');
    if (!wt) fallos.push('widget Tareas: no se abre');
    else {
      await js(wt, `(t => { t.value = 'Tarea de prueba'; t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })(document.getElementById('wt-texto'))`); await esp(500);
      if (await n(wt, '.wt-f') !== 1) fallos.push('widget Tareas: no se añade la tarea');
      await js(wt, `document.querySelector('.wt-c').click()`); await esp(500);
      if (await n(wt, '.wt-f.hecha') !== 1 || !(await js(wt, `getComputedStyle(document.querySelector('.wt-f.hecha .wt-t')).textDecorationLine === 'line-through'`))) fallos.push('widget Tareas: la tarea marcada no sale tachada');
      // editar: clic en el texto abre nombre y fecha; Intro guarda los dos
      await js(wt, `document.querySelector('.wt-t').click()`); await esp(200);
      if (!(await js(wt, `!!document.querySelector('.wt-ed #wt-edit') && !!document.querySelector('.wt-ed .wt-edf')`))) fallos.push('widget Tareas: clic en la tarea no abre la edición');
      await captura('widget-tareas-editar', wt);
      await js(wt, `(() => { document.getElementById('wt-edit').value = 'Tarea editada'; document.querySelector('.wt-edf').value = '2030-01-15'; document.getElementById('wt-edit').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); })()`); await esp(600);
      if (!(await js(wt, `!document.querySelector('.wt-ed') && document.querySelector('.wt-t').textContent === 'Tarea editada' && document.querySelector('.wt-fe').dataset.fecha === '2030-01-15'`))) fallos.push('widget Tareas: la edición no guarda nombre y fecha');
      await captura('widget-tareas', wt);
    }
    ponerWidget('tareas', false); await esp(200); }
  // widget de Hábitos: N filas × 7 círculos; clic en el de hoy = hecho, otra vez lo quita; clic derecho = saltado (mismos IPC habitos:* que la pestaña)
  ponerWidget('habitos', true, { tam: 'm', racha: true }); await esp(900);
  { const wh = widgets.get('habitos');
    if (!wh) fallos.push('widget Hábitos: no se abre');
    else {
      const nh = await n(wh, '.hb-tr'), nd = await n(wh, '.hb-tr .hb-d');
      if (nh !== 3 || nd !== 21) fallos.push('widget Hábitos: ' + nh + ' filas y ' + nd + ' cuadrados (esperados 3 y 21: 3 atrás, hoy y 3 adelante)');
      if (await n(wh, 'button.hb-hoy') !== 3) fallos.push('widget Hábitos: hoy no está resaltado en cada fila');
      if (!(await n(wh, '.hb-ok') > 0 && await n(wh, '.hb-skip') > 0 && await n(wh, '.hb-notoca') > 0 && await n(wh, '.hb-pendiente') > 0)) fallos.push('widget Hábitos: faltan estados (hecho, saltado, no toca o pendiente)');
      if (!(await js(wh, `document.getElementById('w-c').textContent.includes('Beber agua') && /Racha \\d/i.test(document.querySelector('.hb-racha').getAttribute('aria-label'))`))) fallos.push('widget Hábitos: falta el nombre o la racha');
      await captura('widget-habitos', wh);
      const hoyW = `.hb-tr[data-h="hh-cada"] .hb-d.hb-hoy`, estW = () => js(wh, `(b => b ? b.className.match(/hb-(ok|skip|fallo|pendiente|notoca)/)[1] : 'sin botón')(document.querySelector('${hoyW}'))`);
      const e0 = await estW(); if (e0 !== 'pendiente') fallos.push('widget Hábitos: hoy empieza ' + e0 + ' (esperado pendiente)');
      await js(wh, `document.querySelector('${hoyW}').click()`); await esp(500);
      if (await estW() !== 'ok') fallos.push('widget Hábitos: el clic en hoy no lo marca hecho');
      await captura('widget-habitos-hecho', wh);
      await js(wh, `document.querySelector('${hoyW}').click()`); await esp(500);
      if (await estW() !== 'pendiente') fallos.push('widget Hábitos: repetir el clic no lo quita');
      await js(wh, `document.querySelector('${hoyW}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`); await esp(500);
      if (await estW() !== 'skip') fallos.push('widget Hábitos: el clic derecho no salta hoy');
      if (await js(wh, `document.getElementById('w-cfg').hidden`) !== true) fallos.push('widget Hábitos: el clic derecho sobre un círculo abre los ajustes');
      await js(wh, `document.querySelector('${hoyW}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`); await esp(400); // deja hoy como estaba
      await js(wh, `document.querySelector('.hb-tr[data-h="hh-diaria"] td:last-child .hb-d').click()`); await esp(500); // un día futuro no se completa: sale el motivo
      if (!(await js(wh, `!!document.querySelector('.hb-aviso') && document.querySelector('.hb-aviso').textContent.length > 0`))) fallos.push('widget Hábitos: sin motivo al completar un día futuro');
      if (await n(win, '#hb-lista .hb-fila') !== 3) fallos.push('widget Hábitos: la pestaña ya no tiene sus filas');
    }
    ponerWidget('habitos', false); await esp(200); }
  // widget Juego y sus dos tarjetas: partida inventada que acaba ahora; se pone límite desde la tarjeta y se comprueba el aviso de pasado
  { const f = path.join(app.getPath('userData'), 'uso', diaUso(Date.now()) + '.jsonl'), t = Date.now();
    fs.appendFileSync(f, JSON.stringify({ i: Math.max(new Date().setHours(0, 0, 0, 0), t - 125 * 6e4), f: t, n: 'a', exe: 'inventado.exe', d: 'inventado', j: 'Juego Inventado' }) + '\n');
    ponerWidget('juego', true, { tam: 'm', semana: true, juegos: true, ajustar: true }); await esp(900);
    const wj = widgets.get('juego'), txt = w => js(w, `document.body.textContent`);
    if (!/Juego Inventado/.test(await txt(wj)) || !/Límite sin poner/.test(await txt(wj))) fallos.push('widget Juego: falta el juego o el estado sin límite');
    let av = avisoJuego('limite'); await esp(900); await captura('aviso-juego-limite', av);
    const cabe = w => js(w, `(e => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)(document.getElementById('aj'))`), iHoy = (new Date(t).getDay() + 6) % 7;
    if (await n(av, '.jg-b') !== 14 || !await cabe(av)) fallos.push('aviso de límite: faltan días o no cabe');
    await js(av, `(() => { for (let i = 0; i < 3; i++) document.querySelector('.jg-b[data-dia="${iHoy}"][data-s="-1"]').click(); document.querySelector('[data-a=guardar]').click(); })()`); await esp(600);
    if (!av.isDestroyed() || JSON.stringify(leerJuego().plan) !== JSON.stringify([0, 1, 2, 3, 4, 5, 6].map(i => i === iHoy ? 30 : 120))) fallos.push('aviso de límite: no guarda las horas de cada día o no se cierra');
    if (!/de más|alcanzado/.test(await txt(wj)) || await n(wj, '.jg-f > progress.alto') !== 1 || await n(wj, '.jg-d.hoy.pasado') !== 1) fallos.push('widget Juego: no marca que se ha pasado');
    await captura('widget-juego', wj);
    av = avisoJuego('dia'); await esp(900); await captura('aviso-juego-pasado', av);
    if (!/Te has pasado/.test(await txt(av)) || !await cabe(av)) fallos.push('aviso de pasado: no sale o no cabe');
    await js(wj, `document.querySelector('.jg-b[data-s="1"]').click()`); await esp(400);
    if (leerJuego().limites['d' + diaUso(t)] !== 60 || leerJuego().plan[iHoy] !== 30) fallos.push('widget Juego: el botón + no sube solo el límite de hoy');
    av.destroy();
    // móvil: uso inventado leído como en la app (a medias se conserva lo bueno) y un límite puesto desde la tarjeta sin tocar el plan del PC
    const dm = path.join(app.getPath('userData'), 'movil'); fs.mkdirSync(dm, { recursive: true });
    const fu = path.join(dm, 'uso-movil.json'), apm = (p, d, m, j) => ({ p: 'inventada.' + p, d, m, ...(j ? { j } : {}) }), apig = m => ({ p: 'com.instagram.android', d: 'Instagram', m });
    const semana = Object.fromEntries(Array.from({ length: iHoy }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - iHoy + i); return [diaUso(d.getTime()), [apig([38, 71, 24, 55, 90, 47][i])]]; })); // de lunes a ayer
    fs.writeFileSync(fu, JSON.stringify({ v: 1, t: Date.now(), dias: { ...semana, [diaUso(Date.now())]: [apig(52), apm('juego', 'Gemas Inventadas', 34, true), apm('chat', 'Charla Inventada', 21)] } }));
    if (!cargarUsoMovil(dm)) fallos.push('móvil: no lee uso-movil.json');
    fs.writeFileSync(fu, '{"v":1,"t":'); if (cargarUsoMovil(dm) || !leerUsoMovil()) fallos.push('móvil: un fichero a medias borra lo bueno');
    enviar('juego', resumenJuego()); await esp(600);
    const planPC = JSON.stringify(leerJuego()), deIg = () => leerLimitesMovil().find(x => x.id === IG), hoyIg = () => { const l = deIg(); return l && l.dias && l.dias[diaUso(Date.now())]; };
    if (!/INSTAGRAM/.test(await txt(wj)) || /MÓVIL|Gemas Inventadas/.test(await txt(wj)) || await n(wj, '.jg-mv .jg-d') !== 7 || await n(wj, '.jg-mv .jg-b') !== 2) fallos.push('widget Juego: falta el bloque Instagram o sobra la lista del móvil');
    av = avisaInstagram(resumenJuego(), Date.now()); await esp(900);
    const cifras = () => js(av, `[...document.querySelectorAll('.jg-d b')].map(x => x.textContent).join()`), ir = p => js(av, `document.querySelector('.aj-n[data-p="${p}"]').click()`);
    if (!av || !/Instagram/.test(await txt(av)) || await cifras() !== Array(7).fill('1:00').join() || !await cabe(av) || !fs.existsSync(IG_F())) fallos.push('tarjeta de Instagram: no sale, no propone 1 h o no cabe');
    await captura('aviso-instagram-limite', av);
    await ir(-1); await ir(1); await esp(300);
    if (await cifras() !== Array(7).fill('1:00').join()) fallos.push('tarjeta de Instagram: al volver con ‹ › no propone 1 h');
    await js(av, `document.querySelector('[data-a=guardar]').click()`); await esp(600);
    if (leerLimitesMovil().length !== 1 || !deIg() || deIg().plan.join() !== Array(7).fill(60).join() || !deIg().mod || JSON.stringify(leerJuego()) !== planPC) fallos.push('tarjeta de Instagram: no guarda el límite o toca el del PC');
    await js(wj, `document.querySelector('.jg-b[data-app][data-s="-1"]').click()`); await esp(400);
    if (hoyIg() !== 45 || deIg().plan[iHoy] !== 60 || JSON.stringify(leerJuego()) !== planPC || !/7 min de más/.test(await txt(wj))) fallos.push('widget Juego: el − de Instagram no baja solo su límite de hoy');
    await js(wj, `document.querySelector('.jg-plan[data-app]').click()`); await esp(900);
    if (!avisoW || avisoW.isDestroyed() || !/en Instagram/.test(await txt(avisoW))) fallos.push('widget Juego: «Horas por día» de Instagram no abre su tarjeta');
    await captura('widget-juego', wj);
    av = avisoJuego('dia', IG); await esp(900); await captura('aviso-instagram-pasado', av);
    if (!/Instagram · hoy llevas 52 min de 45 min/.test(await txt(av)) || !await cabe(av)) fallos.push('aviso de Instagram pasado: no sale o no cabe');
    await js(av, `document.querySelector('[data-a=mas]').click()`); await esp(600);
    if (!av.isDestroyed() || hoyIg() !== 82 || deIg().plan[iHoy] !== 60 || JSON.stringify(leerJuego()) !== planPC) fallos.push('aviso de Instagram pasado: «+30 min» no amplía solo el suyo');
    await js(wj, `document.querySelector('.jg-b[data-app][data-s="1"]').click()`); await esp(400);
    if (hoyIg() !== 90) fallos.push('widget Juego: el + de Instagram no sube 15 min');
    ponerWidget('juego', false); await esp(200); }
  // widget Lectura: el botón empieza y termina (en la prueba no se lanza el script que minimiza)
  { ponerWidget('lectura', true, { tam: 'm', apps: true }); await esp(900);
    const wl = widgets.get('lectura'), pul = () => js(wl, `document.querySelector('.lc-b').getAttribute('aria-pressed')`);
    if (await n(wl, '.lc-a') !== 3 || await pul() !== 'false') fallos.push('widget Lectura: faltan las 3 apps o nace encendido');
    await captura('widget-lectura', wl);
    await js(wl, `document.querySelector('.lc-b').click()`); await esp(300);
    if (await pul() !== 'true' || !/Leyendo/.test(await js(wl, `document.body.textContent`))) fallos.push('widget Lectura: el botón no empieza');
    await captura('widget-lectura-on', wl);
    await js(wl, `document.querySelector('.lc-b').click()`); await esp(300);
    if (await pul() !== 'false') fallos.push('widget Lectura: el botón no termina');
    ponerWidget('lectura', false); await esp(200); }
  // widget Plan (datos inventados): sin plan, la sesión de hoy, «Hecho», «Deshacer» y «Hoy no puedo», y que se guarde
  { pintarPlan(); ponerWidget('plan', true, { tam: 'm' }); await esp(900);
    const wp = widgets.get('plan'), txtP = () => js(wp, `document.getElementById('w-c').textContent`), pulsa = async k => { await js(wp, `document.querySelector('[data-pl=${k}]').click()`); await esp(300); };
    if (!/plan\.json/.test(await txtP())) fallos.push('widget Plan: sin plan no lo dice');
    escribirJson(rutaPlan('plan.json'), { titulo: 'Plan de italiano', bloques: { a: 'Gramática' }, dias: [1, 2, 3, 4, 5, 6, 7], sesiones: ['Presente de los verbos regulares', 'Artículos y plurales', 'Pedir en un restaurante', 'Pasado próximo'].map((titulo, i) => ({ id: 's' + i, bloque: 'a', min: 40, titulo, pasos: ['Leer la lección ' + (i + 1), 'Hacer diez frases sin mirar'], hecho: 'escribes cinco frases seguidas sin fallos.', url: 'https://ejemplo.test/' + i })) });
    pintarPlan(); await esp(1200);
    if (!/0 de 4/.test(await txtP()) || !/Presente de los verbos/.test(await txtP()) || await n(wp, '.pl-p li') !== 2) fallos.push('widget Plan: no enseña la sesión de hoy');
    await captura('widget-plan', wp);
    await pulsa('hecho');
    if (!/1 de 4/.test(await txtP()) || !/Lo de hoy ya está/.test(await txtP()) || !Plan.sanearMarcas(leerPlanF('plan_marcas.json')).hechas.s0) fallos.push('widget Plan: «Hecho» no marca o no guarda');
    await esp(900); await captura('widget-plan-hecho', wp);
    await pulsa('deshacer'); if (!/0 de 4/.test(await txtP())) fallos.push('widget Plan: «Deshacer» no quita la marca');
    await pulsa('salto'); if (!/Hoy no puedes · siguiente, mañana/.test(await txtP())) fallos.push('widget Plan: «Hoy no puedo» no la pasa a mañana');
    await pulsa('salto'); ponerWidget('plan', false); await esp(200); ponerWidget('plan', true, { tam: 'p', pasos: false, sig: false }); await esp(1500);
    const wq = widgets.get('plan'); if (await n(wq, '.pl-p') !== 0 || await n(wq, '.pl-b') !== 3 || await js(wq, `[...document.querySelectorAll('.pl-b')].some(b => b.scrollWidth > b.clientWidth) || document.getElementById('w-c').scrollWidth > document.getElementById('w-c').clientWidth`)) fallos.push('widget Plan: en pequeño no caben los botones');
    await captura('widget-plan-pequeno', wq);
    ponerWidget('plan', false); await esp(200); }
  // widgets mini: 'paraguas' y 'semana' pintan su cuadro
  for (const q of ['paraguas', 'semana']) {
    ponerWidget('mini', true, { tam: 'm', que: q }); await esp(900);
    const wm = widgets.get('mini');
    if (!wm) { fallos.push('widget Mini ' + q + ': no se abre'); continue; }
    if (await n(wm, '.mini-' + q + ' .mini-big') !== 1 || !(await js(wm, `document.querySelector('.mini-big').textContent.trim().length > 0`))) fallos.push('widget Mini ' + q + ': no pinta nada');
    await captura('widget-mini-' + q, wm); ponerWidget('mini', false); await esp(200);
  }
  // widget de Alarmas = eventos de Outlook con etiqueta alarma/atención (como el móvil): solo salen esos, en tarjetas, sin campo ni ×
  { const previo = cache.correo, iso = ms => { const x = new Date(ms), p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:00`; }, t = Date.now(), dd = 864e5;
    enviar('correo', { ok: true, dias: 14, correos: [], categorias: [], agenda: [
      { titulo: 'Entrega etiquetada', inicio: iso(t + 3 * dd), fin: iso(t + 3 * dd + 36e5), todoDia: false, lugar: '', categoria: 'Alarma', color: '#d71921', id: 'a1' },
      { titulo: 'Cita con atención', inicio: iso(t + 6 * dd), fin: iso(t + 6 * dd + 36e5), todoDia: false, lugar: '', categoria: 'Atención urgente', color: '#ffd21a', id: 'a2' },
      { titulo: 'Clase sin etiqueta', inicio: iso(t + 2 * dd), fin: iso(t + 2 * dd + 36e5), todoDia: false, lugar: '', categoria: 'Clase', color: '#3d8bff', id: 'a3' }] });
    ponerWidget('alarmas', true, { tam: 'm', n: 8 }); await esp(900);
    const wa = widgets.get('alarmas');
    if (!wa) fallos.push('widget Alarmas: no se abre');
    else {
      if (await n(wa, '.wa-f') !== 2) fallos.push('widget Alarmas: deben salir 2 filas (las de etiqueta), salen ' + await n(wa, '.wa-f'));
      if (!(await js(wa, `(t => t.includes('Entrega etiquetada') && t.includes('Cita con atención') && !t.includes('Clase sin etiqueta') && !t.includes('Reunión'))(document.getElementById('w-c').textContent)`))) fallos.push('widget Alarmas: no filtra por etiqueta');
      if (await n(wa, '.wa-x, #wa-texto') !== 0) fallos.push('widget Alarmas: no debe llevar × ni campo');
      await captura('widget-alarmas', wa);
    }
    ponerWidget('alarmas', false); await esp(200); enviar('correo', previo); }
  console.log(fallos.length ? 'HUMO FALLA\n' + fallos.join('\n') : 'HUMO OK · capturas en ' + salida);
  app.exit(fallos.length ? 1 : 0);
}
