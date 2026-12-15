/** C7 (investigación de compañía): dos modos de micrófono (AnataSekai). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const voz = require('../main/voz/voz.js');

test('auto (default): sin llamado se ignora — comportamiento histórico intacto', () => {
    const r = voz.procesarTranscripcion('hola qué tal', { modo: 'pasivo' }, 1000);
    assert.equal(r.accion, 'ignorar');
    const r2 = voz.procesarTranscripcion('hola qué tal', { modo: 'pasivo' }, 1000, 'auto');
    assert.equal(r2.accion, 'ignorar', 'explicitar auto = igual que default');
});

test('manual: TODO lo oído se atiende SIN decir el nombre', () => {
    const r = voz.procesarTranscripcion('limpia el disco', { modo: 'pasivo' }, 1000, 'manual');
    assert.equal(r.accion, 'atender');
    assert.equal(r.orden, 'limpia el disco');
    assert.equal(r.estado.modo, 'pasivo');
});

test('manual: las alucinaciones del silencio siguen fuera (esFantasma manda)', () => {
    for (const fantasma of ['', '   ', 'gracias por ver', 'mmm', 'Subtítulos realizados por amara.org']) {
        const r = voz.procesarTranscripcion(fantasma, { modo: 'pasivo' }, 1000, 'manual');
        assert.equal(r.accion, 'ignorar', 'fantasma filtrado: ' + JSON.stringify(fantasma));
    }
});

test('órdenes de chat: cambiar de modo por frase', () => {
    assert.equal(voz.interpretarOrdenVoz('modo mic manual'), 'modomanual');
    assert.equal(voz.interpretarOrdenVoz('modo microfono a manual'), 'modomanual');
    assert.equal(voz.interpretarOrdenVoz('modo voz manual'), 'modomanual');
    assert.equal(voz.interpretarOrdenVoz('mic manual'), 'modomanual');
    assert.equal(voz.interpretarOrdenVoz('modo mic automático'), 'modauto');
    assert.equal(voz.interpretarOrdenVoz('modo microfono automatico'), 'modauto');
    // las órdenes viejas no cambian
    assert.equal(voz.interpretarOrdenVoz('activa la voz'), 'activar');
    assert.equal(voz.interpretarOrdenVoz('apaga la voz'), 'desactivar');
    assert.equal(voz.interpretarOrdenVoz('hola'), null);
});
