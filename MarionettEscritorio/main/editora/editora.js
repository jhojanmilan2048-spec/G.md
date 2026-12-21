/**
 * E6c — LA EDITORA DE VIDEOS: ffmpeg determinista por chat/voz.
 * E6c-2 — la cocina completa + subtítulos incrustados + Editora con cerebro.
 *
 * Filosofía de la casa:
 *  - El LLM NO ejecuta nada: órdenes por regex es-PE, argumentos de ffmpeg
 *    construidos como ARRAY (jamás string de shell: cero inyección). El
 *    «cerebro» (chef.js) solo PROPONE un plan con órdenes de este catálogo,
 *    el usuario confirma, y cada paso corre por la misma vía determinista.
 *  - NUNCA se pisa el original: toda salida es archivo nuevo con sufijo
 *    (y si existe, -2, -3…). ffmpeg corre con -n (si existe, falla).
 *  - Verificación HONESTA: victoria solo si la salida EXISTE y pesa > 0;
 *    si ffmpeg falla, se enseña la cola de su stderr.
 *  - Trabajo pesado EN SEGUNDO PLANO: el chat responde al toque y el
 *    resultado llega por burbuja (io.avisar), como la Limpiadora.
 *  - Subtítulos con SU PROPIO oído whisper (wav 16 kHz → /subtitular),
 *    como .srt o QUEMADOS en el video. Ni un byte sale de la PC.
 *
 * Módulo puro: todo lo que toca el mundo entra por `io`.
 */
'use strict';

const path = require('path');
const chef = require('./chef');

/* ------------------------------------------------------------------ */
/* Tiempos                                                             */
/* ------------------------------------------------------------------ */

/** «90», «1:30», «01:02:03», «0:10.5» → segundos (null si no es tiempo). */
function parsearTiempo(t) {
    const m = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$|^(\d+):(\d{1,2}(?:\.\d+)?)$|^(\d+(?:\.\d+)?)$/.exec(String(t || '').trim());
    if (!m) return null;
    if (m[1] !== undefined) return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
    if (m[4] !== undefined) return (+m[4]) * 60 + (+m[5]);
    return +m[6];
}

/** Segundos → «HH:MM:SS.mmm» (lo que ffmpeg come sin dudar). */
function tiempoFfmpeg(seg) {
    const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60);
    const s = (seg % 60).toFixed(3).padStart(6, '0');
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + s;
}

/** Segundos → «HH:MM:SS,mmm» (formato SRT, con coma). */
function tiempoSrt(seg) {
    return tiempoFfmpeg(Math.max(0, seg)).replace('.', ',');
}

/** Segundos → «m:ss» legible para humanos. */
function tiempoHumano(seg) {
    const m = Math.floor(seg / 60), s = Math.round(seg % 60);
    return m + ':' + String(s).padStart(2, '0');
}

/* ------------------------------------------------------------------ */
/* Escapes de filtros (los dos únicos puntos delicados de ffmpeg)      */
/* ------------------------------------------------------------------ */

/** Ruta Windows → forma que el filtro subtitles= acepta (C\:/V/a.srt).
 *  M2: las comillas rompen el seccionado del filtergraph (subtitles='…'):
 *  dentro de las comillas simples, «, ; [ ]» son literales SEGUROS; el
 *  ÚNICO rompedor es la comilla misma → se elimina (como escaparDrawtext). */
function escaparFiltroRuta(ruta) {
    return String(ruta).replace(/[\r\n]/g, '').replace(/\\/g, '/')
        .replace(/:/g, '\\:').replace(/['"]/g, '');
}

/** Texto para drawtext: fuera comillas y escapado el resto. */
function escaparDrawtext(texto) {
    return String(texto).replace(/\\/g, '').replace(/['"]/g, '').replace(/:/g, '\\:').replace(/%/g, '\\%');
}

/** Cadena atempo válida (cada etapa acepta solo 0.5–2.0). */
function atempoCadena(factor) {
    // ADVERSARIAL/UNIVERSAL: con Infinity el primer while nunca baja
    // (Infinity/2 = Infinity) y con0 el segundo nunca sube (0*2 = 0):
    // bucle infinito → la app colgada. Factor no finito o <=0 →1.0.
    let f = Number(factor);
    if (!Number.isFinite(f) || f <= 0) f = 1;
    // Rango útil:1/64 …64 (má6 doblajes por lado). Un1e300 generaba
    // ~1000 etapas = cadena de10 KB inservible para ffmpeg.
    f = Math.min(64, Math.max(1 / 64, f));
    const etapas = [];
    while (f > 2) { etapas.push('atempo=2.0'); f /= 2; }
    while (f < 0.5) { etapas.push('atempo=0.5'); f *= 2; }
    etapas.push('atempo=' + (Math.round(f * 1000) / 1000));
    return etapas.join(',');
}

/* ------------------------------------------------------------------ */
/* Argumentos de ffmpeg (arrays puros, exportados para las pruebas)    */
/* ------------------------------------------------------------------ */

const PREFIJO = ['-hide_banner', '-nostdin', '-n']; // -n: JAMÁS sobreescribir

function argsCortar(entrada, desdeSeg, hastaSeg, salida) {
    // -ss/-to ANTES de -i + stream copy: corte instantáneo sin recodificar.
    return PREFIJO.concat(['-ss', tiempoFfmpeg(desdeSeg), '-to', tiempoFfmpeg(hastaSeg),
        '-i', entrada, '-c', 'copy', '-avoid_negative_ts', 'make_zero', salida]);
}

/** Desde un punto hasta EL FINAL (para «quitar tramo» sin medir duración). */
function argsCortarDesde(entrada, desdeSeg, salida) {
    return PREFIJO.concat(['-ss', tiempoFfmpeg(desdeSeg),
        '-i', entrada, '-c', 'copy', '-avoid_negative_ts', 'make_zero', salida]);
}

function argsUnir(archivoLista, salida) {
    return PREFIJO.concat(['-f', 'concat', '-safe', '0', '-i', archivoLista, '-c', 'copy', salida]);
}

function argsExtraerAudio(entrada, salida) {
    return PREFIJO.concat(['-i', entrada, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', salida]);
}

function argsConvertir(entrada, salida, destino) {
    if (destino === 'gif') {
        // Paleta propia: SIN palettegen el gif sale lavado (lección E6c-2).
        return PREFIJO.concat(['-i', entrada, '-vf',
            'fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
            '-loop', '0', salida]);
    }
    if (destino === 'mp3') return argsExtraerAudio(entrada, salida);
    if (destino === 'wav') return PREFIJO.concat(['-i', entrada, '-vn', salida]);
    if (destino === 'm4a') return PREFIJO.concat(['-i', entrada, '-vn', '-c:a', 'aac', salida]);
    return PREFIJO.concat(['-i', entrada, salida]);   // mp4/webm: encoder por defecto
}

function argsComprimir(entrada, salida) {
    return PREFIJO.concat(['-i', entrada, '-vcodec', 'libx264', '-crf', '28',
        '-preset', 'veryfast', '-acodec', 'aac', '-b:a', '128k', salida]);
}

/** Audio para el oído whisper: wav mono 16 kHz (chico y exacto). */
function argsAudioParaOido(entrada, salidaWav) {
    return PREFIJO.concat(['-i', entrada, '-vn', '-ac', '1', '-ar', '16000', salidaWav]);
}

function argsSilenciar(entrada, salida) {
    return PREFIJO.concat(['-i', entrada, '-c:v', 'copy', '-an', salida]);
}

function argsVolumen(entrada, salida, factor) {
    return PREFIJO.concat(['-i', entrada, '-c:v', 'copy', '-af', 'volume=' + factor,
        '-c:a', 'aac', '-b:a', '192k', salida]);
}

function argsNormalizar(entrada, salida) {
    // loudnorm EBU R128: el arreglo del 90 % de los videos caseros.
    return PREFIJO.concat(['-i', entrada, '-c:v', 'copy',
        '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', salida]);
}

function argsMusica(video, musica, salida) {
    // La música entra BAJITO (0.25) mezclada con el audio original.
    return PREFIJO.concat(['-i', video, '-i', musica,
        '-filter_complex', '[1:a]volume=0.25[m];[0:a][m]amix=inputs=2:duration=first[a]',
        '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
        '-shortest', salida]);
}

function argsVelocidad(entrada, salida, factor) {
    return PREFIJO.concat(['-i', entrada,
        '-filter_complex', '[0:v]setpts=PTS/' + factor + '[v];[0:a]' + atempoCadena(factor) + '[a]',
        '-map', '[v]', '-map', '[a]', salida]);
}

function argsRotar(entrada, salida, grados) {
    const vf = grados === 90 ? 'transpose=1' : grados === 270 ? 'transpose=2' : 'hflip,vflip';
    return PREFIJO.concat(['-i', entrada, '-vf', vf, '-c:a', 'copy', salida]);
}

function argsVoltear(entrada, salida) {
    return PREFIJO.concat(['-i', entrada, '-vf', 'hflip', '-c:a', 'copy', salida]);
}

function argsEscalar(entrada, salida, altura) {
    return PREFIJO.concat(['-i', entrada, '-vf', 'scale=-2:' + altura, '-c:a', 'copy', salida]);
}

function argsVertical(entrada, salida) {
    // Recorte 9:16 centrado: listo para WhatsApp/TikTok.
    return PREFIJO.concat(['-i', entrada, '-vf', 'crop=ih*9/16:ih', '-c:a', 'copy', salida]);
}

function argsFundido(entrada, salida, duracionSeg) {
    const d = 0.7, st = Math.max(0, duracionSeg - d);
    return PREFIJO.concat(['-i', entrada,
        '-vf', 'fade=t=in:d=' + d + ',fade=t=out:st=' + st.toFixed(3) + ':d=' + d,
        '-af', 'afade=t=in:d=' + d + ',afade=t=out:st=' + st.toFixed(3) + ':d=' + d, salida]);
}

function argsUnirFundido(a, b, duracionA, salida) {
    const d = 1, offset = Math.max(0, duracionA - d);
    return PREFIJO.concat(['-i', a, '-i', b, '-filter_complex',
        '[0:v][1:v]xfade=transition=fade:duration=' + d + ':offset=' + offset.toFixed(3) + '[v];' +
        '[0:a][1:a]acrossfade=d=' + d + '[a]',
        '-map', '[v]', '-map', '[a]', salida]);
}

function argsMiniatura(entrada, seg, salidaJpg) {
    return PREFIJO.concat(['-ss', tiempoFfmpeg(seg), '-i', entrada,
        '-frames:v', '1', '-q:v', '2', salidaJpg]);
}

function argsMarcaAgua(video, logo, salida) {
    return PREFIJO.concat(['-i', video, '-i', logo,
        '-filter_complex', 'overlay=W-w-20:H-h-20', '-c:a', 'copy', salida]);
}

function argsTexto(video, texto, salida, rutaFuente) {
    const vf = 'drawtext=fontfile=\'' + escaparFiltroRuta(rutaFuente) + '\':text=\'' +
        escaparDrawtext(texto) + '\':fontcolor=white:borderw=2:bordercolor=black:' +
        'fontsize=h/16:x=(w-text_w)/2:y=h-text_h-h/12';
    return PREFIJO.concat(['-i', video, '-vf', vf, '-c:a', 'copy', salida]);
}

function argsIncrustarSrt(video, rutaSrt, salida) {
    const vf = 'subtitles=\'' + escaparFiltroRuta(rutaSrt) + '\':force_style=\'FontSize=22,Outline=1\'';
    return PREFIJO.concat(['-i', video, '-vf', vf, '-c:a', 'copy', salida]);
}

/* ------------------------------------------------------------------ */
/* SRT                                                                 */
/* ------------------------------------------------------------------ */

/** [{inicio, fin, texto}] → contenido .srt (bloques numerados). */
function srtDe(segmentos) {
    return (segmentos || [])
        .filter((s) => s && String(s.texto || '').trim())
        .map((s, i) =>
            (i + 1) + '\n' + tiempoSrt(s.inicio) + ' --> ' + tiempoSrt(s.fin) + '\n' +
            String(s.texto).trim() + '\n')
        .join('\n');
}

/* ------------------------------------------------------------------ */
/* Nombres de salida (jamás pisar nada)                                */
/* ------------------------------------------------------------------ */

function salidaPara(rutaEntrada, sufijo, extNueva, io) {
    const dir = path.dirname(rutaEntrada);
    const base = path.basename(rutaEntrada, path.extname(rutaEntrada));
    const ext = extNueva || path.extname(rutaEntrada).slice(1) || 'mp4';
    let candidata = path.join(dir, base + '-' + sufijo + '.' + ext);
    for (let n = 2; io.existe(candidata) && n < 100; n++) {
        candidata = path.join(dir, base + '-' + sufijo + '-' + n + '.' + ext);
    }
    return candidata;
}

/* ------------------------------------------------------------------ */
/* Resolución de archivos («miclip» → C:\…\Videos\miclip.mp4)          */
/* ------------------------------------------------------------------ */

const EXT_VIDEO = ['mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'mpg', 'ts'];
const EXT_AUDIO = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'];
const EXT_IMAGEN = ['png', 'jpg', 'jpeg'];

async function resolverArchivo(nombreCrudo, io) {
    const nombre = String(nombreCrudo || '').trim().replace(/^«|»$|^"|"$/g, '');
    if (!nombre) return { error: 'No entendí qué archivo.' };
    if (/[:\\/]/.test(nombre)) {   // ruta completa: sin buscar
        return io.existe(nombre) ? { ruta: nombre }
            : { error: 'No existe «' + nombre + '» (revisa la ruta tal cual).' };
    }
    const candidatos = /\.[a-z0-9]{2,4}$/i.test(nombre)
        ? [nombre]
        : EXT_VIDEO.concat(EXT_AUDIO, EXT_IMAGEN).map((e) => nombre + '.' + e);
    let carpetas = [];
    for (const candidato of candidatos) {
        const res = await io.buscarArchivo(candidato);
        if (!res) return { error: 'No pude buscar en el disco (PowerShell no respondió).' };
        if (res.carpetas && res.carpetas.length) carpetas = res.carpetas;
        if (res.rutas.length === 1) return { ruta: res.rutas[0] };
        if (res.rutas.length > 1) {
            return {
                error: 'Hay ' + res.rutas.length + ' archivos con ese nombre:\n' +
                       res.rutas.map((r) => '  ' + r).join('\n') +
                       '\nRepíteme la orden con la ruta completa y voy sin dudar.'
            };
        }
    }
    return {
        error: 'No encontré «' + nombre + '». Miré en:\n' +
               (carpetas.length ? carpetas.map((c) => '  ' + c).join('\n') : '  (tus carpetas de usuario)') +
               '\nSi sabes dónde vive, dame la ruta completa — o dime «busca a fondo ' + nombre +
               '» y rastreo TODOS los discos (C:, D:, …; toma minutos).'
    };
}

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!;]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** null si el mensaje no es para la editora; si lo es, la orden parseada. */
function interpretarCrudo(texto) {
    const t = normalizar(texto).replace(/,/g, ' ').replace(/\s+/g, ' ');
    const conComillas = String(texto || '');
    if (/^(que sabes editar|editora)\.?$/.test(t)) return { tipo: 'ayuda' };
    let m;
    if ((m = /^(?:corta|recorta) (?:el (?:video|audio) )?(.+?) de (\S+) a (\S+)$/.exec(t))) {
        const desde = parsearTiempo(m[2]), hasta = parsearTiempo(m[3]);
        if (desde === null || hasta === null) return { tipo: 'error', texto: 'No entendí los tiempos. Dímelos como «0:10», «1:23» o «01:02:03»: corta video de 0:10 a 1:30.' };
        if (hasta <= desde) return { tipo: 'error', texto: 'El fin (' + m[3] + ') tiene que ser DESPUÉS del inicio (' + m[2] + ').' };
        return { tipo: 'cortar', archivo: m[1], desde, hasta };
    }
    if ((m = /^quita(?:le)? (?:el tramo )?de (\S+) a (\S+) (?:de|a) (.+)$/.exec(t))) {
        const desde = parsearTiempo(m[1]), hasta = parsearTiempo(m[2]);
        if (desde === null || hasta === null) return { tipo: 'error', texto: 'No entendí los tiempos del tramo. Ejemplo: quita de 2:00 a 3:00 de video.mp4.' };
        if (hasta <= desde) return { tipo: 'error', texto: 'El fin del tramo tiene que ser DESPUÉS del inicio.' };
        return { tipo: 'quitar', archivo: m[3], desde, hasta };
    }
    if ((m = /^une (?:los videos )?(.+?) y (.+?) con fundido$/.exec(t))) {
        return { tipo: 'unir_fundido', a: m[1], b: m[2] };
    }
    if ((m = /^une (?:los videos )?(.+?) (?:y|con) (.+)$/.exec(t))) {
        return { tipo: 'unir', a: m[1], b: m[2] };
    }
    if ((m = /^(?:extrae|saca)(?:me)? el audio de (.+)$/.exec(t))) {
        return { tipo: 'extraer', archivo: m[1] };
    }
    if ((m = /^convierte (.+?) a (mp4|mp3|gif|webm|wav|m4a)$/.exec(t))) {
        return { tipo: 'convertir', archivo: m[1], destino: m[2] };
    }
    if ((m = /^comprime (?:el video )?(.+)$/.exec(t))) {
        return { tipo: 'comprimir', archivo: m[1] };
    }
    if ((m = /^(?:quema|incrusta) los subtitulos (?:de|en) (.+)$/.exec(t))) {
        return { tipo: 'incrustar', archivo: m[1] };
    }
    if ((m = /^(?:subtitula|ponle subtitulos a|hazle subtitulos a|generale subtitulos a) (.+)$/.exec(t))) {
        return { tipo: 'subtitular', archivo: m[1] };
    }
    if ((m = /^(?:que tiene|info de|analiza el video) (.+)$/.exec(t))) {
        return { tipo: 'info', archivo: m[1] };
    }
    if ((m = /^(?:silencia|mutea|quitale el audio a) (.+)$/.exec(t))) {
        return { tipo: 'silenciar', archivo: m[1] };
    }
    if ((m = /^normaliza (?:el audio de )?(.+)$/.exec(t))) {
        return { tipo: 'normalizar', archivo: m[1] };
    }
    if ((m = /^(sube|baja) el volumen de (.+?)( al doble| a la mitad)?$/.exec(t))) {
        const factor = m[3] ? (m[3].includes('doble') ? 2 : 0.5) : (m[1] === 'sube' ? 1.5 : 0.6);
        return { tipo: 'volumen', archivo: m[2], factor };
    }
    if ((m = /^ponle (?:la )?musica (.+?) a (.+)$/.exec(t))) {
        return { tipo: 'musica', musica: m[1], archivo: m[2] };
    }
    if ((m = /^(acelera|ralentiza) (.+?)(?: (?:al|a la|a) (-?\d+(?:\.\d+)?)x?)?$/.exec(t)) ||
            (m = /^(acelera|ralentiza) (.+?)(?: (?:al|a la|a) (doble|mitad))$/.exec(t))) {
        let factor = m[3] === 'doble' ? 2 : m[3] === 'mitad' ? 0.5 : m[3] ? +m[3] : (m[1] === 'acelera' ? 2 : 0.5);
        if (m[1] === 'ralentiza' && factor > 1) factor = 1 / factor;
        // M2: factor negativo explícito («a -2») → error honesto, no ×2.
        if (!(factor > 0.1 && factor <= 8)) return { tipo: 'error', texto: 'Ese factor de velocidad no es sano (0.1×–8×).' };
        return { tipo: 'velocidad', archivo: m[2], factor };
    }
    if ((m = /^rota (.+?) (90|180|270)(?: grados)?$/.exec(t))) {
        return { tipo: 'rotar', archivo: m[1], grados: +m[2] };
    }
    if ((m = /^voltea (.+)$/.exec(t))) {
        return { tipo: 'voltear', archivo: m[1] };
    }
    if ((m = /^escala (.+?) a (480|720|1080)p?$/.exec(t))) {
        return { tipo: 'escalar', archivo: m[1], altura: +m[2] };
    }
    if ((m = /^(?:haz|pon) (.+?) (?:en )?vertical$/.exec(t))) {
        return { tipo: 'vertical', archivo: m[1] };
    }
    if ((m = /^ponle fundido a (.+)$/.exec(t))) {
        return { tipo: 'fundido', archivo: m[1] };
    }
    if ((m = /^saca(?:me)? una foto (?:de|del video) (.+?) en (\S+)$/.exec(t))) {
        const seg = parsearTiempo(m[2]);
        if (seg === null) return { tipo: 'error', texto: 'No entendí el momento de la foto. Ejemplo: saca una foto de video.mp4 en 1:23.' };
        return { tipo: 'miniatura', archivo: m[1], seg };
    }
    if ((m = /^ponle (?:la )?marca de agua (.+?) a (.+)$/.exec(t))) {
        return { tipo: 'marca', logo: m[1], archivo: m[2] };
    }
    {
        const mt = /^ponle el texto ["«](.+)["»] a (.+)$/i.exec(conComillas.trim().replace(/[¿?¡!]/g, ''));
        if (mt) return { tipo: 'texto', texto: mt[1], archivo: normalizar(mt[2]) };
    }
    if ((m = /^busca a fondo (?:el video |el archivo )?(.+)$/.exec(t)) ||
        (m = /^busca (?:en todos los discos|en todo el disco) (?:el video |el archivo )?(.+)$/.exec(t))) {
        return { tipo: 'buscar', archivo: m[1] };
    }
    if ((m = /^edita (.+)$/.exec(t))) {
        return { tipo: 'editar', pedido: m[1] };
    }
    return null;
}

const AYUDA =
    'Mi mesa de edición (ffmpeg local, jamás piso tu original):\n' +
    'CORTES:  «corta <v> de 0:10 a 1:30» · «quita de 2:00 a 3:00 de <v>» · «une <a> y <b>» · «une <a> y <b> con fundido»\n' +
    'AUDIO:   «extrae el audio de <v>» · «silencia <v>» · «normaliza <v>» · «sube/baja el volumen de <v> [al doble|a la mitad]» · «ponle la música <m> a <v>»\n' +
    'IMAGEN:  «rota <v> 90/180/270» · «voltea <v>» · «escala <v> a 480/720/1080» · «haz <v> vertical» (9:16) · «ponle fundido a <v>» · «ponle marca de agua <logo> a <v>» · «ponle el texto "…" a <v>»\n' +
    'RITMO:   «acelera <v> [al doble|a 1.5]» · «ralentiza <v> [a la mitad]»\n' +
    'FORMATO: «convierte <x> a mp4|mp3|gif|webm|wav|m4a» · «comprime <v>» · «saca una foto de <v> en 1:23» · «¿qué tiene <v>?»\n' +
    'VOZ:     «subtitula <v>» (.srt con mi oído whisper) · «incrusta los subtítulos en <v>» (quemados)\n' +
    'LIBRE:   «edita <lo que quieras en tus palabras>» — armo un plan con estos verbos, te lo enseño y TÚ confirmas.\n' +
    'Acepto nombre a secas (lo busco en tus carpetas) o ruta completa; «busca a fondo <nombre>» rastrea TODOS los discos.';

/* ------------------------------------------------------------------ */
/* Ejecución de UNA orden (la usan el chat directo Y los planes)       */
/* ------------------------------------------------------------------ */

let tareaEnCurso = null;   // las pruebas la esperan
let planPendiente = null;  // plan del cerebro esperando el sí/no del usuario
function _ultimaTarea() { return tareaEnCurso || Promise.resolve(); }
function _reiniciar() { tareaEnCurso = null; planPendiente = null; }

function mb(bytes) { return (bytes / 1048576).toFixed(1) + ' MB'; }

/** Corre ffmpeg y VERIFICA la salida contra el disco. */
async function correrYVerificar(io, args, salida, exitoTexto) {
    const r = await io.correrFfmpeg(args, 30 * 60 * 1000);
    if (!r || r.codigo !== 0) {
        const cola = r && r.stderrCola ? '\nffmpeg dijo: …' + String(r.stderrCola).slice(-220) : '';
        return { okRes: false, texto: 'La edición FALLÓ (ffmpeg devolvió ' + (r ? r.codigo : 'nada') + ').' + cola };
    }
    if (!io.existe(salida) || io.tamano(salida) <= 0) {
        return { okRes: false, texto: 'ffmpeg terminó «bien» pero la salida no está en el disco (o pesa 0). No te voy a mentir: eso es un fracaso. Ruta esperada: ' + salida };
    }
    return { okRes: true, salida, texto: exitoTexto + '\nVerificado contra el disco: ' + salida + ' (' + mb(io.tamano(salida)) + ').' };
}

/** Genera (o reutiliza) el .srt de un video con el oído whisper. */
async function conseguirSrt(entrada, io) {
    const yaHecho = path.join(path.dirname(entrada),
        path.basename(entrada, path.extname(entrada)) + '-subtitulos.srt');
    if (io.existe(yaHecho)) return { ruta: yaHecho, reutilizado: true };
    const wav = path.join(io.dirTemporal, 'oido-' + Date.now() + '.wav');
    const ex = await io.correrFfmpeg(argsAudioParaOido(entrada, wav), 10 * 60 * 1000);
    if (!ex || ex.codigo !== 0 || !io.existe(wav)) {
        return { error: 'No pude extraer el audio para mi oído (ffmpeg devolvió ' + (ex ? ex.codigo : 'nada') + ').' };
    }
    io.avisar('Audio en mano (' + mb(io.tamano(wav)) + '): mi oído whisper está transcribiendo CON tiempos. En un video largo esto toma minutos; te aviso.');
    const t = await io.subtitular(wav);
    if (!t.ok) return { error: 'Mi oído no pudo con la transcripción: ' + (t.error || '?') + '. ¿Está encendido? Prueba «estado de la voz».' };
    const srt = srtDe(t.segmentos);
    if (!srt.trim()) return { error: 'Mi oído no encontró NI UNA frase en ese audio (¿video mudo o solo música?). No escribo un .srt vacío.' };
    const rutaSrt = salidaPara(entrada, 'subtitulos', 'srt', io);
    io.escribir(rutaSrt, srt);
    return { ruta: rutaSrt, bloques: t.segmentos.length };
}

/**
 * Ejecuta UNA orden ya parseada y resuelta por archivos.
 * @returns {{okRes:boolean, texto:string, salida?:string}}
 */
async function ejecutarOrden(orden, io) {
    // — órdenes de dos archivos —
    if (orden.tipo === 'unir' || orden.tipo === 'unir_fundido') {
        const a = await resolverArchivo(orden.a, io);
        if (a.error) return { okRes: false, texto: a.error };
        const b = await resolverArchivo(orden.b, io);
        if (b.error) return { okRes: false, texto: b.error };
        if (orden.tipo === 'unir') {
            // Pre-chequeo HONESTO de códecs con ffprobe (si está): unir con
            // copy y códecs distintos produce un engendro que salta.
            if (io.probar) {
                const pa = await io.probar(a.ruta), pb = await io.probar(b.ruta);
                if (pa && pa.ok && pb && pb.ok && pa.video && pb.video &&
                    (pa.video.codec !== pb.video.codec || pa.video.alto !== pb.video.alto)) {
                    return {
                        okRes: false,
                        texto: 'No los uno a ciegas: tienen códec/tamaño distinto (' +
                               pa.video.codec + ' ' + pa.video.alto + 'p vs ' + pb.video.codec + ' ' + pb.video.alto +
                               'p) y el pegado con copy saldría saltarín. Dime «une … con fundido» (recodifica y los empareja) ' +
                               'o convierte/escala primero el que difiere.'
                    };
                }
            }
            const salida = salidaPara(a.ruta, 'unido', null, io);
            const lista = path.join(io.dirTemporal, 'union-' + Date.now() + '.txt');
            io.escribir(lista, [a.ruta, b.ruta].map((r) => "file '" + r.replace(/'/g, "'\\''") + "'").join('\n') + '\n');
            return correrYVerificar(io, argsUnir(lista, salida), salida, 'Unidos SIN recodificar.');
        }
        // unir con fundido: necesita la duración REAL del primero
        if (!io.probar) return { okRes: false, texto: 'Para el fundido necesito ffprobe y no lo tengo a mano.' };
        const pa = await io.probar(a.ruta);
        if (!pa || !pa.ok || !pa.duracion) return { okRes: false, texto: 'No pude medir la duración de ' + a.ruta + ' (ffprobe falló).' };
        const salida = salidaPara(a.ruta, 'unido-fundido', 'mp4', io);
        return correrYVerificar(io, argsUnirFundido(a.ruta, b.ruta, pa.duracion, salida), salida,
            'Unidos con fundido cruzado de 1 segundo (recodificado: aquí no hay copy posible).');
    }
    if (orden.tipo === 'musica' || orden.tipo === 'marca') {
        const extra = await resolverArchivo(orden.tipo === 'musica' ? orden.musica : orden.logo, io);
        if (extra.error) return { okRes: false, texto: extra.error };
        const v = await resolverArchivo(orden.archivo, io);
        if (v.error) return { okRes: false, texto: v.error };
        if (orden.tipo === 'musica') {
            const salida = salidaPara(v.ruta, 'con-musica', 'mp4', io);
            return correrYVerificar(io, argsMusica(v.ruta, extra.ruta, salida), salida,
                'Música mezclada BAJITO (25 %) con el audio original; corta donde termina el video.');
        }
        const salida = salidaPara(v.ruta, 'marca', 'mp4', io);
        return correrYVerificar(io, argsMarcaAgua(v.ruta, extra.ruta, salida), salida,
            'Marca de agua puesta (esquina inferior derecha, margen 20 px).');
    }

    // — órdenes de un archivo —
    const res = await resolverArchivo(orden.archivo, io);
    if (res.error) return { okRes: false, texto: res.error };
    const entrada = res.ruta;

    switch (orden.tipo) {
    case 'cortar': {
        const salida = salidaPara(entrada, 'corte', null, io);
        return correrYVerificar(io, argsCortar(entrada, orden.desde, orden.hasta, salida), salida,
            'Corte listo (' + tiempoFfmpeg(orden.desde) + ' → ' + tiempoFfmpeg(orden.hasta) +
            ', sin recodificar: el inicio cae en el fotograma clave más cercano).');
    }
    case 'quitar': {
        // Tramo fuera = cortar [0→t1] + [t2→fin] y re-unir. 3 pasadas copy.
        const p1 = path.join(io.dirTemporal, 'parte1-' + Date.now() + path.extname(entrada));
        const p2 = path.join(io.dirTemporal, 'parte2-' + Date.now() + path.extname(entrada));
        const r1 = await io.correrFfmpeg(argsCortar(entrada, 0, orden.desde, p1), 30 * 60 * 1000);
        if (!r1 || r1.codigo !== 0) return { okRes: false, texto: 'Fallé cortando la primera parte (ffmpeg ' + (r1 ? r1.codigo : '?') + ').' };
        const r2 = await io.correrFfmpeg(argsCortarDesde(entrada, orden.hasta, p2), 30 * 60 * 1000);
        if (!r2 || r2.codigo !== 0) return { okRes: false, texto: 'Fallé cortando la segunda parte (ffmpeg ' + (r2 ? r2.codigo : '?') + ').' };
        const salida = salidaPara(entrada, 'sin-tramo', null, io);
        const lista = path.join(io.dirTemporal, 'union-' + Date.now() + '.txt');
        io.escribir(lista, [p1, p2].map((r) => "file '" + r.replace(/'/g, "'\\''") + "'").join('\n') + '\n');
        return correrYVerificar(io, argsUnir(lista, salida), salida,
            'Tramo ' + tiempoFfmpeg(orden.desde) + ' → ' + tiempoFfmpeg(orden.hasta) +
            ' FUERA (corté en dos y re-uní, sin recodificar; los empalmes caen en fotogramas clave).');
    }
    case 'extraer': {
        const salida = salidaPara(entrada, 'audio', 'mp3', io);
        return correrYVerificar(io, argsExtraerAudio(entrada, salida), salida, 'Audio extraído a mp3.');
    }
    case 'convertir': {
        const salida = salidaPara(entrada, orden.destino, orden.destino, io);
        return correrYVerificar(io, argsConvertir(entrada, salida, orden.destino), salida,
            'Convertido a ' + orden.destino + (orden.destino === 'gif' ? ' (12 fps, 480 px, con paleta propia: colores de verdad).' : '.'));
    }
    case 'comprimir': {
        const antes = io.tamano(entrada);
        const salida = salidaPara(entrada, 'comprimido', 'mp4', io);
        const v = await correrYVerificar(io, argsComprimir(entrada, salida), salida, 'Comprimido (H.264, CRF 28).');
        if (v.okRes) v.texto += ' Antes pesaba ' + mb(antes) + '.';
        return v;
    }
    case 'info': {
        if (!io.probar) return { okRes: false, texto: 'No tengo ffprobe a mano para mirar adentro.' };
        const p = await io.probar(entrada);
        if (!p || !p.ok) return { okRes: false, texto: 'ffprobe no pudo leer ' + entrada + ' (¿archivo dañado?).' };
        const peso = io.tamano(entrada);
        return {
            okRes: true, salida: entrada,
            texto: 'Radiografía de ' + path.basename(entrada) + ':\n' +
                '  Duración: ' + tiempoHumano(p.duracion || 0) +
                ' · Peso: ' + mb(peso) + (p.duracion ? ' (' + (peso / 131072 / p.duracion).toFixed(1) + ' Mbps)' : '') + '\n' +
                (p.video ? '  Video: ' + p.video.codec + ' ' + p.video.ancho + '×' + p.video.alto + '\n' : '  Video: no tiene\n') +
                (p.audio ? '  Audio: ' + p.audio.codec : '  Audio: NO TIENE (mudo)')
        };
    }
    case 'silenciar': {
        const salida = salidaPara(entrada, 'mudo', null, io);
        return correrYVerificar(io, argsSilenciar(entrada, salida), salida, 'Audio FUERA (video intacto, sin recodificar).');
    }
    case 'normalizar': {
        const salida = salidaPara(entrada, 'normalizado', null, io);
        return correrYVerificar(io, argsNormalizar(entrada, salida), salida,
            'Volumen normalizado (EBU R128, −16 LUFS): se acabó el «sube-baja» del video casero.');
    }
    case 'volumen': {
        const salida = salidaPara(entrada, 'volumen', null, io);
        return correrYVerificar(io, argsVolumen(entrada, salida, orden.factor), salida,
            'Volumen al ' + Math.round(orden.factor * 100) + ' % (video intacto).');
    }
    case 'velocidad': {
        const salida = salidaPara(entrada, orden.factor > 1 ? 'rapido' : 'lento', 'mp4', io);
        return correrYVerificar(io, argsVelocidad(entrada, salida, orden.factor), salida,
            'Velocidad ×' + orden.factor + ' (el tono de la voz se conserva: atempo, no chipmunks).');
    }
    case 'rotar': {
        const salida = salidaPara(entrada, 'rotado', null, io);
        return correrYVerificar(io, argsRotar(entrada, salida, orden.grados), salida, 'Rotado ' + orden.grados + '°.');
    }
    case 'voltear': {
        const salida = salidaPara(entrada, 'volteado', null, io);
        return correrYVerificar(io, argsVoltear(entrada, salida), salida, 'Volteado (espejo horizontal).');
    }
    case 'escalar': {
        const salida = salidaPara(entrada, orden.altura + 'p', null, io);
        return correrYVerificar(io, argsEscalar(entrada, salida, orden.altura), salida, 'Escalado a ' + orden.altura + 'p.');
    }
    case 'vertical': {
        const salida = salidaPara(entrada, 'vertical', 'mp4', io);
        return correrYVerificar(io, argsVertical(entrada, salida), salida,
            'Recortado a 9:16 centrado: listo para WhatsApp/TikTok. (Si el sujeto no está al centro, dímelo y vemos.)');
    }
    case 'fundido': {
        if (!io.probar) return { okRes: false, texto: 'Para el fundido de salida necesito medir la duración y no tengo ffprobe.' };
        const p = await io.probar(entrada);
        if (!p || !p.ok || !p.duracion) return { okRes: false, texto: 'No pude medir la duración (ffprobe falló).' };
        const salida = salidaPara(entrada, 'fundido', 'mp4', io);
        return correrYVerificar(io, argsFundido(entrada, salida, p.duracion), salida,
            'Fundido de entrada y salida (0.7 s) puestos.');
    }
    case 'miniatura': {
        const salida = salidaPara(entrada, 'foto-' + Math.round(orden.seg), 'jpg', io);
        return correrYVerificar(io, argsMiniatura(entrada, orden.seg, salida), salida,
            'Foto tomada en ' + tiempoFfmpeg(orden.seg) + ' (calidad alta).');
    }
    case 'texto': {
        const fuente = io.fuente ? io.fuente() : null;
        if (!fuente) return { okRes: false, texto: 'No encontré una fuente del sistema para escribir el texto.' };
        const salida = salidaPara(entrada, 'texto', 'mp4', io);
        return correrYVerificar(io, argsTexto(entrada, orden.texto, salida, fuente), salida,
            'Texto «' + orden.texto + '» abajo al centro, blanco con borde negro.');
    }
    case 'subtitular': {
        const srt = await conseguirSrt(entrada, io);
        if (srt.error) return { okRes: false, texto: srt.error };
        return {
            okRes: true, salida: srt.ruta,
            texto: (srt.reutilizado ? 'Ya tenías subtítulos hechos: ' : 'Subtítulos listos (' + srt.bloques + ' bloques, 100 % en tu PC): ') + srt.ruta +
                   '\nVLC los agarra solo si el .srt vive junto al video. ¿Los quieres QUEMADOS? «incrusta los subtítulos en ' + path.basename(entrada) + '».'
        };
    }
    case 'incrustar': {
        const srt = await conseguirSrt(entrada, io);
        if (srt.error) return { okRes: false, texto: srt.error };
        const salida = salidaPara(entrada, 'subtitulado', 'mp4', io);
        const v = await correrYVerificar(io, argsIncrustarSrt(entrada, srt.ruta, salida), salida,
            'Subtítulos QUEMADOS en el video (tamaño 22, borde): se ven en cualquier lado, WhatsApp incluido.');
        return v;
    }
    default:
        return { okRes: false, texto: 'Orden desconocida: ' + orden.tipo };
    }
}

/* ------------------------------------------------------------------ */
/* El plan del cerebro (propone → confirmas → ejecuto encadenando)     */
/* ------------------------------------------------------------------ */

async function correrPlan(plan, io) {
    const ffmpeg = await io.dondeFfmpeg();
    if (!ffmpeg) {
        return io.avisar('Para ejecutar el plan necesito ffmpeg y no lo encuentro. ' +
            'Receta: winget install Gyan.FFmpeg (gratis, 1 minuto) y me repites el pedido.');
    }
    let rutaResultado = null;
    const partes = [];
    for (let i = 0; i < plan.pasos.length; i++) {
        const paso = plan.pasos[i];
        const orden = Object.assign({}, paso.orden);
        // Encadenado: la palabra «resultado» = la salida del paso anterior.
        for (const campo of ['archivo', 'a', 'b', 'musica', 'logo']) {
            if (orden[campo] === 'resultado') {
                if (!rutaResultado) return io.avisar('El plan usaba «resultado» antes de producir nada: plan mal armado, lo descarto.');
                orden[campo] = rutaResultado;
            }
        }
        const r = await ejecutarOrden(orden, io);
        partes.push('Paso ' + (i + 1) + '/' + plan.pasos.length + ' («' + paso.texto + '»): ' +
            (r.okRes ? 'OK' : 'FALLÓ'));
        if (!r.okRes) {
            return io.avisar('El plan se detuvo con honestidad en el paso ' + (i + 1) + ':\n' +
                r.texto + '\n' + partes.join('\n') +
                (rutaResultado ? '\nLo avanzado hasta ahí quedó en: ' + rutaResultado : ''));
        }
        if (r.salida) rutaResultado = r.salida;
    }
    io.avisar('Plan COMPLETO (' + plan.pasos.length + ' pasos, cada uno verificado contra el disco):\n' +
        partes.join('\n') + '\nResultado final: ' + rutaResultado +
        ' (' + mb(io.tamano(rutaResultado)) + '). Tu original sigue intacto.');
}

/* ------------------------------------------------------------------ */
/* La puerta                                                           */
/* ------------------------------------------------------------------ */

/**
 * null = este mensaje no es de la Editora.
 * io = { dondeFfmpeg, correrFfmpeg, probar(ruta), buscarArchivo, existe,
 *        tamano, escribir, dirTemporal, subtitular, fuente, consultar, avisar }
 */
function procesarMensaje(dirDatos, config, texto, io) {
    // ¿Hay un plan esperando el sí/no?
    if (planPendiente) {
        const t = normalizar(texto).replace(/[.,]/g, '');
        if (/^(si|sii+|dale|procede|hazlo|ya|confirmo)$/.test(t)) {
            const plan = planPendiente;
            planPendiente = null;
            tareaEnCurso = correrPlan(plan, io)
                .catch((e) => io.avisar('El plan tropezó feo: ' + String((e && e.message) || e).slice(0, 160)));
            return 'Plan confirmado: ' + plan.pasos.length + ' pasos en marcha. Te aviso paso a paso si algo falla, y al final con el resultado verificado.';
        }
        if (/^(no|nel|cancela|cancelalo|mejor no)$/.test(t)) {
            planPendiente = null;
            return 'Plan descartado. Tu video no fue tocado. Pídemelo de otra forma cuando quieras.';
        }
        // Cualquier otra cosa: el plan caduca (nada de sí/no fantasma eterno).
        planPendiente = null;
    }

    const orden = interpretar(texto);
    if (orden === null) return null;
    if (orden.tipo === 'ayuda') return AYUDA;
    if (orden.tipo === 'error') return orden.texto;

    if (orden.tipo === 'buscar') {
        // Búsqueda PROFUNDA: todos los discos fijos. No necesita ffmpeg.
        if (!io.buscarProfundo) return 'No tengo la búsqueda profunda a mano en esta instalación.';
        tareaEnCurso = (async () => {
            const r = await io.buscarProfundo(orden.archivo);
            if (r === null) return io.avisar('PowerShell no me respondió rastreando los discos. Raro. Intenta de nuevo.');
            if (!r.rutas.length) {
                return io.avisar('Rastreé ' + (r.discos.length ? r.discos.join(', ') : 'todos los discos') +
                    ' ENTEROS y «' + orden.archivo + '» no existe en esta PC (salté Windows, Program Files y AppData, ' +
                    'donde no viven tus videos). ¿Seguro que así se llama? Un pedazo del nombre también me sirve: ' +
                    '«busca a fondo ' + orden.archivo.split('.')[0] + '».');
            }
            io.avisar('Encontrado' + (r.rutas.length > 1 ? 's ' + r.rutas.length : '') + ' tras rastrear ' +
                r.discos.join(', ') + ':\n' +
                r.rutas.map((x) => '  ' + x.ruta + ' (' + mb(x.bytes) + ')').join('\n') +
                '\nRepíteme la orden con la ruta completa y voy directo, p. ej. «comprime ' + r.rutas[0].ruta + '».');
        })().catch((e) => io.avisar('La búsqueda tropezó: ' + String((e && e.message) || e).slice(0, 160)));
        return 'Rastreando TODOS los discos (' + orden.archivo + ')… esto toma minutos en discos grandes; te aviso con lo que haya.';
    }

    if (orden.tipo === 'editar') {
        // EDITORA CON CEREBRO: el LLM propone, el catálogo valida, TÚ confirmas.
        if (!io.consultar) return 'Para planes libres necesito un cerebro configurado (Groq o el local). Mientras, dime la orden exacta: «¿qué sabes editar?» te da el catálogo.';
        tareaEnCurso = (async () => {
            const plan = await chef.proponerPlan(orden.pedido, io.consultar, interpretar);
            if (!plan.ok) return io.avisar(plan.error);
            planPendiente = plan;
            io.avisar('Mi plan para «' + orden.pedido + '» (' + plan.pasos.length + ' pasos, ninguno toca tu original):\n' +
                plan.pasos.map((p, i) => '  ' + (i + 1) + '. ' + p.texto).join('\n') +
                '\n¿Procedo? Dime «sí» o «no».');
        })().catch((e) => io.avisar('No pude armar el plan: ' + String((e && e.message) || e).slice(0, 160)));
        return 'Déjame pensar el plan (uso mi cerebro solo para PROPONER; no toco nada sin tu sí)…';
    }

    tareaEnCurso = (async () => {
        const ffmpeg = await io.dondeFfmpeg();
        if (!ffmpeg) {
            io.avisar('Para editar video necesito ffmpeg y no lo encuentro en tu PC. ' +
                'Se instala gratis en un minuto: abre PowerShell y pega\n' +
                '  winget install Gyan.FFmpeg\n' +
                'Cierra y abre la terminal (o reiníciame) y repíteme la orden.');
            return;
        }
        try {
            const r = await ejecutarOrden(orden, io);
            io.avisar(r.texto);
        } catch (e) {
            io.avisar('La edición tropezó feo: ' + String((e && e.message) || e).slice(0, 160));
        }
    })();

    const nombreCorto = orden.archivo || (orden.a ? orden.a + ' + ' + orden.b : '');
    return orden.tipo === 'info'
        ? 'Voy a mirarle las tripas a «' + nombreCorto + '»; te cuento en un segundo.'
        : 'Voy con la edición de «' + nombreCorto + '» en segundo plano; te aviso apenas verifique el resultado contra el disco.';
}

/** M2: «comprime -overwrite.mp4» — un archivo que empieza con «-» es
 *  una OPCIÓN para ffmpeg; se antepone ./ en el momento de usarlo. */
function seguido(ruta) {
    const s = String(ruta == null ? '' : ruta);
    return s.startsWith('-') ? './' + s : s;
}

function interpretar(texto, hayPendiente) {
    const r = interpretarCrudo(texto, hayPendiente);
    if (r && typeof r === 'object' && typeof r.archivo === 'string' && r.archivo.startsWith('-')) {
        return Object.assign({}, r, { archivo: './' + r.archivo });
    }
    return r;
}

module.exports = {
    procesarMensaje, interpretar, seguido, ejecutarOrden, parsearTiempo, tiempoFfmpeg, tiempoSrt,
    tiempoHumano, srtDe, atempoCadena, escaparFiltroRuta, escaparDrawtext,
    argsCortar, argsCortarDesde, argsUnir, argsExtraerAudio, argsConvertir, argsComprimir,
    argsAudioParaOido, argsSilenciar, argsVolumen, argsNormalizar, argsMusica,
    argsVelocidad, argsRotar, argsVoltear, argsEscalar, argsVertical, argsFundido,
    argsUnirFundido, argsMiniatura, argsMarcaAgua, argsTexto, argsIncrustarSrt,
    salidaPara, resolverArchivo, AYUDA, _ultimaTarea, _reiniciar
};
