/**
 * CRONISTA (E11b) — la memoria que se escribe SOLA.
 *
 * Hasta hoy Marionett solo recordaba lo que el usuario dictaba con
 * «recuerda que…». Un chatbot. La Cronista observa cada intercambio y:
 *
 *  1) DIARIO (determinista, sin LLM): anota de qué se habló cada día en
 *     datos/memorias/diario.json — tope 10 temas/día, 14 días. Es lo que
 *     el Pulso usa para «retomar lo de ayer».
 *  2) PERFIL (LLM con correa): si el mensaje huele a dato personal
 *     («me gusta…», «mi perro…», «mañana tengo examen»), le pide al
 *     cerebro 0–2 hechos CORTOS y los guarda en la tienda USUARIO de la
 *     memoria — deduplicados, de 10 a 140 caracteres, y respetando el
 *     tope de la memoria (que JAMÁS se recorta sola, regla de E7).
 *
 * El LLM propone; aquí se valida todo. Sin pistas personales, el LLM ni
 * se entera (cero costo en charla normal).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const memoria = require('../memoria/memoria');

const TOPE_TEMAS_DIA = 10;
const TOPE_DIAS = 14;

/* ------------------------------------------------------------------ */
/* Diario (determinista)                                               */
/* ------------------------------------------------------------------ */

function rutaDiario(dirDatos) { return path.join(dirDatos, 'memorias', 'diario.json'); }

function leerDiario(dirDatos) {
    try { return JSON.parse(fs.readFileSync(rutaDiario(dirDatos), 'utf8')); }
    catch (_e) { return []; }
}

function clave(fechaMs) {
    const d = new Date(fechaMs);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

const RE_SOLO_SALUDO = /^(hola+|buenas+( noches| tardes| dias| días)?|hey|oli|ola|que tal|qué tal|jaja+|xd+|ok+|ya|gracias+|chau+|adios|adiós|si|sí|no|\ud83d[\ude00-\ude4f]+)[\s.!?]*$/i;

/** Anota el tema del intercambio en el día de hoy. Silencioso y barato. */
function anotarTema(dirDatos, textoUsuario, ahoraMs) {
    const t = String(textoUsuario || '').replace(/\s+/g, ' ').trim();
    if (t.length < 10 || RE_SOLO_SALUDO.test(t)) return false;
    const tema = t.slice(0, 80);
    const hoy = clave(ahoraMs);
    let dias = leerDiario(dirDatos).filter((d) => d && d.fecha);
    let dia = dias.find((d) => d.fecha === hoy);
    if (!dia) { dia = { fecha: hoy, temas: [] }; dias.push(dia); }
    const plano = tema.toLowerCase();
    if (dia.temas.some((x) => x.toLowerCase() === plano)) return false;
    dia.temas.push(tema);
    if (dia.temas.length > TOPE_TEMAS_DIA) dia.temas = dia.temas.slice(-TOPE_TEMAS_DIA);
    dias.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    if (dias.length > TOPE_DIAS) dias = dias.slice(-TOPE_DIAS);
    fs.mkdirSync(path.dirname(rutaDiario(dirDatos)), { recursive: true });
    fs.writeFileSync(rutaDiario(dirDatos), JSON.stringify(dias, null, 1), 'utf8');
    return true;
}

/** Resumen legible de ayer y hoy, para el saludo y los comentarios. */
function resumenReciente(dirDatos, ahoraMs) {
    const dias = leerDiario(dirDatos);
    const hoy = clave(ahoraMs);
    const ayer = clave(ahoraMs - 24 * 60 * 60 * 1000);
    const partes = [];
    for (const [fecha, titulo] of [[ayer, 'AYER hablamos de'], [hoy, 'HOY ya hablamos de']]) {
        const d = dias.find((x) => x.fecha === fecha);
        if (d && d.temas.length) partes.push(titulo + ': ' + d.temas.slice(-5).join(' | '));
    }
    return partes.join('\n');
}

/* ------------------------------------------------------------------ */
/* Perfil automático (LLM con correa)                                  */
/* ------------------------------------------------------------------ */

const PISTAS_PERSONALES = new RegExp(
    '\\b(me (gusta|gustan|encanta|encantan|molesta|molestan|da miedo|duele)|' +
    'soy |tengo \\d|prefiero|odio|detesto|mi (perro|gato|mama|mamá|papa|papá|hermano|hermana|novia|novio|esposa|esposo|hijo|hija|trabajo|chamba|jefe|casa|cuarto|pc|laptop|celular|banda|equipo|cumpleaños|cumple)|' +
    'trabajo (en|de|como)|estudio|vivo en|naci|nací|me llamo|mañana (tengo|voy|es)|' +
    'la proxima semana|la próxima semana|mi examen|mi proyecto|estoy (aprendiendo|estudiando|construyendo|haciendo)|quiero (aprender|ser|hacer|lograr))', 'i');

const SISTEMA_CRONISTA =
    'Eres la cronista de Marionett. Lees UN intercambio de chat y extraes hechos sobre el ' +
    'USUARIO que valga la pena recordar semanas después (gustos, datos personales, planes con ' +
    'fecha, proyectos). Respondes SOLO JSON: {"hechos":["…"]} con 0, 1 o 2 hechos. Cada hecho: ' +
    'una frase corta en tercera persona («Le gusta…», «Su perro se llama…», «Tiene examen el…»). ' +
    'PROHIBIDO: inventar, opinar, copiar la respuesta de Marionett, guardar trivialidades ' +
    '(saludos, humor pasajero) o datos sensibles de salud/credenciales. Sin nada valioso: {"hechos":[]}.';

function normalizar(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Valida y guarda los hechos propuestos. Devuelve cuántos entraron. */
function guardarHechos(dirDatos, hechos) {
    if (!Array.isArray(hechos)) return 0;
    const existentes = memoria.leer(dirDatos, 'USUARIO').map(normalizar);
    let entraron = 0;
    for (const h of hechos.slice(0, 2)) {
        if (typeof h !== 'string') continue;
        const limpio = h.replace(/\s+/g, ' ').trim();
        if (limpio.length < 10 || limpio.length > 140) continue;
        const plano = normalizar(limpio);
        if (existentes.some((e) => e === plano || e.includes(plano) || plano.includes(e))) continue;
        const r = memoria.agregar(dirDatos, 'USUARIO', limpio);
        if (r.ok) { existentes.push(plano); entraron++; }
    }
    return entraron;
}

/* ------------------------------------------------------------------ */
/* Observación de cada intercambio                                     */
/* ------------------------------------------------------------------ */

let tareaEnCurso = Promise.resolve();

/**
 * Observa un intercambio terminado. Nunca lanza, nunca bloquea la
 * respuesta al usuario. io = { consultar(sistema, prompt) }.
 */
function observar(dirDatos, textoUsuario, textoMarionett, io, ahoraMs) {
    try { anotarTema(dirDatos, textoUsuario, ahoraMs); } catch (_e) { /* el diario jamás tumba el chat */ }
    if (!PISTAS_PERSONALES.test(String(textoUsuario || ''))) return;
    if (!io || typeof io.consultar !== 'function') return;
    tareaEnCurso = (async () => {
        try {
            const prompt = 'USUARIO: ' + String(textoUsuario).slice(0, 400) +
                '\nMARIONETT: ' + String(textoMarionett || '').slice(0, 200);
            const r = await io.consultar(SISTEMA_CRONISTA, prompt);
            if (!r || !r.ok) return;
            const m = /\{[\s\S]*\}/.exec(String(r.texto || ''));
            if (!m) return;
            let json;
            try { json = JSON.parse(m[0]); } catch (_e) { return; }
            guardarHechos(dirDatos, json.hechos);
        } catch (_e) { /* silencio: la memoria automática es mejor esfuerzo */ }
    })();
}

module.exports = {
    anotarTema, leerDiario, resumenReciente, PISTAS_PERSONALES, SISTEMA_CRONISTA,
    guardarHechos, observar, esperarTarea: () => tareaEnCurso,
    TOPE_TEMAS_DIA, TOPE_DIAS
};
