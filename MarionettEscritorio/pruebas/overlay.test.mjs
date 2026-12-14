// E14.3 — Overlay nuevo:
//  - tira VERTICAL de botones con IMÁGENES, abajo a la derecha;
//  - el chat está OCULTO por defecto, aparece con su botón especial
//    (y con cada burbuja) y se cierra SOLO si no se usa;
//  - la versión visible en Configuración coincide con package.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const preload = readFileSync('preload/preload.js', 'utf8');

test('tira vertical de botones con imágenes, anclada abajo a la derecha', () => {
    const tira = preload.match(/const tira = document\.createElement\('div'\);[\s\S]*?\.join\(';'\);/);
    assert.ok(tira, 'no encontré la tira de botones');
    assert.ok(tira[0].includes('position:fixed'), 'tira no es fija');
    assert.ok(tira[0].includes('right:8px'), 'tira sin ancla derecha');
    assert.ok(tira[0].includes('bottom:8px'), 'tira sin ancla inferior');
    assert.ok(tira[0].includes('flex-direction:column'), 'la tira debe ser VERTICAL');
    // Los botones se construyen con imágenes de renderer/iconos/.
    assert.equal((preload.match(/botonImagen\(/g) || []).length, 6,
        '5 botones de tira +1 función (chat, mic, clips, config, ocultar)');
    assert.ok(preload.includes("'iconos/enviar.svg'"), 'falta icono de enviar');
    const iconos = readdirSync('renderer/iconos').sort();
    assert.deepEqual(iconos,
        ['chat.svg', 'clips.svg', 'config.svg', 'enviar.svg', 'mic.svg', 'ocultar.svg'],
        'conjunto de imágenes de los botones');
    for (const n of iconos) {
        const svg = readFileSync('renderer/iconos/' + n, 'utf8');
        assert.ok(svg.includes('<svg'), n + ' no es un SVG válido');
        assert.ok(!/\p{Extended_Pictographic}/u.test(svg), n + ' con pictogramas');
    }
});

test('chat: oculto por defecto, abajo a la derecha, se cierra SOLO si no se usa', () => {
    const panel = preload.match(/panelChat\.style\.cssText = [\s\S]*?\.join\(';'\);/);
    assert.ok(panel, 'no encontré el panel del chat');
    assert.ok(panel[0].includes("'display:none'"), 'el chat debe arrancar OCULTO');
    assert.ok(panel[0].includes("'right:52px'"), 'chat sin ancla derecha (abajo a la derecha)');
    assert.ok(panel[0].includes("'bottom:8px'"), 'chat sin ancla inferior');
    assert.ok(panel[0].includes('width:min(340px'), 'chat más ancho que la sección pedida');
    // Auto-cierre por inactividad.
    assert.match(preload, /IDLE_MS = 7000/);
    assert.match(preload, /setTimeout\(ocultarChat, IDLE_MS\)/);
    assert.match(preload, /const ocultarChat = \(\) => \{ panelChat\.style\.display = 'none'; \}/);
    // El botón ESPECIAL alterna abrir/cerrar.
    assert.match(preload, /marionett-chat-btn/);
    assert.match(preload, /entrada\.focus\(\)/);
    // Cada burbuja abre el panel (y el temporizador lo vuelve a apagar).
    assert.match(preload, /if \(chatMostrar\) chatMostrar\(\);/);
    assert.match(preload, /chatMostrar = mostrarChat/);
});

test('la barra superior queda SOLO como zona de arrastre (sin botones)', () => {
    const barra = preload.match(/const barra = document\.createElement\('div'\);[\s\S]*?\.join\(';'\);/);
    assert.ok(barra, 'no encontré la barra superior');
    assert.ok(barra[0].includes('-webkit-app-region:drag'), 'barra sin arrastre');
    assert.ok(!barra[0].includes('boton'), 'la barra ya no lleva botones');
    assert.ok(!/barra\.appendChild\(boton/.test(preload), 'botón colgando de la barra');
});

test('la versión visible en Configuración coincide con package.json', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const html = readFileSync('renderer/configuracion.html', 'utf8');
    assert.ok(html.includes('v' + pkg.version),
        'Configuración debe mostrar v' + pkg.version + ' para poder verificar la instalación');
});
