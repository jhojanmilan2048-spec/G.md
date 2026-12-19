/**
 * PULSO (E11c) — iniciativa de verdad, no un chatbot que espera.
 *
 * Un latido cada minuto (lo da main.js). El Pulso decide EN FRÍO si
 * toca hablar; cuando toca, el cerebro redacta EN PERSONAJE con el
 * contexto real (hora, diario de ayer/hoy, perfil del usuario) y la
 * burbuja espontánea lo dice. Dos gestos:
 *
 *  - SALUDO: una sola vez por arranque, ~15 s después de despertar.
 *    Con memoria: retoma lo de ayer («¿seguiste con lo del examen?»).
 *  - COMENTARIO de compañera: propone UNA cosa concreta ligada al
 *    diario o al perfil. Nunca de noche (23:00–07:59), nunca dos veces
 *    en 45 min, nunca pisando una conversación activa (espera 10 min
 *    de silencio), y jamás en pausa total.
 *
 * Reglas deterministas aquí; el LLM solo pone las palabras. «no
 * comentes sola» lo apaga (config pulsoActivo); «comenta cuando
 * quieras» lo enciende.
 */
'use strict';

const QUINCE_SEG = 15 * 1000;
const ENTRE_COMENTARIOS = 45 * 60 * 1000;
const SILENCIO_MINIMO = 10 * 60 * 1000;

function crearEstado(ahoraMs) {
    return { arrancoEn: ahoraMs, saludoHecho: false, ultimoComentario: 0, ultimaCharla: 0 };
}

/** El usuario habló: el Pulso lo respeta (no interrumpe charlas vivas). */
function registrarCharla(estado, ahoraMs) { estado.ultimaCharla = ahoraMs; }

/**
 * ¿Toca decir algo? → {tipo:'saludo'|'comentario'} o null.
 * ctx = { enPausa, activo, hora (0–23), hayContexto (diario o perfil no vacíos) }.
 * MUTA el estado solo cuando decide hablar (el que llama debe obedecer).
 */
function latir(estado, ahoraMs, ctx) {
    if (!ctx || ctx.enPausa || ctx.activo === false) return null;
    if (!estado.saludoHecho) {
        if (ahoraMs - estado.arrancoEn < QUINCE_SEG) return null;
        estado.saludoHecho = true;
        estado.ultimoComentario = ahoraMs;          // el saludo cuenta como gesto
        return { tipo: 'saludo' };
    }
    if (ctx.hora < 8 || ctx.hora >= 23) return null;
    if (!ctx.hayContexto) return null;              // sin diario ni perfil no hay nada que proponer
    if (ahoraMs - estado.ultimoComentario < ENTRE_COMENTARIOS) return null;
    if (estado.ultimaCharla && ahoraMs - estado.ultimaCharla < SILENCIO_MINIMO) return null;
    estado.ultimoComentario = ahoraMs;
    return { tipo: 'comentario' };
}

/* ------------------------------------------------------------------ */
/* Palabras (el LLM las pone; esto arma su encargo)                    */
/* ------------------------------------------------------------------ */

const SISTEMA_PULSO =
    'Eres Marionett, asistente de escritorio con carácter, hablándole TÚ PRIMERO al usuario ' +
    '(él no ha dicho nada). Escribe UNA burbuja breve (máximo 35 palabras), natural y en español. ' +
    'Usa SOLO el contexto que te doy: si hay temas de ayer u hoy, retoma UNO o propone un paso ' +
    'siguiente concreto; si hay datos del perfil, úsalos con naturalidad. La HORA LOCAL que te ' +
    'doy es la verdad absoluta: JAMÁS digas otra hora ni otro momento del día que el indicado ' +
    '(el 26/11 saludaste con «media noche» a las 17:39 — nunca más). PROHIBIDO: inventar ' +
    'hechos, fingir que hiciste algo, sonar a robot («¿en qué puedo ayudarte?»), listas, saludos ' +
    'genéricos de contestadora. Si el ESTADO DE ÁNIMO dice «todo tranquilo», NO inventes ' +
    'dramas ni penas: un comentario simple basta; si mencionas el clima, es el que dice ahí. ' +
    'Sin contexto útil: un saludo corto con personalidad y ya. ' +
    'FORMATO: jamás emojis ni pictogramas; solo texto plano.';

/** La franja NO la decide el LLM: 17:39 es TARDE, punto. */
function franjaDe(hora) {
    if (hora < 6) return 'madrugada';
    if (hora < 12) return 'mañana';
    if (hora < 19) return 'tarde';
    return 'noche';
}

/** Prompt del gesto con el contexto real del momento. */
function armarEncargo(tipo, ctx) {
    // ADVERSARIAL: ctx ausente o basura jamás lanza (el pulso no muere).
    ctx = (ctx && typeof ctx === 'object') ? ctx : {};
    const horaTexto = ctx.horaTexto == null ? '' : String(ctx.horaTexto);
    const partes = ['GESTO: ' + (tipo === 'saludo'
            ? 'saludo al encender (a la hora que diga HORA LOCAL: puede ser mañana, tarde o noche)'
            : 'comentario espontáneo de compañera'),
        'HORA LOCAL: ' + horaTexto +
            (typeof ctx.hora === 'number' ? ' — es de ' + franjaDe(ctx.hora) + '; si mencionas el momento del día, es ESTE' : '')];
    // C10: ánimo real (clima + interacciones del día) — si dice
    // «todo tranquilo» el LLM no inventa drama.
    if (ctx.animo) partes.push('ESTADO DE ÁNIMO (real, medido): ' + ctx.animo);
    if (ctx.diario) partes.push('DIARIO:\n' + ctx.diario);
    // P11: si la memoria esta al >= 90%, el aviso viaja SIEMPRE en el
    // encargo del saludo (determinista; el texto lo decide el LLM pero
    // el disparo y el umbral son de código).
    if (ctx.avisoMemoria) partes.push(ctx.avisoMemoria);
    if (ctx.perfil) partes.push('PERFIL DEL USUARIO:\n' + String(ctx.perfil).slice(0, 700));
    return partes.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* Órdenes de control (transparencia: apagarlo es un derecho)          */
/* ------------------------------------------------------------------ */

function procesarOrden(texto) {
    const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[¿?¡!.,]/g, '').replace(/\s+/g, ' ').trim();
    if (/^(no comentes sola|no hables sola|deja de comentar( sola)?|modo discreto|silencio espontaneo)$/.test(t)) {
        return { activar: false, texto: 'Entendido: me guardo los comentarios espontáneos. «Comenta cuando quieras» me los devuelve.' };
    }
    if (/^(comenta cuando quieras|vuelve a comentar|habla cuando quieras|modo companera|modo compania)$/.test(t)) {
        return { activar: true, texto: '¡Bien! Vuelvo a ser compañía de verdad: si veo algo que valga la pena, te lo digo yo primero.' };
    }
    return null;
}

module.exports = {
    crearEstado, registrarCharla, latir, armarEncargo, franjaDe, procesarOrden,
    SISTEMA_PULSO, ENTRE_COMENTARIOS, SILENCIO_MINIMO
};
