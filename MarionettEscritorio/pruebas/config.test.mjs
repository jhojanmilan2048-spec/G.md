/** Pruebas de main/config.js con node --test (sin Electron). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { leerConfig, guardarConfig, CONFIG_POR_DEFECTO } = require('../main/config.js');

function dirTemporal() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-config-'));
}

test('sin archivo devuelve los valores por defecto', () => {
    const dir = dirTemporal();
    assert.deepEqual(leerConfig(dir), CONFIG_POR_DEFECTO);
});

test('guardar y releer conserva los cambios y completa lo que falte', () => {
    const dir = dirTemporal();
    guardarConfig(dir, { groqApiKey: 'gsk_prueba', siempreEncima: false });
    const config = leerConfig(dir);
    assert.equal(config.groqApiKey, 'gsk_prueba');
    assert.equal(config.siempreEncima, false);
    assert.equal(config.groqModelo, CONFIG_POR_DEFECTO.groqModelo);
});

test('la geometría de ventana se fusiona campo a campo', () => {
    const dir = dirTemporal();
    guardarConfig(dir, { ventana: { x: 100, y: 50 } });
    guardarConfig(dir, { ventana: { ancho: 500 } });
    const { ventana } = leerConfig(dir);
    assert.equal(ventana.x, 100);
    assert.equal(ventana.y, 50);
    assert.equal(ventana.ancho, 500);
    assert.equal(ventana.alto, CONFIG_POR_DEFECTO.ventana.alto);
});

test('claves desconocidas no se cuelan en el archivo', () => {
    const dir = dirTemporal();
    guardarConfig(dir, { groqApiKey: 'x', maliciosa: 'no' });
    const crudo = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
    assert.ok(!('maliciosa' in crudo));
});

test('archivo corrupto no tumba la lectura', () => {
    const dir = dirTemporal();
    fs.writeFileSync(path.join(dir, 'config.json'), '{rotísimo', 'utf8');
    assert.deepEqual(leerConfig(dir), CONFIG_POR_DEFECTO);
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: la config BOTÓ ollamaDirModelos en silencio (3 rondas)  */
/* ------------------------------------------------------------------ */

test('config: ollamaDirModelos sobrevive la ida y vuelta (el bug de las 3 rondas)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-bodega-'));
    guardarConfig(dir, { ollamaDirModelos: 'D:\\.ollama\\models', ollamaPuerto: 11500 });
    const releida = leerConfig(dir);
    assert.equal(releida.ollamaDirModelos, 'D:\\.ollama\\models');   // antes: se perdía al filtrar
    assert.equal(releida.ollamaPuerto, 11500);
});

test('GUARDIÁN: toda clave que el código guarda EXISTE en CONFIG_POR_DEFECTO (nada de filtros silenciosos)', () => {
    const raizMain = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'main');
    const archivos = [];
    (function juntar(d) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            if (e.isDirectory()) juntar(path.join(d, e.name));
            else if (e.name.endsWith('.js')) archivos.push(path.join(d, e.name));
        }
    })(raizMain);
    const conocidas = new Set(Object.keys(CONFIG_POR_DEFECTO));
    const re = /guardarConfig\([^,]+,\s*\{\s*([A-Za-z0-9_]+)\s*:/g;
    const culpables = [];
    for (const archivo of archivos) {
        const fuente = fs.readFileSync(archivo, 'utf8');
        let m;
        while ((m = re.exec(fuente)) !== null) {
            if (!conocidas.has(m[1])) culpables.push(path.basename(archivo) + ' → ' + m[1]);
        }
    }
    assert.deepEqual(culpables, [], 'claves que guardarConfig BOTARÍA en silencio: ' + culpables.join(', '));
});
