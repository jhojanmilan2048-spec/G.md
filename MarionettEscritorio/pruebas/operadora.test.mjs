/** Pruebas de la Operadora E3b: intérprete, win32 puro, allowlist, recetas,
 *  bitácora y el flujo completo con manos de mentira (stubs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const interprete = require('../main/operadora/interprete.js');
const win32 = require('../main/operadora/win32.js');
const allowlist = require('../main/operadora/allowlist.js');
const recetas = require('../main/operadora/recetas.js');
const diario = require('../main/operadora/diario.js');
const operadora = require('../main/operadora/operadora.js');

const AHORA = Date.parse('2026-11-14T15:00:00');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-op-'));
}

/* ------------------------------------------------------------------ */
/* Intérprete                                                          */
/* ------------------------------------------------------------------ */

test('intérprete: abrir, cerrar, mover, maximizar, minimizar', () => {
    assert.deepEqual(interprete.interpretar('abre spotify', false), { tipo: 'ABRIR', app: 'spotify' });
    assert.deepEqual(interprete.interpretar('Ábreme el bloc de notas, por favor', false),
        { tipo: 'ABRIR', app: 'bloc de notas' });
    assert.deepEqual(interprete.interpretar('cierra el spotify', false), { tipo: 'CERRAR', objetivo: 'spotify' });
    assert.deepEqual(interprete.interpretar('pon chrome a la izquierda', false),
        { tipo: 'MOVER', objetivo: 'chrome', disposicion: 'izquierda' });
    assert.deepEqual(interprete.interpretar('maximiza el navegador', false),
        { tipo: 'MAXIMIZAR', objetivo: 'navegador' });
    assert.deepEqual(interprete.interpretar('minimiza spotify', false),
        { tipo: 'MINIMIZAR', objetivo: 'spotify' });
});

test('intérprete: cortesías e indirectas llegan al mismo verbo', () => {
    assert.deepEqual(interprete.interpretar('¿Puedes abrir el bloc de notas?', false),
        { tipo: 'ABRIR', app: 'bloc de notas' });
    assert.deepEqual(interprete.interpretar('quiero que abras spotify', false),
        { tipo: 'ABRIR', app: 'spotify' });
    assert.deepEqual(interprete.interpretar('me abres chrome', false),
        { tipo: 'ABRIR', app: 'chrome' });
    assert.deepEqual(interprete.interpretar('por favor abre spotify', false),
        { tipo: 'ABRIR', app: 'spotify' });
    assert.deepEqual(interprete.interpretar('necesito que pongas chrome a la izquierda', false),
        { tipo: 'MOVER', objetivo: 'chrome', disposicion: 'izquierda' });
    const seq = interprete.interpretar('oye marionett, puedes abrir spotify y ponerlo a la derecha', false);
    assert.deepEqual(seq.pasos, [
        { tipo: 'ABRIR', app: 'spotify' },
        { tipo: 'MOVER', objetivo: 'spotify', disposicion: 'derecha' }
    ]);
    // Lo que NO es orden sigue pasando de largo.
    assert.equal(interprete.interpretar('¿puedes creerlo?', false), null);
    assert.equal(interprete.interpretar('quiero que seas feliz', false), null);
});

test('intérprete: secuencia con pronombre («abre X y ponlo a la derecha»)', () => {
    const orden = interprete.interpretar('abre spotify y ponlo a la derecha', false);
    assert.equal(orden.tipo, 'SECUENCIA');
    assert.deepEqual(orden.pasos, [
        { tipo: 'ABRIR', app: 'spotify' },
        { tipo: 'MOVER', objetivo: 'spotify', disposicion: 'derecha' }
    ]);
    const tres = interprete.interpretar('abre chrome y ponlo a la izquierda y abre spotify', false);
    assert.equal(tres.pasos.length, 3);
});

test('intérprete: consultas y gestión', () => {
    assert.equal(interprete.interpretar('¿Qué ventanas hay abiertas?', false).tipo, 'LISTAR_VENTANAS');
    assert.equal(interprete.interpretar('¿qué hiciste mientras no estaba?', false).tipo, 'BITACORA');
    assert.equal(interprete.interpretar('¿qué permisos tienes?', false).tipo, 'PERMISOS');
    assert.deepEqual(interprete.interpretar('guarda esto como modo música', false),
        { tipo: 'GUARDAR_RECETA', nombre: 'modo musica' });
    assert.deepEqual(interprete.interpretar('aprueba la receta modo musica', false),
        { tipo: 'APROBAR_RECETA', nombre: 'modo musica' });
    assert.deepEqual(interprete.interpretar('haz la receta modo musica', false),
        { tipo: 'EJECUTAR_RECETA', nombre: 'modo musica' });
    assert.equal(interprete.interpretar('¿qué recetas tienes?', false).tipo, 'LISTAR_RECETAS');
});

test('intérprete: sí/no/siempre/nunca SOLO con pendiente; lo ajeno pasa de largo', () => {
    assert.equal(interprete.interpretar('sí', true).tipo, 'CONFIRMAR');
    assert.equal(interprete.interpretar('siempre', true).tipo, 'SIEMPRE');
    assert.equal(interprete.interpretar('nunca', true).tipo, 'NUNCA');
    assert.equal(interprete.interpretar('no', true).tipo, 'CANCELAR');
    assert.equal(interprete.interpretar('sí', false), null);
    assert.equal(interprete.interpretar('hola, ¿cómo estás?', false), null);
    assert.equal(interprete.interpretar('ordena mis descargas', false), null);
    assert.equal(interprete.interpretar('¿dónde pusiste recibo.pdf?', false), null);
    // «abre la papelera» es del Ordenador, no nuestro.
    assert.equal(interprete.interpretar('abre la papelera', false), null);
});

/* ------------------------------------------------------------------ */
/* win32 puro                                                          */
/* ------------------------------------------------------------------ */

test('win32: rectángulos por disposición', () => {
    const area = { x: 0, y: 0, ancho: 1920, alto: 1040 };
    assert.deepEqual(win32.rectParaDisposicion('izquierda', area), { x: 0, y: 0, ancho: 960, alto: 1040 });
    assert.deepEqual(win32.rectParaDisposicion('derecha', area), { x: 960, y: 0, ancho: 960, alto: 1040 });
    assert.deepEqual(win32.rectParaDisposicion('arriba', area), { x: 0, y: 0, ancho: 1920, alto: 520 });
    const centro = win32.rectParaDisposicion('centro', area);
    assert.equal(centro.ancho, 1344);
    assert.equal(centro.x, 288);
    assert.equal(win32.rectParaDisposicion('diagonal', area), null);
});

test('win32: alias de apps y escape de PowerShell', () => {
    assert.equal(win32.comandoDeApp('bloc de notas'), 'notepad');
    assert.equal(win32.comandoDeApp('Spotify'), 'spotify');
    assert.equal(win32.comandoDeApp('navegador'), 'chrome');
    assert.equal(win32.comandoDeApp('app rarísima'), 'apprarísima');
    assert.equal(win32.escaparPS("O'Brien\n\t"), "O''Brien  ");
});

test('win32: interpretarLista parsea pid \\t proceso \\t título', () => {
    const salida = '123\tSpotify\tSpotify Premium\r\n456\tchrome\tYouTube - Chrome\r\nbasura\n\n';
    assert.deepEqual(win32.interpretarLista(salida), [
        { pid: 123, proceso: 'Spotify', titulo: 'Spotify Premium' },
        { pid: 456, proceso: 'chrome', titulo: 'YouTube - Chrome' }
    ]);
});

/* ------------------------------------------------------------------ */
/* Allowlist y recetas                                                 */
/* ------------------------------------------------------------------ */

test('allowlist: defecto preguntar, registrar persiste, describir legible', () => {
    const dir = dirTemporal();
    assert.equal(allowlist.decidir(dir, 'ABRIR_APP'), 'preguntar');
    assert.equal(allowlist.registrar(dir, 'ABRIR_APP', 'siempre'), true);
    assert.equal(allowlist.decidir(dir, 'ABRIR_APP'), 'siempre');
    allowlist.registrar(dir, 'CERRAR_APP', 'nunca');
    const texto = allowlist.describir(dir);
    assert.match(texto, /abrir aplicaciones: siempre/);
    assert.match(texto, /cerrar ventanas: NUNCA/);
    assert.equal(allowlist.registrar(dir, 'CLASE_FALSA', 'siempre'), false);
});

test('recetas: nacen en cuarentena, se aprueban, se listan', () => {
    const dir = dirTemporal();
    const pasos = [{ tipo: 'ABRIR', app: 'spotify' }];
    const r = recetas.guardar(dir, 'Modo Música', pasos, AHORA);
    assert.equal(r.ok, true);
    assert.equal(r.receta.estado, 'cuarentena');
    assert.equal(r.receta.id, 'modo-musica');
    assert.equal(recetas.obtener(dir, 'modo música').estado, 'cuarentena');
    const aprobada = recetas.aprobar(dir, 'MODO MUSICA');
    assert.equal(aprobada.estado, 'activa');
    assert.equal(recetas.listar(dir).length, 1);
    assert.equal(recetas.guardar(dir, '', pasos, AHORA).ok, false);
    assert.equal(recetas.guardar(dir, 'vacía', [], AHORA).ok, false);
});

/* ------------------------------------------------------------------ */
/* Bitácora                                                            */
/* ------------------------------------------------------------------ */

test('bitácora: apuntar, relatar hoy, vacía', () => {
    const dir = dirTemporal();
    assert.match(diario.relatar(dir, AHORA), /no he tocado/);
    diario.apuntar(dir, 'ABRIR', 'spotify', 'spotify', AHORA - 3600000);
    diario.apuntar(dir, 'MOVER', 'chrome', 'izquierda', AHORA - 60000);
    const relato = diario.relatar(dir, AHORA);
    assert.match(relato, /14:59 — moví chrome \(izquierda\)/);
    assert.match(relato, /14:00 — abrí spotify/);
    // Lo más reciente primero.
    assert.ok(relato.indexOf('moví') < relato.indexOf('abrí'));
});

/* ------------------------------------------------------------------ */
/* Flujo completo con manos de mentira                                 */
/* ------------------------------------------------------------------ */

function manosDeMentira(registro) {
    const ok = async () => ({ ok: true });
    return {
        listarVentanas: async () => [{ pid: 1, proceso: 'Spotify', titulo: 'Spotify Premium' }],
        abrirApp: async (app) => { registro.push('abrir:' + app); return { ok: true, detalle: app }; },
        cerrarVentana: async (c) => { registro.push('cerrar:' + c); return { ok: true, cerradas: 1 }; },
        moverVentana: async (c, rect) => { registro.push('mover:' + c + ':' + rect.x); return { ok: true }; },
        maximizarVentana: ok,
        minimizarVentana: ok,
        areaTrabajo: () => ({ x: 0, y: 0, ancho: 1000, alto: 800 })
    };
}

test('flujo: confirmar ejecuta; «siempre» ejecuta y aprende; luego ya no pregunta', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const registro = [];
    const io = manosDeMentira(registro);
    const config = {};

    // 1) Pide confirmación.
    const r1 = await operadora.procesarMensaje(dir, config, 'abre spotify y ponlo a la derecha', AHORA, io);
    assert.match(r1, /¿Procedo\?/);
    assert.equal(registro.length, 0);

    // 2) «siempre» → ejecuta y aprende las clases.
    const r2 = await operadora.procesarMensaje(dir, config, 'siempre', AHORA, io);
    assert.match(r2, /abrí spotify/);
    assert.match(r2, /puse spotify a la derecha/);
    assert.deepEqual(registro, ['abrir:spotify', 'mover:spotify:500']);

    // 3) La próxima vez va directo, sin preguntar.
    const r3 = await operadora.procesarMensaje(dir, config, 'abre chrome', AHORA, io);
    assert.match(r3, /abrí chrome/);
    assert.ok(!/¿Procedo\?/.test(r3));
});

test('flujo: «nunca» bloquea la clase y lo dice', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const io = manosDeMentira([]);
    await operadora.procesarMensaje(dir, {}, 'cierra spotify', AHORA, io);
    const r = await operadora.procesarMensaje(dir, {}, 'nunca', AHORA, io);
    assert.match(r, /BLOQUEADO/);
    const r2 = await operadora.procesarMensaje(dir, {}, 'cierra chrome', AHORA, io);
    assert.match(r2, /BLOQUEADO/);
});

test('flujo: guardar receta de lo último, cuarentena, aprobar, ejecutar', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const registro = [];
    const io = manosDeMentira(registro);
    allowlist.registrar(dir, 'ABRIR_APP', 'siempre');
    allowlist.registrar(dir, 'MOVER_VENTANA', 'siempre');

    // Sin flujo previo no hay qué guardar.
    const r0 = await operadora.procesarMensaje(dir, {}, 'guarda esto como modo musica', AHORA, io);
    assert.match(r0, /Aún no he ejecutado/);

    await operadora.procesarMensaje(dir, {}, 'abre spotify y ponlo a la derecha', AHORA, io);
    const r1 = await operadora.procesarMensaje(dir, {}, 'guarda esto como modo musica', AHORA, io);
    assert.match(r1, /EN CUARENTENA/);

    // En cuarentena NO corre.
    const r2 = await operadora.procesarMensaje(dir, {}, 'haz la receta modo musica', AHORA, io);
    assert.match(r2, /cuarentena/);

    await operadora.procesarMensaje(dir, {}, 'aprueba la receta modo musica', AHORA, io);
    registro.length = 0;
    const r3 = await operadora.procesarMensaje(dir, {}, 'haz la receta modo musica', AHORA, io);
    assert.match(r3, /abrí spotify/);
    assert.deepEqual(registro, ['abrir:spotify', 'mover:spotify:500']);
});

test('flujo: listar ventanas y bitácora responden; lo ajeno devuelve null', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const io = manosDeMentira([]);
    const r1 = await operadora.procesarMensaje(dir, {}, '¿qué ventanas hay abiertas?', AHORA, io);
    assert.match(r1, /Spotify Premium/);
    assert.equal(await operadora.procesarMensaje(dir, {}, 'cuéntame un chiste', AHORA, io), null);
    assert.equal(await operadora.procesarMensaje(dir, {}, 'ordena mis descargas', AHORA, io), null);
});

/* ------------------------------------------------------------------ */
/* E4: misiones con ojos por el chat                                   */
/* ------------------------------------------------------------------ */

test('intérprete: «misión: …» y «detente» se reconocen', () => {
    assert.deepEqual(interprete.interpretar('misión: escribe hola en el bloc de notas', false),
        { tipo: 'MISION', objetivo: 'escribe hola en el bloc de notas' });
    assert.deepEqual(interprete.interpretar('Visión: busca gatos en chrome', false),
        { tipo: 'MISION', objetivo: 'busca gatos en chrome' });
    assert.deepEqual(interprete.interpretar('detente', false), { tipo: 'DETENER_MISION' });
    assert.deepEqual(interprete.interpretar('para la misión', false), { tipo: 'DETENER_MISION' });
    // «misión» sin objetivo de verdad no cuenta.
    assert.notEqual((interprete.interpretar('misión: ya', false) || {}).tipo, 'MISION');
});

test('flujo misión: confirma antes de volar; «siempre» y «nunca» se respetan', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const lanzadas = [];
    const io = Object.assign(manosDeMentira([]), {
        lanzarMision: (objetivo) => { lanzadas.push(objetivo); return 'Misión aceptada: «' + objetivo + '».'; },
        detenerMision: () => true
    });

    // 1) Pide permiso, sin lanzar nada.
    const r1 = await operadora.procesarMensaje(dir, {}, 'misión: abre el bloc y escribe hola', AHORA, io);
    assert.match(r1, /¿Procedo\?/);
    assert.match(r1, /20 turnos/);
    assert.equal(lanzadas.length, 0);

    // 2) «sí» lanza.
    const r2 = await operadora.procesarMensaje(dir, {}, 'sí', AHORA, io);
    assert.match(r2, /Misión aceptada/);
    assert.deepEqual(lanzadas, ['abre el bloc y escribe hola']);

    // 3) «siempre» aprende: la siguiente vuela directo.
    await operadora.procesarMensaje(dir, {}, 'misión: otra cosa cualquiera', AHORA, io);
    await operadora.procesarMensaje(dir, {}, 'siempre', AHORA, io);
    const r3 = await operadora.procesarMensaje(dir, {}, 'misión: tercera cosa cualquiera', AHORA, io);
    assert.match(r3, /Misión aceptada/);
    assert.equal(lanzadas.length, 3);

    // 4) «detente» llega al piloto.
    const r4 = await operadora.procesarMensaje(dir, {}, 'detente', AHORA, io);
    assert.match(r4, /Frenando/);

    // 5) «nunca» bloquea de verdad.
    const dir2 = dirTemporal();
    operadora._reiniciar();
    await operadora.procesarMensaje(dir2, {}, 'misión: lo que sea aquí', AHORA, io);
    await operadora.procesarMensaje(dir2, {}, 'nunca', AHORA, io);
    const r5 = await operadora.procesarMensaje(dir2, {}, 'misión: lo que sea aquí', AHORA, io);
    assert.match(r5, /BLOQUEADAS/);
    assert.equal(lanzadas.length, 3);
});

test('flujo misión: sin ojos conectados lo dice sin inventar', async () => {
    const dir = dirTemporal();
    operadora._reiniciar();
    const io = manosDeMentira([]); // sin lanzarMision
    const r = await operadora.procesarMensaje(dir, {}, 'misión: abre el bloc de notas', AHORA, io);
    assert.match(r, /ojos/);
});

test('recetas: los pasos VISION_* se guardan y describen en español', () => {
    const dir = dirTemporal();
    const pasos = [
        { tipo: 'VISION_CLIC', boton: 'doble_clic', descripcion: 'Bloc de notas' },
        { tipo: 'VISION_ESCRIBIR', texto: 'hola' },
        { tipo: 'VISION_TECLA', combo: 'ctrl+s' }
    ];
    const g = recetas.guardar(dir, 'nota con ojos', pasos, AHORA);
    assert.equal(g.ok, true);
    const receta = recetas.obtener(dir, 'nota con ojos');
    assert.equal(receta.estado, 'cuarentena'); // el gate de aprobación aplica igual
    assert.deepEqual(receta.pasos, pasos);
    assert.match(interprete.describirPaso(pasos[0]), /doble clic/);
    assert.match(interprete.describirPaso(pasos[1]), /hola/);
    assert.match(interprete.describirPaso(pasos[2]), /ctrl\+s/);
});

/* ------------------------------------------------------------------ */
/* 2026-11-20: cosecha de bugs desde el teléfono (vínculo E5c)         */
/* ------------------------------------------------------------------ */

test('abrir apps: elegirAcceso encuentra lo instalado aunque el nombre no calce exacto', () => {
    const accesos = [
        { nombre: 'VRoidStudio 2.12.0', ruta: 'C:\\x\\VRoidStudio.lnk' },
        { nombre: 'Visual Studio Code', ruta: 'C:\\x\\Code.lnk' },
        { nombre: 'Cursor', ruta: 'C:\\x\\Cursor.lnk' },
        { nombre: 'Visual Studio Installer', ruta: 'C:\\x\\VSI.lnk' }
    ];
    assert.equal(win32.elegirAcceso('vroid', accesos).ruta, 'C:\\x\\VRoidStudio.lnk');
    assert.equal(win32.elegirAcceso('vroid studio', accesos).ruta, 'C:\\x\\VRoidStudio.lnk');
    assert.equal(win32.elegirAcceso('code', accesos).nombre, 'Visual Studio Code');
    assert.equal(win32.elegirAcceso('cursor', accesos).nombre, 'Cursor');
    assert.equal(win32.elegirAcceso('photoshop', accesos), null);
    assert.equal(win32.elegirAcceso('', accesos), null);
    assert.equal(win32.elegirAcceso('vroid', null), null);
});

test('abrir apps: «vs code» tiene alias y las webs conocidas van al navegador', () => {
    assert.equal(win32.comandoDeApp('vs code'), 'code');
    assert.equal(win32.WEBS_CONOCIDAS['youtube'], 'https://www.youtube.com');
    assert.ok(win32.WEBS_CONOCIDAS['wikipedia'].includes('es.wikipedia'));
});

test('GUARDIÁN: adiós «abririr» — los fallos se cuentan en infinitivo de verdad', () => {
    assert.equal(interprete.describirPasoInfinitivo({ tipo: 'ABRIR', app: 'vroid' }), 'abrir vroid');
    assert.equal(interprete.describirPasoInfinitivo({ tipo: 'MOVER', objetivo: 'spotify', disposicion: 'derecha' }),
        'poner spotify a la derecha');
    const fuente = fs.readFileSync(new URL('../main/operadora/operadora.js', import.meta.url), 'utf8');
    assert.ok(fuente.includes('describirPasoInfinitivo(f.paso)'));
    assert.ok(!fuente.includes(".replace(/ía /"), 'el truco de recortar «ía» fabricó «abririr»: prohibido');
});

test('GUARDIÁN: el piloto no culpa a Groq cuando el cerebro es local', () => {
    const fuente = fs.readFileSync(new URL('../main/operadora/piloto.js', import.meta.url), 'utf8');
    assert.ok(!fuente.includes('Groq no respondió'), 'el cerebro puede ser gemma local');
    assert.ok(fuente.includes('Mi cerebro no respondió'));
});

/* ------------------------------------------------------------------ */
/* E6a (2026-11-21): manos directas desde el chat                      */
/* ------------------------------------------------------------------ */

test('E6a manos: guiones de scroll y arrastre bien formados (deltas uint, suavidad)', () => {
    const manos = require('../main/operadora/manos.js');
    const abajo = manos.guionScroll(0.5, 0.5, 'abajo', 3);
    assert.ok(abajo.includes('4294967176'), 'el -120 viaja como uint (complemento a dos)');
    assert.equal((abajo.match(/2048,0,0,4294967176/g) || []).length, 3, 'un tick de rueda por paso');
    const arriba = manos.guionScroll(0.5, 0.5, 'arriba', 2);
    assert.equal((arriba.match(/2048,0,0,120/g) || []).length, 2);
    const drag = manos.guionArrastre(0.1, 0.1, 0.9, 0.9);
    assert.ok(/mouse_event\(2,0,0,0,0\)/.test(drag), 'botón abajo (LEFTDOWN)');
    assert.ok(/mouse_event\(4,0,0,0,0\)/.test(drag), 'botón arriba (LEFTUP)');
    assert.ok((drag.match(/mouse_event\(32769,/g) || []).length >= 13, 'viaje suave: 12 paradas + posicionamiento');
    assert.ok(drag.indexOf('mouse_event(2,0,0,0,0)') < drag.indexOf('mouse_event(4,0,0,0,0)'));
});

test('E6a intérprete: escribe/pulsa/scroll llegan como órdenes directas', () => {
    // «escribe» conserva mayúsculas y tildes (se interpreta ANTES de normalizar):
    assert.deepEqual(interprete.interpretar('Escribe Hola Perú'), { tipo: 'TECLEAR', texto: 'Hola Perú' });
    assert.deepEqual(interprete.interpretar('teclea "mi clave"'), { tipo: 'TECLEAR', texto: 'mi clave' });
    assert.deepEqual(interprete.interpretar('pulsa ctrl+s'), { tipo: 'PULSAR', combo: 'ctrl+s' });
    assert.deepEqual(interprete.interpretar('presiona la tecla enter'), { tipo: 'PULSAR', combo: 'enter' });
    assert.deepEqual(interprete.interpretar('scroll abajo'), { tipo: 'SCROLL', direccion: 'abajo' });
    assert.deepEqual(interprete.interpretar('baja la pantalla'), { tipo: 'SCROLL', direccion: 'abajo' });
    assert.deepEqual(interprete.interpretar('sube'), { tipo: 'SCROLL', direccion: 'arriba' });
    assert.deepEqual(interprete.interpretar('desplázate hacia arriba'), { tipo: 'SCROLL', direccion: 'arriba' });
    // Clase de permiso propia (preguntará la primera vez, como todo):
    assert.equal(interprete.claseDe({ tipo: 'TECLEAR', texto: 'x' }), 'TECLADO');
    assert.equal(interprete.claseDe({ tipo: 'SCROLL', direccion: 'abajo' }), 'TECLADO');
    assert.ok(allowlist.CLASES.TECLADO, 'la allowlist conoce la clase nueva');
    // Conjugaciones para las burbujas:
    assert.equal(interprete.describirHecho({ tipo: 'TECLEAR', texto: 'hola' }), 'escribí «hola»');
    assert.equal(interprete.describirPasoInfinitivo({ tipo: 'SCROLL', direccion: 'abajo' }), 'desplazar la pantalla hacia abajo');
});

test('E6a misión cruda: «misión: arrastra basura.txt…» conserva el PUNTO', () => {
    assert.deepEqual(interprete.interpretar('misión: arrastra basura.txt a la papelera de reciclaje'),
        { tipo: 'MISION', objetivo: 'arrastra basura.txt a la papelera de reciclaje' });
    assert.deepEqual(interprete.interpretar('Misión, abre el Bloc de Notas y escribe Hola.'),
        { tipo: 'MISION', objetivo: 'abre el Bloc de Notas y escribe Hola.' });
    // Lo corto sigue sin colar:
    assert.notEqual((interprete.interpretar('misión: ya', false) || {}).tipo, 'MISION');
});

test('GUARDIÁN vía directa: win32 tiene las manos de archivo y main.js las usa ANTES de los píxeles', () => {
    assert.equal(typeof win32.buscarArchivoUsuario, 'function');
    assert.equal(typeof win32.enviarAPapelera, 'function');
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('misionMod.archivoParaPapelera(objetivo)'));
    assert.ok(main.indexOf('archivoParaPapelera') < main.indexOf("mayordomo.asegurar('vision')"),
        'el disco va PRIMERO; los ojos después');
    assert.ok(main.includes('VÍA DIRECTA'));
    // En Linux (pruebas) las manos de archivo se niegan con dignidad:
    return win32.enviarAPapelera('/tmp/x.txt').then((r) => assert.equal(r.ok, false));
});

/* 2026-11-21: basura.txt estaba EN el Escritorio y la búsqueda no lo vio
 * — carpetas conocidas REDIRIGIDAS (OneDrive). Se le pregunta a Windows. */
test('GUARDIÁN carpetas reales: la búsqueda pregunta a Windows, no adivina rutas', () => {
    const src = fs.readFileSync(new URL('../main/operadora/win32.js', import.meta.url), 'utf8');
    assert.ok(src.includes("[Environment]::GetFolderPath('Desktop')"), 'Escritorio REAL (sobrevive a OneDrive)');
    assert.ok(src.includes('374DE290-123F-4565-9164-39C4925E467B'), 'Descargas desde el registro (no tiene GetFolderPath)');
    assert.ok(src.includes('OneDrive\\\\Escritorio'), 'el Escritorio en español de OneDrive');
    assert.ok(src.includes('-Recurse -Depth 4'), 'rastreo del perfil como última red');
    assert.ok(src.includes("-notlike '*\\\\AppData\\\\*'"), 'sin bucear en AppData');
    // Y main.js confiesa DÓNDE miró cuando no encuentra:
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('Miré en:'), 'honestidad: la lista real de carpetas revisadas');
    assert.ok(main.includes('carpetasMiradas'));
});

/* ------------------------------------------------------------------ */
/* E11d: «abre el navegador» prueba lo que haya, no solo chrome        */
/* ------------------------------------------------------------------ */

test('NAVEGADOR: la lista de candidatos existe y abrirApp la recorre (bug Brave 25/11)', () => {
    assert.ok(Array.isArray(win32.NAVEGADORES) && win32.NAVEGADORES.includes('brave') &&
        win32.NAVEGADORES.includes('chrome') && win32.NAVEGADORES.includes('msedge'));
    const src = fs.readFileSync(new URL('../main/operadora/win32.js', import.meta.url), 'utf8');
    assert.ok(/navegador\|browser/.test(src), 'el caso especial vive en abrirApp');
    assert.ok(src.indexOf('for (const nav of NAVEGADORES)') > 0, 'se prueban en orden');
});
