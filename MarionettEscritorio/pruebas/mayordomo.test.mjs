/**
 * Pruebas del MAYORDOMO: Marionett enciende sus propios servidores.
 * Se prueba con un servidor HTTP real de juguete (nada de imitaciones
 * del spawn): el mayordomo debe detectarlo muerto, levantarlo de
 * verdad, verlo vivo y apagarlo al salir.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mayordomoMod = require('../main/mayordomo.js');
const aqui = path.dirname(fileURLToPath(import.meta.url));
const servidorFalso = path.join(aqui, 'fixtures', 'servidor_falso.mjs');

function defsDePrueba(puerto, instalado = true) {
    return {
        juguete: {
            titulo: 'servicio de juguete',
            instalado: () => instalado,
            comando: () => ({ exe: process.execPath, args: [servidorFalso, String(puerto)], cwd: aqui }),
            urlSalud: 'http://127.0.0.1:' + puerto + '/salud',
            esperaMaxMs: 15000,
            comoInstalar: 'instalar_juguete.ps1'
        }
    };
}

test('mayordomo: arranca de verdad un servidor muerto y lo apaga al salir', async () => {
    const puerto = 18931;
    const dirDatos = fs.mkdtempSync(path.join(os.tmpdir(), 'mayordomo-'));
    const avisos = [];
    const m = mayordomoMod.crearMayordomo({
        raiz: aqui, dirDatos,
        definiciones: defsDePrueba(puerto),
        avisar: (t) => avisos.push(t),
        sondeoMs: 150
    });
    assert.equal(await m.asegurar('juguete'), 'arrancado');
    // Vivo de verdad: el fetch real responde.
    assert.equal(await mayordomoMod.estaVivo('http://127.0.0.1:' + puerto + '/salud'), true);
    // Segunda llamada: ya está vivo, no arranca otro.
    assert.equal(await m.asegurar('juguete'), 'ya');
    // El registro en disco existe.
    assert.ok(fs.existsSync(path.join(dirDatos, 'registros', 'juguete.log')));
    // detenerTodo lo mata y el puerto queda libre.
    m.detenerTodo();
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(await mayordomoMod.estaVivo('http://127.0.0.1:' + puerto + '/salud'), false);
});

test('mayordomo: servicio sin instalar => falta, con explicación que apunta al instalador', async () => {
    const dirDatos = fs.mkdtempSync(path.join(os.tmpdir(), 'mayordomo-'));
    const m = mayordomoMod.crearMayordomo({
        raiz: aqui, dirDatos, definiciones: defsDePrueba(18932, false), sondeoMs: 150
    });
    assert.equal(await m.asegurar('juguete'), 'falta');
    const texto = m.explicar('juguete', 'falta');
    assert.ok(texto.includes('instalar_juguete.ps1'));
    assert.ok(texto.includes('nunca más'));   // la promesa: consola solo para instalar
    m.detenerTodo();
});

test('mayordomo: estado() reporta vivo/apagado/sin instalar', async () => {
    const puerto = 18933;
    const dirDatos = fs.mkdtempSync(path.join(os.tmpdir(), 'mayordomo-'));
    const m = mayordomoMod.crearMayordomo({
        raiz: aqui, dirDatos, definiciones: defsDePrueba(puerto), sondeoMs: 150
    });
    assert.match(await m.estado(), /apagado/);
    await m.asegurar('juguete');
    assert.match(await m.estado(), /VIVO \(lo enciendo yo\)/);
    m.detenerTodo();
});

test('mayordomo: definiciones por defecto cubren voz, vision y ollama con sus puertos', () => {
    const d = mayordomoMod.definicionesPorDefecto('/raiz', { vozPuerto: 9001, visionPuerto: 9002 });
    assert.ok(d.voz.urlSalud.includes('9001'));
    assert.ok(d.vision.urlSalud.includes('9002'));
    assert.ok(d.ollama.urlSalud.includes('11434/api/tags'));
    assert.ok(d.voz.comoInstalar.includes('instalar_voz.ps1'));
});

test('mayordomo: órdenes de chat («¿cómo están tus servicios?»)', () => {
    assert.equal(mayordomoMod.interpretarOrdenServicios('como estan tus servicios'), 'estado');
    assert.equal(mayordomoMod.interpretarOrdenServicios('estado de los servidores'), 'estado');
    assert.equal(mayordomoMod.interpretarOrdenServicios('enciende tus servicios'), 'encender');
    assert.equal(mayordomoMod.interpretarOrdenServicios('limpia el disco'), null);
});

test('GUARDIÁN: main.js ya no manda al usuario a la consola para ENCENDER servidores', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    // Prohibido: instrucciones de arranque manual (la consola queda solo para instalar).
    assert.ok(!main.includes('servidor_voz.py (instalar'), 'quedó la vieja orden de consola de voz');
    assert.ok(!main.includes('venv\\\\Scripts\\\\python.exe servidor_voz.py'), 'arranque manual de voz');
    assert.ok(!main.includes('venv\\\\Scripts\\\\python.exe vision'), 'arranque manual de visión');
    assert.ok(!main.includes('arranca el servidor de visión'), 'regaño de visión manual');
    // Obligatorio: el mayordomo en los cuatro frentes.
    assert.ok(main.includes("mayordomo.asegurar('vision')"));
    assert.ok(main.includes("mayordomo.asegurar('voz')"));
    assert.ok(main.includes('mayordomo.arrancarInstalados()'));
    assert.ok(main.includes('mayordomo.detenerTodo()'));
});

/* ------------------------------------------------------------------ */
/* 2026-11-15 ronda 5: la bodega recordada manda + reinicio a propósito */
/* ------------------------------------------------------------------ */

test('mayordomo: config.ollamaDirModelos manda sobre todo al armar `ollama serve`', () => {
    const previo = process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODELS = '/otra/parte';
    try {
        const d = mayordomoMod.definicionesPorDefecto('/raiz', { ollamaDirModelos: 'D:\\.ollama\\models' });
        assert.equal(d.ollama.comando().env.OLLAMA_MODELS, 'D:\\.ollama\\models');
    } finally {
        if (previo === undefined) delete process.env.OLLAMA_MODELS;
        else process.env.OLLAMA_MODELS = previo;
    }
});

test('mayordomo: reiniciar() mata el proceso propio y lo renace sin que el vigía chille', async () => {
    const puerto = 18941;
    const dirDatos = fs.mkdtempSync(path.join(os.tmpdir(), 'mayordomo-'));
    const avisos = [];
    const m = mayordomoMod.crearMayordomo({
        raiz: aqui, dirDatos,
        definiciones: defsDePrueba(puerto),
        avisar: (t) => avisos.push(t),
        sondeoMs: 150
    });
    assert.equal(await m.asegurar('juguete'), 'arrancado');
    assert.equal(await m.reiniciar('juguete'), 'arrancado');   // renace de verdad
    assert.equal(await mayordomoMod.estaVivo('http://127.0.0.1:' + puerto + '/salud'), true);
    // El vigía NO debe haber gritado «se me cayó»: fue un reinicio a propósito.
    assert.ok(!avisos.some((a) => a.includes('cayó')), 'el reinicio no es una caída: ' + avisos.join(' | '));
    m.detenerTodo();
    await new Promise((r) => setTimeout(r, 500));
});

test('GUARDIÁN: el rastreo que encuentra bodega hace MUDANZA de puerto, no guerra', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    assert.ok(main.includes('ollamaDirModelos'), 'debe recordar la bodega en config');
    assert.ok(main.includes('PUERTO_OLLAMA_PROPIO = 11500'), 'debe tener su puerto propio');
    assert.ok(main.includes("mayordomo.reiniciar('ollama')"), 'debe renacer su propio serve');
    assert.ok(!main.includes('taskkill'), 'PROHIBIDO pelear por el 11434: la app de Ollama revive sola');
    assert.ok(main.includes('Model location'), 'y dejar el plan B manual por escrito');
});

test('mayordomo: el serve propio nace en el puerto de la config (OLLAMA_HOST)', () => {
    const d = mayordomoMod.definicionesPorDefecto('/raiz', { ollamaPuerto: 11500, ollamaDirModelos: 'D:\\.ollama\\models' });
    const c = d.ollama.comando();
    assert.equal(c.env.OLLAMA_HOST, '127.0.0.1:11500');
    assert.equal(c.env.OLLAMA_MODELS, 'D:\\.ollama\\models');
    assert.ok(d.ollama.urlSalud.includes('11500'), 'la salud también debe mirar el puerto propio');
});
