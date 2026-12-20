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

/* E23 — ALTURA CON LA RUEDA DEL MOUSE */

test('E23: subir la rueda hace más alta la ventana; bajar, más baja (proporcional)', () => {
    const { tamanoPorRueda } = require('../main/config.js')
    const base = tamanoPorRueda(640, -100)   // una muesca hacia arriba
    assert.ok(base && base.alto > 640, 'crece: ' + JSON.stringify(base))
    const baja = tamanoPorRueda(640, 100)
    assert.ok(baja && baja.alto < 640, 'baja: ' + JSON.stringify(baja))
    // Monótono: más muescas = más alto
    const tres = tamanoPorRueda(640, -300)
    assert.ok(tres.alto > base.alto, 'acumula')
    // Proporción de C6 (640/420) dentro del redondeo de a10 del ancho
    const ratio = base.alto / base.ancho
    assert.ok(Math.abs(ratio - 640 / 420) < 0.03, 'proporción: ' + ratio)
})

test('E23: acotado a los mismos límites que el slider (TAMANO_MIN/MAX)', () => {
    const { tamanoPorRueda, tamanoProporcional, TAMANO_MAX, TAMANO_MIN } =
        require('../main/config.js')
    const max = tamanoPorRueda(640, -100000)
    assert.deepEqual(max, tamanoProporcional(TAMANO_MAX), 'techo = slider')
    const min = tamanoPorRueda(640, 100000)
    assert.deepEqual(min, tamanoProporcional(TAMANO_MIN), 'suelo = slider')
})

test('E23: rueda basura → null (no toca la ventana)', () => {
    const { tamanoPorRueda } = require('../main/config.js')
    assert.equal(tamanoPorRueda(640, NaN), null)
    assert.equal(tamanoPorRueda(640, 'x'), null)
    assert.equal(tamanoPorRueda(640, 0), null, 'muesca nula = nada')
    assert.equal(tamanoPorRueda(NaN, -100), null)
    assert.equal(tamanoPorRueda(undefined, -100), null)
})

test('E23 guardián: la rueda está cableada de punta a punta', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8')
    const preload = fs.readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8')
    const webview = fs.readFileSync(new URL('../renderer/AvatarWebView.html', import.meta.url), 'utf8')
    assert.ok(main.includes("ipcMain.on('avatar:rueda'"), 'main escucha avatar:rueda')
    assert.ok(main.includes('tamanoPorRueda('), 'main calcula el tamaño')
    assert.ok(preload.includes('avatarRueda:'), 'preload expone avatarRueda')
    assert.ok(webview.includes('window.escritorio.avatarRueda('), 'la página envía la rueda')
    assert.ok(webview.includes('if (mundoOn) return;'), 'modo mundo: manda el zoom E14')
    assert.ok(webview.includes('#marionett-hilo'), 'el chat scrollea él mismo')
})
