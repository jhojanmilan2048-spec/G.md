/** Pruebas E6b: la Programadora completa — contrato, jaula, ciclo de
 *  corrección — con cerebro de mentira y TALLER REAL (node de verdad). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const prog = require('../main/programadora/programadora.js');
const taller = require('../main/programadora/taller.js');

const dirTemporal = () => mkdtempSync(join(tmpdir(), 'marionett-taller-'));

test('interpretarOrden: el pedido conserva mayúsculas, tildes y puntos', () => {
    assert.deepEqual(prog.interpretarOrden('programa: una App de Notas en HTML, bonita.'),
        { pedido: 'una App de Notas en HTML, bonita.' });
    assert.deepEqual(prog.interpretarOrden('  Programa, un juego de memoria'),
        { pedido: 'un juego de memoria' });
    assert.equal(prog.interpretarOrden('programa: ya'), null);
    assert.equal(prog.interpretarOrden('programación de hoy'), null);
});

test('rutaSegura: la jaula no tiene puertas traseras', () => {
    assert.equal(prog.rutaSegura('index.html'), true);
    assert.equal(prog.rutaSegura('src/app.js'), true);
    assert.equal(prog.rutaSegura('../fuera.txt'), false);
    assert.equal(prog.rutaSegura('C:/Windows/system32/x.dll'), false);
    assert.equal(prog.rutaSegura('/etc/passwd'), false);
    assert.equal(prog.rutaSegura('sub/../../fuga.js'), false);
    assert.equal(prog.rutaSegura('con<tuberia>.js'), false);
    assert.equal(prog.rutaSegura(''), false);
});

test('validarPlan: ejecuciones solo node/python; nombres saneados', () => {
    const base = { nombre: 'Mi Ápp!!', archivos: [{ ruta: 'main.py', contenido: 'print(1)' }] };
    const v1 = prog.validarPlan(Object.assign({}, base, { ejecutar: 'python main.py' }));
    assert.equal(v1.plan.nombre, 'mi-app', 'la tilde de Ápp se descompone a a');
    assert.equal(v1.plan.ejecutar, 'python main.py');
    assert.ok(prog.validarPlan(Object.assign({}, base, { ejecutar: 'cmd /c del *.*' })).error);
    assert.ok(prog.validarPlan(Object.assign({}, base, { ejecutar: 'node ../fuera.js' })).error);
    assert.ok(prog.validarPlan({ nombre: 'x', archivos: [] }).error);
    assert.ok(prog.validarPlan({ nombre: 'x', archivos: [{ ruta: '../mal.js', contenido: '' }] }).error);
});

test('interpretarPlan: tolera cercas y prosa; elige el bloque válido', () => {
    const r = prog.interpretarPlan('¡Claro! Aquí está:\n```json\n' +
        JSON.stringify({ nombre: 'hola', archivos: [{ ruta: 'a.js', contenido: 'console.log("x{y}z")' }], ejecutar: 'node a.js' }) +
        '\n```\n¡Éxito!');
    assert.equal(r.nombre, 'hola');
    assert.equal(r.archivos[0].contenido, 'console.log("x{y}z")'); // llaves EN cadenas sobreviven
    assert.equal(prog.interpretarPlan('no hay json aquí'), null);
});

test('TALLER REAL: escribe la jaula y corre node de verdad (éxito y error)', async () => {
    const dir = dirTemporal();
    const ok = taller.escribir(dir, 'demo', [
        { ruta: 'main.js', contenido: 'console.log("hola desde la jaula");' },
        { ruta: 'sub/dato.json', contenido: '{"x":1}' }
    ]);
    assert.equal(ok.ok, true);
    assert.ok(fs.existsSync(path.join(ok.carpeta, 'sub', 'dato.json')));
    const r = await taller.ejecutar(ok.carpeta, 'node main.js');
    assert.equal(r.codigo, 0);
    assert.ok(r.stdout.includes('hola desde la jaula'));
    // Y un programa roto devuelve su error de verdad:
    const mal = taller.escribir(dir, 'roto', [{ ruta: 'main.js', contenido: 'esto no es js((' }]);
    const r2 = await taller.ejecutar(mal.carpeta, 'node main.js');
    assert.notEqual(r2.codigo, 0);
    assert.ok(r2.stderr.length > 0);
    // Órdenes ajenas, rechazadas sin ejecutar:
    const r3 = await taller.ejecutar(ok.carpeta, 'cmd /c dir');
    assert.equal(r3.codigo, 1);
    assert.ok(r3.stderr.includes('no permitida'));
});

test('CICLO COMPLETO: falla a la 1ª, lee su error, se corrige a la 2ª', async () => {
    const dir = dirTemporal();
    const prompts = [];
    let vez = 0;
    const io = {
        pensar: async (_s, prompt) => {
            prompts.push(prompt);
            vez++;
            const plan = vez === 1
                ? { nombre: 'contador', archivos: [{ ruta: 'main.js', contenido: 'console.lgo("1,2,3")' }], ejecutar: 'node main.js' }
                : { nombre: 'contador', archivos: [{ ruta: 'main.js', contenido: 'console.log("1,2,3")' }], ejecutar: 'node main.js' };
            return { ok: true, texto: 'Mi plan: ' + JSON.stringify(plan) };
        },
        escribir: (n, a) => taller.escribir(dir, n, a),
        ejecutar: (c, o) => taller.ejecutar(c, o),
        avisar: () => {}
    };
    const r = await prog.programar('un contador', io, { rondas: 3 });
    assert.equal(r.ok, true);
    assert.equal(r.rondas, 2, 'cayó, leyó el error y se levantó');
    assert.ok(r.texto.includes('FUNCIONANDO a la ronda 2'));
    assert.ok(prompts[1].includes('FALLÓ al ejecutar'), 'el error viajó al cerebro');
    assert.ok(/lgo|not a function|TypeError/i.test(prompts[1]), 'con el stderr real adentro');
});

test('CICLO: proyecto web sin ejecución termina a la primera con instrucciones', async () => {
    const dir = dirTemporal();
    const io = {
        pensar: async () => ({
            ok: true,
            texto: JSON.stringify({
                nombre: 'notas-web',
                archivos: [{ ruta: 'index.html', contenido: '<!DOCTYPE html><title>Notas</title>' }],
                ejecutar: '', notas: 'Doble clic y listo.'
            })
        }),
        escribir: (n, a) => taller.escribir(dir, n, a),
        ejecutar: () => { throw new Error('no debería ejecutar nada'); },
        avisar: () => {}
    };
    const r = await prog.programar('una app de notas', io, {});
    assert.equal(r.ok, true);
    assert.ok(r.texto.includes('index.html'));
});

test('CICLO: si nunca compila, agota las rondas y CONFIESA el último error', async () => {
    const dir = dirTemporal();
    const io = {
        pensar: async () => ({
            ok: true,
            texto: JSON.stringify({ nombre: 'maldito', archivos: [{ ruta: 'm.js', contenido: 'syntax((error' }], ejecutar: 'node m.js' })
        }),
        escribir: (n, a) => taller.escribir(dir, n, a),
        ejecutar: (c, o) => taller.ejecutar(c, o),
        avisar: () => {}
    };
    const r = await prog.programar('algo imposible', io, { rondas: 2 });
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('Agoté 2 rondas'));
    assert.ok(r.carpeta, 'el código queda a la vista aunque falle');
});

test('RESPALDO: si Coarena da 402, avisa y sigue con SambaNova sin morir', async () => {
    const avisos = [];
    const candidatos = [
        { id: 'coarena (claude-fable-5)', pensar: async () => ({ ok: false, texto: 'Coarena dice «402: pago requerido»…' }) },
        { id: 'sambanova (DeepSeek-V3.1)', pensar: async () => ({ ok: true, texto: 'JSON del plan' }) }
    ];
    const cer = prog.pensarConRespaldo(candidatos, (x) => avisos.push(x));
    const r = await cer.pensar('sys', 'prompt');
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'JSON del plan');
    assert.equal(avisos.length, 1);
    assert.ok(avisos[0].includes('coarena') && avisos[0].includes('402') && avisos[0].includes('sambanova'),
        'el aviso confiesa quién falló, por qué, y con quién sigue');
    assert.equal(cer.idActual(), 'sambanova (DeepSeek-V3.1)', 'se queda con el que respondió');
    // Y la ronda siguiente ya NO vuelve a molestar al caído:
    await cer.pensar('sys', 'prompt2');
    assert.equal(avisos.length, 1);
});

test('RESPALDO: si TODOS fallan, devuelve el último error con honestidad', async () => {
    const cer = prog.pensarConRespaldo([
        { id: 'a', pensar: async () => ({ ok: false, texto: 'error a' }) },
        { id: 'b', pensar: async () => ({ ok: false, texto: 'error b' }) }
    ], () => {});
    const r = await cer.pensar('s', 'p');
    assert.equal(r.ok, false);
    assert.equal(r.texto, 'error b');
});

test('GUARDIÁN: main.js cablea la Programadora con el cerebro más potente', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes("['coarena', 'sambanova', 'openrouter', 'groq', 'ollama']"), 'orden de poder: Coarena→SambaNova→OpenRouter→Groq→local');
    assert.ok(main.includes('programadoraMod.pensarConRespaldo(candidatos'), 'con respaldo: un 402 ya no mata el encargo');
    assert.ok(main.includes('nubes.interpretarOrdenNube(limpio)'), 'órdenes de nube sobre texto CRUDO, no llano');
    assert.ok(main.includes('programadoraMod.interpretarOrden(limpio)'), 'el pedido viaja CRUDO');
    assert.ok(main.includes('shell.openPath(r.carpeta)'), 'la jaula se abre sola al terminar');
    const { CONFIG_POR_DEFECTO } = require('../main/config.js');
    for (const k of ['sambanovaApiKey', 'sambanovaModelo', 'coarenaApiKey', 'coarenaModelo', 'programadoraMotor', 'programadoraRondas']) {
        assert.ok(k in CONFIG_POR_DEFECTO, 'clave oficial: ' + k);
    }
});
