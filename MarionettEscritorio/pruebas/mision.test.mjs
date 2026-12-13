/** Pruebas E4 (parte pura): manos (guiones y SendKeys), vision (matching)
 *  y mision (prompt, intérprete de respuestas, juez, destilado a receta). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const manos = require('../main/operadora/manos.js');
const vision = require('../main/operadora/vision.js');
const mision = require('../main/operadora/mision.js');

/* ------------------------------------------------------------------ */
/* Manos: escapar, combos, guiones                                     */
/* ------------------------------------------------------------------ */

test('manos: escaparSendKeys protege los caracteres especiales', () => {
    assert.equal(manos.escaparSendKeys('hola'), 'hola');
    assert.equal(manos.escaparSendKeys('a+b'), 'a{+}b');
    assert.equal(manos.escaparSendKeys('100%'), '100{%}');
    assert.equal(manos.escaparSendKeys('(x)^2 {y} [z] ~'), '{(}x{)}{^}2 {{}y{}} {[}z{]} {~}');
});

test('manos: sendKeysDe traduce teclas sueltas y combos', () => {
    assert.equal(manos.sendKeysDe('enter'), '{ENTER}');
    assert.equal(manos.sendKeysDe('ESC'), '{ESC}');
    assert.equal(manos.sendKeysDe('ctrl+s'), '^s');
    assert.equal(manos.sendKeysDe('alt+f4'), '%{F4}');
    assert.equal(manos.sendKeysDe('ctrl+shift+t'), '^+t');
    assert.equal(manos.sendKeysDe('ctrl+enter'), '^{ENTER}');
    assert.equal(manos.sendKeysDe('super+x'), null);
    assert.equal(manos.sendKeysDe('ctrl+casa'), null);
    assert.equal(manos.sendKeysDe(''), null);
});

test('manos: guionClic usa coordenadas absolutas 0..65535 y el botón pedido', () => {
    const g = manos.guionClic(0.5, 0.5, 'izquierdo', false);
    assert.ok(g.includes(',' + Math.round(0.5 * 65535) + ','));
    assert.ok(g.includes('mouse_event(2,')); // botón izquierdo abajo
    const d = manos.guionClic(0.1, 0.9, 'derecho', false);
    assert.ok(d.includes('mouse_event(8,')); // botón derecho abajo
    const doble = manos.guionClic(0, 0, 'izquierdo', true);
    assert.equal((doble.match(/mouse_event\(2,/g) || []).length, 2);
    // Fracciones fuera de rango no revientan el guion.
    assert.ok(manos.guionClic(-1, 2, 'izquierdo', false).includes(',0,65535,'));
});

test('manos: guionTexto duplica comillas simples para PowerShell', () => {
    assert.ok(manos.guionTexto("d'angelo").includes("d''angelo"));
    assert.ok(manos.guionTexto('hola').includes("SendWait('hola')"));
});

/* ------------------------------------------------------------------ */
/* Vision: compactado y matching por descripción                       */
/* ------------------------------------------------------------------ */

const ELEMENTOS = [
    { id: 0, x: 100, y: 200, descripcion: 'Botón Guardar' },
    { id: 1, x: 300, y: 200, descripcion: 'Campo de búsqueda' },
    { id: 2, x: 500, y: 400, descripcion: 'Cerrar ventana' }
];

test('vision: compactarElementos arma la lista «[id] desc @ x,y»', () => {
    const t = vision.compactarElementos(ELEMENTOS, 2);
    assert.equal(t.split('\n').length, 2);
    assert.ok(t.includes('[0] Botón Guardar @ 100,200'));
    assert.equal(vision.compactarElementos([], 5), '');
});

test('vision: elementoPorId y elementoPorDescripcion (exacto, parcial, tildes)', () => {
    assert.equal(vision.elementoPorId(ELEMENTOS, 2).descripcion, 'Cerrar ventana');
    assert.equal(vision.elementoPorId(ELEMENTOS, 9), null);
    assert.equal(vision.elementoPorDescripcion(ELEMENTOS, 'boton guardar').id, 0);
    assert.equal(vision.elementoPorDescripcion(ELEMENTOS, 'Guardar').id, 0);
    assert.equal(vision.elementoPorDescripcion(ELEMENTOS, 'campo de busqueda del navegador').id, 1);
    assert.equal(vision.elementoPorDescripcion(ELEMENTOS, 'imprimir documento'), null);
    assert.equal(vision.elementoPorDescripcion(ELEMENTOS, ''), null);
});

/* ------------------------------------------------------------------ */
/* Misión: respuesta del modelo, juez, presupuesto                     */
/* ------------------------------------------------------------------ */

test('misión: interpretarRespuesta tolera markdown y palabrería', () => {
    assert.deepEqual(
        mision.interpretarRespuesta('{"accion":"clic","id":3,"motivo":"abro el menú"}'),
        { accion: 'clic', id: 3, motivo: 'abro el menú' });
    const conCerca = mision.interpretarRespuesta(
        'Claro:\n```json\n{"accion":"escribir","texto":"hola","motivo":"saludo"}\n```');
    assert.equal(conCerca.accion, 'escribir');
    assert.equal(conCerca.texto, 'hola');
    assert.equal(mision.interpretarRespuesta('{"accion":"tecla","combo":"Ctrl+S","motivo":""}').combo, 'ctrl+s');
    assert.equal(mision.interpretarRespuesta('{"accion":"volar","motivo":"?"}'), null);
    assert.equal(mision.interpretarRespuesta('{"accion":"clic","motivo":"sin id"}'), null);
    assert.equal(mision.interpretarRespuesta('{"accion":"escribir","texto":"","motivo":""}'), null);
    assert.equal(mision.interpretarRespuesta('no hay json aquí'), null);
    assert.equal(mision.interpretarRespuesta(''), null);
});

test('misión: juez — terminado, rendirse y presupuesto agotado', () => {
    const m1 = mision.crearMision('abrir el bloc', 20);
    mision.registrarTurno(m1, { accion: 'clic', id: 0, motivo: 'x' }, '[0]');
    assert.equal(m1.estado, 'en_curso');
    mision.registrarTurno(m1, { accion: 'terminado', motivo: 'listo' }, '');
    assert.equal(m1.estado, 'cumplida');
    assert.ok(mision.resumen(m1).includes('cumplida en 2 turno'));

    const m2 = mision.crearMision('imposible', 2);
    mision.registrarTurno(m2, { accion: 'clic', id: 0, motivo: '' }, '[0]');
    mision.registrarTurno(m2, { accion: 'clic', id: 1, motivo: '' }, '[1]');
    assert.equal(m2.estado, 'agotada');
    assert.ok(mision.resumen(m2).includes('presupuesto'));

    const m3 = mision.crearMision('x', 20);
    mision.registrarTurno(m3, { accion: 'rendirse', motivo: 'no hay camino' }, '');
    assert.equal(m3.estado, 'rendida');
    assert.ok(mision.resumen(m3).includes('no hay camino'));
});

test('misión: construirPrompt lleva objetivo, turno, elementos y lo ya hecho', () => {
    const m = mision.crearMision('guardar el archivo', 20);
    mision.registrarTurno(m, { accion: 'clic', id: 0, motivo: 'abro menú' }, '[0]');
    const p = mision.construirPrompt(m, '[1] Guardar @ 10,20');
    assert.ok(p.includes('OBJETIVO: guardar el archivo'));
    assert.ok(p.includes('TURNO 2 de 20'));
    assert.ok(p.includes('[1] Guardar @ 10,20'));
    assert.ok(p.includes('1. clic [0] — abro menú'));
});

/* ------------------------------------------------------------------ */
/* Destilado traza → receta de visión                                  */
/* ------------------------------------------------------------------ */

test('misión: recetaDeTraza destila clics por DESCRIPCIÓN, no coordenadas', () => {
    const m = mision.crearMision('escribir una nota', 20);
    const porTurno = [];
    mision.registrarTurno(m, { accion: 'clic', id: 0, motivo: '' }, '[0]');
    porTurno.push([{ id: 0, x: 10, y: 20, descripcion: 'Bloc de notas' }]);
    mision.registrarTurno(m, { accion: 'escribir', id: 4, texto: 'hola', motivo: '' }, 'hola');
    porTurno.push([{ id: 4, x: 50, y: 60, descripcion: 'Área de texto' }]);
    mision.registrarTurno(m, { accion: 'tecla', combo: 'ctrl+s', motivo: '' }, 'ctrl+s');
    porTurno.push([]);
    mision.registrarTurno(m, { accion: 'esperar', motivo: '' }, '');
    porTurno.push([]);
    mision.registrarTurno(m, { accion: 'terminado', motivo: 'listo' }, '');
    porTurno.push([]);

    const pasos = mision.recetaDeTraza(m, porTurno);
    assert.deepEqual(pasos, [
        { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'Bloc de notas' },
        { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'Área de texto' }, // clic de enfoque
        { tipo: 'VISION_ESCRIBIR', texto: 'hola' },
        { tipo: 'VISION_TECLA', combo: 'ctrl+s' },
        { tipo: 'VISION_ESPERAR' }
    ]);
});

test('misión: recetaDeTraza NIEGA la receta si la misión no se cumplió', () => {
    const m = mision.crearMision('x', 2);
    mision.registrarTurno(m, { accion: 'clic', id: 0, motivo: '' }, '[0]');
    mision.registrarTurno(m, { accion: 'clic', id: 1, motivo: '' }, '[1]');
    assert.equal(m.estado, 'agotada');
    assert.equal(mision.recetaDeTraza(m, [[], []]), null);
});

/* ------------------------------------------------------------------ */
/* E4.1: abrir determinista, evidencia de terminado, ventanas          */
/* ------------------------------------------------------------------ */

test('misión: la acción «abrir» se interpreta y exige app', () => {
    assert.deepEqual(
        mision.interpretarRespuesta('{"accion":"abrir","app":"notepad++","motivo":"no hay bloc"}'),
        { accion: 'abrir', app: 'notepad++', motivo: 'no hay bloc' });
    assert.equal(mision.interpretarRespuesta('{"accion":"abrir","motivo":"sin app"}'), null);
});

test('misión: «terminado» captura la evidencia si viene', () => {
    const con = mision.interpretarRespuesta('{"accion":"terminado","evidencia":7,"motivo":"se ve hola"}');
    assert.equal(con.evidencia, 7);
    const sin = mision.interpretarRespuesta('{"accion":"terminado","motivo":"listo"}');
    assert.equal(sin.evidencia, undefined);
});

test('misión: el resumen avisa si terminó SIN evidencia visible', () => {
    const m1 = mision.crearMision('x larga', 20);
    mision.registrarTurno(m1, { accion: 'terminado', motivo: 'listo' }, '');
    assert.ok(mision.resumen(m1).includes('OJO'));

    const m2 = mision.crearMision('x larga', 20);
    m2.evidenciaDescripcion = 'texto hola en el editor';
    mision.registrarTurno(m2, { accion: 'terminado', evidencia: 3, motivo: 'listo' }, '');
    assert.ok(mision.resumen(m2).includes('texto hola en el editor'));
    assert.ok(!mision.resumen(m2).includes('OJO'));
});

test('misión: el prompt lleva las VENTANAS ABIERTAS', () => {
    const m = mision.crearMision('escribe hola', 20);
    const p = mision.construirPrompt(m, '[0] x @ 1,2', '- nueva - Notepad++ (notepad++)');
    assert.ok(p.includes('VENTANAS ABIERTAS:'));
    assert.ok(p.includes('Notepad++'));
    assert.ok(mision.construirPrompt(m, '', '').includes('(no pude listarlas)'));
});

test('misión: recetaDeTraza convierte «abrir» en paso ABRIR determinista', () => {
    const m = mision.crearMision('nota', 20);
    mision.registrarTurno(m, { accion: 'abrir', app: 'notepad++', motivo: '' }, 'notepad++');
    mision.registrarTurno(m, { accion: 'escribir', texto: 'hola', motivo: '' }, 'hola');
    mision.registrarTurno(m, { accion: 'terminado', evidencia: 0, motivo: '' }, '');
    const pasos = mision.recetaDeTraza(m, [[], [], []]);
    assert.deepEqual(pasos, [
        { tipo: 'ABRIR', app: 'notepad++' },
        { tipo: 'VISION_ESCRIBIR', texto: 'hola' }
    ]);
});

test('misión: el encargo del sistema prohíbe cliquear iconos para abrir', () => {
    assert.ok(mision.ENCARGO_SISTEMA.includes('"abrir"'));
    assert.ok(mision.ENCARGO_SISTEMA.includes('evidencia'));
    assert.ok(mision.ENCARGO_SISTEMA.includes('NO cliquees iconos'));
});

test('misión: dos acciones idénticas seguidas disparan la ADVERTENCIA', () => {
    const m = mision.crearMision('escribe hola', 20);
    mision.registrarTurno(m, { accion: 'escribir', texto: 'hola', motivo: '' }, 'hola');
    assert.ok(!mision.construirPrompt(m, '', '').includes('ADVERTENCIA'));
    mision.registrarTurno(m, { accion: 'escribir', texto: 'hola', motivo: '' }, 'hola');
    const p = mision.construirPrompt(m, '[0] texto: holahola @ 1,2', '');
    assert.ok(p.includes('ADVERTENCIA'));
    assert.ok(p.includes('escribir hola'));
    // Acciones distintas no la disparan.
    const m2 = mision.crearMision('x larga', 20);
    mision.registrarTurno(m2, { accion: 'escribir', texto: 'hola', motivo: '' }, 'hola');
    mision.registrarTurno(m2, { accion: 'tecla', combo: 'enter', motivo: '' }, 'enter');
    assert.ok(!mision.construirPrompt(m2, '', '').includes('ADVERTENCIA'));
});

test('misión: el encargo enseña a usar los elementos «texto: …» y a no repetir', () => {
    assert.ok(mision.ENCARGO_SISTEMA.includes('NUNCA repitas'));
    assert.ok(mision.ENCARGO_SISTEMA.includes('texto REAL'));
});

/* E6a: el contrato del cerebro conoce scroll y arrastrar */
test('interpretarRespuesta E6a: scroll y arrastrar bien parseados; arrastre sin destino = null', () => {
    assert.deepEqual(
        mision.interpretarRespuesta('{"accion":"scroll","direccion":"arriba","motivo":"subo"}'),
        { accion: 'scroll', motivo: 'subo', direccion: 'arriba' });
    // dirección rara → 'abajo' (lo más común), jamás un crash:
    assert.equal(mision.interpretarRespuesta('{"accion":"scroll","motivo":"x"}').direccion, 'abajo');
    const d = mision.interpretarRespuesta('{"accion":"arrastrar","id":3,"destino":8,"motivo":"suelto"}');
    assert.deepEqual(d, { accion: 'arrastrar', motivo: 'suelto', id: 3, destino: 8 });
    assert.equal(mision.interpretarRespuesta('{"accion":"arrastrar","id":3,"motivo":"sin destino"}'), null);
    assert.ok(mision.ENCARGO_SISTEMA.includes('arrastrar'), 'el encargo anuncia los verbos nuevos');
    assert.ok(mision.ENCARGO_SISTEMA.includes('scroll'));
});

/* 2026-11-21: gemma chico escolta su JSON con prosa, cercas y bloques basura */
test('interpretarRespuesta: tolera cercas markdown, palabrería y elige el bloque VÁLIDO', () => {
    assert.deepEqual(
        mision.interpretarRespuesta('```json\n{"accion":"clic","id":2,"motivo":"boton"}\n```'),
        { accion: 'clic', motivo: 'boton', id: 2 });
    assert.deepEqual(
        mision.interpretarRespuesta('Claro, mi decisión es: {"accion":"esperar","motivo":"carga"} ¡Avísame!'),
        { accion: 'esperar', motivo: 'carga' });
    // Dos bloques: el primero es basura, el segundo es la acción.
    assert.deepEqual(
        mision.interpretarRespuesta('{"nota":"pensando"} luego {"accion":"tecla","combo":"enter","motivo":"confirmo"}'),
        { accion: 'tecla', motivo: 'confirmo', combo: 'enter' });
    // El bug del 21/11: el regex codicioso /\{[\s\S]*\}/ tragaba del primer
    // { al último } y el JSON.parse moría. Los bloques se escanean balanceados:
    assert.deepEqual(
        mision.interpretarRespuesta('{"accion":"clic","id":1,"motivo":"a"} y {"resto":"x"}'),
        { accion: 'clic', motivo: 'a', id: 1 });
    assert.equal(mision.interpretarRespuesta('pura palabrería sin json'), null);
    assert.equal(mision.interpretarRespuesta(''), null);
});

/* 2026-11-21: la VÍA DIRECTA — papelera por sistema de archivos */
test('archivoParaPapelera: detecta la orden y extrae el nombre intacto', () => {
    assert.equal(mision.archivoParaPapelera('arrastra basura.txt a la papelera de reciclaje'), 'basura.txt');
    assert.equal(mision.archivoParaPapelera('manda el archivo viejo informe.pdf a la papelera'), 'viejo informe.pdf');
    assert.equal(mision.archivoParaPapelera('Tira «notas.docx» a la papelera'), 'notas.docx');
    assert.equal(mision.archivoParaPapelera('arrastra basura txt a la papelera de reciclaje'), 'basura txt');
    assert.equal(mision.archivoParaPapelera('abre el bloc de notas'), null);
    assert.equal(mision.archivoParaPapelera('escribe hola en el bloc'), null);
});

test('candidatosDeNombre: reconstruye el punto que el chat se comió', () => {
    assert.deepEqual(mision.candidatosDeNombre('basura.txt'), ['basura.txt']);
    const c = mision.candidatosDeNombre('basura txt');
    assert.ok(c.includes('basura txt'), 'tal cual, por si el espacio es real');
    assert.ok(c.includes('basura.txt'), 'con el punto reconstruido');
    const c2 = mision.candidatosDeNombre('mi informe final pdf');
    assert.ok(c2.includes('mi informe final.pdf'));
    assert.ok(c2.includes('mi*informe*final.pdf'), 'comodines para espacios dudosos');
});
