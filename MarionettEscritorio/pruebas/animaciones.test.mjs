/** Pruebas de main/animaciones.js con node --test (sin Electron). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { importarRutas, listarClips, resolverClip, carpetaAnimaciones } =
    require('../main/animaciones.js');

function escenario() {
    const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-datos-'));
    const pack = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-pack-'));
    return { datos, pack };
}

function crearClip(dir, nombre) {
    const ruta = path.join(dir, nombre);
    fs.writeFileSync(ruta, 'glTF-falso');
    return ruta;
}

test('importa .vrma sueltos y omite otras extensiones', () => {
    const { datos, pack } = escenario();
    const a = crearClip(pack, 'saludo.vrma');
    const b = crearClip(pack, 'notas.txt');
    const resultado = importarRutas(datos, [a, b]);
    assert.deepEqual(resultado.importados, ['saludo.vrma']);
    assert.deepEqual(resultado.omitidos, ['notas.txt']);
    assert.deepEqual(listarClips(datos), ['saludo.vrma']);
});

test('importar una carpeta recorre sus archivos de primer nivel', () => {
    const { datos, pack } = escenario();
    crearClip(pack, 'baile_01.vrma');
    crearClip(pack, 'baile_02.vrma');
    crearClip(pack, 'leeme.md');
    const resultado = importarRutas(datos, [pack]);
    assert.equal(resultado.importados.length, 2);
    assert.deepEqual(listarClips(datos), ['baile_01.vrma', 'baile_02.vrma']);
});

test('un clip repetido no se sobreescribe: se reporta como omitido', () => {
    const { datos, pack } = escenario();
    const clip = crearClip(pack, 'saludo.vrma');
    importarRutas(datos, [clip]);
    const segunda = importarRutas(datos, [clip]);
    assert.deepEqual(segunda.importados, []);
    assert.deepEqual(segunda.omitidos, ['saludo.vrma']);
});

test('resolverClip entrega la ruta real y rechaza escapes', () => {
    const { datos, pack } = escenario();
    importarRutas(datos, [crearClip(pack, 'saludo.vrma')]);
    const ruta = resolverClip(datos, 'saludo.vrma');
    assert.equal(ruta, path.join(carpetaAnimaciones(datos), 'saludo.vrma'));
    assert.equal(resolverClip(datos, '..%2F..%2Fconfig.json'), null);
    assert.equal(resolverClip(datos, 'inexistente.vrma'), null);
    assert.equal(resolverClip(datos, 'config.json'), null);
});

test('rutas inexistentes no revientan la importación', () => {
    const { datos } = escenario();
    const resultado = importarRutas(datos, ['/no/existe/nada.vrma']);
    assert.deepEqual(resultado.importados, []);
});
