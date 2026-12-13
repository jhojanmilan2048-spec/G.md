/**
 * E6e — oido.exe (whisper.cpp): el oído sin Python.
 *
 * Guardianes de esta entrega:
 *  - la URL del binario es la OFICIAL de ggml-org y está PINEADA;
 *  - los args del servidor van en ARRAY (cero shell, regla de la casa);
 *  - instalar() es honesta: cada fracaso dice qué pasó y cómo seguir;
 *  - transcribir()/subtitular() devuelven EXACTAMENTE los mismos
 *    contratos que voz.js (nadie aguas arriba nota el cambio de motor);
 *  - el SRT de whisper-server se convierte en los segmentos
 *    {inicio, fin, texto} que la Editora ya come.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const oido = require('../main/voz/oidocpp.js');

/* ------------------------------------------------------------------ */
/* URLs pineadas: nada de «latest» sorpresa                            */
/* ------------------------------------------------------------------ */

test('el zip es el OFICIAL de ggml-org y la versión está pineada', () => {
    assert.ok(oido.URL_ZIP.startsWith('https://github.com/ggml-org/whisper.cpp/releases/download/'));
    assert.ok(oido.URL_ZIP.includes(oido.VERSION_WHISPER));
    assert.ok(oido.URL_ZIP.endsWith('whisper-bin-x64.zip'));
    assert.match(oido.VERSION_WHISPER, /^v\d+\.\d+\.\d+$/);
});

test('el modelo viene del HF oficial de ggerganov', () => {
    const u = oido.urlModelo('ggml-small-q5_1.bin');
    assert.equal(u, 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin');
});

test('el oído nuevo vive en datos (sobrevive a cada zip de la app)', () => {
    assert.ok(oido.carpeta('C:\\datos').endsWith('oido'));
});

/* ------------------------------------------------------------------ */
/* Órdenes de chat                                                     */
/* ------------------------------------------------------------------ */

test('órdenes: instalar', () => {
    for (const t of ['instala mi oído nuevo', 'Instálame el oído nuevo',
        'instala tu oido sin python', 'instala oido.exe', 'instala el oido cpp']) {
        assert.equal(oido.interpretarOrdenOido(t), 'instalar', t);
    }
});

test('órdenes: cambiar de motor y estado', () => {
    assert.equal(oido.interpretarOrdenOido('usa el oído nuevo'), 'cpp');
    assert.equal(oido.interpretarOrdenOido('usa tu oido exe'), 'cpp');
    assert.equal(oido.interpretarOrdenOido('usa el oído clásico'), 'python');
    assert.equal(oido.interpretarOrdenOido('usa tu oido de python'), 'python');
    assert.equal(oido.interpretarOrdenOido('¿qué oído usas?'), 'estado');
    assert.equal(oido.interpretarOrdenOido('cual oido tienes'), 'estado');
});

test('órdenes: lo que NO es orden del oído sigue de largo', () => {
    assert.equal(oido.interpretarOrdenOido('activa la voz'), null);
    assert.equal(oido.interpretarOrdenOido('instala photoshop'), null);
    assert.equal(oido.interpretarOrdenOido('usa el cerebro local'), null);
    assert.equal(oido.interpretarOrdenOido('hola'), null);
});

/* ------------------------------------------------------------------ */
/* Args del servidor: ARRAY, cero shell                                */
/* ------------------------------------------------------------------ */

test('argsServidor: array puro con modelo junto al exe y puerto de config', () => {
    const args = oido.argsServidor({ oidoExe: 'C:\\datos\\oido\\x\\whisper-server.exe', oidoModelo: 'ggml-small-q5_1.bin', vozPuerto: 9001 });
    assert.ok(Array.isArray(args));
    const m = args[args.indexOf('-m') + 1];
    assert.ok(m.includes('ggml-small-q5_1.bin'));
    assert.equal(args[args.indexOf('--port') + 1], '9001');
    assert.equal(args[args.indexOf('--host') + 1], '127.0.0.1');
    assert.equal(args[args.indexOf('-l') + 1], 'es');
    // Cero shell: ningún arg con operadores de cmd.
    for (const a of args) assert.ok(!/[&|><^%]/.test(a), 'arg sospechoso: ' + a);
});

test('argsServidor: puerto por defecto 8777 (el mismo de siempre)', () => {
    const args = oido.argsServidor({ oidoExe: 'C:\\x\\whisper-server.exe' });
    assert.equal(args[args.indexOf('--port') + 1], '8777');
});

/* ------------------------------------------------------------------ */
/* instalar(): la coreografía con io falso                             */
/* ------------------------------------------------------------------ */

function ioInstalar(sobres) {
    const s = sobres || {};
    const llamadas = { descargas: [], ps: [], avisos: [] };
    return {
        llamadas,
        crearCarpeta: () => {},
        existe: (ruta) => (s.existe ? s.existe(ruta) : false),
        descargar: async (url, destino) => { llamadas.descargas.push(url); return s.descarga !== false ? 1000 : null; },
        correrPS: async (guion) => { llamadas.ps.push(guion); return s.ps === false ? null : 'LISTO'; },
        buscarExe: (dir, nombre) => (s.exe === false ? null
            : (s.exeDespues && !llamadas.ps.length ? null : dir + '\\Release\\' + nombre)),
        avisar: (t) => llamadas.avisos.push(t)
    };
}

test('instalar feliz: baja zip oficial, descomprime, baja modelo', async () => {
    const io = ioInstalar({ exeDespues: true });
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, true);
    assert.ok(r.exe.endsWith('whisper-server.exe'));
    assert.equal(io.llamadas.descargas[0], oido.URL_ZIP);
    assert.ok(io.llamadas.descargas[1].includes('huggingface.co/ggerganov'));
    assert.ok(io.llamadas.ps[0].includes('Expand-Archive'));
    // El aviso cumple la promesa anti-Tauri: nada que compilar.
    assert.ok(io.llamadas.avisos[0].includes('nada que compilar'));
});

test('instalar: sin internet lo dice y pide reintentar luego', async () => {
    const io = ioInstalar({ descarga: false });
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, false);
    assert.ok(r.error.includes('instala mi oído nuevo'));
});

test('instalar: si Expand-Archive falla, dice dónde quedó el zip', async () => {
    const io = ioInstalar({ ps: false, exeDespues: true });
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, false);
    assert.ok(r.error.includes('whisper-bin-x64.zip'));
});

test('instalar: zip sin whisper-server.exe = formato cambió, honesto', async () => {
    const io = ioInstalar({ exe: false });
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, false);
    assert.ok(/formato del release cambi/.test(r.error));
});

test('instalar reanuda: exe ya presente → solo baja el modelo', async () => {
    const io = ioInstalar({});
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, true);
    assert.equal(io.llamadas.descargas.length, 1);
    assert.ok(io.llamadas.descargas[0].includes('huggingface.co'));
});

test('instalar idempotente: exe Y modelo presentes → cero descargas', async () => {
    const io = ioInstalar({ existe: () => true });
    const r = await oido.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, true);
    assert.equal(io.llamadas.descargas.length, 0);
});

/* ------------------------------------------------------------------ */
/* Multipart y SRT                                                     */
/* ------------------------------------------------------------------ */

test('construirMultipart: frontera coherente y archivo binario intacto', () => {
    const wav = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0xff]);
    const m = oido.construirMultipart({ response_format: 'json' }, { nombre: 'a.wav', contenido: wav }, 'FRONTERA');
    assert.equal(m.tipo, 'multipart/form-data; boundary=FRONTERA');
    const s = m.cuerpo.toString('latin1');
    assert.ok(s.includes('name="response_format"\r\n\r\njson'));
    assert.ok(s.includes('filename="a.wav"'));
    assert.ok(s.endsWith('--FRONTERA--\r\n'));
    assert.ok(m.cuerpo.includes(wav), 'los bytes del wav deben viajar tal cual');
});

test('srtASegmentos: el SRT de whisper-server → {inicio, fin, texto}', () => {
    const srt = '1\n00:00:00,320 --> 00:00:02,500\nHola Marionett.\n\n2\n00:01:02,000 --> 00:01:05,750\nSegunda línea\ncon salto.\n\n';
    const seg = oido.srtASegmentos(srt);
    assert.equal(seg.length, 2);
    assert.equal(seg[0].inicio, 0.32);
    assert.equal(seg[0].fin, 2.5);
    assert.equal(seg[0].texto, 'Hola Marionett.');
    assert.equal(seg[1].inicio, 62);
    assert.equal(seg[1].texto, 'Segunda línea con salto.');
});

test('srtASegmentos: basura y bloques vacíos no revientan', () => {
    assert.deepEqual(oido.srtASegmentos(''), []);
    assert.deepEqual(oido.srtASegmentos('no soy un srt'), []);
    assert.deepEqual(oido.srtASegmentos('1\n00:00:00,000 --> 00:00:01,000\n\n'), []);
});

/* ------------------------------------------------------------------ */
/* transcribir(): mismo contrato que voz.js                            */
/* ------------------------------------------------------------------ */

function ioTranscribir(sobres) {
    const s = sobres || {};
    const archivos = new Map();
    return {
        archivos,
        dirTmp: '/tmp',
        escribir: (ruta, buf) => archivos.set(ruta, buf),
        leer: (ruta) => archivos.get(ruta) || Buffer.from('WAVFALSO'),
        borrar: (ruta) => archivos.delete(ruta),
        correrFfmpeg: async (args) => { s.argsFfmpeg = args; return { codigo: s.ffmpegCodigo ?? 0 }; },
        hayFfmpeg: async () => (s.sinFfmpeg ? null : 'ffmpeg'),
        fetchImpl: s.fetch || (async () => ({ ok: true, json: async () => ({ text: ' hola mundo \n' }) })),
        ahora: (() => { let t = 1000; return () => (t += 500); })(),
        sobres: s
    };
}

test('transcribir webm: convierte con ffmpeg a wav 16k mono y manda multipart', async () => {
    let captura = null;
    const io = ioTranscribir({
        fetch: async (url, opciones) => { captura = { url, opciones }; return { ok: true, json: async () => ({ text: 'limpia el disco' }) }; }
    });
    const r = await oido.transcribir({ vozPuerto: 8777 }, Buffer.from('opus').toString('base64'), 'webm', io);
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'limpia el disco');
    assert.ok(r.demoraMs > 0);
    assert.equal(captura.url, 'http://127.0.0.1:8777/inference');
    assert.ok(captura.opciones.headers['Content-Type'].startsWith('multipart/form-data'));
    // ffmpeg: 16 kHz mono, como exige whisper-server.
    assert.ok(io.sobres.argsFfmpeg.join(' ').includes('-ar 16000 -ac 1'));
    // Los temporales se limpian.
    assert.equal(io.archivos.size, 0);
});

test('transcribir wav: va directo, sin pasar por ffmpeg', async () => {
    const io = ioTranscribir({ sinFfmpeg: true });
    const r = await oido.transcribir({}, Buffer.from('RIFF').toString('base64'), 'wav', io);
    assert.equal(r.ok, true, 'wav no necesita ffmpeg: ' + (r.error || ''));
});

test('transcribir sin ffmpeg: error honesto con salida («usa el oído clásico»)', async () => {
    const io = ioTranscribir({ sinFfmpeg: true });
    const r = await oido.transcribir({}, 'eA==', 'webm', io);
    assert.equal(r.ok, false);
    assert.ok(r.error.includes('oído clásico'));
});

test('transcribir: ffmpeg que falla reporta el código', async () => {
    const io = ioTranscribir({ ffmpegCodigo: 1 });
    const r = await oido.transcribir({}, 'eA==', 'webm', io);
    assert.equal(r.ok, false);
    assert.ok(r.error.includes('código 1'));
});

test('transcribir: HTTP malo y error del server, sin lanzar jamás', async () => {
    const io1 = ioTranscribir({ fetch: async () => ({ ok: false, status: 500 }) });
    const r1 = await oido.transcribir({}, 'eA==', 'wav', io1);
    assert.equal(r1.ok, false);
    assert.ok(r1.error.includes('500'));
    const io2 = ioTranscribir({ fetch: async () => ({ ok: true, json: async () => ({ error: 'failed to read audio' }) }) });
    const r2 = await oido.transcribir({}, 'eA==', 'wav', io2);
    assert.equal(r2.ok, false);
    assert.ok(r2.error.includes('failed to read audio'));
    const io3 = ioTranscribir({ fetch: async () => { throw new Error('ECONNREFUSED'); } });
    const r3 = await oido.transcribir({}, 'eA==', 'wav', io3);
    assert.equal(r3.ok, false);
    assert.ok(r3.error.includes('ECONNREFUSED'));
});

/* ------------------------------------------------------------------ */
/* subtitular(): los segmentos que la Editora espera                   */
/* ------------------------------------------------------------------ */

test('subtitular: pide SRT y devuelve segmentos con tiempos', async () => {
    let captura = null;
    const io = {
        fetchImpl: async (url, opciones) => {
            captura = opciones.body.toString('latin1');
            return { ok: true, text: async () => '1\n00:00:01,000 --> 00:00:03,000\nHola.\n\n' };
        }
    };
    const r = await oido.subtitular({ vozPuerto: 8777 }, Buffer.from('RIFF').toString('base64'), 'wav', io);
    assert.equal(r.ok, true);
    assert.deepEqual(r.segmentos, [{ inicio: 1, fin: 3, texto: 'Hola.' }]);
    assert.ok(captura.includes('name="response_format"\r\n\r\nsrt'));
});

test('subtitular: servidor caído → ok:false con error, nunca lanza', async () => {
    const r = await oido.subtitular({}, 'eA==', 'wav', { fetchImpl: async () => { throw new Error('refused'); } });
    assert.equal(r.ok, false);
    assert.deepEqual(r.segmentos, []);
});

/* ------------------------------------------------------------------ */
/* salud(): cualquier respuesta del puerto = vivo                      */
/* ------------------------------------------------------------------ */

test('salud: un 404 del server también es estar VIVO (no hay /salud)', async () => {
    const s = await oido.salud({ vozPuerto: 8777, oidoModelo: 'ggml-small-q5_1.bin' },
        async () => ({ ok: false, status: 404 }));
    assert.equal(s.vivo, true);
    assert.ok(s.modelo.includes('oido.exe'));
    assert.equal(s.dispositivo, 'cpu');
});

test('salud: puerto muerto → vivo:false sin lanzar', async () => {
    const s = await oido.salud({}, async () => { throw new Error('refused'); });
    assert.equal(s.vivo, false);
});

/* ------------------------------------------------------------------ */
/* Integración: mayordomo y main.js saben del motor nuevo              */
/* ------------------------------------------------------------------ */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const mayordomo = require('../main/mayordomo.js');

test('mayordomo con oidoMotor cpp: arranca whisper-server.exe, no python', () => {
    const defs = mayordomo.definicionesPorDefecto('C:\\app', {
        oidoMotor: 'cpp', oidoExe: 'C:\\datos\\oido\\Release\\whisper-server.exe', vozPuerto: 8777
    });
    const c = defs.voz.comando();
    assert.ok(c.exe.endsWith('whisper-server.exe'));
    assert.ok(!c.args.join(' ').includes('servidor_voz.py'));
    assert.ok(Array.isArray(c.args), 'args en array: cero shell');
    assert.equal(defs.voz.vivoConCualquierRespuesta, true, 'sin /salud: cualquier respuesta = vivo');
    assert.ok(defs.voz.comoInstalar.includes('instala mi oído nuevo'));
});

test('mayordomo con oidoMotor python (o sin config): el clásico de siempre', () => {
    for (const cfg of [{}, { oidoMotor: 'python' }]) {
        const defs = mayordomo.definicionesPorDefecto('C:\\app', cfg);
        assert.ok(defs.voz.comando().args.join(' ').includes('servidor_voz.py'), JSON.stringify(cfg));
        assert.ok(!defs.voz.vivoConCualquierRespuesta);
    }
});

test('estaVivo con aceptarCualquier: 404 cuenta como vivo; sin él, no', async () => {
    const fetch404 = async () => ({ ok: false, status: 404 });
    assert.equal(await mayordomo.estaVivo('http://x/', fetch404, true), true);
    assert.equal(await mayordomo.estaVivo('http://x/', fetch404), false);
});

test('main.js despacha el oído por motor y atiende las órdenes E6e', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    for (const marca of ['oirTranscribir', 'oirSubtitular', 'oirSalud',
        'interpretarOrdenOido', 'descargarArchivo', 'correrPowerShell']) {
        assert.ok(main.includes(marca), 'falta en main.js: ' + marca);
    }
    // Los puntos de uso ya NO llaman al motor python a pelo: la ÚNICA
    // mención de voz.transcribir/subtitular/salud es dentro del despachador.
    assert.equal((main.match(/voz\.transcribir\(/g) || []).length, 1, 'transcribir: solo el despachador');
    assert.equal((main.match(/voz\.subtitular\(/g) || []).length, 1, 'subtitular: solo el despachador');
    assert.equal((main.match(/voz\.salud\(/g) || []).length, 1, 'salud: solo el despachador');
    // PowerShell con args en ARRAY, nunca cmd /c ni shell:true.
    assert.ok(main.includes("'-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command'"));
});

test('config: valores por defecto del oído nuevo (clásico sigue mandando)', () => {
    const config = require('../main/config.js');
    const base = config.CONFIG_POR_DEFECTO;
    assert.equal(base.oidoMotor, 'python', 'el clásico es el default: nadie cambia de oído sin pedirlo');
    assert.equal(base.oidoExe, '');
    assert.ok(String(base.oidoModelo).startsWith('ggml-'));
});
