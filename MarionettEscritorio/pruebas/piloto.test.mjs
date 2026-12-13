/** Pruebas E4 (ciclo completo): el piloto corre misiones de punta a punta
 *  con ojos, manos y Groq DE MENTIRA — sin Windows, sin GPU, sin red. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import fsP from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const piloto = require('../main/operadora/piloto.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-piloto-'));
}

/** Mundo falso: una pantalla fija y un «modelo» que sigue un guion. */
function mundoFalso(respuestas, elementos) {
    const hechos = [];
    let turno = 0;
    return {
        hechos,
        io: {
            capturar: async () => ({ png: Buffer.from('png-falso'), ancho: 1920, alto: 1080 }),
            analizar: async () => ({ ok: true, elementos, ancho: 1920, alto: 1080 }),
            manos: {
                clic: async (fx, fy, boton, doble) => { hechos.push(['clic', fx, fy, boton, doble]); return { ok: true }; },
                escribir: async (t) => { hechos.push(['escribir', t]); return { ok: true }; },
                tecla: async (c) => { hechos.push(['tecla', c]); return { ok: true }; }
            },
            pensar: async () => ({ ok: true, texto: respuestas[Math.min(turno++, respuestas.length - 1)] }),
            dormir: async () => {},
            avisar: () => {}
        }
    };
}

const PANTALLA = [
    { id: 0, x: 960, y: 540, descripcion: 'Bloc de notas' },
    { id: 1, x: 192, y: 108, descripcion: 'Área de texto' }
];

test('piloto: misión cumplida — clic, escribir, terminar; receta destilada', async () => {
    const mundo = mundoFalso([
        '{"accion":"doble_clic","id":0,"motivo":"abro el bloc"}',
        '{"accion":"escribir","id":1,"texto":"hola mundo","motivo":"tecleo"}',
        '{"accion":"terminado","motivo":"objetivo cumplido"}'
    ], PANTALLA);
    const r = await piloto.correrMision(dirTemporal(), 'escribir hola en el bloc', 20, mundo.io);

    assert.equal(r.mision.estado, 'cumplida');
    assert.ok(r.texto.includes('cumplida'));
    // Manos: doble clic al centro (0.5, 0.5), clic de enfoque (0.1, 0.1) y texto.
    assert.deepEqual(mundo.hechos[0], ['clic', 0.5, 0.5, 'izquierdo', true]);
    assert.deepEqual(mundo.hechos[1], ['clic', 0.1, 0.1, 'izquierdo', false]);
    assert.deepEqual(mundo.hechos[2], ['escribir', 'hola mundo']);
    // Receta destilada por descripción, lista para «guarda esto como …».
    assert.deepEqual(r.pasosReceta, [
        { tipo: 'VISION_CLIC', boton: 'doble_clic', descripcion: 'Bloc de notas' },
        { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'Área de texto' },
        { tipo: 'VISION_ESCRIBIR', texto: 'hola mundo' }
    ]);
});

test('piloto: presupuesto agotado corta la misión y lo cuenta honesto', async () => {
    const mundo = mundoFalso(['{"accion":"clic","id":0,"motivo":"insisto"}'], PANTALLA);
    const r = await piloto.correrMision(dirTemporal(), 'misión sin salida', 3, mundo.io);
    assert.equal(r.mision.estado, 'agotada');
    assert.equal(r.mision.turnos.length, 3);
    assert.equal(r.pasosReceta, null); // sin receta de misiones fallidas
    assert.ok(r.texto.includes('presupuesto'));
});

test('piloto: respuesta incomprensible del modelo = rendirse con motivo', async () => {
    const mundo = mundoFalso(['no pienso responder JSON'], PANTALLA);
    const r = await piloto.correrMision(dirTemporal(), 'x larga', 20, mundo.io);
    assert.equal(r.mision.estado, 'rendida');
    assert.ok(r.texto.includes('rend'));
});

test('piloto: si los ojos fallan se rinde sin tocar nada', async () => {
    const mundo = mundoFalso(['{"accion":"clic","id":0,"motivo":"x"}'], PANTALLA);
    mundo.io.analizar = async () => ({ ok: false, error: 'servidor caído' });
    const r = await piloto.correrMision(dirTemporal(), 'lo que sea', 20, mundo.io);
    assert.equal(r.mision.estado, 'rendida');
    assert.equal(mundo.hechos.length, 0);
});

test('piloto: «detente» frena la misión en el siguiente turno', async () => {
    let turnos = 0;
    const mundo = mundoFalso([], PANTALLA);
    mundo.io.pensar = async () => {
        turnos++;
        if (turnos === 2) piloto.detener(); // el usuario grita a mitad de vuelo
        return { ok: true, texto: '{"accion":"clic","id":0,"motivo":"sigo"}' };
    };
    const r = await piloto.correrMision(dirTemporal(), 'misión eterna', 20, mundo.io);
    assert.equal(r.mision.estado, 'detenida');
    assert.ok(r.mision.turnos.length <= 2);
    assert.ok(r.texto.includes('detenida'));
});

test('piloto: detener() sin misión activa devuelve false', () => {
    assert.equal(piloto.detener(), false);
    assert.equal(piloto.hayMisionActiva(), false);
});

/* ------------------------------------------------------------------ */
/* Recetas de visión (repetición sin Groq)                             */
/* ------------------------------------------------------------------ */

test('piloto: correrRecetaVision repite por descripción sin tocar Groq', async () => {
    const mundo = mundoFalso([], PANTALLA);
    mundo.io.pensar = async () => { throw new Error('¡no debe llamar a Groq!'); };
    const receta = {
        nombre: 'nota rápida', pasos: [
            { tipo: 'VISION_CLIC', boton: 'doble_clic', descripcion: 'bloc de notas' },
            { tipo: 'VISION_ESCRIBIR', texto: 'hola' },
            { tipo: 'VISION_TECLA', combo: 'ctrl+s' },
            { tipo: 'VISION_ESPERAR' }
        ]
    };
    const r = await piloto.correrRecetaVision(dirTemporal(), receta, mundo.io);
    assert.equal(r.ok, true);
    assert.ok(r.texto.includes('4 paso'));
    assert.deepEqual(mundo.hechos[0], ['clic', 0.5, 0.5, 'izquierdo', true]);
    assert.deepEqual(mundo.hechos[1], ['escribir', 'hola']);
    assert.deepEqual(mundo.hechos[2], ['tecla', 'ctrl+s']);
});

test('piloto: receta de visión se degrada honesta si la pantalla cambió', async () => {
    const mundo = mundoFalso([], PANTALLA);
    const receta = {
        nombre: 'rota', pasos: [
            { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'botón que ya no existe para nada' }
        ]
    };
    const r = await piloto.correrRecetaVision(dirTemporal(), receta, mundo.io);
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('cambió'));
    assert.ok(r.texto.includes('misión'));
    assert.equal(mundo.hechos.length, 0);
});

/* ------------------------------------------------------------------ */
/* E4.1: abrir determinista + evidencia + ventanas en el ciclo         */
/* ------------------------------------------------------------------ */

test('piloto: «abrir» usa io.abrirApp (no clics) y la receta lo hereda', async () => {
    const mundo = mundoFalso([
        '{"accion":"abrir","app":"notepad++","motivo":"no hay bloc de notas"}',
        '{"accion":"escribir","id":1,"texto":"hola","motivo":"tecleo"}',
        '{"accion":"terminado","evidencia":1,"motivo":"se ve hola"}'
    ], PANTALLA);
    const abiertas = [];
    mundo.io.abrirApp = async (app) => { abiertas.push(app); return { ok: true }; };
    mundo.io.listarVentanas = async () => [{ pid: 1, proceso: 'notepad++', titulo: 'nueva 1 - Notepad++' }];

    const r = await piloto.correrMision(dirTemporal(), 'escribe hola en el bloc', 20, mundo.io);
    assert.equal(r.mision.estado, 'cumplida');
    assert.deepEqual(abiertas, ['notepad++']);
    // Ningún clic para abrir: solo el clic de enfoque del escribir.
    assert.equal(mundo.hechos.filter((h) => h[0] === 'clic').length, 1);
    // Evidencia visible en el resumen.
    assert.ok(r.texto.includes('Área de texto'));
    assert.ok(!r.texto.includes('OJO'));
    // Receta: ABRIR determinista + clic de enfoque + texto.
    assert.deepEqual(r.pasosReceta, [
        { tipo: 'ABRIR', app: 'notepad++' },
        { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'Área de texto' },
        { tipo: 'VISION_ESCRIBIR', texto: 'hola' }
    ]);
});

test('piloto: terminado sin evidencia válida → el resumen advierte', async () => {
    const mundo = mundoFalso([
        '{"accion":"terminado","evidencia":99,"motivo":"yo digo que sí"}'
    ], PANTALLA);
    const r = await piloto.correrMision(dirTemporal(), 'algo largo', 20, mundo.io);
    assert.equal(r.mision.estado, 'cumplida');
    assert.ok(r.texto.includes('OJO'));
});

test('piloto: el prompt del cerebro incluye las ventanas reales', async () => {
    const prompts = [];
    const mundo = mundoFalso([], PANTALLA);
    mundo.io.listarVentanas = async () => [{ pid: 9, proceso: 'brave', titulo: 'YouTube - Brave' }];
    mundo.io.pensar = async (sistema, prompt) => {
        prompts.push(prompt);
        return { ok: true, texto: '{"accion":"rendirse","motivo":"solo miraba"}' };
    };
    await piloto.correrMision(dirTemporal(), 'qué hay abierto', 20, mundo.io);
    assert.ok(prompts[0].includes('YouTube - Brave (brave)'));
});

test('piloto: receta mixta ABRIR + visión corre entera sin Groq', async () => {
    const mundo = mundoFalso([], PANTALLA);
    mundo.io.pensar = async () => { throw new Error('¡no debe llamar a Groq!'); };
    const abiertas = [];
    mundo.io.abrirApp = async (app) => { abiertas.push(app); return { ok: true }; };
    const receta = {
        nombre: 'mixta', pasos: [
            { tipo: 'ABRIR', app: 'notepad++' },
            { tipo: 'VISION_CLIC', boton: 'clic', descripcion: 'área de texto' },
            { tipo: 'VISION_ESCRIBIR', texto: 'hola' }
        ]
    };
    const r = await piloto.correrRecetaVision(dirTemporal(), receta, mundo.io);
    assert.equal(r.ok, true);
    assert.deepEqual(abiertas, ['notepad++']);
    assert.deepEqual(mundo.hechos[0], ['clic', 0.1, 0.1, 'izquierdo', false]);
    assert.deepEqual(mundo.hechos[1], ['escribir', 'hola']);
});

/* ------------------------------------------------------------------ */
/* E4.3: el bug del espejo — capturar sin las ventanas de Marionett    */
/* ------------------------------------------------------------------ */

test('captura: oculta las ventanas propias, fotografía y las restaura', async () => {
    const captura = require('../main/operadora/captura.js');
    const eventos = [];
    const ventanaFalsa = (nombre, visible, destruida) => ({
        isDestroyed: () => destruida,
        isVisible: () => visible,
        setOpacity: (o) => eventos.push(nombre + ':' + o)
    });
    const v1 = ventanaFalsa('avatar', true, false);
    const v2 = ventanaFalsa('config', false, false);   // invisible: no se toca
    const v3 = ventanaFalsa('zombi', true, true);      // destruida: no se toca
    const r = await captura.capturarSinMarionett(
        [v1, v2, v3],
        async () => { eventos.push('FOTO'); return { png: Buffer.from('x'), ancho: 10, alto: 10 }; },
        async () => { eventos.push('espera'); });
    assert.deepEqual(eventos, ['avatar:0', 'espera', 'FOTO', 'avatar:1']);
    assert.equal(r.ancho, 10);
});

test('captura: si la foto revienta, la opacidad SE RESTAURA igual', async () => {
    const captura = require('../main/operadora/captura.js');
    const eventos = [];
    const v = {
        isDestroyed: () => false, isVisible: () => true,
        setOpacity: (o) => eventos.push(o)
    };
    await assert.rejects(() => captura.capturarSinMarionett(
        [v], async () => { throw new Error('boom'); }, async () => {}));
    assert.deepEqual(eventos, [0, 1]); // invisible → visible, pase lo que pase
});

test('misión: el encargo prohíbe usar el texto del objetivo como evidencia', () => {
    const mision = require('../main/operadora/mision.js');
    assert.ok(mision.ENCARGO_SISTEMA.includes('NO es evidencia'));
    assert.ok(mision.ENCARGO_SISTEMA.includes('RESULTADO de TUS acciones'));
});

/* ------------------------------------------------------------------ */
/* E6a (2026-11-21): manos nuevas — scroll y arrastrar                 */
/* ------------------------------------------------------------------ */

function mundoConManosNuevas(respuestas, elementos) {
    const mundo = mundoFalso(respuestas, elementos);
    mundo.io.manos.scroll = async (fx, fy, direccion, pasos) => {
        mundo.hechos.push(['scroll', fx, fy, direccion, pasos]); return { ok: true };
    };
    mundo.io.manos.arrastrar = async (fx1, fy1, fx2, fy2) => {
        mundo.hechos.push(['arrastrar', fx1, fy1, fx2, fy2]); return { ok: true };
    };
    return mundo;
}

test('piloto E6a: misión con scroll y arrastre; receta con los pasos nuevos', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 540, descripcion: 'archivo informe.pdf' },
        { id: 1, x: 192, y: 108, descripcion: 'carpeta Documentos' }
    ];
    const mundo = mundoConManosNuevas([
        '{"accion":"scroll","direccion":"abajo","motivo":"busco el archivo"}',
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"lo suelto en la carpeta"}',
        '{"accion":"terminado","evidencia":1,"motivo":"archivado"}'
    ], pantalla);
    // El mundo REACCIONA: tras el arrastre, el archivo desaparece de la
    // vista (si no, el juez con ojos rechaza el terminado — como debe ser).
    let vistas = 0;
    mundo.io.analizar = async () => {
        vistas++;
        const quedo = vistas <= 2 ? pantalla : [pantalla[1]];
        return { ok: true, elementos: quedo, ancho: 1920, alto: 1080 };
    };
    const r = await piloto.correrMision(dirTemporal(), 'archiva el informe', 20, mundo.io);
    // 1 scroll + 2 arrastre + 3 verificación instantánea del arrastre +
    // 4 turno del terminado + 5 la del JUEZ:
    assert.equal(vistas, 5, 'cada arrastre y cada terminado se verifican con capturas frescas');

    assert.equal(r.mision.estado, 'cumplida');
    // scroll sin id → centro de pantalla; arrastre origen→destino en fracciones.
    assert.deepEqual(mundo.hechos[0], ['scroll', 0.5, 0.5, 'abajo', 4]);
    assert.deepEqual(mundo.hechos[1], ['arrastrar', 0.5, 0.5, 0.1, 0.1]);
    // La receta destilada guarda el arrastre por DESCRIPCIONES (no coordenadas).
    assert.deepEqual(r.pasosReceta, [
        { tipo: 'VISION_SCROLL', direccion: 'abajo' },
        { tipo: 'VISION_ARRASTRAR', descripcion: 'archivo informe.pdf', destinoDescripcion: 'carpeta Documentos' }
    ]);
});

test('piloto E6a: la receta repite el arrastre buscando ambos elementos con los ojos', async () => {
    const pantalla = [
        { id: 7, x: 960, y: 540, descripcion: 'archivo informe.pdf' },
        { id: 9, x: 192, y: 108, descripcion: 'carpeta Documentos' }
    ];
    const mundo = mundoConManosNuevas([], pantalla);
    const receta = {
        nombre: 'archivar',
        pasos: [
            { tipo: 'VISION_SCROLL', direccion: 'abajo' },
            { tipo: 'VISION_ARRASTRAR', descripcion: 'archivo informe.pdf', destinoDescripcion: 'carpeta Documentos' }
        ]
    };
    const r = await piloto.correrRecetaVision(dirTemporal(), receta, mundo.io);
    assert.equal(r.ok, true);
    assert.deepEqual(mundo.hechos[0], ['scroll', 0.5, 0.5, 'abajo', 4]);
    assert.deepEqual(mundo.hechos[1], ['arrastrar', 0.5, 0.5, 0.1, 0.1]);
    // Y si el destino desaparece, honestidad total:
    const mundo2 = mundoConManosNuevas([], [pantalla[0]]);
    const r2 = await piloto.correrRecetaVision(dirTemporal(), receta, mundo2.io);
    assert.equal(r2.ok, false);
    assert.ok(r2.texto.includes('carpeta Documentos'));
});

test('piloto E6a: arrastrar hacia un elemento inexistente falla con claridad', async () => {
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":99,"motivo":"a ciegas"}',
        '{"accion":"rendirse","motivo":"no está"}'
    ], [{ id: 0, x: 960, y: 540, descripcion: 'algo' }]);
    const r = await piloto.correrMision(dirTemporal(), 'arrastra algo', 20, mundo.io);
    assert.equal(r.mision.estado, 'rendida');
    assert.ok(r.mision.turnos[0].motivo.includes('falló: origen o destino no existen'));
});

/* ------------------------------------------------------------------ */
/* 2026-11-21: cerebro local enredado — reintento con regaño + respaldo */
/* ------------------------------------------------------------------ */

test('piloto: respuesta basura → reintento con regaño «SOLO JSON» en el MISMO turno', async () => {
    const prompts = [];
    const mundo = mundoFalso([], PANTALLA);
    let vez = 0;
    mundo.io.pensar = async (_sistema, prompt) => {
        prompts.push(prompt);
        vez++;
        if (vez === 1) return { ok: true, texto: 'soy un modelo chico y me puse a conversar' };
        if (vez === 2) return { ok: true, texto: '{"accion":"terminado","evidencia":0,"motivo":"listo"}' };
        return { ok: true, texto: '{"accion":"rendirse","motivo":"no debería llegar aquí"}' };
    };
    const r = await piloto.correrMision(dirTemporal(), 'objetivo x', 20, mundo.io);
    assert.equal(r.mision.estado, 'cumplida');
    assert.ok(prompts[1].includes('ATENCION'), 'el segundo intento lleva el regaño');
    assert.ok(prompts[1].includes('NO fue el JSON pedido'));
});

test('piloto: cerebro local muerto 2 veces → el RESPALDO de nube salva el turno', async () => {
    const avisos = [];
    const mundo = mundoFalso([], PANTALLA);
    mundo.io.pensar = async () => ({ ok: false, texto: 'DOS respuestas vacías seguidas' });
    mundo.io.pensarRespaldo = async () => ({ ok: true, texto: '{"accion":"terminado","evidencia":0,"motivo":"la nube resolvió"}' });
    mundo.io.avisar = (t) => avisos.push(t);
    const r = await piloto.correrMision(dirTemporal(), 'objetivo y', 20, mundo.io);
    assert.equal(r.mision.estado, 'cumplida');
    assert.ok(avisos.some((a) => a.includes('respaldo en la nube')), 'honestidad: avisa el cambio de cerebro');
});

test('piloto: sin respaldo disponible, la rendición dice que TAMBIÉN reintentó', async () => {
    const mundo = mundoFalso([
        'bla bla sin json',
        'más bla bla'
    ], PANTALLA);
    const r = await piloto.correrMision(dirTemporal(), 'objetivo z', 20, mundo.io);
    assert.equal(r.mision.estado, 'rendida');
    assert.ok(r.mision.turnos[0].motivo.includes('ni con reintento'));
});

test('GUARDIÁN: main.js cablea el respaldo SOLO con cerebro local + clave Groq', () => {
    const main = fsP.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes("cerebro.motorDe(config) === 'ollama' && config.groqApiKey"));
    assert.ok(main.includes('corchetes de plantilla'), 'aviso cuando el objetivo trae [plantilla]');
    const ollamaSrc = fsP.readFileSync(new URL('../main/ollama.js', import.meta.url), 'utf8');
    assert.ok(ollamaSrc.includes('num_predict: 800'), '400 dejaba el JSON a media frase');
});

/* ------------------------------------------------------------------ */
/* 2026-11-21 (captura image-12): basura.txt SEGUÍA en el escritorio   */
/* y canté «cumplida» DOS veces. Nace el JUEZ CON OJOS.                */
/* ------------------------------------------------------------------ */

test('piloto: el juez RECHAZA el terminado si lo arrastrado sigue en pantalla', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 540, descripcion: 'basura.txt' },
        { id: 1, x: 100, y: 900, descripcion: 'Papelera de reciclaje' }
    ];
    const avisos = [];
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"a la papelera"}',
        '{"accion":"terminado","evidencia":0,"motivo":"ya está"}',
        '{"accion":"rendirse","motivo":"no logro soltarlo"}'
    ], pantalla); // la pantalla NUNCA cambia: el arrastre no surtió efecto
    mundo.io.avisar = (t) => avisos.push(t);
    const r = await piloto.correrMision(dirTemporal(), 'manda basura.txt a la papelera', 20, mundo.io);

    assert.notEqual(r.mision.estado, 'cumplida', 'JAMÁS victoria con el archivo visible');
    const juez = r.mision.turnos.find((t) => t.accion === 'juez');
    assert.ok(juez, 'el juez dejó constancia en los turnos');
    assert.ok(juez.motivo.includes('SIGUE en pantalla'));
    assert.ok(avisos.some((a) => a.includes('NO canto victoria')), 'honestidad en la burbuja');
    assert.equal(r.pasosReceta, null, 'de una misión fallida NO se destila receta');
});

test('piloto: con presupuesto al límite, el rechazo del juez agota la misión (sin bucle infinito)', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 540, descripcion: 'basura.txt' },
        { id: 1, x: 100, y: 900, descripcion: 'Papelera de reciclaje' }
    ];
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"a la papelera"}',
        '{"accion":"terminado","motivo":"ya está"}'
    ], pantalla);
    const r = await piloto.correrMision(dirTemporal(), 'manda basura.txt a la papelera', 2, mundo.io);
    assert.equal(r.mision.estado, 'agotada');
});

test('GUARDIÁN: el gesto de arrastre es humano (meneo + pausa antes de soltar)', () => {
    const manos = require('../main/operadora/manos.js');
    const drag = manos.guionArrastre(0.1, 0.1, 0.9, 0.9);
    // Meneo inicial: 3 pasitos de 45 ms tras agarrar (el gesto seco del 20/11 no arrastraba).
    assert.equal((drag.match(/Start-Sleep -Milliseconds 45/g) || []).length, 3);
    // Pausa de 400 ms antes de soltar (el destino debe resaltarse como receptor).
    assert.ok(drag.includes('Start-Sleep -Milliseconds 400;[M]::mouse_event(4,0,0,0,0)'));
    // Viaje suave: 1 posicionamiento + 3 meneos + 16 paradas = 20 movimientos.
    assert.equal((drag.match(/mouse_event\(32769,/g) || []).length, 20);
    // Y el contrato del cerebro anuncia al juez:
    const misionMod = require('../main/operadora/mision.js');
    assert.ok(misionMod.ENCARGO_SISTEMA.includes('DESAPARICIÓN'), 'el modelo sabe que lo verificarán');
});

/* ------------------------------------------------------------------ */
/* 2026-11-21 (reporte de campo): archivo equivocado a la papelera,    */
/* 19 arrastres a ciegas, drag que no prende. Guardia + plan B + freno.*/
/* ------------------------------------------------------------------ */

test('GUARDIA: la Operadora se NIEGA a agarrar un archivo que no nombra el objetivo', async () => {
    const pantalla = [
        { id: 0, x: 500, y: 300, descripcion: 'COMO_APLICAR.txt' },
        { id: 1, x: 100, y: 900, descripcion: 'Papelera de reciclaje' }
    ];
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"a la papelera"}',
        '{"accion":"rendirse","motivo":"no encuentro basura.txt"}'
    ], pantalla);
    const r = await piloto.correrMision(dirTemporal(), 'arrastra basura txt a la papelera de reciclaje', 20, mundo.io);
    assert.ok(r.mision.turnos[0].motivo.includes('me negué a agarrar «COMO_APLICAR.txt»'));
    assert.ok(!mundo.hechos.some((h) => h[0] === 'arrastrar'), 'las manos JAMÁS tocaron el archivo ajeno');
});

test('PLAN B: dos arrastres sin efecto → seleccionar + Suprimir, verificado con ojos', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 108, descripcion: 'basura.txt' },
        { id: 1, x: 100, y: 900, descripcion: 'Papelera de reciclaje' }
    ];
    const avisos = [];
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"a la papelera"}',
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"reintento"}'
    ], pantalla);
    // El mundo: basura.txt NO desaparece con arrastres; SOLO tras Suprimir.
    let suprimido = false;
    mundo.io.manos.tecla = async (c) => {
        if (c === 'suprimir') suprimido = true;
        mundo.hechos.push(['tecla', c]); return { ok: true };
    };
    mundo.io.analizar = async () => ({
        ok: true, ancho: 1920, alto: 1080,
        elementos: suprimido ? [pantalla[1]] : pantalla
    });
    mundo.io.avisar = (t) => avisos.push(t);
    const r = await piloto.correrMision(dirTemporal(), 'arrastra basura.txt a la papelera de reciclaje', 20, mundo.io);

    assert.equal(r.mision.estado, 'cumplida');
    assert.ok(suprimido, 'el plan B pulsó Suprimir');
    // El clic de selección fue sobre basura.txt (0.5, 0.1):
    const clicSeleccion = mundo.hechos.find((h) => h[0] === 'clic');
    assert.equal(clicSeleccion[1], 0.5);
    assert.equal(clicSeleccion[2], 0.1);
    assert.ok(avisos.some((a) => a.includes('plan B infalible')));
    assert.ok(avisos.some((a) => a.includes('Plan B cumplido')));
    const pb = r.mision.turnos.find((t) => t.accion === 'plan_b');
    assert.ok(pb.motivo.includes('verifiqué con mis ojos que ya no está'));
    assert.ok(r.mision.evidenciaDescripcion.includes('vía Suprimir'));
});

test('FRENO: la misma acción fallida 3 veces seguidas rinde la misión (adiós 19 arrastres)', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 540, descripcion: 'informe.doc' },
        { id: 1, x: 100, y: 900, descripcion: 'carpeta Trabajo' }
    ];
    const mundo = mundoConManosNuevas(
        ['{"accion":"arrastrar","id":0,"destino":1,"motivo":"lo llevo"}'], // siempre lo mismo
        pantalla); // y la pantalla nunca cambia → arrastres sin efecto
    const r = await piloto.correrMision(dirTemporal(), 'arrastra informe.doc a la carpeta trabajo', 20, mundo.io);
    assert.equal(r.mision.estado, 'rendida');
    assert.equal(r.mision.turnos.length, 3, 'tres intentos y ni uno más');
    assert.ok(r.mision.turnos[2].motivo.includes('FRENO'));
});

test('coincideConObjetivo: la pura que salvó a COMO_APLICAR.txt', () => {
    const misionMod = require('../main/operadora/mision.js');
    assert.equal(misionMod.coincideConObjetivo('arrastra basura txt a la papelera', 'basura.txt'), true);
    assert.equal(misionMod.coincideConObjetivo('arrastra basura txt a la papelera', 'COMO_APLICAR.txt'), false,
        'la extensión txt NO identifica: es palabra genérica');
    assert.equal(misionMod.coincideConObjetivo('manda el archivo a la papelera', 'cualquiera.pdf'), true,
        'objetivo sin nombre propio: se permite todo');
    assert.equal(misionMod.coincideConObjetivo('elimina las fotos del viaje', 'fotos de viaje 2026'), true);
});

test('plan B honesto: confirma el diálogo con Enter y CONFIESA el fracaso', async () => {
    const pantalla = [
        { id: 0, x: 960, y: 108, descripcion: 'basura.txt' },
        { id: 1, x: 100, y: 900, descripcion: 'Papelera de reciclaje' }
    ];
    const avisos = [];
    const mundo = mundoConManosNuevas([
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"a la papelera"}',
        '{"accion":"arrastrar","id":0,"destino":1,"motivo":"reintento"}',
        '{"accion":"rendirse","motivo":"nada funciona"}'
    ], pantalla); // la pantalla JAMÁS cambia: ni el Suprimir pudo
    mundo.io.avisar = (t) => avisos.push(t);
    const r = await piloto.correrMision(dirTemporal(), 'arrastra basura.txt a la papelera', 20, mundo.io);

    assert.notEqual(r.mision.estado, 'cumplida');
    // La secuencia del plan B: clic de selección → suprimir → enter (diálogo).
    const teclas = mundo.hechos.filter((h) => h[0] === 'tecla').map((h) => h[1]);
    assert.deepEqual(teclas, ['suprimir', 'enter']);
    assert.ok(avisos.some((a) => a.includes('El plan B tampoco pudo')), 'el fracaso JAMÁS es silencioso');
    const pb = r.mision.turnos.find((t) => t.accion === 'plan_b');
    assert.ok(pb.motivo.includes('ni con Suprimir'));
});
