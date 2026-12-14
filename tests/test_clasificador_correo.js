// Clasificador de correos importantes: puntuación por reglas, VIP y silenciados (datos inventados)
const assert = require('assert');
const { puntuar, clasificar, importantes, normalizarReglas, UMBRAL } = require('../clasificador_correo');

const c = (o) => ({ id: 'x', de: 'Ana Pérez', email: 'ana@ejemplo.test', asunto: 'Hola', fecha: '2026-12-10T08:00:00', leido: false, ...o });

// Sin señales: no es importante
assert.strictEqual(puntuar(c({})).puntos, 0);
assert.strictEqual(clasificar([c({})])[0].importante, false);

// Señales de Outlook: importancia alta + bandera
const a = puntuar(c({ importancia: 2, bandera: true }));
assert.ok(a.puntos >= UMBRAL && a.motivos.includes('importancia alta') && a.motivos.includes('marcado con bandera'));
assert.ok(puntuar(c({ importancia: 0 })).puntos < 0, 'importancia baja resta');

// Palabras del asunto (con y sin tildes, mayúsculas)
assert.ok(puntuar(c({ asunto: 'URGENTE: confirmar cita' })).puntos >= UMBRAL);
assert.ok(puntuar(c({ asunto: 'Factura de diciembre' })).puntos > 0);
assert.ok(puntuar(c({ asunto: 'Plazo de matricula' })).puntos > 0, 'sin tilde');

// Automáticos y promociones
const n = puntuar(c({ email: 'no-reply@tienda.test', asunto: 'Oferta: 50% de descuento' }));
assert.ok(n.puntos < 0 && n.motivos.includes('envío automático'));
assert.strictEqual(clasificar([c({ email: 'noreply@x.test', asunto: 'Tu factura' })])[0].importante, false, 'automático con palabra suelta no basta');

// Para mí o en copia
assert.ok(puntuar(c({ paraMi: true })).puntos > puntuar(c({ paraMi: false })).puntos);
assert.strictEqual(puntuar(c({})).puntos, 0, 'paraMi desconocido no cuenta');

// VIP por correo o por nombre; silenciado manda sobre todo
const reglas = { vip: ['Ana@Ejemplo.test', 'Jefa'], silenciados: ['spam@x.test'] };
assert.strictEqual(clasificar([c({})], reglas)[0].importante, true, 'vip por correo (sin mayúsculas)');
assert.strictEqual(clasificar([c({ email: '', de: 'La Jefa' })], reglas)[0].importante, true, 'vip por nombre');
const s = clasificar([c({ email: 'spam@x.test', importancia: 2, bandera: true, asunto: 'urgente' })], reglas)[0];
assert.strictEqual(s.importante, false); assert.ok(s.motivos.includes('remitente silenciado'));

// Respuestas a hilos propios
assert.ok(puntuar(c({ asunto: 'RE: presupuesto' })).puntos > puntuar(c({ asunto: 'presupuesto' })).puntos);

// importantes(): filtra y ordena por puntos y luego por fecha; no muta la entrada
const lista = [c({ id: '1', importancia: 2, bandera: true }), c({ id: '2' }), c({ id: '3', importancia: 2, bandera: true, asunto: 'urgente', fecha: '2026-12-09T08:00:00' }), c({ id: '4', importancia: 2, bandera: true, fecha: '2026-12-10T09:00:00' })];
const copia = JSON.stringify(lista);
assert.deepStrictEqual(importantes(lista).map(m => m.id), ['3', '4', '1']);
assert.strictEqual(JSON.stringify(lista), copia);
assert.deepStrictEqual(importantes(null), []);

// Reglas mal formadas no rompen nada
assert.deepStrictEqual(normalizarReglas(null), { vip: [], silenciados: [], umbral: UMBRAL });
assert.deepStrictEqual(normalizarReglas({ vip: 'x', silenciados: [1, ' A ', ''], umbral: 'no' }).silenciados, ['a']);
assert.strictEqual(normalizarReglas({ umbral: 5 }).umbral, 5);
// Correo sin campos nuevos (caché antigua) sigue funcionando
assert.doesNotThrow(() => puntuar({ id: 'a', de: 'X', asunto: 'Hola' }));
assert.doesNotThrow(() => puntuar({}));

console.log('TEST OK');
