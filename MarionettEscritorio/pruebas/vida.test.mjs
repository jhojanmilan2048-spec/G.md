/**
 * Pruebas de E13 — VIDA PROPIA y CONCIENCIA en el Escritorio:
 * el pulso autónomo, la ventana de emoción de25 s, la conciencia que
 * inicia ella, los gestos del cuerpo y el cableado burbuja+voz.
 * (Port de Android M7.8/M7.9/M21/M27/M33, adaptado al PC.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../renderer/AvatarWebView.html', import.meta.url), 'utf8');
const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
const mainJs = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

/** Recorta el bloque de vida/conciencia (entre su cabecera y animate();). */
function bloqueVida() {
    const i = html.indexOf('E13: VIDA PROPIA');
    const j = html.indexOf('    animate();', i);
    assert.ok(i > 0 && j > i, 'el bloque E13 debe existir en el HTML');
    return html.slice(i, j);
}

test('E13: la vida propia y la conciencia están en el motor', () => {
    const b = bloqueVida();
    for (const simbolo of ['function vidaPulso', 'function vidaElegir',
        'function concienciaPulso', 'function concienciaPensar',
        'function concienciaContacto', 'EMO_CUERPO', 'VIDA_VALENCIA',
        'CONC_FRASES', 'CONC_GESTO', 'ociosaParaHora', 'franjaDeHora']) {
        assert.ok(b.includes(simbolo), `falta ${simbolo}`);
    }
});

test('E13: animate() late los DOS pulsos (vida + conciencia)', () => {
    assert.ok(html.includes('vidaPulso(delta);'), 'falta vidaPulso en animate');
    assert.ok(html.includes('concienciaPulso(delta);'), 'falta concienciaPulso en animate');
    assert.ok(html.includes('descontarEmocionExplicita(delta);'), 'falta el descuento de la ventana');
    // y animate() se invoca DESPUÉS del bloque (rAF: todo inicializado).
    const fin = html.lastIndexOf('animate();');
    assert.ok(fin > html.indexOf('E13: VIDA PROPIA'), 'animate() tras el bloque');
});

test('E13 (herencia M33): los pulsos NO se congelan por isListening', () => {
    const b = bloqueVida();
    const pulsoVida = b.slice(b.indexOf('function vidaPulso'), b.indexOf('function concienciaEvento'));
    const pulsoConc = b.slice(b.indexOf('function concienciaPulso'), b.indexOf('window.__vidaEstado'));
    assert.ok(!/const ocupada[^;]*isListening/.test(pulsoVida), 'vidaPulso no gatea isListening');
    assert.ok(!/const ocupada[^;]*isListening/.test(pulsoConc), 'concienciaPulso no gatea isListening');
    assert.ok(!pulsoVida.includes('juego.fase'), 'sin mundo en el PC');
    assert.ok(!pulsoVida.includes('cuerpo.'), 'sin cuerpo en el PC');
});

test('E13: la emoción del mensaje se SIENTE (ventana25 s + ánimo + cuerpo)', () => {
    const b = bloqueVida();
    assert.ok(b.includes('VIDA_EMOCION_EXPLICTA = 25'), 'ventana de25 s');
    const setEmotion = html.slice(html.indexOf('window.setEmotion = function'),
        html.indexOf('window.reactToTap'));
    assert.ok(setEmotion.includes('emocionExplicitaRestante = VIDA_EMOCION_EXPLICTA'),
        'setEmotion abre la ventana');
    assert.ok(setEmotion.includes('concienciaContacto()'), 'un mensaje es señal de vida');
    assert.ok(setEmotion.includes('VIDA_VALENCIA[emotion]'), 'el ánimo siente el mensaje');
    assert.ok(setEmotion.includes('EMO_CUERPO[emotion]'), 'el cuerpo reacciona');
});

test('E13: todo gesto que pide la vida/conciencia EXISTE en GESTURES', () => {
    const b = bloqueVida();
    const extraje = (nombre) => {
        const m = b.match(new RegExp(nombre + ' = \\{([\\s\\S]*?)\\};'));
        assert.ok(m, `no encontré ${nombre}`);
        return [...m[1].matchAll(/'([a-zA-Z_]+)':\s*'([a-zA-Z_]+)'/g)]
            .map((x) => x[2]);
    };
    const pedidos = [...extraje('EMO_CUERPO'), ...extraje('CONC_GESTO'),
        'reir', 'llorar', 'suspirar', 'estirar', 'inclinarse', 'pensar',
        'bostezo', 'idea', 'mirarAlrededor', 'actitud'];
    const gestures = html.slice(html.indexOf('const GESTURES = {'),
        html.indexOf('const DANCES'));
    for (const g of new Set(pedidos)) {
        assert.ok(new RegExp('^\\s*' + g + ':', 'm').test(gestures),
            `GESTURES no define "${g}"`);
        assert.ok(html.includes("case '" + g + "':"),
            `gesturePoseFor no tiene el caso "${g}"`);
    }
});

test('E13: la rotación ociosa es determinista por hora (sin azar)', () => {
    const b = bloqueVida();
    const ociosa = b.slice(b.indexOf('function ociosaParaHora'),
        b.indexOf('function vidaPulso'));
    assert.ok(!ociosa.includes('Math.random'), 'nada de azar en la rotación');
    assert.ok(ociosa.includes('getHours()'), 'la hora real del PC decide');
    const noche = ociosa.match(/noche = \[([^\]]+)\]/);
    assert.ok(noche, 'lista de noche');
    for (const g of noche[1].matchAll(/'([a-z]+)'/g)) {
        assert.ok(html.includes(`case '${g[1]}':`), `noche pide ${g[1]} inexistente`);
    }
});

test('E13: sus pensamientos salen como burbuja y voz (cableado IPC)', () => {
    assert.ok(html.includes('AndroidBridge.onPensamiento'), 'el motor lo emite');
    assert.ok(preload.includes("onPensamiento:") &&
        preload.includes("'motor:pensamiento'"), 'el preload lo reenvía');
    assert.ok(mainJs.includes("ipcMain.on('motor:pensamiento'"), 'main lo escucha');
    const h = mainJs.slice(mainJs.indexOf("ipcMain.on('motor:pensamiento'"),
        mainJs.indexOf('ipcMain.on', mainJs.indexOf("ipcMain.on('motor:pensamiento'") + 10));
    assert.ok(h.includes('decirEspontaneo(p.texto)'), 'va a burbuja+voz');
});

test('E13: los hooks de prueba (__vida*/__conc*) están completos', () => {
    const b = bloqueVida();
    for (const hook of ['window.__vidaEstado', 'window.__vidaPoner',
        'window.__vidaInterna', 'window.__vidaAvanzar', 'window.__vidaPulso',
        'window.__concEstado', 'window.__concPoner', 'window.__concContacto',
        'window.__concPensar']) {
        assert.ok(b.includes(hook + ' ='), `falta ${hook}`);
    }
});

test('E13: versión y puente sin regresiones', () => {
    assert.ok(pkg.version >= '0.47.0', 'versión E13+ en package.json (hoy ' + pkg.version + ')');
    assert.ok(preload.includes("exposeInMainWorld('AndroidBridge'"),
        'el puente AndroidBridge sigue íntegro');
    assert.ok(html.includes('window.setSpeaking'), 'setSpeaking sigue (burbuja con voz)');
});
