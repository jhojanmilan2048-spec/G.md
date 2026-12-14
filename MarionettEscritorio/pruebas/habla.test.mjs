/**
 * P1 — El HABLA (Piper local): la voz de Marionett.
 *
 * Guardianes:
 *  - URLs OFICIALES y PINEADAS (rhasspy/piper + rhasspy/piper-voices);
 *  - «activa la voz» sigue siendo del OÍDO: el habla usa palabras propias
 *    (colisión de órdenes = usuario encendiendo lo que no quería);
 *  - lo hablado se LIMPIA: ni *gestos*, ni emojis, ni URLs letra a letra;
 *  - el texto viaja por STDIN, jamás por argumento (cero shell);
 *  - instalar() honesta y reanudable, como oido.exe;
 *  - hablar() nunca lanza: muda antes que rota.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const habla = require('../main/voz/habla.js');
const aqui = path.dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------------ */
/* URLs pineadas                                                       */
/* ------------------------------------------------------------------ */

test('piper: binario oficial rhasspy, versión pineada, zip de Windows', () => {
    assert.ok(habla.URL_ZIP.startsWith('https://github.com/rhasspy/piper/releases/download/'));
    assert.ok(habla.URL_ZIP.includes(habla.VERSION_PIPER));
    assert.ok(habla.URL_ZIP.endsWith('piper_windows_amd64.zip'));
});

test('voces: HF oficial rhasspy/piper-voices, Daniela por defecto (femenina)', () => {
    assert.equal(habla.VOZ_DEF, 'es_AR-daniela-high');
    assert.equal(habla.urlVoz('es_AR-daniela-high'),
        'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_AR/daniela/high/es_AR-daniela-high.onnx');
    assert.ok(habla.urlVoz('es_AR-daniela-high', 'json').endsWith('.onnx.json'));
    assert.equal(habla.urlVoz('voz-inventada'), null, 'voces desconocidas no generan URLs');
});

/* ------------------------------------------------------------------ */
/* Órdenes: palabras propias, CERO colisión con el oído                */
/* ------------------------------------------------------------------ */

test('órdenes del habla: todas las formas', () => {
    assert.equal(habla.interpretarOrdenHabla('instala tu voz'), 'instalar');
    assert.equal(habla.interpretarOrdenHabla('instalame una voz hablada'), 'instalar');
    assert.equal(habla.interpretarOrdenHabla('habla en voz alta'), 'activar');
    assert.equal(habla.interpretarOrdenHabla('ponte a hablar'), 'activar');
    assert.equal(habla.interpretarOrdenHabla('modo mudo'), 'desactivar');
    assert.equal(habla.interpretarOrdenHabla('deja de hablar'), 'desactivar');
    assert.equal(habla.interpretarOrdenHabla('ya no hables'), 'desactivar');
    assert.equal(habla.interpretarOrdenHabla('prueba tu voz'), 'probar');
    assert.equal(habla.interpretarOrdenHabla('di algo'), 'probar');
    assert.equal(habla.interpretarOrdenHabla('tienes voz?'), 'estado');
    assert.equal(habla.interpretarOrdenHabla('puedes hablar'), 'estado');
});

test('GUARDIÁN anticolisión: las órdenes del OÍDO no encienden el habla', () => {
    for (const delOido of ['activa la voz', 'apaga la voz', 'activa tu voz',
        'enciende el microfono', 'prueba el microfono', 'repara mi oido',
        'instala mi oido nuevo', 'usa el oido clasico']) {
        assert.equal(habla.interpretarOrdenHabla(delOido), null, delOido);
    }
});

test('órdenes: lo ajeno sigue de largo', () => {
    for (const t of ['habla con juan', 'no hables mal de mi', 'dime algo bonito', 'instala photoshop']) {
        assert.equal(habla.interpretarOrdenHabla(t), null, t);
    }
});

/* ------------------------------------------------------------------ */
/* Lo que se lee no es lo que se escribe                               */
/* ------------------------------------------------------------------ */

test('limpiar: los *gestos tsundere* se actúan, no se recitan', () => {
    const t = habla.limpiarTextoParaHablar('N-no lo hice por ti, ¿ah? *se cruza de brazos* Es todo.');
    assert.ok(!t.includes('*'));
    assert.ok(!t.includes('se cruza de brazos'));
    assert.ok(t.includes('N-no lo hice por ti'));
});

test('limpiar: emojis y símbolos fuera; el texto queda', () => {
    const sucios = [0x1F389, 0x1F4E5, 0x2705].map((c) => String.fromCodePoint(c));
    const t = habla.limpiarTextoParaHablar('¡Listo! ' + sucios[0] + sucios[1] +
        ' Tu archivo está en orden ' + sucios[2]);
    assert.ok(!new RegExp('[' + sucios.join('') + ']', 'u').test(t));
    assert.ok(t.includes('Tu archivo está en orden'));
});

test('limpiar: URLs y rutas no se deletrean', () => {
    const t = habla.limpiarTextoParaHablar('Entra a http://192.168.1.34:8790/v/abc123 y listo');
    assert.ok(!t.includes('http'), t);
    assert.ok(t.includes('el enlace que te escribí'));
    const t2 = habla.limpiarTextoParaHablar('Lo guardé en C:\\Users\\tu\\Descargas\\foto.jpg ahora');
    assert.ok(!t2.includes('C:\\'), t2);
    assert.ok(t2.includes('la ruta que te escribí'));
});

test('limpiar: markdown y viñetas → habla natural', () => {
    const t = habla.limpiarTextoParaHablar('**Importante**:\n- primero esto\n- luego aquello\n```js\ncodigo\n```');
    assert.ok(!/[*`#]/.test(t));
    assert.ok(t.includes('primero esto'));
});

test('limpiar: tope honesto — avisa que el resto quedó por escrito', () => {
    const largo = 'palabra '.repeat(200);
    const t = habla.limpiarTextoParaHablar(largo);
    assert.ok(t.length < 700);
    assert.ok(t.includes('El resto te lo dejé por escrito'));
    const corto = habla.limpiarTextoParaHablar('Hola.');
    assert.ok(!corto.includes('por escrito'), 'lo corto se dice completo');
});

test('limpiar: vacío y solo-gestos → nada que decir', () => {
    assert.equal(habla.limpiarTextoParaHablar(''), '');
    assert.equal(habla.limpiarTextoParaHablar('*suspira*'), '');
});

/* ------------------------------------------------------------------ */
/* Args de piper: ARRAY, modelo junto al exe                           */
/* ------------------------------------------------------------------ */

test('argsPiper: array puro, -m junto al exe, -f a la salida', () => {
    const args = habla.argsPiper({ hablaExe: 'C:\\datos\\habla\\piper\\piper.exe', hablaModelo: 'es_AR-daniela-high' }, 'C:\\tmp\\x.wav');
    assert.ok(Array.isArray(args));
    const m = args[args.indexOf('-m') + 1];
    assert.ok(m.includes('es_AR-daniela-high.onnx'));
    assert.equal(args[args.indexOf('-f') + 1], 'C:\\tmp\\x.wav');
    for (const a of args) assert.ok(!/[&|><^%]/.test(a), 'arg sospechoso: ' + a);
});

test('argsPiper: sharvard usa la hablante femenina (speaker 1)', () => {
    const args = habla.argsPiper({ hablaExe: 'C:\\x\\piper.exe', hablaModelo: 'es_ES-sharvard-medium' }, 'o.wav');
    assert.equal(args[args.indexOf('--speaker') + 1], '1');
    const sinSpeaker = habla.argsPiper({ hablaExe: 'C:\\x\\piper.exe', hablaModelo: 'es_AR-daniela-high' }, 'o.wav');
    assert.equal(sinSpeaker.indexOf('--speaker'), -1, 'daniela es una sola');
});

/* ------------------------------------------------------------------ */
/* instalar(): la coreografía honesta                                  */
/* ------------------------------------------------------------------ */

function ioInstalar(sobres) {
    const s = sobres || {};
    const llamadas = { descargas: [], ps: [], avisos: [] };
    return {
        llamadas,
        crearCarpeta: () => {},
        existe: (ruta) => (s.existe ? s.existe(ruta) : false),
        descargar: async (url) => { llamadas.descargas.push(url); return s.descarga !== false ? 1000 : null; },
        correrPS: async (guion) => { llamadas.ps.push(guion); return s.ps === false ? null : 'LISTO'; },
        buscarExe: (dir, nombre) => (s.exe === false ? null
            : (s.exeDespues && !llamadas.ps.length ? null : dir + '\\piper\\' + nombre)),
        avisar: (t) => llamadas.avisos.push(t)
    };
}

test('instalar feliz: zip oficial + .onnx + .onnx.json', async () => {
    const io = ioInstalar({ exeDespues: true });
    const r = await habla.instalar('C:\\datos', {}, io);
    assert.equal(r.ok, true);
    assert.ok(r.exe.endsWith('piper.exe'));
    assert.equal(r.modelo, 'es_AR-daniela-high');
    assert.equal(io.llamadas.descargas[0], habla.URL_ZIP);
    assert.ok(io.llamadas.descargas[1].endsWith('.onnx'));
    assert.ok(io.llamadas.descargas[2].endsWith('.onnx.json'));
    assert.ok(io.llamadas.ps[0].includes('Expand-Archive'));
    assert.ok(io.llamadas.avisos[0].includes('nada que compilar'));
});

test('instalar: cada tropiezo dice qué pasó y cómo seguir', async () => {
    const sinRed = await habla.instalar('C:\\d', {}, ioInstalar({ descarga: false }));
    assert.equal(sinRed.ok, false);
    assert.ok(sinRed.error.includes('instala tu voz'));
    const psMalo = await habla.instalar('C:\\d', {}, ioInstalar({ ps: false, exeDespues: true }));
    assert.equal(psMalo.ok, false);
    assert.ok(psMalo.error.includes('piper_windows_amd64.zip'));
    const sinExe = await habla.instalar('C:\\d', {}, ioInstalar({ exe: false }));
    assert.equal(sinExe.ok, false);
    assert.ok(/formato del release cambi/.test(sinExe.error));
    const vozRara = await habla.instalar('C:\\d', { hablaModelo: 'klingon-high' }, ioInstalar({}));
    assert.equal(vozRara.ok, false);
    assert.ok(vozRara.error.includes('klingon-high'));
});

test('instalar reanuda: exe presente → solo baja la voz; todo presente → cero descargas', async () => {
    const io1 = ioInstalar({});
    const r1 = await habla.instalar('C:\\d', {}, io1);
    assert.equal(r1.ok, true);
    assert.equal(io1.llamadas.descargas.length, 2, 'solo .onnx y .json');
    const io2 = ioInstalar({ existe: () => true });
    const r2 = await habla.instalar('C:\\d', {}, io2);
    assert.equal(r2.ok, true);
    assert.equal(io2.llamadas.descargas.length, 0);
});

/* ------------------------------------------------------------------ */
/* hablar(): nunca lanza, muda antes que rota                          */
/* ------------------------------------------------------------------ */

function ioHablar(sobres) {
    const s = sobres || {};
    return {
        dirTmp: '/tmp',
        correrPiper: async (exe, args, textoStdin) => {
            s.capturado = { exe, args, textoStdin };
            return { codigo: s.codigo ?? 0 };
        },
        existe: () => s.sinWav !== true,
        ahora: () => 777,
        sobres: s
    };
}

test('hablar: texto limpio por STDIN, wav con ruta predecible', async () => {
    const io = ioHablar({});
    const r = await habla.hablar({ hablaExe: 'C:\\x\\piper.exe' }, '¡Listo! *guiña* Mira http://x.com ya', io);
    assert.equal(r.ok, true);
    assert.ok(r.wav.includes('habla-777.wav'));
    assert.ok(!io.sobres.capturado.textoStdin.includes('*'));
    assert.ok(!io.sobres.capturado.textoStdin.includes('http'));
    assert.ok(io.sobres.capturado.textoStdin.includes('Listo'));
    assert.equal(io.sobres.capturado.exe, 'C:\\x\\piper.exe');
});

test('hablar: sin exe, piper roto o wav fantasma → error honesto, sin lanzar', async () => {
    const sinExe = await habla.hablar({}, 'hola', ioHablar({}));
    assert.equal(sinExe.ok, false);
    assert.ok(sinExe.error.includes('instala tu voz'));
    const roto = await habla.hablar({ hablaExe: 'C:\\x\\piper.exe' }, 'hola', ioHablar({ codigo: 1 }));
    assert.equal(roto.ok, false);
    assert.ok(roto.error.includes('código 1'));
    const fantasma = await habla.hablar({ hablaExe: 'C:\\x\\piper.exe' }, 'hola', ioHablar({ sinWav: true }));
    assert.equal(fantasma.ok, false);
    const vacio = await habla.hablar({ hablaExe: 'C:\\x\\piper.exe' }, '*suspira*', ioHablar({}));
    assert.equal(vacio.ok, false, 'solo gestos = nada que decir');
});

test('duracionWavMs: 1 segundo de PCM 22050Hz 16-bit = 1000 ms', () => {
    assert.equal(habla.duracionWavMs(44 + 44100), 1000);
    assert.equal(habla.duracionWavMs(0), 0);
});

/* ------------------------------------------------------------------ */
/* Guardianes de integración                                           */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: main.js cablea el habla completa (ganchos, cola, stdin, parlantes)', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    assert.ok(main.includes('hablarSiToca(texto)'), 'las burbujas espontáneas suenan');
    assert.ok(main.includes('hablarSiToca(r.texto)'), 'las respuestas de chat suenan');
    assert.ok(main.includes('hablarSiToca(rc.texto)'), 'las respuestas por micrófono suenan');
    assert.ok(main.includes('interpretarOrdenHabla(llano)'), 'órdenes en texto llano');
    assert.ok(main.includes('colaHabla'), 'una frase a la vez, sin voces encimadas');
    assert.ok(main.includes('p.stdin.write(textoStdin'), 'el texto va por STDIN, jamás por argumento');
    assert.ok(main.includes('Media.SoundPlayer'), 'los parlantes suenan vía SoundPlayer');
    assert.ok(main.includes("fsNodo.unlinkSync(r.wav)"), 'los wav temporales se limpian');
});

test('GUARDIÁN: config conoce el habla y nace APAGADA (nadie habla sin permiso)', () => {
    const { CONFIG_POR_DEFECTO } = require('../main/config.js');
    assert.equal(CONFIG_POR_DEFECTO.hablaActiva, false);
    assert.equal(CONFIG_POR_DEFECTO.hablaExe, '');
    assert.equal(CONFIG_POR_DEFECTO.hablaModelo, 'es_AR-daniela-high');
});
