/** P5 (plan de mejora): clase ESCRIBIR_ARCHIVO cerrada por defecto. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const allowlist = require('../main/operadora/allowlist.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-allow-'));
}

test('ESCRIBIR_ARCHIVO existe y su veredicto por defecto es «nunca»', () => {
    assert.ok(allowlist.CLASES.ESCRIBIR_ARCHIVO, 'clase registrada');
    const dir = dirTemporal();
    assert.equal(allowlist.decidir(dir, 'ESCRIBIR_ARCHIVO'), 'nunca',
        'sin opinión del dueño, cerrado (sandbox de Codex a nuestra manera)');
});

test('el dueño puede cambiarlo explícitamente; lo demás sigue «preguntar»', () => {
    const dir = dirTemporal();
    assert.equal(allowlist.decidir(dir, 'ABRIR_APP'), 'preguntar', 'clases normales intactas');
    assert.equal(allowlist.registrar(dir, 'ESCRIBIR_ARCHIVO', 'siempre'), true);
    assert.equal(allowlist.decidir(dir, 'ESCRIBIR_ARCHIVO'), 'siempre');
    assert.equal(allowlist.registrar(dir, 'ESCRIBIR_ARCHIVO', 'preguntar'), true);
    assert.equal(allowlist.decidir(dir, 'ESCRIBIR_ARCHIVO'), 'nunca',
        'volver a «preguntar» restaura el default cerrado');
});

test('describir refleja el default sin veredicto guardado', () => {
    const dir = dirTemporal();
    const txt = allowlist.describir(dir);
    assert.match(txt, /escribir y borrar archivos: NUNCA \(bloqueado\)/);
});
