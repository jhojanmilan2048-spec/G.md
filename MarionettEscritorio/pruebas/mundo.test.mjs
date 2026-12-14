// E14 — SU MUNDO EN EL PC (port del cuarto 3D de Android, fase1).
// Verificaciones estáticas del port: cuarto, cámara con ratón, día/noche
// real, HUD dinámico, luz con nombre, órdenes de entrada/salida y hooks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('renderer/AvatarWebView.html', 'utf8');
const bloque = html.split('// ── E14: SU MUNDO EN EL PC')[1] || '';
const mod = html.split('// ── E14: SU MUNDO EN EL PC')[0];
const main = readFileSync('main/main.js', 'utf8');
const preload = readFileSync('preload/preload.js', 'utf8');
const mundoJs = readFileSync('renderer/js/mundo_juego.js', 'utf8');
const { interpretar } = await import('../main/orden/mundoOrden.js');

test('mundo_juego.js instalado con Gimnasio importado en el HTML', () => {
    assert.match(mundoJs, /class Gimnasio/);
    assert.match(html, /import \{ Gimnasio \} from '\.\/js\/mundo_juego\.js'/);
});

test('ventanas globales del mundo: setMundo + getMundoState', () => {
    assert.match(bloque, /window\.setMundo = function\(encender\)/);
    assert.match(bloque, /window\.getMundoState = function\(\)/);
    assert.ok(bloque.indexOf('window.setMundo') <
        html.indexOf('    animate();'), 'setMundo declarado antes de animate()');
    assert.match(bloque, /franja: mundoFranjaActual/);
});

test('animate pinta el mundo mientras esté encendido', () => {
    assert.match(html, /if \(mundoOn\) actualizarMundo\(delta\);/);
});

test('estado del mundo: paletas, cámara, instinto y cuerpo', () => {
    for (const s of ['let mundoOn = false', 'MUNDO_PALETAS', 'CAM_MUNDO',
        'MUNDO_CAM', 'const instinto', 'const cuerpo', 'limitarMundo',
        'salirDeCajas', 'franjaDeHora', 'function pintarCielo',
        'function ponerReloj', 'function construirMundo',
        'function aplicarFranja', 'function actualizarCamaraMundo']) {
        assert.ok(bloque.includes(s), 'falta ' + s);
    }
    assert.equal(html.split('function franjaDeHora(').length - 1, 1,
        'franjaDeHora debe existir UNA sola vez (E14 aporta la definición)');
});

test('actualizarMundo fase1: sin gimnasio/evolución/física de pelota', () => {
    const m = html.match(/function actualizarMundo\(delta\) \{[\s\S]*?\n    \}\n/);
    assert.ok(m, 'no encontré actualizarMundo');
    assert.ok(m[0].includes('actualizarCamaraMundo'), 'falta cámara');
    assert.ok(m[0].includes('instinto.energia'), 'falta instinto');
    assert.ok(m[0].includes('aplicarFranja'), 'falta re-medida de franja');
    assert.ok(!m[0].includes('actualizarGimnasio'), 'gimnasio fuera de fase1');
    assert.ok(!m[0].includes('evolucionPractica'), 'evolución fuera de fase1');
    assert.ok(!m[0].includes('mundoModo'), 'mundoModo fuera de fase1');
});

test('aplicarFranja sin aplicarLuzManual (fuera del port) y con luces reales', () => {
    assert.ok(!html.includes('aplicarLuzManual'), 'no debe quedar aplicarLuzManual');
    const m = html.match(/function aplicarFranja\([\s\S]*?\n    \}\n/);
    assert.ok(m[0].includes('luzAmbienteBase.intensity'), 'falta luzAmbienteBase');
    assert.ok(m[0].includes('dirLight.intensity'), 'falta dirLight');
    assert.ok(m[0].includes('fillLight.intensity'), 'falta fillLight');
});

test('luzAmbienteBase declarada con nombre en el HTML', () => {
    assert.match(html, /const luzAmbienteBase = new THREE\.AmbientLight/);
});

test('cámara del mundo: ratón (pointer) y rueda, apagados fuera del modo', () => {
    assert.match(bloque, /instalarInputMundo/);
    assert.match(bloque, /addEventListener\('pointerdown'/);
    assert.match(bloque, /addEventListener\('wheel'/);
    assert.match(bloque, /if \(!mundoOn\) return;/);
    // las tres vías de input deben mirar mundoOn antes de tocar la cámara
    const m = bloque.match(/\(function instalarInputMundo\(\) \{[\s\S]*?\}\)\(\);/);
    assert.equal((m[0].match(/if \(!mundoOn/g) || []).length, 3);
});

test('HUD dinámico: hudNodo crea el div si la página no lo trae', () => {
    const m = html.match(/function hudNodo\(\) \{[\s\S]*?\n    \}\n/);
    assert.ok(m[0].includes("document.createElement('div')"));
    assert.ok(m[0].includes('hud-gim'));
    assert.match(bloque, /function hudPinta\(/);
    assert.match(bloque, /function hudOcultar\(/);
});

test('setMundo: reset de cámara/raíz, reencuadre y saludo de franja', () => {
    const m = html.match(/window\.setMundo = function[\s\S]*?\n    \};\n/);
    assert.ok(m[0].includes('reiniciarPoseGim'), 'falta reset de raíz');
    assert.ok(m[0].includes('initialAvatarYaw'), 'falta yaw inicial');
    assert.ok(m[0].includes('hudPinta'), 'falta saludo por franja');
    assert.ok(m[0].includes('detenerVrma'), 'falta detener VRMA al entrar');
    assert.ok(m[0].includes('scene.background'), 'falta fondo opaco del cuarto');
});

test('puente: preload expone los callbacks que el mundo usa sin romper', () => {
    assert.match(preload, /onCuerpoEvento:\s*\(\)\s*=>\s*\{\}/);
    assert.match(preload, /solicitarEntrenamientoAutonomo:\s*\(\)\s*=>\s*\{\}/);
    assert.match(preload, /onPensamiento:/);
});

test('orden de mundo conservadora (port de OrdenDeMundo.kt)', () => {
    assert.equal(interpretar('ve a tu mundo'), true);
    assert.equal(interpretar('Vete a tu cuarto'), true);
    assert.equal(interpretar('ensename tu casa'), true);
    // El ñ NO se normaliza (paridad con OrdenDeMundo.kt): es dudoso, al modelo.
    assert.equal(interpretar('enséñame tu casa'), null);
    assert.equal(interpretar('abre tu mundo'), true);
    assert.equal(interpretar('vuelve conmigo'), false);
    assert.equal(interpretar('cierra tu mundo'), false);
    assert.equal(interpretar('sal de tu habitación'), false);
    assert.equal(interpretar('hola, ¿cómo estás?'), null);
    assert.equal(interpretar('ve a tu mundo y luego hablamos'), null, 'frase larga: al modelo');
    assert.equal(interpretar('vuelve'), null, 'verbo pelado: no roba el saludo');
    assert.equal(interpretar('sal'), null, 'verbo pelado: no roba el saludo');
    assert.equal(interpretar(''), null);
});

test('main.js: la orden de mundo se intercepta ANTES de la oficinista', () => {
    const iMundo = main.indexOf('mundoOrden.interpretar(pulido)');
    const iOfi = main.indexOf('oficinista.procesarMensaje(dirDatos');
    assert.ok(iMundo > 0, 'falta la llamada a mundoOrden');
    assert.ok(iOfi > 0 && iMundo < iOfi, 'va antes que la oficinista');
    assert.match(main, /setMundo\(' \+ deMundo \+ '\)|setMundo\(' \+ deMundo/);
    assert.ok(main.includes('Marionett entró a su cuarto'));
    assert.ok(main.includes('Marionett volvió contigo'));
    assert.match(main, /require\('\.\/orden\/mundoOrden'\)/);
});

test('versión v0.48.0 o posterior', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    assert.ok(pkg.version >= '0.48.0', 'versión E14+ en package.json (hoy ' + pkg.version + ')');
});
