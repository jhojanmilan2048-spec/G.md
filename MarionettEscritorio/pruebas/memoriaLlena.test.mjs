/** P11 (plan de mejora): aviso de memoria llena — LEE, nunca escribe (E7). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const memoria = require('../main/memoria/memoria.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-memllena-'));
}

test('estadoMemoria: uso, tope, % y umbral de lleno al 90', () => {
    const dir = dirTemporal();
    const vacio = memoria.estadoMemoria(dir);
    assert.equal(vacio.length, 2);
    assert.deepEqual(vacio.map((e) => e.tienda), ['MEMORIA', 'USUARIO']);
    assert.equal(vacio[0].tope, 2200);
    assert.equal(vacio[1].tope, 1375);
    assert.ok(vacio.every((e) => e.uso === 0 && e.pct === 0 && e.lleno === false));

    // 89% no avisa; 90% sí (con uso > 0).
    const casi = 'x'.repeat(1958); // 1958/2200 = 89%
    assert.equal(memoria.agregar(dir, 'MEMORIA', casi).ok, true);
    let est = memoria.estadoMemoria(dir);
    assert.equal(est[0].pct, 89);
    assert.equal(est[0].lleno, false);

    const otro = 'y'.repeat(100); // 2058/2200 = 94%
    assert.equal(memoria.agregar(dir, 'MEMORIA', otro).ok, true);
    est = memoria.estadoMemoria(dir);
    assert.ok(est[0].pct >= 90);
    assert.equal(est[0].lleno, true);
});

test('avisoLleno: null por debajo del umbral, texto determinista al 90', () => {
    const dir = dirTemporal();
    assert.equal(memoria.avisoLleno(dir), null, 'memoria vacía no avisa');

    assert.equal(memoria.agregar(dir, 'MEMORIA', 'x'.repeat(1958)).ok, true);
    assert.equal(memoria.avisoLleno(dir), null, '89% no avisa');

    assert.equal(memoria.agregar(dir, 'MEMORIA', 'y'.repeat(100)).ok, true);
    const aviso = memoria.avisoLleno(dir);
    assert.ok(typeof aviso === 'string' && aviso.length > 0, '90% sí avisa');
    assert.match(aviso, /AVISO DE MEMORIA/);
    assert.match(aviso, /JAMÁS se recorta sola/);
    assert.equal(memoria.avisoLleno(dir), aviso, 'mismo estado = mismo texto');
});

test('E7 intacta: estadoMemoria y avisoLleno jamás modifican los archivos', () => {
    const dir = dirTemporal();
    assert.equal(memoria.agregar(dir, 'MEMORIA', 'dato de prueba').ok, true);
    const ruta = join(dir, 'memorias', 'MEMORIA.md');
    const antes = readFileSync(ruta, 'utf8');

    memoria.estadoMemoria(dir);
    memoria.avisoLleno(dir);

    assert.equal(readFileSync(ruta, 'utf8'), antes, 'el archivo no puede cambiar');
    assert.ok(existsSync(ruta));
});

test('chat: «¿cómo va tu memoria?» devuelve el estado con %', () => {
    const dir = dirTemporal();
    const vacia = memoria.procesarMensaje(dir, '¿cómo va tu memoria?');
    assert.match(vacia, /vacía/);

    assert.equal(memoria.agregar(dir, 'USUARIO', 'le gusta el té').ok, true);
    const conDatos = memoria.procesarMensaje(dir, '¿cómo va tu memoria?');
    assert.match(conDatos, /1375/);
    assert.match(conDatos, /tu perfil/);
    assert.match(conDatos, /No la recorto sola/);
});
