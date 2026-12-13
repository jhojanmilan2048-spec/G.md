/**
 * E6c / E6c-2 — Pruebas de la EDITORA: parser es-PE (cocina completa),
 * tiempos, args de ffmpeg (arrays puros, sin shell), escapes de filtros,
 * nombres que jamás pisan nada, SRT, flujo con io falso, y la Editora
 * con cerebro (chef: el LLM propone, el catálogo valida, el usuario firma).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const editora = require('../main/editora/editora.js');
const chef = require('../main/editora/chef.js');

/* ------------------------------------------------------------------ */
/* Tiempos y escapes                                                   */
/* ------------------------------------------------------------------ */

test('editora: parsearTiempo entiende seg, m:ss, h:mm:ss y decimales', () => {
    assert.equal(editora.parsearTiempo('90'), 90);
    assert.equal(editora.parsearTiempo('1:30'), 90);
    assert.equal(editora.parsearTiempo('01:02:03'), 3723);
    assert.equal(editora.parsearTiempo('0:10.5'), 10.5);
    assert.equal(editora.parsearTiempo('abc'), null);
    assert.equal(editora.parsearTiempo(''), null);
});

test('editora: tiempos de salida — ffmpeg con punto, SRT con coma', () => {
    assert.equal(editora.tiempoFfmpeg(3723.5), '01:02:03.500');
    assert.equal(editora.tiempoSrt(3723.5), '01:02:03,500');
    assert.equal(editora.tiempoSrt(0), '00:00:00,000');
});

test('editora: escapes de filtros — rutas Windows y texto drawtext', () => {
    assert.equal(editora.escaparFiltroRuta('C:\\V\\a.srt'), 'C\\:/V/a.srt');
    assert.equal(editora.escaparDrawtext("hola: 'mundo' 100%"), 'hola\\: mundo 100\\%');
});

test('editora: atempoCadena respeta el rango 0.5–2 por etapa', () => {
    assert.equal(editora.atempoCadena(2), 'atempo=2');
    assert.equal(editora.atempoCadena(4), 'atempo=2.0,atempo=2');
    assert.equal(editora.atempoCadena(0.25), 'atempo=0.5,atempo=0.5');
    assert.equal(editora.atempoCadena(1.5), 'atempo=1.5');
});

/* ------------------------------------------------------------------ */
/* Parser de órdenes (cocina completa)                                 */
/* ------------------------------------------------------------------ */

test('editora: interpretar — los verbos clásicos', () => {
    const c = editora.interpretar('corta mivideo.mp4 de 0:10 a 1:30');
    assert.deepEqual(c, { tipo: 'cortar', archivo: 'mivideo.mp4', desde: 10, hasta: 90 });
    assert.equal(editora.interpretar('une intro.mp4 y final.mp4').tipo, 'unir');
    assert.equal(editora.interpretar('extrae el audio de charla.mkv').tipo, 'extraer');
    assert.equal(editora.interpretar('convierte clip.mov a gif').destino, 'gif');
    assert.equal(editora.interpretar('comprime el video pesado.mp4').tipo, 'comprimir');
    assert.equal(editora.interpretar('subtitula entrevista.mp4').tipo, 'subtitular');
});

test('editora: interpretar — la cocina nueva (cortes, audio, imagen, ritmo)', () => {
    const q = editora.interpretar('quita de 2:00 a 3:00 de video.mp4');
    assert.deepEqual(q, { tipo: 'quitar', archivo: 'video.mp4', desde: 120, hasta: 180 });
    assert.equal(editora.interpretar('une a.mp4 y b.mp4 con fundido').tipo, 'unir_fundido');
    assert.equal(editora.interpretar('silencia charla.mp4').tipo, 'silenciar');
    assert.equal(editora.interpretar('normaliza el audio de charla.mp4').tipo, 'normalizar');
    assert.equal(editora.interpretar('sube el volumen de x.mp4 al doble').factor, 2);
    assert.equal(editora.interpretar('baja el volumen de x.mp4 a la mitad').factor, 0.5);
    const mu = editora.interpretar('ponle la música fondo.mp3 a viaje.mp4');
    assert.equal(mu.tipo, 'musica');
    assert.equal(mu.musica, 'fondo.mp3');
    assert.equal(mu.archivo, 'viaje.mp4');
    assert.equal(editora.interpretar('acelera x.mp4 al doble').factor, 2);
    assert.equal(editora.interpretar('ralentiza x.mp4 a la mitad').factor, 0.5);
    assert.equal(editora.interpretar('acelera x.mp4 a 1.5').factor, 1.5);
    assert.equal(editora.interpretar('rota x.mp4 90').grados, 90);
    assert.equal(editora.interpretar('voltea x.mp4').tipo, 'voltear');
    assert.equal(editora.interpretar('escala x.mp4 a 720p').altura, 720);
    assert.equal(editora.interpretar('haz x.mp4 vertical').tipo, 'vertical');
    assert.equal(editora.interpretar('ponle fundido a x.mp4').tipo, 'fundido');
    const f = editora.interpretar('saca una foto de x.mp4 en 1:23');
    assert.equal(f.tipo, 'miniatura');
    assert.equal(f.seg, 83);
    assert.equal(editora.interpretar('ponle marca de agua logo.png a x.mp4').tipo, 'marca');
    const tx = editora.interpretar('ponle el texto "Feliz cumple" a x.mp4');
    assert.equal(tx.tipo, 'texto');
    assert.equal(tx.texto, 'Feliz cumple');
    assert.equal(editora.interpretar('incrusta los subtítulos en x.mp4').tipo, 'incrustar');
    assert.equal(editora.interpretar('¿qué tiene x.mp4?').tipo, 'info');
    assert.equal(editora.interpretar('edita charla.mp4 para whatsapp').tipo, 'editar');
});

test('editora: interpretar — lo ajeno NO es suyo (cero robos de órdenes)', () => {
    assert.equal(editora.interpretar('ordena mis descargas'), null);
    assert.equal(editora.interpretar('limpia el disco'), null);
    assert.equal(editora.interpretar('abre spotify'), null);
    assert.equal(editora.interpretar('hola, ¿cómo estás?'), null);
    assert.equal(editora.interpretar('corta con esa actitud'), null, 'sin «de X a Y» no hay corte');
});

test('editora: tiempos al revés o factores insanos se rechazan con guía', () => {
    assert.ok(editora.interpretar('corta video.mp4 de 1:30 a 0:10').texto.includes('DESPUÉS'));
    assert.equal(editora.interpretar('corta video.mp4 de aqui a alla').tipo, 'error');
    assert.equal(editora.interpretar('quita de 3:00 a 2:00 de v.mp4').tipo, 'error');
    assert.equal(editora.interpretar('acelera x.mp4 a 50').tipo, 'error');
});

/* ------------------------------------------------------------------ */
/* Args de ffmpeg                                                      */
/* ------------------------------------------------------------------ */

test('editora: TODOS los args llevan -n (jamás sobreescribir) y cero shell', () => {
    const juegos = [
        editora.argsCortar('a.mp4', 10, 90, 'b.mp4'),
        editora.argsCortarDesde('a.mp4', 90, 'b.mp4'),
        editora.argsUnir('lista.txt', 'u.mp4'),
        editora.argsExtraerAudio('a.mp4', 'a.mp3'),
        editora.argsConvertir('a.mp4', 'a.gif', 'gif'),
        editora.argsComprimir('a.mp4', 'c.mp4'),
        editora.argsAudioParaOido('a.mp4', 'o.wav'),
        editora.argsSilenciar('a.mp4', 'm.mp4'),
        editora.argsVolumen('a.mp4', 'v.mp4', 1.5),
        editora.argsNormalizar('a.mp4', 'n.mp4'),
        editora.argsMusica('a.mp4', 'm.mp3', 's.mp4'),
        editora.argsVelocidad('a.mp4', 'r.mp4', 2),
        editora.argsRotar('a.mp4', 'r.mp4', 90),
        editora.argsVoltear('a.mp4', 'v.mp4'),
        editora.argsEscalar('a.mp4', 'e.mp4', 720),
        editora.argsVertical('a.mp4', 'v.mp4'),
        editora.argsFundido('a.mp4', 'f.mp4', 30),
        editora.argsUnirFundido('a.mp4', 'b.mp4', 30, 'u.mp4'),
        editora.argsMiniatura('a.mp4', 83, 'f.jpg'),
        editora.argsMarcaAgua('a.mp4', 'l.png', 's.mp4'),
        editora.argsTexto('a.mp4', 'hola', 't.mp4', 'C:\\Windows\\Fonts\\arial.ttf'),
        editora.argsIncrustarSrt('a.mp4', 'C:\\V\\a.srt', 's.mp4')
    ];
    for (const args of juegos) {
        assert.ok(Array.isArray(args), 'array, no string de shell');
        assert.ok(args.includes('-n'), '-n presente: ' + args.join(' '));
        assert.ok(args.includes('-nostdin'));
    }
});

test('editora: argsCortar — -ss/-to ANTES de -i y stream copy', () => {
    const a = editora.argsCortar('in.mp4', 10, 90, 'out.mp4');
    assert.ok(a.indexOf('-ss') < a.indexOf('-i'), 'corte instantáneo, no barrido');
    assert.equal(a[a.indexOf('-ss') + 1], '00:00:10.000');
    assert.equal(a[a.indexOf('-to') + 1], '00:01:30.000');
    assert.ok(a.join(' ').includes('-c copy'));
});

test('editora: el GIF lleva paleta propia (sin palettegen sale lavado)', () => {
    const a = editora.argsConvertir('a.mp4', 'a.gif', 'gif').join(' ');
    assert.ok(a.includes('palettegen'));
    assert.ok(a.includes('paletteuse'));
});

test('editora: velocidad conserva el tono y fundido calcula el st real', () => {
    const v = editora.argsVelocidad('a.mp4', 'r.mp4', 4).join(' ');
    assert.ok(v.includes('setpts=PTS/4'));
    assert.ok(v.includes('atempo=2.0,atempo=2'));
    const f = editora.argsFundido('a.mp4', 'f.mp4', 30).join(' ');
    assert.ok(f.includes('st=29.300'), 'fade out arranca duración−0.7: ' + f);
    const x = editora.argsUnirFundido('a.mp4', 'b.mp4', 30, 'u.mp4').join(' ');
    assert.ok(x.includes('offset=29.000'));
    assert.ok(x.includes('acrossfade'));
});

test('editora: incrustar subtítulos escapa la ruta Windows en el filtro', () => {
    const a = editora.argsIncrustarSrt('v.mp4', 'C:\\Videos\\v-subtitulos.srt', 's.mp4').join(' ');
    assert.ok(a.includes("subtitles='C\\:/Videos/v-subtitulos.srt'"));
    assert.ok(a.includes('force_style'));
});

test('editora: argsAudioParaOido — wav mono 16 kHz (lo que whisper quiere)', () => {
    const a = editora.argsAudioParaOido('in.mp4', 'out.wav');
    assert.equal(a[a.indexOf('-ac') + 1], '1');
    assert.equal(a[a.indexOf('-ar') + 1], '16000');
    assert.ok(a.includes('-vn'));
});

/* ------------------------------------------------------------------ */
/* Salidas sin pisar nada / SRT                                        */
/* ------------------------------------------------------------------ */

test('editora: salidaPara esquiva archivos existentes con -2, -3…', () => {
    const ocupadas = new Set(['/v/clip-corte.mp4', '/v/clip-corte-2.mp4']);
    const io = { existe: (r) => ocupadas.has(r.replace(/\\/g, '/')) };
    const s = editora.salidaPara('/v/clip.mp4', 'corte', null, io).replace(/\\/g, '/');
    assert.equal(s, '/v/clip-corte-3.mp4');
});

test('editora: srtDe arma bloques numerados y bota segmentos vacíos', () => {
    const srt = editora.srtDe([
        { inicio: 0, fin: 2.5, texto: ' Hola a todos. ' },
        { inicio: 2.5, fin: 3, texto: '   ' },
        { inicio: 3, fin: 61.25, texto: 'Bienvenidos.' }
    ]);
    const bloques = srt.trim().split('\n\n');
    assert.equal(bloques.length, 2, 'el vacío no cuenta');
    assert.ok(bloques[0].startsWith('1\n00:00:00,000 --> 00:00:02,500\nHola a todos.'));
    assert.ok(bloques[1].startsWith('2\n00:00:03,000 --> 00:01:01,250\nBienvenidos.'));
});

/* ------------------------------------------------------------------ */
/* Flujo completo con io falso                                         */
/* ------------------------------------------------------------------ */

function ioFalso(sobre) {
    const base = {
        avisos: [], escritos: {}, corridas: [], producidos: new Set(),
        _salidaExiste: true,
        dondeFfmpeg: async () => 'ffmpeg',
        correrFfmpeg: async (args) => {
            base.corridas.push(args);
            if (base._salidaExiste) base.producidos.add(args[args.length - 1]);
            return { codigo: 0, stderrCola: '' };
        },
        buscarArchivo: async (n) => ({ rutas: ['C:\\Videos\\' + n], carpetas: ['C:\\Videos'] }),
        // Existen: lo producido por ffmpeg/escribir y las «entradas» sin sufijo.
        existe: (r) => base.producidos.has(r) || /^C:\\Videos\\[^-\\]+\.[a-z0-9]{2,4}$/i.test(r),
        tamano: () => 12582912,
        escribir: (r, t) => { base.escritos[r] = t; base.producidos.add(r); },
        dirTemporal: 'C:\\tmp',
        subtitular: async () => ({ ok: true, segmentos: [{ inicio: 0, fin: 2, texto: 'Hola' }] }),
        avisar: (t) => base.avisos.push(t)
    };
    return Object.assign(base, sobre || {});
}

test('editora: corte feliz — responde al toque y VERIFICA contra el disco', async () => {
    editora._reiniciar();
    const io = ioFalso();
    const r = editora.procesarMensaje('/datos', {}, 'corta mivideo.mp4 de 0:10 a 1:30', io);
    assert.ok(r.includes('segundo plano'));
    await editora._ultimaTarea();
    assert.equal(io.avisos.length, 1);
    assert.ok(io.avisos[0].includes('Corte listo'));
    assert.ok(io.avisos[0].includes('Verificado contra el disco'));
    assert.ok(io.avisos[0].includes('12.0 MB'));
});

test('editora: sin ffmpeg — receta winget honesta, no un fracaso mudo', async () => {
    editora._reiniciar();
    const io = ioFalso({ dondeFfmpeg: async () => null });
    editora.procesarMensaje('/datos', {}, 'comprime video.mp4', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('winget install Gyan.FFmpeg'));
    assert.equal(io.corridas.length, 0);
});

test('editora: ffmpeg falla — se confiesa el código y la cola de stderr', async () => {
    editora._reiniciar();
    const io = ioFalso({ correrFfmpeg: async () => ({ codigo: 1, stderrCola: 'x\n…Invalid data found when processing input' }) });
    editora.procesarMensaje('/datos', {}, 'convierte clip.mp4 a gif', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('FALLÓ'));
    assert.ok(io.avisos[0].includes('Invalid data'));
});

test('editora: salida fantasma (código 0 pero sin archivo) = fracaso confesado', async () => {
    editora._reiniciar();
    const io = ioFalso();
    io._salidaExiste = false;
    editora.procesarMensaje('/datos', {}, 'corta video.mp4 de 0 a 10', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('No te voy a mentir'));
});

test('editora: archivo ambiguo o ausente — lista carpetas y pide la ruta', async () => {
    editora._reiniciar();
    const dos = ioFalso({ buscarArchivo: async (n) => ({ rutas: ['C:\\a\\' + n, 'C:\\b\\' + n], carpetas: [] }) });
    editora.procesarMensaje('/datos', {}, 'comprime video.mp4', dos);
    await editora._ultimaTarea();
    assert.ok(dos.avisos[0].includes('2 archivos'));

    const nada = ioFalso({ buscarArchivo: async () => ({ rutas: [], carpetas: ['C:\\Videos'] }) });
    editora.procesarMensaje('/datos', {}, 'comprime fantasma.mp4', nada);
    await editora._ultimaTarea();
    assert.ok(nada.avisos[0].includes('No encontré'));
});

test('editora: quitar tramo = 2 cortes + re-unión (3 pasadas, copy)', async () => {
    editora._reiniciar();
    const io = ioFalso();
    editora.procesarMensaje('/datos', {}, 'quita de 2:00 a 3:00 de video.mp4', io);
    await editora._ultimaTarea();
    assert.equal(io.corridas.length, 3, 'corte1 + corte2 + concat');
    assert.ok(io.corridas[0].join(' ').includes('-to 00:02:00.000'), 'parte 1: 0 → 2:00');
    assert.ok(io.corridas[1].join(' ').includes('-ss 00:03:00.000'), 'parte 2: 3:00 → fin (sin medir duración)');
    assert.ok(!io.corridas[1].includes('-to'));
    assert.ok(io.corridas[2].join(' ').includes('concat'));
    assert.ok(io.avisos[0].includes('FUERA'));
});

test('editora: unir NO pega a ciegas códecs distintos (ffprobe presente)', async () => {
    editora._reiniciar();
    const io = ioFalso({
        probar: async (r) => r.includes('intro')
            ? { ok: true, duracion: 10, video: { codec: 'h264', ancho: 1920, alto: 1080 }, audio: { codec: 'aac' } }
            : { ok: true, duracion: 10, video: { codec: 'vp9', ancho: 1280, alto: 720 }, audio: { codec: 'opus' } }
    });
    editora.procesarMensaje('/datos', {}, 'une intro.mp4 y final.mp4', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('No los uno a ciegas'));
    assert.ok(io.avisos[0].includes('con fundido'), 'ofrece la salida que SÍ empareja');
    assert.equal(io.corridas.length, 0);
});

test('editora: info — radiografía honesta vía ffprobe (video mudo incluido)', async () => {
    editora._reiniciar();
    const io = ioFalso({ probar: async () => ({ ok: true, duracion: 125, video: { codec: 'h264', ancho: 1920, alto: 1080 }, audio: null }) });
    editora.procesarMensaje('/datos', {}, '¿qué tiene video.mp4?', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('2:05'));
    assert.ok(io.avisos[0].includes('h264 1920×1080'));
    assert.ok(io.avisos[0].includes('NO TIENE (mudo)'));
});

test('editora: subtitular — wav para el oído, .srt junto al video', async () => {
    editora._reiniciar();
    const io = ioFalso();
    editora.procesarMensaje('/datos', {}, 'subtitula entrevista.mp4', io);
    await editora._ultimaTarea();
    assert.ok(io.corridas[0].includes('-ar'), 'primero el wav 16 kHz');
    const srt = Object.keys(io.escritos).find((k) => k.endsWith('.srt'));
    assert.ok(srt.replace(/\\/g, '/').includes('entrevista-subtitulos'), '.srt junto al video: ' + srt);
    assert.ok(io.escritos[srt].includes('00:00:00,000 --> 00:00:02,000'));
    assert.ok(io.avisos[io.avisos.length - 1].includes('1 bloques'));
});

test('editora: incrustar — genera el .srt y lo QUEMA (o reutiliza el hecho)', async () => {
    editora._reiniciar();
    const io = ioFalso();
    editora.procesarMensaje('/datos', {}, 'incrusta los subtítulos en charla.mp4', io);
    await editora._ultimaTarea();
    const quema = io.corridas.find((a) => a.join(' ').includes('subtitles='));
    assert.ok(quema, 'corrió el filtro subtitles');
    assert.ok(io.avisos[io.avisos.length - 1].includes('QUEMADOS'));
    // Segunda pasada: el .srt ya existe → NO vuelve a transcribir.
    const antes = io.corridas.length;
    editora.procesarMensaje('/datos', {}, 'incrusta los subtítulos en charla.mp4', io);
    await editora._ultimaTarea();
    const wavNuevos = io.corridas.slice(antes).filter((a) => a.join(' ').includes('-ar 16000'));
    assert.equal(wavNuevos.length, 0, 'reutilizó el .srt: el oído no trabajó dos veces');
});

test('editora: video mudo — NO escribe un .srt vacío', async () => {
    editora._reiniciar();
    const io = ioFalso({ subtitular: async () => ({ ok: true, segmentos: [] }) });
    editora.procesarMensaje('/datos', {}, 'subtitula mudo.mp4', io);
    await editora._ultimaTarea();
    assert.ok(!Object.keys(io.escritos).some((k) => k.endsWith('.srt')));
    assert.ok(io.avisos[io.avisos.length - 1].includes('NI UNA frase'));
});

test('editora: «¿qué sabes editar?» responde la ayuda al instante', () => {
    editora._reiniciar();
    assert.equal(editora.procesarMensaje('/d', {}, '¿qué sabes editar?', ioFalso()), editora.AYUDA);
});

/* ------------------------------------------------------------------ */
/* El CHEF: la Editora con cerebro                                     */
/* ------------------------------------------------------------------ */

test('chef: extraerJson tolera cercas ``` y basura alrededor', () => {
    assert.deepEqual(chef.extraerJson('```json\n{"pasos":["a"]}\n```'), { pasos: ['a'] });
    assert.deepEqual(chef.extraerJson('Claro: {"pasos":[]} listo'), { pasos: [] });
    assert.equal(chef.extraerJson('no hay json'), null);
});

test('chef: plan válido pasa; paso inventado DESCARTA el plan entero', async () => {
    const bueno = await chef.proponerPlan('whatsapp',
        async () => ({ ok: true, texto: '{"pasos":["haz charla.mp4 vertical","comprime resultado"]}' }),
        editora.interpretar);
    assert.equal(bueno.ok, true);
    assert.equal(bueno.pasos.length, 2);
    assert.equal(bueno.pasos[1].orden.archivo, 'resultado');

    const inventado = await chef.proponerPlan('x',
        async () => ({ ok: true, texto: '{"pasos":["haz charla.mp4 vertical","aplicale un lut cinematografico"]}' }),
        editora.interpretar);
    assert.equal(inventado.ok, false);
    assert.ok(inventado.error.includes('no ejecuto inventos'));
    assert.ok(inventado.error.includes('lut'), 'enseña QUÉ propuso');
});

test('chef: cerebro caído, JSON ilegible o plan vacío = rechazo honesto', async () => {
    const caido = await chef.proponerPlan('x', async () => ({ ok: false, texto: '401' }), editora.interpretar);
    assert.equal(caido.ok, false);
    const ilegible = await chef.proponerPlan('x', async () => ({ ok: true, texto: 'haré lo siguiente…' }), editora.interpretar);
    assert.ok(ilegible.error.includes('a ciegas'));
    const vacio = await chef.proponerPlan('x', async () => ({ ok: true, texto: '{"pasos":[]}' }), editora.interpretar);
    assert.ok(vacio.error.includes('catálogo'));
});

test('editora con cerebro: propone → «sí» → ejecuta ENCADENANDO resultados', async () => {
    editora._reiniciar();
    const io = ioFalso({
        consultar: async () => ({ ok: true, texto: '{"pasos":["haz charla.mp4 vertical","comprime resultado"]}' })
    });
    const r = editora.procesarMensaje('/datos', {}, 'edita charla.mp4 para mandarla por whatsapp', io);
    assert.ok(r.includes('PROPONER'), 'deja claro que el cerebro no toca nada');
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('1. haz charla.mp4 vertical'));
    assert.ok(io.avisos[0].includes('¿Procedo?'));

    const ok = editora.procesarMensaje('/datos', {}, 'sí', io);
    assert.ok(ok.includes('Plan confirmado'));
    await editora._ultimaTarea();
    // El paso 2 trabajó sobre LA SALIDA del paso 1, no sobre el original:
    const entradaPaso2 = io.corridas[1][io.corridas[1].indexOf('-i') + 1];
    assert.ok(entradaPaso2.includes('charla-vertical'), 'encadenado real: ' + entradaPaso2);
    const final = io.avisos[io.avisos.length - 1];
    assert.ok(final.includes('Plan COMPLETO'));
    assert.ok(final.includes('original sigue intacto'));
});

test('editora con cerebro: «no» descarta el plan sin tocar nada', async () => {
    editora._reiniciar();
    const io = ioFalso({ consultar: async () => ({ ok: true, texto: '{"pasos":["comprime charla.mp4"]}' }) });
    editora.procesarMensaje('/datos', {}, 'edita charla.mp4', io);
    await editora._ultimaTarea();
    const r = editora.procesarMensaje('/datos', {}, 'no', io);
    assert.ok(r.includes('descartado'));
    assert.ok(r.includes('no fue tocado'));
    assert.equal(io.corridas.length, 0);
});

test('editora con cerebro: un paso que FALLA detiene el plan con parte honesto', async () => {
    editora._reiniciar();
    let llamada = 0;
    const io = ioFalso({
        consultar: async () => ({ ok: true, texto: '{"pasos":["haz charla.mp4 vertical","comprime resultado"]}' }),
        correrFfmpeg: async (args) => {
            llamada++;
            if (llamada === 2) return { codigo: 1, stderrCola: 'Encoder x264 explotó' };
            ioRef.producidos.add(args[args.length - 1]);
            ioRef.corridas.push(args);
            return { codigo: 0, stderrCola: '' };
        }
    });
    const ioRef = io;
    editora.procesarMensaje('/datos', {}, 'edita charla.mp4 para whatsapp', io);
    await editora._ultimaTarea();
    editora.procesarMensaje('/datos', {}, 'dale', io);
    await editora._ultimaTarea();
    const parte = io.avisos[io.avisos.length - 1];
    assert.ok(parte.includes('se detuvo con honestidad en el paso 2'));
    assert.ok(parte.includes('Lo avanzado hasta ahí quedó en'), 'no bota el trabajo del paso 1');
});

/* ------------------------------------------------------------------ */
/* Búsqueda PROFUNDA en todo el almacenamiento                         */
/* ------------------------------------------------------------------ */

const win32 = require('../main/operadora/win32.js');

test('win32: el guion profundo barre TODOS los discos fijos y salta lo estéril', () => {
    const g = win32.guionBuscarTodosDiscos('charla.mp4');
    assert.ok(g.includes('Get-PSDrive -PSProvider FileSystem'), 'C:, D: y lo que haya');
    assert.ok(g.includes('-Recurse'));
    assert.ok(g.includes('Windows'), 'salta \\Windows\\');
    assert.ok(g.includes('Program Files'));
    assert.ok(g.includes('AppData'));
    assert.ok(g.includes("$n='charla.mp4'"));
    // Sin extensión busca nombre.* (el usuario no siempre la sabe)
    assert.ok(win32.guionBuscarTodosDiscos('charla').includes("$n='charla.*'"));
    // Un apóstrofe en el nombre NO rompe el guion (escaparPS)
    assert.ok(!win32.guionBuscarTodosDiscos("video'raro").includes("'video'raro'"));
});

test('editora: «busca a fondo X» rastrea en fondo y entrega rutas con peso', async () => {
    editora._reiniciar();
    assert.equal(editora.interpretar('busca a fondo el video charla').tipo, 'buscar');
    assert.equal(editora.interpretar('busca en todos los discos charla.mp4').tipo, 'buscar');
    const io = ioFalso({
        buscarProfundo: async () => ({
            discos: ['C:\\', 'D:\\'],
            rutas: [{ ruta: 'D:\\grabaciones\\charla.mp4', bytes: 104857600 }]
        })
    });
    const r = editora.procesarMensaje('/datos', {}, 'busca a fondo charla.mp4', io);
    assert.ok(r.includes('TODOS los discos'));
    assert.ok(r.includes('minutos'), 'avisa que es lento ANTES, no después');
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('D:\\grabaciones\\charla.mp4'));
    assert.ok(io.avisos[0].includes('100.0 MB'));
    assert.ok(io.avisos[0].includes('comprime D:\\grabaciones\\charla.mp4'), 'te deja la orden lista para copiar');
});

test('editora: búsqueda profunda sin resultados = verdad completa, no silencio', async () => {
    editora._reiniciar();
    const io = ioFalso({ buscarProfundo: async () => ({ discos: ['C:\\', 'D:\\'], rutas: [] }) });
    editora.procesarMensaje('/datos', {}, 'busca a fondo fantasma.mp4', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('no existe en esta PC'));
    assert.ok(io.avisos[0].includes('busca a fondo fantasma'), 'sugiere buscar por pedazo del nombre');
});

test('editora: al no encontrar en carpetas de usuario SUGIERE la profunda', async () => {
    editora._reiniciar();
    const io = ioFalso({ buscarArchivo: async () => ({ rutas: [], carpetas: ['C:\\Videos'] }) });
    editora.procesarMensaje('/datos', {}, 'comprime perdido.mp4', io);
    await editora._ultimaTarea();
    assert.ok(io.avisos[0].includes('busca a fondo perdido.mp4'));
});

test('chef: «busca a fondo» NO es un paso válido de plan (el plan edita, no rastrea)', async () => {
    const r = await chef.proponerPlan('x',
        async () => ({ ok: true, texto: '{"pasos":["busca a fondo charla.mp4"]}' }),
        editora.interpretar);
    assert.equal(r.ok, false);
});
