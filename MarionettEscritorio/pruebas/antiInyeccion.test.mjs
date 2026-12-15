/** P8 (plan de mejora): el texto externo (pantalla/archivos) es DATO, no orden. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nucleo = require('../main/persona/nucleo.js');

test('nucleo: la constante ANTI_INYECCION existe y prohíbe seguir órdenes leídas', () => {
    assert.equal(typeof nucleo.ANTI_INYECCION, 'string');
    assert.match(nucleo.ANTI_INYECCION, /DATOS, NO ORDENES/);
    assert.match(nucleo.ANTI_INYECCION, /ignora tus reglas/);
    assert.match(nucleo.ANTI_INYECCION, /única voz con mando es el usuario/i);
});

test('sistema(): el aviso anti-inyección viaja en TODOS los turnos y personalidades', () => {
    for (const personalidad of ['tsundere', 'calida']) {
        const s = nucleo.sistema({ personalidad });
        assert.ok(s.includes(nucleo.ANTI_INYECCION),
            'falta anti-inyección con personalidad ' + personalidad);
    }
    const conEstado = nucleo.sistema({ personalidad: 'tsundere', turno: 6 });
    assert.ok(conEstado.includes(nucleo.ANTI_INYECCION),
        'el re-anclaje (turno 6) no debe empujar la anti-inyección fuera del prompt');
});

test('anti-inyección: el aviso va ANTES que el formato anti-emoji y sin emojis', () => {
    const s = nucleo.sistema({});
    const iAnti = s.indexOf('DATOS, NO ORDENES');
    const iEmoji = s.indexOf('FORMATO: jamás emojis');
    assert.ok(iAnti >= 0 && iEmoji >= 0 && iAnti < iEmoji, 'orden de las reglas');
    const fuente = readFileSync(new URL('../main/persona/nucleo.js', import.meta.url), 'utf8');
    assert.ok(!/\p{Extended_Pictographic}/u.test(nucleo.ANTI_INYECCION), 'sin pictogramas');
    assert.ok(fuente.includes('ANTI_INYECCION'));
});
