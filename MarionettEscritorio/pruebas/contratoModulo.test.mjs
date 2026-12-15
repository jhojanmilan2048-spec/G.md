/** P2 (plan de mejora): contrato de módulo para la fase2 — molde fijo. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const RUTA_AGENTS = join(process.cwd(), '..', 'AGENTS.md');
const DIR_FASE2 = join(process.cwd(), 'main', 'fase2');
const EXPORTS_CONTRATO = ['iniciar', 'paso', 'detener'];

test('AGENTS.md existe en la raíz del repo y documenta el contrato de módulo', () => {
    assert.ok(existsSync(RUTA_AGENTS), 'falta AGENTS.md en la raíz del repo');
    const txt = readFileSync(RUTA_AGENTS, 'utf8');
    for (const marca of ['iniciar', 'paso', 'detener', 'node --test', 'Math.random', 'emoji']) {
        assert.ok(txt.toLowerCase().includes(marca.toLowerCase()),
            'AGENTS.md no menciona: ' + marca);
    }
});

test('si existe main/fase2/, cada módulo exporta iniciar, paso y detener', () => {
    if (!existsSync(DIR_FASE2)) return; // aún no arrancó la fase2: nada que exigir
    const modulos = readdirSync(DIR_FASE2).filter((n) => extname(n) === '.js');
    assert.ok(modulos.length > 0, 'main/fase2/ existe pero vacío');
    for (const nombre of modulos) {
        const m = require(join(DIR_FASE2, nombre));
        for (const fn of EXPORTS_CONTRATO) {
            assert.equal(typeof m[fn], 'function',
                nombre + ' no exporta ' + fn + ' (contrato de módulo roto)');
        }
    }
});

test('el contrato es estable: los tres nombres no cambian por sorpresa', () => {
    assert.deepEqual(EXPORTS_CONTRATO, ['iniciar', 'paso', 'detener']);
});
