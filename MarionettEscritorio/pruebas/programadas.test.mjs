/** Pruebas de las órdenes programadas (cron en lenguaje natural). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const programadas = require('../main/operadora/programadas.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-prog-'));
}

test('parsear: «cada noche a las 10» entiende que es pm', () => {
    const t = programadas.parsear('cada noche a las 10 ordena mis descargas');
    assert.equal(t.horaMin, 22 * 60);
    assert.equal(t.orden, 'ordena mis descargas');
    assert.equal(t.descripcionHora, '22:00');
});

test('parsear: variantes con am/pm, minutos y períodos', () => {
    assert.equal(programadas.parsear('todos los días a las 8 am ordena mis archivos').horaMin, 8 * 60);
    assert.equal(programadas.parsear('cada tarde a las 3:30 ordena mis descargas').horaMin, 15 * 60 + 30);
    assert.equal(programadas.parsear('cada mañana a las 7 ordena el escritorio').horaMin, 7 * 60);
    // pm explícito manda sobre el período.
    assert.equal(programadas.parsear('cada dia a las 9 pm ordena mis descargas').horaMin, 21 * 60);
    // No-tareas pasan de largo.
    assert.equal(programadas.parsear('ordena mis descargas'), null);
    assert.equal(programadas.parsear('recuérdame la reunión a las 3'), null);
    assert.equal(programadas.parsear('cada noche a las 99 ordena'), null);
});

test('agregar, describir y cancelar por número y por texto', () => {
    const dir = dirTemporal();
    const id1 = programadas.agregar(dir, programadas.parsear('cada noche a las 10 ordena mis descargas'), 1000);
    programadas.agregar(dir, programadas.parsear('cada mañana a las 8 abre spotify'), 2000);
    assert.equal(id1, 1);
    const texto = programadas.describir(dir);
    assert.match(texto, /\[1\] todos los días a las 22:00/);
    assert.match(texto, /\[2\] todos los días a las 08:00/);
    assert.equal(programadas.cancelar(dir, '1'), 1);
    assert.equal(programadas.cancelar(dir, 'spotify'), 1);
    assert.equal(programadas.listar(dir).length, 0);
    assert.match(programadas.describir(dir), /No tengo tareas/);
});

test('tocaDisparar: después de la hora, una sola vez al día', () => {
    const tarea = { horaMin: 22 * 60, ultimoDia: '' };
    const diez05 = new Date(2026, 10, 14, 22, 5).getTime();
    const nueve = new Date(2026, 10, 14, 21, 0).getTime();
    assert.equal(programadas.tocaDisparar(tarea, nueve), false);
    assert.equal(programadas.tocaDisparar(tarea, diez05), true);
    // Ya disparada hoy → no repite.
    tarea.ultimoDia = programadas.diaDe(diez05);
    assert.equal(programadas.tocaDisparar(tarea, diez05 + 60000), false);
    // Al día siguiente vuelve a tocar.
    const manana = new Date(2026, 10, 15, 22, 1).getTime();
    assert.equal(programadas.tocaDisparar(tarea, manana), true);
});

test('reclamarVencidas marca el día y no entrega dos veces', () => {
    const dir = dirTemporal();
    programadas.agregar(dir, programadas.parsear('cada noche a las 10 ordena mis descargas'), 1000);
    const diez05 = new Date(2026, 10, 14, 22, 5).getTime();
    const v1 = programadas.reclamarVencidas(dir, diez05);
    assert.equal(v1.length, 1);
    assert.equal(v1[0].orden, 'ordena mis descargas');
    const v2 = programadas.reclamarVencidas(dir, diez05 + 60000);
    assert.equal(v2.length, 0);
});
