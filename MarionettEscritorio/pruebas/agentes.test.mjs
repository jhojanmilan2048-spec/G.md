/** Pruebas E6b-2: el EQUIPO de la Programadora (diagrama del usuario).
 *  Cerebros guionizados + taller REAL (node de verdad en jaula temporal). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const ag = require('../main/programadora/agentes.js');
const taller = require('../main/programadora/taller.js');

const dirTemporal = () => mkdtempSync(join(tmpdir(), 'marionett-equipo-'));
const plan = (contenido, nombre = 'app') => JSON.stringify({
    nombre, archivos: [{ ruta: 'main.js', contenido }], ejecutar: 'node main.js'
});
const planificadoraOk = JSON.stringify({ tareas: ['diseñar UI', 'guardar datos', 'probar'], criterios: ['guarda al recargar'] });
const arquitectaOk = JSON.stringify({ archivos: [{ ruta: 'main.js', proposito: 'todo' }], decisiones: ['un solo archivo'] });
const apruebo = JSON.stringify({ aprobado: true, observaciones: [] });

function ioBase(dir, baratos, potentes, extra) {
    let b = 0, p = 0;
    const avisos = [], sistemasPotentes = [], promptsPotentes = [];
    const io = Object.assign({
        pensarBarato: async () => baratos[Math.min(b++, baratos.length - 1)],
        pensarPotente: async (s, pr) => { sistemasPotentes.push(s); promptsPotentes.push(pr); return potentes[Math.min(p++, potentes.length - 1)]; },
        escribir: (n, a) => taller.escribir(dir, n, a),
        ejecutar: (c, o) => taller.ejecutar(c, o),
        avisar: (t) => avisos.push(t),
        escribirBitacora: (c, t) => taller.escribirBitacora(c, t)
    }, extra || {});
    return { io, avisos, sistemasPotentes, promptsPotentes };
}

test('EQUIPO feliz: Planificadora → Arquitecta → Coder → Executor → Revisora APRUEBA', async () => {
    const dir = dirTemporal();
    const { io, avisos } = ioBase(dir,
        [{ ok: true, texto: planificadoraOk }, { ok: true, texto: arquitectaOk }, { ok: true, texto: apruebo }],
        [{ ok: true, texto: plan('console.log("lista de tareas ok")') }]);
    const r = await ag.programarEnEquipo('una lista de tareas', io, { rondas: 3 });
    assert.equal(r.ok, true);
    assert.equal(r.rondas, 1);
    assert.ok(r.texto.includes('aprobado por la Revisora'));
    const todo = avisos.join('\n');
    assert.ok(todo.includes('Planificadora: 3 tareas'));
    assert.ok(todo.includes('Arquitecta: 1 archivo'));
    assert.ok(todo.includes('Revisora: APROBADO'));
    // La bitácora (reasoning trace) quedó DENTRO de la jaula:
    const bit = fs.readFileSync(path.join(r.carpeta, '_bitacora.md'), 'utf8');
    assert.ok(bit.includes('Planificadora:') && bit.includes('Executor ronda 1: OK') && bit.includes('Revisora: APROBADO'));
});

test('DOCTORA: el error real viaja con su encargo de diagnóstico y se cura', async () => {
    const dir = dirTemporal();
    const lecciones = [];
    const { io, sistemasPotentes, promptsPotentes } = ioBase(dir,
        [{ ok: true, texto: planificadoraOk }, { ok: true, texto: arquitectaOk }, { ok: true, texto: apruebo }],
        [{ ok: true, texto: plan('console.lgo("bug")') }, { ok: true, texto: plan('console.log("curado")') }],
        { guardarLeccion: (l) => lecciones.push(l) });
    const r = await ag.programarEnEquipo('un contador', io, { rondas: 3 });
    assert.equal(r.ok, true);
    assert.equal(r.rondas, 2);
    assert.ok(sistemasPotentes[1].includes('DOCTORA'), 'la 2ª llamada potente fue con el encargo de Doctora');
    assert.ok(promptsPotentes[1].includes('FALLÓ al ejecutar'), 'con el stderr real adentro');
    assert.equal(lecciones.length, 1, 'la cura quedó en la memoria de errores');
    assert.ok(lecciones[0].cura.includes('ronda 2'));
});

test('REVISORA rechaza una vez → el Coder corrige → entrega sin segunda revisión', async () => {
    const dir = dirTemporal();
    const rechazo = JSON.stringify({ aprobado: false, observaciones: ['no guarda al recargar'] });
    const { io, avisos, promptsPotentes } = ioBase(dir,
        [{ ok: true, texto: planificadoraOk }, { ok: true, texto: arquitectaOk }, { ok: true, texto: rechazo }],
        [{ ok: true, texto: plan('console.log("v1")') }, { ok: true, texto: plan('console.log("v2 con guardado")') }]);
    const r = await ag.programarEnEquipo('una lista que guarde', io, { rondas: 3 });
    assert.equal(r.ok, true);
    assert.equal(r.rondas, 2);
    assert.ok(r.texto.includes('observaciones de la Revisora corregidas'));
    assert.ok(promptsPotentes[1].includes('no guarda al recargar'), 'la observación llegó al Coder');
    assert.ok(avisos.join('\n').includes('Revisora pidió cambios'));
});

test('REGLA DE HIERRO: cerebros de apoyo MUERTOS no matan el encargo', async () => {
    const dir = dirTemporal();
    const { io, avisos } = ioBase(dir,
        [{ ok: false, texto: 'apoyo caído' }],
        [{ ok: true, texto: plan('console.log("solo el coder")') }]);
    const r = await ag.programarEnEquipo('algo', io, { rondas: 3 });
    assert.equal(r.ok, true, 'el encargo sobrevive sin apoyos');
    const todo = avisos.join('\n');
    assert.ok(todo.includes('no dio un plan útil'), 'confiesa que la Planificadora calló');
    assert.ok(todo.includes('Revisora') && todo.includes('no respondió'), 'confiesa que la Revisora calló');
});

test('ANTI-BUCLE: el mismo error dos veces dispara «cambia de enfoque» a la Doctora', async () => {
    const dir = dirTemporal();
    const { io, promptsPotentes } = ioBase(dir,
        [{ ok: false, texto: 'x' }],
        [{ ok: true, texto: plan('syntax((error', 'maldito') }]); // siempre el mismo bug
    const r = await ag.programarEnEquipo('imposible', io, { rondas: 3 });
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('agotó 3 rondas'));
    assert.ok(!promptsPotentes[1].includes('CAMBIA DE ENFOQUE'), '1ª corrección: error nuevo, sin alerta');
    assert.ok(promptsPotentes[2].includes('CAMBIA DE ENFOQUE'), '2ª corrección: MISMO error → alerta de bucle');
});

test('MEMORIA: las lecciones viejas entran al prompt del Coder del siguiente encargo', async () => {
    const dir = dirTemporal();
    const { io, promptsPotentes } = ioBase(dir,
        [{ ok: false, texto: 'x' }],
        [{ ok: true, texto: plan('console.log("ok")') }],
        { cargarMemoria: () => [{ error: 'ReferenceError: localStorage is not defined en node', cura: 'la Doctora lo resolvió en la ronda 2' }] });
    await ag.programarEnEquipo('otra app', io, { rondas: 3 });
    assert.ok(promptsPotentes[0].includes('LECCIONES DE ERRORES PASADOS'));
    assert.ok(promptsPotentes[0].includes('localStorage is not defined'));
});

test('TALLER: memoria de errores persiste en disco y respeta el tope de 30', () => {
    const dir = dirTemporal();
    assert.deepEqual(taller.cargarMemoria(dir), [], 'nace vacía sin reventar');
    for (let i = 1; i <= 33; i++) taller.guardarLeccion(dir, { pedido: 'p' + i, error: 'e' + i });
    const m = taller.cargarMemoria(dir);
    assert.equal(m.length, taller.MAX_LECCIONES);
    assert.equal(m[0].error, 'e4', 'las más viejas se fueron');
    assert.equal(m[29].error, 'e33');
    assert.ok(m[0].fecha, 'cada lección lleva fecha');
});

test('GUARDIÁN: main.js cablea el equipo completo con el reparto acordado', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('agentesMod.programarEnEquipo(pedido'), 'el equipo es la vía oficial');
    assert.ok(main.includes('pensarPotente: cer.pensar'), 'potente = Coder/Doctora con respaldo entre nubes');
    assert.ok(main.includes('pensarBarato: apoyo.pensar'), 'barato = apoyos (groq→gemma)');
    assert.ok(main.includes('cargarMemoria: () => taller.cargarMemoria(dirDatos)'), 'memoria de errores conectada');
    assert.ok(main.includes('escribirBitacora: (c, t) => taller.escribirBitacora(c, t)'), 'bitácora conectada');
    assert.ok(main.includes('cerebrosBaratos'), 'los apoyos nunca gastan la nube potente');
});
