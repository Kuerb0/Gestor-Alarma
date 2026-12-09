// Gráfico del Tiempo (franja de graficos.js): rango fijo 0–35°, tramos de ropa, lluvia a escala 0–100 % y iconos de línea
// (graficos.js no es un módulo: se evalúa en un contexto aparte)
const assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const G = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'graficos.js'), 'utf8') + '\n({ ROPA, bandaTemp, rangoTemp, altoLluvia, claveIcono, franja })', {});

// Tramos de ropa (umbrales para una persona que no es friolera)
assert.deepStrictEqual({ ...G.ROPA }, { corta: 19, abrigo: 12 });
assert.strictEqual(G.bandaTemp(19), 'corta'); assert.strictEqual(G.bandaTemp(30), 'corta');
assert.strictEqual(G.bandaTemp(18.9), 'larga'); assert.strictEqual(G.bandaTemp(12), 'larga');
assert.strictEqual(G.bandaTemp(11.9), 'abrigo'); assert.strictEqual(G.bandaTemp(-3), 'abrigo');

// Rango Y: 0–35° (mínimo y máximo de Madrid); solo crece, en múltiplos de 5, si el dato se sale
assert.deepStrictEqual([...G.rangoTemp([8, 21])], [0, 35]);
assert.deepStrictEqual([...G.rangoTemp([-3, 10])], [-5, 35]);
assert.deepStrictEqual([...G.rangoTemp([30, 41])], [0, 45]);

// Lluvia: 100 % = todo el alto del gráfico
assert.strictEqual(G.altoLluvia(100, 80), 80);
assert.strictEqual(G.altoLluvia(70, 100), 70);
assert.strictEqual(G.altoLluvia(0, 80), 0);
assert.strictEqual(G.altoLluvia(130, 80), 80);

// Icono de línea según el emoji de meteo.js; de noche el sol es luna
assert.strictEqual(G.claveIcono('☀️', 13), 'sol');
assert.strictEqual(G.claveIcono('☀️', 23), 'luna');
assert.strictEqual(G.claveIcono('🌤️', 3), 'luna');
assert.strictEqual(G.claveIcono('⛅', 12), 'solnube');
assert.strictEqual(G.claveIcono('☁️', 12), 'nube');
assert.strictEqual(G.claveIcono('🌧️', 12), 'lluvia'); assert.strictEqual(G.claveIcono('🌦️', 12), 'lluvia');
assert.strictEqual(G.claveIcono('🌨️', 12), 'nieve'); assert.strictEqual(G.claveIcono('❄️', 12), 'nieve');
assert.strictEqual(G.claveIcono('⛈️', 12), 'tormenta'); assert.strictEqual(G.claveIcono('🌫️', 12), 'niebla');

// El gráfico: tramos de fondo, curva en tres colores, sin más texto que el de «ahora» y sin emoji
const horas = Array.from({ length: 24 }, (_, h) => ({ temp: 8 + 14 * Math.sin(Math.max(0, h - 6) / 18 * Math.PI), lluvia: h === 15 ? 70 : 0, icono: h % 3 ? '' : '🌧️' }));
const s = G.franja(horas, 14, 21, null, 'hoy', { uid: 'z' });
assert(s.includes('fr-bc') && s.includes('fr-ba'), 'fondo de manga corta y de abrigo');
assert(s.includes('fr-l corta') && s.includes('fr-l larga') && s.includes('fr-l abrigo'), 'curva en tres colores');
assert.strictEqual((s.match(/<text/g) || []).length, 1, 'solo el texto de ahora');
assert(s.includes('>21°<'), 'temperatura de ahora');
assert(!/[☀-⟿]|\ud83c/.test(s), 'sin emoji');
assert(s.includes('class="fr-ll'), 'lluvia');
console.log('test_franja OK');
