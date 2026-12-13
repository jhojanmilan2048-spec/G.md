/**
 * NUBES POTENTES del usuario (E6b): SambaNova y Coarena — APIs
 * compatibles con OpenAI, con claves DEL USUARIO (capa gratuita).
 *
 * Reglas de la casa:
 *  - Las claves JAMÁS viajan al historial del chat ni a otro cerebro:
 *    la orden «clave sambanova XXX» se intercepta ANTES de anotar nada
 *    y solo se confirma enmascarada.
 *  - Las claves viven en config.json (%APPDATA%), que NUNCA se empaqueta.
 *  - Mismo contrato que groq.js/ollama.js: {ok, texto}.
 */
'use strict';

const { sinMonologo } = require('./razonamiento');
const nucleoPersona = require('./persona/nucleo');

const PROVEEDORES = Object.freeze({
    sambanova: {
        nombre: 'SambaNova',
        baseUrl: 'https://api.sambanova.ai/v1',
        claveCfg: 'sambanovaApiKey',
        modeloCfg: 'sambanovaModelo',
        modeloDef: 'DeepSeek-V3.1'
    },
    coarena: {
        nombre: 'Coarena',
        baseUrl: 'https://coarena.ai/api/v1',
        claveCfg: 'coarenaApiKey',
        modeloCfg: 'coarenaModelo',
        modeloDef: 'deepseek-v4-1-flash-1017'
    },
    openrouter: {
        nombre: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        claveCfg: 'openrouterApiKey',
        modeloCfg: 'openrouterModelo',
        modeloDef: 'qwen/qwen3-coder:free'
    }
});

function proveedorDe(id) {
    return PROVEEDORES[id] || null;
}

/** TODAS las claves del usuario para una nube (clásica + cuentas extra). */
function clavesDe(config, id) {
    const p = proveedorDe(id);
    if (!p) return [];
    const extra = Array.isArray(config[p.claveCfg + 's']) ? config[p.claveCfg + 's'] : [];
    const lista = [config[p.claveCfg]].concat(extra).map((c) => String(c || '').trim()).filter(Boolean);
    return [...new Set(lista)];
}

function claveDe(config, id) {
    return clavesDe(config, id)[0] || '';
}

/** Turno rotatorio por nube: con 2+ cuentas, cada llamada usa la siguiente. */
const rotacion = Object.create(null);

function modeloDe(config, id) {
    const p = proveedorDe(id);
    return p ? String(config[p.modeloCfg] || p.modeloDef) : '';
}

/** Una clave jamás se muestra entera: «sk-ab…9f (oculta, 51 caracteres)». */
function enmascarar(clave) {
    const c = String(clave || '');
    if (c.length <= 8) return '(oculta)';
    return c.slice(0, 4) + '…' + c.slice(-2) + ' (oculta, ' + c.length + ' caracteres)';
}

async function llamar(config, id, mensajes, fetchImpl, opciones) {
    const hacerFetch = fetchImpl || fetch;
    const p = proveedorDe(id);
    if (!p) return { ok: false, texto: 'nube desconocida: ' + id };
    const claves = clavesDe(config, id);
    if (!claves.length) {
        return { ok: false, texto: 'No tengo tu clave de ' + p.nombre + '. Dímela con: clave ' + id + ' TU_CLAVE' };
    }
    const cuerpo = Object.assign({
        model: modeloDe(config, id),
        messages: mensajes,
        temperature: 0.3,
        max_tokens: 8000
    }, opciones || {});
    // Rotación entre cuentas: cada llamada arranca en la clave siguiente;
    // si una choca con 429/401, se prueba la otra EN ESTA MISMA llamada.
    const base = rotacion[id] || 0;
    rotacion[id] = base + 1;
    let ultimo = null;
    for (let i = 0; i < claves.length; i++) {
        const clave = claves[(base + i) % claves.length];
        const cabeceras = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + clave };
        if (id === 'openrouter') cabeceras['X-Title'] = 'Marionett';
        try {
            const r = await hacerFetch(p.baseUrl + '/chat/completions', {
                method: 'POST',
                headers: cabeceras,
                body: JSON.stringify(cuerpo),
                signal: AbortSignal.timeout(180000)
            });
            if (!r.ok) {
                const detalle = await r.text().catch(() => '');
                if (r.status === 401 || r.status === 403) { ultimo = 401; continue; } // otra cuenta
                if (r.status === 429) { ultimo = 429; continue; }                      // otra cuenta
                if (r.status === 402) {
                    return { ok: false, texto: p.nombre + ' dice «402: pago requerido» por el modelo «' + modeloDe(config, id) + '»: ese modelo NO entra en tu capa gratuita (o se acabaron tus créditos). Dime «modelos gratis de ' + id + '» y fija uno con «modelo de ' + id + ' <nombre>».' };
                }
                if (r.status === 404 || /model/i.test(detalle)) {
                    return { ok: false, texto: p.nombre + ' no acepta el modelo «' + modeloDe(config, id) + '» (' + r.status + '). Dime «modelos de ' + id + '» y elige uno real con «modelo de ' + id + ' <nombre>».' };
                }
                return { ok: false, texto: p.nombre + ' respondió error ' + r.status + ': ' + detalle.slice(0, 140) };
            }
            const j = await r.json();
            const texto = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
            const limpio = sinMonologo(String(texto || '')).trim();
            return limpio
                ? { ok: true, texto: limpio }
                : { ok: false, texto: p.nombre + ' devolvió una respuesta vacía. Intenta de nuevo.' };
        } catch (e) {
            const msg = String((e && e.message) || e);
            return {
                ok: false,
                texto: /abort|timeout/i.test(msg)
                    ? p.nombre + ' tardó más de 3 minutos; corta y reintenta.'
                    : 'No llegué a ' + p.nombre + ': ' + msg.slice(0, 120) + ' (¿hay internet?)'
            };
        }
    }
    if (ultimo === 429) {
        return {
            ok: false,
            texto: claves.length === 1
                ? p.nombre + ' dice «límite alcanzado» (429): la capa gratuita se agotó por ahora. Espera un poco — o añade OTRA cuenta con «clave ' + id + ' OTRA_CLAVE» y roto entre ellas.'
                : p.nombre + ': probé tus ' + claves.length + ' cuentas y TODAS están al límite (429). Espera un poco o añade otra cuenta.'
        };
    }
    return {
        ok: false,
        texto: claves.length === 1
            ? p.nombre + ' rechazó la clave (401). Revísala y repíteme: clave ' + id + ' TU_CLAVE'
            : p.nombre + ' rechazó tus ' + claves.length + ' claves (401). Revísalas: «borra claves de ' + id + '» y vuelve a dármelas.'
    };
}

/** Chat normal — mismo contrato que groq.responder (historial + memoria).
 *  BUG PAGADO EN V1: este módulo tenía su PROPIO sistema abreviado — tres
 *  personalidades según el cerebro de turno. Ahora la voz sale de
 *  persona/nucleo.js, idéntica en Groq, Ollama y las 4 nubes. */
function responder(config, id, historial, fetchImpl, memoriaTexto, sistemaBase) {
    const mensajes = [];
    const base = sistemaBase || nucleoPersona.textoBase('tsundere');
    const sistema = base + (memoriaTexto ? '\n\nLo que sabes del usuario:\n' + memoriaTexto : '');
    mensajes.push({ role: 'system', content: sistema });
    for (const m of (historial || []).slice(-12)) {
        mensajes.push({ role: m.rol === 'usuario' ? 'user' : 'assistant', content: m.texto });
    }
    return llamar(config, id, mensajes, fetchImpl, { max_tokens: 1000 });
}

/** Una vuelta con encargo propio (misiones/programadora). */
function consultar(config, id, sistema, prompt, fetchImpl, opciones) {
    return llamar(config, id, [
        { role: 'system', content: sistema },
        { role: 'user', content: prompt }
    ], fetchImpl, opciones);
}

/**
 * Una vuelta MIRANDO una imagen (E10a), formato OpenAI multimodal.
 * Si el modelo configurado no tiene visión, el proveedor devuelve error
 * → el que llama lo trata como «sin ojos» y sigue sin vigía.
 */
function consultarConImagen(config, id, sistema, prompt, imagen, fetchImpl) {
    if (!imagen || !imagen.datos || !imagen.datos.length) {
        return Promise.resolve({ ok: false, texto: 'sin imagen' });
    }
    const dataUrl = 'data:image/' + (imagen.formato === 'png' ? 'png' : 'jpeg') +
        ';base64,' + imagen.datos.toString('base64');
    return llamar(config, id, [{
        role: 'user',
        content: [
            { type: 'text', text: sistema + '\n\n' + prompt },
            { type: 'image_url', image_url: { url: dataUrl } }
        ]
    }], fetchImpl, { temperature: 0.1, max_tokens: 200 });
}

/** Lista REAL de modelos del proveedor (filosofía anti-fábula). */
async function listarModelos(config, id, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    const p = proveedorDe(id);
    if (!p) return { ok: false, modelos: [] };
    const cabeceras = {};
    const clave = claveDe(config, id);
    if (clave) cabeceras.Authorization = 'Bearer ' + clave;
    try {
        const r = await hacerFetch(p.baseUrl + '/models', {
            headers: cabeceras, signal: AbortSignal.timeout(20000)
        });
        if (!r.ok) return { ok: false, modelos: [], error: 'HTTP ' + r.status };
        const j = await r.json();
        const modelos = ((j && j.data) || []).map((m) => m.id).filter(Boolean);
        return { ok: true, modelos };
    } catch (e) {
        return { ok: false, modelos: [], error: String(e.message || e).slice(0, 100) };
    }
}

/**
 * Los modelos GRATIS más potentes de cada empresa, SIN fábulas:
 *  - OpenRouter publica precios: se filtra pricing 0 / sufijo :free y se
 *    ordena por tamaño de contexto (los más capaces arriba).
 *  - SambaNova/Coarena no publican qué entra en tu capa: se PRUEBA cada
 *    modelo con tu clave (1 token) y se reporta el veredicto real.
 */
async function modelosGratis(config, id, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    const p = proveedorDe(id);
    if (!p) return { ok: false, gratis: [], pago: [], otros: [], detalle: 'nube desconocida' };
    if (id === 'openrouter') {
        try {
            const r = await hacerFetch(p.baseUrl + '/models', { signal: AbortSignal.timeout(30000) });
            if (!r.ok) return { ok: false, gratis: [], pago: [], otros: [], detalle: 'HTTP ' + r.status };
            const j = await r.json();
            const todos = (j && j.data) || [];
            const libres = todos.filter((m) => /:free$/.test(String(m.id || '')) ||
                (m.pricing && m.pricing.prompt === '0' && m.pricing.completion === '0'));
            libres.sort((a, b) => (b.context_length || 0) - (a.context_length || 0));
            return {
                ok: true, total: todos.length, pago: [], otros: [],
                gratis: libres.slice(0, 15).map((m) => ({
                    id: String(m.id), nota: m.context_length ? Math.round(m.context_length / 1000) + 'k de contexto' : ''
                }))
            };
        } catch (e) {
            return { ok: false, gratis: [], pago: [], otros: [], detalle: String(e.message || e).slice(0, 100) };
        }
    }
    const lm = await listarModelos(config, id, fetchImpl);
    if (!lm.ok || !lm.modelos.length) return { ok: false, gratis: [], pago: [], otros: [], detalle: lm.error || 'sin lista de modelos' };
    const claves = clavesDe(config, id);
    if (!claves.length) return { ok: false, gratis: [], pago: [], otros: [], detalle: 'necesito tu clave para probarlos: clave ' + id + ' TU_CLAVE' };
    const aProbar = lm.modelos.slice(0, 24);
    const res = { gratis: [], pago: [], otros: [] };
    let cursor = 0;
    const sonda = async () => {
        while (cursor < aProbar.length) {
            const modelo = aProbar[cursor++];
            try {
                const r = await hacerFetch(p.baseUrl + '/chat/completions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + claves[0] },
                    body: JSON.stringify({ model: modelo, messages: [{ role: 'user', content: 'hola' }], max_tokens: 1 }),
                    signal: AbortSignal.timeout(25000)
                });
                if (r.ok) res.gratis.push({ id: modelo, nota: '' });
                else if (r.status === 402) res.pago.push(modelo);
                else if (r.status === 429) res.otros.push(modelo + ' (429: tu cuota está al límite, sin veredicto)');
                else res.otros.push(modelo + ' (error ' + r.status + ')');
            } catch (_e) { res.otros.push(modelo + ' (sin respuesta)'); }
        }
    };
    await Promise.all([sonda(), sonda(), sonda(), sonda()]);
    return Object.assign({ ok: true, total: lm.modelos.length }, res);
}

/* ------------------------------------------------------------------ */
/* Órdenes de chat (puras)                                             */
/* ------------------------------------------------------------------ */

/**
 * «clave sambanova sk-…» → {proveedor, clave} — se intercepta ANTES del
 * historial (texto CRUDO: las claves distinguen mayúsculas).
 */
function interpretarOrdenClave(textoCrudo) {
    const m = /^\s*clave\s+(sambanova|coarena|openrouter|groq)\s+(\S{8,})\s*$/i.exec(String(textoCrudo || ''));
    return m ? { proveedor: m[1].toLowerCase(), clave: m[2] } : null;
}

/**
 * «modelos de sambanova» / «modelo de coarena X» / «estado de nubes».
 * Sobre texto CRUDO (lección de campo 2026-11-21): tolera dobles espacios,
 * «<gpt-6-luna>», comillas, y CONSERVA mayúsculas del modelo (SambaNova
 * usa nombres como DeepSeek-V3.1). Si esto no atrapa la orden, cae al
 * cerebro chico... que FABULA «listo» sin guardar nada.
 */
function interpretarOrdenNube(textoCrudo) {
    const t = String(textoCrudo || '').trim();
    let m = /^modelos\s+gratis\s+de\s+(sambanova|coarena|openrouter)\s*$/i.exec(t);
    if (m) return { tipo: 'GRATIS', proveedor: m[1].toLowerCase() };
    m = /^(?:modelos|lista(?:\s+de)?\s+modelos)\s+de\s+(sambanova|coarena|openrouter)\s*$/i.exec(t);
    if (m) return { tipo: 'LISTAR', proveedor: m[1].toLowerCase() };
    m = /^modelo\s+de\s+(sambanova|coarena|openrouter)\s+[«"'<\[]*\s*([A-Za-z0-9._:\/-]+?)\s*[»"'>\]]*$/i.exec(t);
    if (m) return { tipo: 'MODELO', proveedor: m[1].toLowerCase(), modelo: m[2] };
    m = /^borra\s+(?:las\s+)?claves?\s+de\s+(sambanova|coarena|openrouter|groq)\s*$/i.exec(t);
    if (m) return { tipo: 'BORRAR', proveedor: m[1].toLowerCase() };
    if (/^(?:estado\s+de\s+(?:las\s+)?nubes|qu[eé]\s+nubes\s+(?:tienes|hay))\s*\??$/i.test(t)) return { tipo: 'ESTADO' };
    return null;
}

module.exports = {
    PROVEEDORES, proveedorDe, claveDe, clavesDe, modeloDe, enmascarar,
    responder, consultar, consultarConImagen, listarModelos, modelosGratis,
    interpretarOrdenClave, interpretarOrdenNube
};
