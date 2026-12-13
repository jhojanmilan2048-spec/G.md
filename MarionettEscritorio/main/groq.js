/**
 * Cliente mínimo de chat contra la API de Groq (OpenAI-compatible).
 *
 * Misma política que la app Android: la clave la aporta el usuario; si no
 * hay clave se devuelve un mensaje claro en vez de fallar. Sin clave de
 * nube, las fases E5+ enchufarán Gemma local vía Ollama en este mismo
 * punto (interfaz `responder(historial)` idéntica).
 *
 * Módulo puro Node (usa fetch global de Node 18+): probable con node --test.
 */
'use strict';

const { sinMonologo } = require('./razonamiento');

const URL_GROQ = 'https://api.groq.com/openai/v1/chat/completions';

/** Todas las claves de Groq del usuario (campo clásico + cuentas extra). */
function clavesGroq(config) {
    const lista = [config.groqApiKey].concat(Array.isArray(config.groqApiKeys) ? config.groqApiKeys : [])
        .map((c) => String(c || '').trim()).filter(Boolean);
    return [...new Set(lista)];
}

let rotacionGroq = 0;

/** La clave del turno: con 2+ cuentas se rota (esquiva límites 429). */
function claveGroq(config) {
    const lista = clavesGroq(config);
    return lista.length ? lista[(rotacionGroq++) % lista.length] : '';
}

/**
 * Personalidad base de Marionett (V1 tsundere): vive en persona/nucleo.js
 * — UNA sola fuente de voz para Groq, Ollama y las nubes. Este alias se
 * conserva porque ollama.js y los tests lo consumen desde aquí; sigue
 * conteniendo la REGLA DE HIERRO letra por letra.
 */
const nucleoPersona = require('./persona/nucleo');
const MENSAJE_SISTEMA = nucleoPersona.textoBase('tsundere');

/** Tope de vueltas de conversación que se envían como contexto. */
const MAX_VUELTAS_CONTEXTO = 20;

/**
 * Pide una respuesta al modelo.
 *
 * @param {object} config   Configuración leída (usa groqApiKey y groqModelo).
 * @param {Array<{rol:'usuario'|'marionett', texto:string}>} historial
 *        Conversación completa; aquí se recorta y se traduce al formato OpenAI.
 * @param {typeof fetch} [fetchImpl] Inyectable para pruebas.
 * @returns {Promise<{ok:boolean, texto:string}>} Nunca lanza: los errores
 *          vuelven como `ok:false` con un texto presentable en la burbuja.
 */
/**
 * @param {string} [memoriaTexto] Snapshot CONGELADO de la memoria acotada
 *        (se lee una vez al arrancar; ver main/memoria/memoria.js).
 * @param {string} [sistemaBase] Mensaje de sistema del TURNO (persona V1:
 *        cerebro.js lo arma con el estado afectivo). Si falta, se usa la
 *        base estática — así los tests y llamadas directas siguen igual.
 */
async function responder(config, historial, fetchImpl, memoriaTexto, sistemaBase) {
    const hacerFetch = fetchImpl || fetch;
    const claveTurno = claveGroq(config);
    if (!claveTurno) {
        return {
            ok: false,
            texto: 'Aún no tengo clave de Groq. Ábreme la configuración (clic derecho ' +
                   'en mi icono de la bandeja → Configuración) y pégala ahí, ¿ya?'
        };
    }
    const base = sistemaBase || MENSAJE_SISTEMA;
    const sistema = memoriaTexto ? base + '\n\n' + memoriaTexto : base;
    const mensajes = [{ role: 'system', content: sistema }];
    for (const vuelta of historial.slice(-MAX_VUELTAS_CONTEXTO)) {
        mensajes.push({
            role: vuelta.rol === 'usuario' ? 'user' : 'assistant',
            content: vuelta.texto
        });
    }
    try {
        const cuerpoChat = {
            model: config.groqModelo,
            messages: mensajes,
            temperature: 0.7,
            max_tokens: 1024
        };
        // gpt-oss razona por defecto y puede quemar el tope de tokens en su
        // ensayo interno sin llegar a hablar (fuga del 2026-11-21): «low»
        // deja el presupuesto para la RESPUESTA.
        if (/gpt-oss/.test(String(config.groqModelo || ''))) cuerpoChat.reasoning_effort = 'low';
        const respuesta = await hacerFetch(URL_GROQ, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + claveTurno,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(cuerpoChat)
        });
        if (!respuesta.ok) {
            const detalle = await respuesta.text().catch(() => '');
            return { ok: false, texto: textoDeErrorHttp(respuesta.status, detalle) };
        }
        const datos = await respuesta.json();
        const texto = datos && datos.choices && datos.choices[0] &&
                      datos.choices[0].message && datos.choices[0].message.content;
        const limpio = sinMonologo(texto).trim();
        if (!limpio) return { ok: false, texto: 'Groq me devolvió una respuesta vacía. Intenta de nuevo.' };
        return { ok: true, texto: limpio };
    } catch (e) {
        return { ok: false, texto: 'No pude conectarme a Groq (' + e.message + '). ¿Hay internet?' };
    }
}

/**
 * Consulta de UNA vuelta con encargo de sistema propio (la usa el piloto
 * de misiones: decide la siguiente acción con temperatura baja).
 */
async function consultar(config, sistema, prompt, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    const claveTurno = claveGroq(config);
    if (!claveTurno) return { ok: false, texto: 'sin clave de Groq' };
    const cuerpo = {
        model: config.groqModelo,
        messages: [
            { role: 'system', content: sistema },
            { role: 'user', content: prompt }
        ],
        temperature: 0.2,
        max_tokens: 600
    };
    // gpt-oss son modelos razonadores: para decidir UNA acción no hace
    // falta pensar un ensayo — «low» recorta segundos y tokens por turno.
    if (/gpt-oss/.test(String(config.groqModelo || ''))) cuerpo.reasoning_effort = 'low';
    try {
        const respuesta = await hacerFetch(URL_GROQ, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + claveTurno,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(cuerpo)
        });
        if (!respuesta.ok) {
            const detalle = await respuesta.text().catch(() => '');
            return { ok: false, texto: textoDeErrorHttp(respuesta.status, detalle) };
        }
        const datos = await respuesta.json();
        const texto = datos && datos.choices && datos.choices[0] &&
                      datos.choices[0].message && datos.choices[0].message.content;
        const limpio = sinMonologo(String(texto || '')).trim();
        return limpio ? { ok: true, texto: limpio } : { ok: false, texto: 'respuesta vacía' };
    } catch (e) {
        return { ok: false, texto: String(e.message || e) };
    }
}

/* Modelo CON VISIÓN para mirar fotos (E10a): configurable con
 * config.groqVisionModelo; por defecto Llama 4 Scout, que ve imágenes. */
const MODELO_OJOS = 'meta-llama/llama-4-scout-17b-16e-instruct';

/**
 * Una vuelta MIRANDO una imagen ({datos: Buffer, formato: 'jpeg'|'png'}).
 * El encargo viaja dentro del mensaje de usuario (los modelos de visión
 * son quisquillosos con el rol system junto a imágenes).
 */
async function consultarConImagen(config, sistema, prompt, imagen, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    const claveTurno = claveGroq(config);
    if (!claveTurno) return { ok: false, texto: 'sin clave de Groq' };
    if (!imagen || !imagen.datos || !imagen.datos.length) return { ok: false, texto: 'sin imagen' };
    if (imagen.datos.length > 3 * 1024 * 1024) return { ok: false, texto: 'imagen muy pesada para mirarla' };
    const dataUrl = 'data:image/' + (imagen.formato === 'png' ? 'png' : 'jpeg') +
        ';base64,' + imagen.datos.toString('base64');
    const cuerpo = {
        model: String(config.groqVisionModelo || MODELO_OJOS),
        messages: [{
            role: 'user',
            content: [
                { type: 'text', text: sistema + '\n\n' + prompt },
                { type: 'image_url', image_url: { url: dataUrl } }
            ]
        }],
        temperature: 0.1,
        max_tokens: 200
    };
    try {
        const respuesta = await hacerFetch(URL_GROQ, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + claveTurno,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(cuerpo)
        });
        if (!respuesta.ok) {
            const detalle = await respuesta.text().catch(() => '');
            return { ok: false, texto: textoDeErrorHttp(respuesta.status, detalle) };
        }
        const datos = await respuesta.json();
        const texto = datos && datos.choices && datos.choices[0] &&
                      datos.choices[0].message && datos.choices[0].message.content;
        const limpio = sinMonologo(String(texto || '')).trim();
        return limpio ? { ok: true, texto: limpio } : { ok: false, texto: 'respuesta vacía' };
    } catch (e) {
        return { ok: false, texto: String(e.message || e) };
    }
}

/** Traduce códigos HTTP típicos a mensajes entendibles en la burbuja. */
function textoDeErrorHttp(codigo, detalle) {
    if (codigo === 401) return 'Groq rechazó la clave (401). Revísala en Configuración.';
    if (codigo === 429) return 'Groq dice que vamos muy rápido (429). Espera un momento y repite.';
    return 'Groq respondió con error ' + codigo + '. ' + (detalle || '').slice(0, 200);
}

module.exports = { responder, consultar, consultarConImagen, MODELO_OJOS, clavesGroq, MENSAJE_SISTEMA, MAX_VUELTAS_CONTEXTO };
