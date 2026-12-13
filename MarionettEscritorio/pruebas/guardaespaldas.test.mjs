/**
 * E6d — Pruebas del GUARDAESPALDAS: reglas de nombres (disfraces),
 * firmas SHA-256 (EICAR), guiones PS, diff del arranque, reparto de
 * territorio con la Limpiadora y flujos completos con io falso.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const guardia = require('../main/guardia/guardaespaldas.js');

function dirTemporal() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'guardia-'));
}

/* ------------------------------------------------------------------ */
/* Reglas de nombres                                                   */
/* ------------------------------------------------------------------ */

test('guardia: extensión DOBLE = alerta (el disfraz clásico del phishing)', () => {
    const r = guardia.analizarNombre('factura.pdf.exe');
    assert.equal(r.nivel, 'alerta');
    assert.ok(r.motivo.includes('disfraza de .pdf'));
    assert.equal(guardia.analizarNombre('foto.jpg.scr').nivel, 'alerta');
    assert.equal(guardia.analizarNombre('video.mp4.bat').nivel, 'alerta');
});

test('guardia: truco RLO y colchón de espacios = alerta', () => {
    assert.equal(guardia.analizarNombre('curriculum\u202Efdp.exe').nivel, 'alerta');
    assert.ok(guardia.analizarNombre('curriculum\u202Efdp.exe').motivo.includes('AL REVÉS'));
    assert.equal(guardia.analizarNombre('factura.pdf                 .exe').nivel, 'alerta');
});

test('guardia: extensiones raras alertan, .exe a secas solo avisa, lo normal calla', () => {
    assert.equal(guardia.analizarNombre('regalo.scr').nivel, 'alerta');
    assert.equal(guardia.analizarNombre('abrir.hta').nivel, 'alerta');
    assert.equal(guardia.analizarNombre('instalador-vlc.exe').nivel, 'aviso');
    assert.equal(guardia.analizarNombre('apuntes.pdf'), null);
    assert.equal(guardia.analizarNombre('cancion.mp3'), null);
    assert.equal(guardia.analizarNombre('fotos.zip'), null);
});

/* ------------------------------------------------------------------ */
/* Firmas SHA-256                                                      */
/* ------------------------------------------------------------------ */

test('guardia: la base de firmas nace con EICAR y buscarFirma la encuentra', () => {
    const dir = dirTemporal();
    const f = guardia.buscarFirma(dir, guardia.SHA256_EICAR);
    assert.ok(f);
    assert.ok(f.nombre.includes('EICAR'));
    assert.equal(guardia.buscarFirma(dir, 'a'.repeat(64)), null);
});

test('guardia: revisarDescarga — firma conocida gana a todo y grita ALTO', async () => {
    const dir = dirTemporal();
    const io = { hashear: async () => guardia.SHA256_EICAR };
    const r = await guardia.revisarDescarga(dir, 'C:\\Descargas\\inocente.pdf', io);
    assert.equal(r.nivel, 'alerta');
    assert.ok(r.texto.includes('EICAR'));
    assert.ok(r.texto.includes('escanea C:\\Descargas\\inocente.pdf'));
});

test('guardia: revisarDescarga ignora lo a-medio-bajar y lo limpio', async () => {
    const dir = dirTemporal();
    const io = { hashear: async () => null };
    assert.equal(await guardia.revisarDescarga(dir, 'C:\\D\\video.mp4.crdownload', io), null);
    assert.equal(await guardia.revisarDescarga(dir, 'C:\\D\\apuntes.pdf', io), null);
    const exe = await guardia.revisarDescarga(dir, 'C:\\D\\factura.pdf.exe', io);
    assert.equal(exe.nivel, 'alerta');
});

/* ------------------------------------------------------------------ */
/* Guiones PS y arranque                                               */
/* ------------------------------------------------------------------ */

test('guardia: guionEstadoDefender PREGUNTA, no supone (y confiesa si no hay Defender)', () => {
    const g = guardia.guionEstadoDefender();
    assert.ok(g.includes('Get-MpComputerStatus'));
    assert.ok(g.includes('NODEFENDER'));
    assert.ok(g.includes('Get-MpThreatDetection'));
});

test('guardia: guionArranques cubre Run/RunOnce + Inicio + tareas no-Microsoft', () => {
    const g = guardia.guionArranques();
    assert.ok(g.includes('CurrentVersion\\Run'));
    assert.ok(g.includes('RunOnce'));
    assert.ok(g.includes('Startup'));
    assert.ok(g.includes('Get-ScheduledTask'));
    assert.ok(g.includes('Microsoft'), 'filtra la paja de Microsoft');
});

test('guardia: interpretarArranques + compararArranque = solo lo NUEVO', () => {
    const antes = guardia.interpretarArranques(
        'R\tHKCU:\\...\\Run\tOneDrive\tC:\\OneDrive.exe\r\nS\tInicio\tatajo.lnk\tC:\\x.lnk\n');
    assert.equal(antes.length, 2);
    const despues = guardia.interpretarArranques(
        'R\tHKCU:\\...\\Run\tOneDrive\tC:\\OneDrive.exe\r\nS\tInicio\tatajo.lnk\tC:\\x.lnk\n' +
        'R\tHKCU:\\...\\Run\tupdater_sospechoso\tC:\\Temp\\u.exe\n');
    const nuevos = guardia.compararArranque(antes, despues);
    assert.equal(nuevos.length, 1);
    assert.equal(nuevos[0].nombre, 'updater_sospechoso');
    assert.equal(guardia.compararArranque(despues, antes).length, 0, 'lo QUITADO no asusta');
});

/* ------------------------------------------------------------------ */
/* Reparto de territorio                                               */
/* ------------------------------------------------------------------ */

test('guardia: reparto con la Limpiadora — archivos míos, discos de ella', () => {
    assert.equal(guardia.interpretar('escanea C:\\Descargas\\raro.exe').tipo, 'escanear');
    assert.equal(guardia.interpretar('escanea factura.pdf.exe').tipo, 'escanear');
    assert.equal(guardia.interpretar('escanea el disco'), null, 'eso es de la Limpiadora');
    assert.equal(guardia.interpretar('escanea el disco d'), null);
    assert.equal(guardia.interpretar('escanea todo a fondo'), null);
    assert.equal(guardia.interpretar('analiza mis descargas').tipo, 'barrido');
    assert.equal(guardia.interpretar('¿qué hay nuevo en el arranque?').tipo, 'arranque');
    assert.equal(guardia.interpretar('hola'), null);
    assert.equal(guardia.interpretar('limpia el disco'), null);
});

/* ------------------------------------------------------------------ */
/* Flujos con io falso                                                 */
/* ------------------------------------------------------------------ */

function ioFalso(sobre) {
    const base = {
        avisos: [],
        correrPS: async () => '',
        escanearDefender: async () => ({ codigo: 0, salida: '' }),
        buscarArchivo: async (n) => ({ rutas: ['C:\\Descargas\\' + n], carpetas: [] }),
        existe: () => true,
        listarDescargas: async () => [],
        hashear: async () => null,
        avisar: (t) => base.avisos.push(t),
        ahora: () => 1700000000000
    };
    return Object.assign(base, sobre || {});
}

test('guardia: estado — parte honesto con Defender de verdad', async () => {
    guardia._reiniciar();
    const io = ioFalso({
        correrPS: async () => 'AV\tTrue\nRT\tTrue\nFIRMAS\t11/20/2026\nAMENAZAS\t0\n'
    });
    const r = guardia.procesarMensaje(dirTemporal(), { guardiaActiva: true }, 'estado del guardaespaldas', io);
    assert.ok(r.texto.includes('de verdad'));
    await guardia._ultimaTarea();
    assert.ok(io.avisos[0].includes('Defender antivirus: ACTIVO'));
    assert.ok(io.avisos[0].includes('AÚN NO TOMADA'), 'confiesa que falta la línea base');
    assert.ok(io.avisos[0].includes('el músculo de verdad es Defender'));
});

test('guardia: escanear — veredictos 0/2 de Defender, tal cual', async () => {
    guardia._reiniciar();
    const limpio = ioFalso();
    guardia.procesarMensaje(dirTemporal(), {}, 'escanea instalador.exe', limpio);
    await guardia._ultimaTarea();
    assert.ok(limpio.avisos[0].includes('LIMPIO'));
    assert.ok(limpio.avisos[0].includes('infalible'), 'ni limpio es garantía y lo dice');

    guardia._reiniciar();
    const infectado = ioFalso({ escanearDefender: async () => ({ codigo: 2, salida: 'Threat found' }) });
    guardia.procesarMensaje(dirTemporal(), {}, 'escanea C:\\D\\malo.exe', infectado);
    await guardia._ultimaTarea();
    assert.ok(infectado.avisos[0].includes('ENCONTRÓ AMENAZA'));

    guardia._reiniciar();
    const sinMp = ioFalso({ escanearDefender: async () => null });
    guardia.procesarMensaje(dirTemporal(), {}, 'escanea C:\\D\\x.exe', sinMp);
    await guardia._ultimaTarea();
    assert.ok(sinMp.avisos[0].includes('clic derecho'), 'sin MpCmdRun te da el plan B manual');
});

test('guardia: barrido de descargas — reporta disfraces, calla lo sano', async () => {
    guardia._reiniciar();
    const io = ioFalso({
        listarDescargas: async () => ['C:\\D\\apuntes.pdf', 'C:\\D\\factura.pdf.exe', 'C:\\D\\foto.png']
    });
    guardia.procesarMensaje(dirTemporal(), {}, 'analiza mis descargas', io);
    await guardia._ultimaTarea();
    assert.ok(io.avisos[0].includes('1 con algo que decir'));
    assert.ok(io.avisos[0].includes('factura.pdf.exe'));
    assert.ok(!io.avisos[0].includes('apuntes.pdf →'));
});

test('guardia: arranque — primera vez toma línea base, luego compara y exige «acepta»', async () => {
    guardia._reiniciar();
    const dir = dirTemporal();
    const io1 = ioFalso({ correrPS: async () => 'R\tHKCU\tOneDrive\tC:\\OneDrive.exe\n' });
    guardia.procesarMensaje(dir, {}, '¿qué hay nuevo en el arranque?', io1);
    await guardia._ultimaTarea();
    assert.ok(io1.avisos[0].includes('Primera foto'));
    assert.ok(guardia.leerBase(dir), 'línea base persistida');

    guardia._reiniciar();
    const io2 = ioFalso({ correrPS: async () => 'R\tHKCU\tOneDrive\tC:\\OneDrive.exe\nR\tHKCU\tbicho\tC:\\Temp\\b.exe\n' });
    guardia.procesarMensaje(dir, {}, '¿qué hay nuevo en el arranque?', io2);
    await guardia._ultimaTarea();
    assert.ok(io2.avisos[0].includes('NUEVA'));
    assert.ok(io2.avisos[0].includes('bicho'));
    assert.ok(io2.avisos[0].includes('acepta el arranque'), 'nada se vuelve normal solo');

    guardia._reiniciar();
    guardia.procesarMensaje(dir, {}, 'acepta el arranque', io2);
    await guardia._ultimaTarea();
    assert.equal(guardia.leerBase(dir).entradas.length, 2, 'base actualizada SOLO con tu permiso');
});

test('guardia: activar/desactivar devuelve el cambio para que main lo persista', () => {
    guardia._reiniciar();
    const io = ioFalso();
    const off = guardia.procesarMensaje(dirTemporal(), { guardiaActiva: true }, 'desactiva el guardaespaldas', io);
    assert.equal(off.nuevaGuardia, false);
    assert.ok(off.texto.includes('Defender sigue en lo suyo'), 'deja claro qué se apaga y qué NO');
    const on = guardia.procesarMensaje(dirTemporal(), { guardiaActiva: false }, 'activa el guardaespaldas', io);
    assert.equal(on.nuevaGuardia, true);
});

test('guardia: la ayuda confiesa que es complemento, JAMÁS antivirus', () => {
    const r = guardia.procesarMensaje(dirTemporal(), {}, '¿qué sabes vigilar?', ioFalso());
    assert.ok(r.includes('COMPLEMENTO'));
    assert.ok(r.includes('no su reemplazo'));
    assert.ok(r.includes('EICAR'));
});
