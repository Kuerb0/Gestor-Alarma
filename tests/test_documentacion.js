// Estructura de la documentación: CLAUDE.md corto con índice de docs/, un README con flujograma en cada carpeta,
// nada privado en los .md y package.json que solo llama a ficheros que existen.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const raiz = path.join(__dirname, '..');
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const versionados = execFileSync('git', ['ls-files'], { cwd: raiz, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean)
  .filter(f => fs.existsSync(path.join(raiz, f)));

// 1. CLAUDE.md: tamaño, línea «para humanos», sin @imports, índice completo de docs/
const claude = leer('CLAUDE.md');
const bytes = Buffer.byteLength(claude, 'utf8');
assert.ok(bytes >= 3000 && bytes <= 6000, `CLAUDE.md debe pesar 3000-6000 B (pesa ${bytes})`);
assert.ok(/README[\s\S]{0,40}para humanos/i.test(claude), 'CLAUDE.md debe decir que los README y flujogramas son para humanos');
assert.ok(!/^\s*@\S+/m.test(claude), 'CLAUDE.md no debe usar @imports');
const docs = fs.readdirSync(path.join(raiz, 'docs')).filter(f => f.endsWith('.md') && f !== 'README.md');
assert.ok(docs.length >= 5, 'faltan documentos en docs/');
for (const d of docs) assert.ok(claude.includes('docs/' + d), `docs/${d} no aparece en el índice de CLAUDE.md`);
for (const m of claude.matchAll(/`docs\/([\w.-]+\.md)`/g)) assert.ok(fs.existsSync(path.join(raiz, 'docs', m[1])), `CLAUDE.md cita docs/${m[1]}, que no existe`);

// 2. cada carpeta con ficheros versionados lleva README.md con un flujograma Mermaid válido (salvo .claude y .github)
const carpetas = new Set(['.']);
for (const f of versionados) {
  let d = path.dirname(f);
  while (d !== '.') { carpetas.add(d); d = path.dirname(d); }
}
for (const c of carpetas) {
  if (/^\.(claude|github)/.test(c)) continue;
  const r = path.join(c, 'README.md');
  assert.ok(fs.existsSync(path.join(raiz, r)), `falta ${r}`);
  const t = leer(r);
  const m = t.match(/```mermaid\r?\n([\s\S]*?)```/);
  assert.ok(m, `${r} no tiene flujograma Mermaid`);
  assert.ok(/^\s*(flowchart|graph)\s+(TD|TB|LR|RL|BT)/m.test(m[1]), `${r}: el flujograma debe empezar por «flowchart TD|LR…»`);
  assert.ok(/-->/.test(m[1]), `${r}: el flujograma no tiene flechas`);
  const abre = (m[1].match(/\[/g) || []).length, cierra = (m[1].match(/\]/g) || []).length;
  assert.strictEqual(abre, cierra, `${r}: corchetes sin cerrar en el flujograma`);
}

// 3. package.json solo llama a ficheros que existen
const pkg = JSON.parse(leer('package.json'));
for (const [nombre, orden] of Object.entries(pkg.scripts)) {
  for (const f of orden.match(/[\w./-]+\.(?:js|ps1|py|mjs)\b/g) || []) {
    const ruta = f.includes('*') ? null : f;
    if (ruta) assert.ok(fs.existsSync(path.join(raiz, ruta)), `script «${nombre}» llama a ${ruta}, que no existe`);
  }
}
assert.ok(fs.existsSync(path.join(raiz, pkg.main)), 'package.json «main» no existe');

// 4. app.json solo lista ficheros que existen (si no, el instalador sale sin ellos)
const app = JSON.parse(leer('app.json'));
for (const f of app.exe.archivos) assert.ok(fs.existsSync(path.join(raiz, f)), `app.json lista ${f}, que no existe`);

// 5. nada privado en los .md ni en los datos de ejemplo
for (const f of versionados.filter(f => f.endsWith('.md'))) {
  const t = leer(f);
  assert.ok(!/github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{20,}/.test(t), `${f}: parece contener un token`);
  assert.ok(!/[\w.+-]+@(?!ejemplo\.|example\.)[\w-]+\.(com|es|org|net)\b/i.test(t), `${f}: parece contener un correo real`);
}

// 6. la carpeta antigua «herramientas/» ya no existe: nada versionado debe usarla
//    («herramientas-apps» es otro repo y sí vale)
const ANTIGUA = /herramientas(?:\/|\\)/;
assert.ok(!fs.existsSync(path.join(raiz, 'herramientas')), 'sigue existiendo la carpeta herramientas/ (ahora es scripts/)');
for (const f of versionados) {
  if (f === 'tests/test_documentacion.js' || !/\.(md|js|json|ps1|py|html|css|yml)$/.test(f)) continue;
  assert.ok(!ANTIGUA.test(leer(f)), `${f}: menciona la carpeta antigua herramientas/ (usa scripts/)`);
}
assert.ok(fs.existsSync(path.join(raiz, 'scripts', 'publicar.ps1')), 'falta scripts/publicar.ps1');

// 7. docs/flujograma.md: los flujogramas del conjunto (módulos, una alarma, sincronización con el móvil, publicar)
assert.ok(fs.existsSync(path.join(raiz, 'docs', 'flujograma.md')), 'falta docs/flujograma.md');
const flujos = [...leer('docs/flujograma.md').matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map(m => m[1]);
assert.ok(flujos.length >= 4, `docs/flujograma.md debe tener al menos 4 flujogramas (tiene ${flujos.length})`);
for (const [i, f] of flujos.entries()) {
  assert.ok(/^\s*(flowchart|graph|sequenceDiagram)/m.test(f), `flujograma ${i + 1}: tipo Mermaid no válido`);
  assert.strictEqual((f.match(/\[/g) || []).length, (f.match(/\]/g) || []).length, `flujograma ${i + 1}: corchetes sin cerrar`);
}
const raizJs = fs.readdirSync(raiz).filter(f => f.endsWith('.js'));
const textoFlujo = leer('docs/flujograma.md');
for (const f of raizJs) assert.ok(textoFlujo.includes(f), `docs/flujograma.md no menciona ${f}`);

console.log('TEST OK');
