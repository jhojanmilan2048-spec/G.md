// E14.1 — La barra de chat del avatar es una sección PEQUEÑA centrada
// (no toda la pantalla) y los botones del overlay usan texto plano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const preload = readFileSync('preload/preload.js', 'utf8');

test('hilo de burbujas y pie de chat: ancho fijo centrado, no a pantalla completa', () => {
    // El bloque del hilo (burbujas) y el pie (caja de entrada) deben llevar
    // el mismo ancho pequeño centrado.
    const hilo = preload.match(/const hilo = document\.createElement\('div'\);[\s\S]*?\.join\(';'\);/);
    assert.ok(hilo, 'no encontré la creación del hilo');
    assert.ok(hilo[0].includes('width:min(440px,92vw)'), 'hilo sin ancho pequeño');
    assert.ok(hilo[0].includes('margin:0 auto'), 'hilo sin centrado');
    const pie = preload.match(/pie\.style\.cssText = '[^']*';/);
    assert.ok(pie, 'no encontré el pie del chat');
    assert.ok(pie[0].includes('width:min(440px,92vw)'), 'pie sin ancho pequeño');
    assert.ok(pie[0].includes('margin:0 auto'), 'pie sin centrado');
});

test('la versión visible en Configuración coincide con package.json', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const html = readFileSync('renderer/configuracion.html', 'utf8');
    assert.ok(html.includes('v' + pkg.version),
        'Configuración debe mostrar v' + pkg.version + ' para poder verificar la instalación');
});

test('botones del overlay con texto plano (Config/Clips/Mic/REC)', () => {
    for (const par of [
        ["textContent = 'Config'", 'Config'],
        ["textContent = 'Clips'", 'Clips'],
        ["textContent = 'Mic'", 'Mic'],
        ["textContent = 'REC'", 'REC'],
    ]) {
        assert.ok(preload.includes(par[0]), 'falta ' + par[1]);
    }
    assert.ok(!/\p{Extended_Pictographic}/u.test(preload.replace(/[\u2190-\u21FF]/gu, '')),
        'preload con pictogramas');
});
