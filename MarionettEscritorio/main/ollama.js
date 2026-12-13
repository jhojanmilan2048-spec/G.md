/**
 * Cliente de OLLAMA: el cerebro LOCAL de Marionett (E5a).
 *
 * Habla con el servidor de Ollama en 127.0.0.1 (instalado por el usuario
 * desde ollama.com — gratis). Nada sale de la PC: ni el chat, ni la
 * memoria, ni las misiones. Mismos contratos que groq.js, así que el
 * enrutador (cerebro.js) puede cambiar de motor sin que nadie lo note.
 *
 * Módulo puro Node (fetch global): probado con node --test y fetch falso.
 */
'use strict';

const { sinMonologo, esRazonamientoCrudo } = require('./razonamiento');

const groq = require('./groq');
const fs = require('fs');
const os = require('os');
const path = require('path');

function urlBase(config) {
    return 'http://127.0.0.1:' + (config.ollamaPuerto || 11434);
}

function modeloDe(config) {
    return config.ollamaModelo || 'gemma4:e2b';
}

/** ¿Ollama está corriendo? ¿Tiene el modelo pedido? */
async function salud(config, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(urlBase(config) + '/api/tags', { signal: AbortSignal.timeout(2500) });
        if (!r.ok) return { vivo: false, tieneModelo: false, modelos: [] };
        const j = await r.json();
        const modelos = (j && j.models ? j.models : []).map((m) => String(m.name || ''));
        // Comparación tolerante: minúsculas y sin espacios colados.
        const limpiar = (x) => String(x).trim().toLowerCase();
        const pedido = limpiar(modeloDe(config));
        const tieneModelo = modelos.some((n) => limpiar(n) === pedido || limpiar(n) === pedido + ':latest');
        return { vivo: true, tieneModelo, modelos };
    } catch (_e) {
        return { vivo: false, tieneModelo: false, modelos: [] };
    }
}

/** Traduce un error de conexión a un texto honesto para la burbuja. */
/**
 * Mira DIRECTO en el disco qué modelos tiene Ollama, leyendo el árbol
 * models/manifests/<registro>/<espacio>/<nombre>/<tag>. Es la verdad
 * absoluta: si el servidor del puerto dice «(vacía)» pero aquí hay
 * modelos, hay DOS Ollamas (o OLLAMA_MODELS apunta a otra carpeta).
 * `dirsBase` inyectable para pruebas.
 */
/**
 * La app de escritorio de Ollama guarda su «Model location» en una base
 * propia que PISA a OLLAMA_MODELS (issue #17867). La única verdad del
 * servidor que corre es su server.log: cada sesión imprime
 * «OLLAMA_MODELS:<ruta>». Leemos la ÚLTIMA aparición.
 */
function dirModelosSegunLog(rutaLog) {
    const ruta = rutaLog || (process.env.LOCALAPPDATA
        ? path.join(process.env.LOCALAPPDATA, 'Ollama', 'server.log')
        : null);
    if (!ruta) return null;
    let crudo;
    try { crudo = fs.readFileSync(ruta, 'utf8'); } catch { return null; }
    let ultimo = null;
    const re = /OLLAMA_MODELS:\s*([^\s"\]]+)/g;
    let m;
    while ((m = re.exec(crudo)) !== null) ultimo = m[1];
    return ultimo;
}

function modelosEnDisco(dirsBase, config) {
    const candidatos = dirsBase || [...new Set([
        config && config.ollamaDirModelos,   // la bodega RECORDADA: primero
        dirModelosSegunLog(),
        process.env.OLLAMA_MODELS,
        path.join(os.homedir(), '.ollama', 'models')
    ].filter(Boolean))];
    const resultados = [];
    for (const dir of candidatos) {
        const manif = path.join(dir, 'manifests');
        let hojas;
        try { hojas = fs.readdirSync(manif, { withFileTypes: true }); } catch { continue; }
        const modelos = [];
        try {
            for (const reg of hojas.filter((e) => e.isDirectory())) {
                const dReg = path.join(manif, reg.name);
                for (const ns of fs.readdirSync(dReg, { withFileTypes: true }).filter((e) => e.isDirectory())) {
                    const dNs = path.join(dReg, ns.name);
                    for (const nom of fs.readdirSync(dNs, { withFileTypes: true }).filter((e) => e.isDirectory())) {
                        const dNom = path.join(dNs, nom.name);
                        for (const tag of fs.readdirSync(dNom, { withFileTypes: true }).filter((e) => e.isFile())) {
                            modelos.push((ns.name === 'library' ? '' : ns.name + '/') + nom.name + ':' + tag.name);
                        }
                    }
                }
            }
        } catch { /* árbol a medias: reportar lo hallado */ }
        resultados.push({ dir, modelos });
    }
    return resultados;
}

/** Carpetas que ni miramos: ahí jamás vive un modelo y frenan el rastreo. */
const PODAS_RASTREO = new Set([
    'windows', 'program files', 'program files (x86)', 'programdata',
    'node_modules', '$recycle.bin', 'system volume information',
    'appdata', '__pycache__', 'venv', '.git', 'winsxs'
]);

/**
 * RASTREADOR PROFUNDO: recorre las raíces dadas (por defecto C:\ y D:\)
 * hasta `maxNivel` buscando el par manifests/ + blobs/ que delata una
 * bodega de modelos de Ollama, VIVA DONDE VIVA. Devuelve
 * [{dir, modelos, pesoGB}]. Todo asíncrono y a prueba de EPERM.
 */
async function buscarModelosProfundo(raices, maxNivel) {
    const inicio = raices || (process.platform === 'win32' ? ['C:\\', 'D:\\'] : ['/']);
    const tope = maxNivel || 6;
    const hallados = [];
    const cola = inicio.map((d) => ({ dir: d, nivel: 0 }));
    while (cola.length) {
        const { dir, nivel } = cola.shift();
        let hijos;
        try { hijos = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
        const nombres = new Set(hijos.filter((h) => h.isDirectory()).map((h) => h.name.toLowerCase()));
        if (nombres.has('manifests') && nombres.has('blobs')) {
            const [resultado] = modelosEnDisco([dir]);
            if (resultado && resultado.modelos.length) {
                let bytes = 0;
                try {
                    for (const b of fs.readdirSync(path.join(dir, 'blobs'))) {
                        try { bytes += fs.statSync(path.join(dir, 'blobs', b)).size; } catch { /* seguir */ }
                    }
                } catch { /* sin blobs legibles */ }
                hallados.push({ dir, modelos: resultado.modelos, pesoGB: Math.round(bytes / 1e8) / 10 });
            }
            continue;   // dentro de una bodega no hay otra
        }
        if (nivel >= tope) continue;
        for (const h of hijos) {
            if (!h.isDirectory() || h.isSymbolicLink()) continue;
            if (PODAS_RASTREO.has(h.name.toLowerCase())) continue;
            cola.push({ dir: path.join(dir, h.name), nivel: nivel + 1 });
        }
    }
    return hallados;
}

/** Resumen humano de modelosEnDisco (vacío si no hay nada que contar). */
function informeDisco(dirsBase, config) {
    const con = modelosEnDisco(dirsBase, config).filter((d) => d.modelos.length);
    if (!con.length) return '';
    return con.map((d) => 'En tu disco (' + d.dir + ') veo: ' + d.modelos.join(', ')).join(' · ');
}

function textoDeError(e) {
    const m = String((e && e.message) || e);
    if (/ECONNREFUSED|fetch failed|abort/i.test(m)) {
        return 'Mi cerebro local (Ollama) no responde. ¿Está corriendo? ' +
               'Ábrelo (icono de la llamita) o instálalo gratis desde ollama.com. ' +
               'Si prefieres la nube: «usa groq».';
    }
    return 'El cerebro local tropezó: ' + m.slice(0, 160);
}

/** gemma a veces devuelve content vacío (visto 2 veces el 2026-11-20):
 *  UN reintento automático antes de molestar al usuario. */
async function llamarChat(config, mensajes, fetchImpl, opciones) {
    const primero = await llamarChatUnaVez(config, mensajes, fetchImpl, opciones);
    if (primero.ok || !/respuesta vacía/.test(primero.texto)) return primero;
    const segundo = await llamarChatUnaVez(config, mensajes, fetchImpl, opciones);
    if (segundo.ok) return segundo;
    return /respuesta vacía/.test(segundo.texto)
        ? { ok: false, texto: 'Mi cerebro local devolvió DOS respuestas vacías seguidas. ' +
            'Suele pasar si el modelo se está recargando: espera unos segundos y repite. ' +
            'Si persiste: «muéstrame el registro de ollama».' }
        : segundo;
}

/** Campo 2026-11-21 (2ª fuga): el Ollama nuevo piensa EN VOZ ALTA por
 *  defecto y quema los tokens en inglés antes de responder. Se pide
 *  think:false; si este Ollama/modelo no acepta el campo, se recuerda
 *  y no se insiste. */
let thinkIncompatible = false;
function reiniciarThink() { thinkIncompatible = false; }

async function llamarChatUnaVez(config, mensajes, fetchImpl, opciones) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const cuerpo = {
            model: modeloDe(config),
            messages: mensajes,
            stream: false,
            // El modelo se queda caliente en memoria: recargar 8 GB
            // tras cada pausa de 5 min es el peor enemigo del local.
            keep_alive: config.ollamaKeepAlive || '60m',
            options: opciones || { temperature: 0.7 }
        };
        if (!thinkIncompatible) cuerpo.think = false; // la respuesta, no el ensayo
        const r = await hacerFetch(urlBase(config) + '/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(180000) // en CPU un 12B puede tardar
        });
        if (!r.ok) {
            const detalle = await r.text().catch(() => '');
            if (!thinkIncompatible && /think/i.test(detalle)) {
                // Este Ollama/modelo no conoce «think»: se anota y se repite sin él.
                thinkIncompatible = true;
                return llamarChatUnaVez(config, mensajes, fetchImpl, opciones);
            }
            if (r.status === 404 || /not found/i.test(detalle)) {
                // NO asumimos: preguntamos la lista REAL y mostramos el
                // error crudo. Si el modelo SÍ está en la lista, que se
                // vea la contradicción (bug real del 2026-11-15: decía
                // «no tiene gemma4:e2b» con el modelo ya instalado).
                const s = await salud(config, fetchImpl);
                const lista = s.modelos.length ? s.modelos.join(', ') : '(vacía)';
                const disco = informeDisco(undefined, config);
                const dosOllamas = !s.modelos.length && disco
                    ? ' ¡PISTA CLAVE! El servidor del puerto NO está leyendo esa carpeta: ' +
                      'hay dos Ollamas corriendo o OLLAMA_MODELS apunta a otro lado. ' +
                      'Cierra Ollama del todo (icono de la bandeja → Quit), vuelve a abrirlo y repíteme.'
                    : '';
                return {
                    ok: false,
                    texto: 'Ollama rechazó «' + modeloDe(config) + '» al conversar. ' +
                           'Error crudo: ' + (detalle.trim().slice(0, 120) || ('HTTP ' + r.status)) + '. ' +
                           'Su lista de modelos AHORA MISMO: ' + lista + '. ' +
                           (disco ? disco + '.' : 'En tu disco tampoco encuentro modelos de Ollama.') +
                           dosOllamas +
                           ' Si el tuyo aparece en alguna lista con otro nombre, dime «usa el modelo <nombre exacto>»; ' +
                           'si no aparece en ninguna:  ollama pull ' + modeloDe(config)
                };
            }
            return { ok: false, texto: 'Ollama respondió error ' + r.status + '. ' + detalle.slice(0, 160) };
        }
        const j = await r.json();
        // Campo 2026-11-21: el registro mostró 260 tokens generados con 200 OK
        // y aun así «respuesta vacía» — el Ollama nuevo (motor con draft/MTP)
        // puede dejar `content` vacío y poner el texto en `message.thinking`,
        // o incrustarlo entre <think>…</think>. Se rescata en ese orden.
        const m = j && j.message;
        let texto = String((m && m.content) || '');
        // Rescate desde message.thinking SOLO si parece una respuesta de
        // verdad: el monólogo crudo («Thinking Process…») NO se rescata
        // (2ª fuga del 2026-11-21: se mostró entero en la burbuja).
        if (!texto.trim() && m && typeof m.thinking === 'string' && m.thinking.trim() &&
            !esRazonamientoCrudo(m.thinking)) {
            texto = m.thinking;
        }
        texto = sinMonologo(texto).trim();
        if (esRazonamientoCrudo(texto)) texto = ''; // CoT como content: vacía honesta
        return texto
            ? { ok: true, texto }
            : { ok: false, texto: 'El cerebro local devolvió una respuesta vacía. Intenta de nuevo.' };
    } catch (e) {
        return { ok: false, texto: textoDeError(e) };
    }
}

/** En local el contexto largo cuesta caro (prefill): la mitad que en nube. */
const MAX_VUELTAS_LOCAL = 10;

/** Chat normal — mismo contrato que groq.responder (+ sistemaBase V1). */
async function responder(config, historial, fetchImpl, memoriaTexto, sistemaBase) {
    const base = sistemaBase || groq.MENSAJE_SISTEMA;
    const sistema = memoriaTexto ? base + '\n\n' + memoriaTexto : base;
    const mensajes = [{ role: 'system', content: sistema }];
    for (const vuelta of historial.slice(-MAX_VUELTAS_LOCAL)) {
        mensajes.push({
            role: vuelta.rol === 'usuario' ? 'user' : 'assistant',
            content: vuelta.texto
        });
    }
    // num_predict acota la respuesta: es una burbuja, no un ensayo, y en
    // local cada token de más se paga en segundos.
    return llamarChat(config, mensajes, fetchImpl, { temperature: 0.7, num_predict: 260 });
}

/** Una vuelta con encargo propio (misiones) — mismo contrato que groq.consultar. */
async function consultar(config, sistema, prompt, fetchImpl) {
    return llamarChat(config, [
        { role: 'system', content: sistema },
        { role: 'user', content: prompt }
    // 800: los modelos chicos «piensan» antes del JSON y 400 los dejaba
    // a media frase → respuesta vacía o cortada (visto 2026-11-21).
    ], fetchImpl, { temperature: 0.2, num_predict: 800 });
}

/**
 * Una vuelta MIRANDO una imagen (E10a): Ollama acepta `images` (base64)
 * dentro del mensaje. Si el modelo local no tiene visión (p. ej. un Gemma
 * de solo texto), contesta cualquier cosa o da error → el que llama trata
 * el fallo como «sin ojos» y sigue sin vigía, jamás se rompe nada.
 */
async function consultarConImagen(config, sistema, prompt, imagen, fetchImpl) {
    if (!imagen || !imagen.datos || !imagen.datos.length) return { ok: false, texto: 'sin imagen' };
    return llamarChat(config, [{
        role: 'user',
        content: sistema + '\n\n' + prompt,
        images: [imagen.datos.toString('base64')]
    }], fetchImpl, { temperature: 0.1, num_predict: 200 });
}

module.exports = { salud, responder, consultar, consultarConImagen, modeloDe, llamarChat, modelosEnDisco, informeDisco, dirModelosSegunLog, buscarModelosProfundo, reiniciarThink };
