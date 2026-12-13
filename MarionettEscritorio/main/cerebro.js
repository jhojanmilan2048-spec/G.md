/**
 * El ENRUTADOR de cerebros (E5a, principio Hermes: el LLM es una capa
 * reemplazable; todo lo determinista vive alrededor).
 *
 *   config.motor = 'groq'  → nube (clave del usuario), como siempre.
 *   config.motor = 'ollama' → Gemma local vía Ollama: nada sale de la PC.
 *
 * Se cambia POR CHAT, sin tocar archivos: «usa el cerebro local»,
 * «usa groq», «¿qué cerebro usas?». El cambio a local solo se acepta si
 * Ollama está realmente vivo (nada de dejarte con un chat muerto).
 */
'use strict';

const groq = require('./groq');
const ollama = require('./ollama');
const nubes = require('./nubes');
const razonamiento = require('./razonamiento');
const persona = require('./persona/estado');

function motorDe(config) {
    const m = config.motor;
    return (m === 'ollama' || nubes.proveedorDe(m)) ? m : 'groq';
}

/** Chat normal, por el motor elegido. GUARDIÁN DE LA BURBUJA (campo
 *  2026-11-21): si CUALQUIER cerebro devuelve su monólogo interno en vez
 *  de una respuesta, aquí se intercepta — al usuario jamás le llega CoT. */
async function responder(config, historial, fetchImpl, memoriaTexto) {
    const motor = motorDe(config);
    // PERSONA V1: el mensaje de sistema del turno se arma UNA vez aquí
    // (voz tsundere + estado afectivo + libreta + re-anclaje) y viaja
    // idéntico al motor que toque — se acabaron las tres personalidades.
    const sistemaBase = persona.sistemaDelTurno(config);
    let r;
    if (motor === 'ollama') r = await ollama.responder(config, historial, fetchImpl, memoriaTexto, sistemaBase);
    else if (nubes.proveedorDe(motor)) r = await nubes.responder(config, motor, historial, fetchImpl, memoriaTexto, sistemaBase);
    else r = await groq.responder(config, historial, fetchImpl, memoriaTexto, sistemaBase);
    if (r && r.ok && razonamiento.esRazonamientoCrudo(r.texto)) {
        return {
            ok: false,
            texto: 'Mi cerebro se puso a razonar en voz alta (su monólogo interno) en vez de ' +
                   'responderte — lo intercepté para no marearte. Repíteme el mensaje; ' +
                   'si le sigue pasando, «usa groq» o «usa el cerebro local» cambia de cerebro.'
        };
    }
    // LINT de persona (AP01–AP09): los sev 3 (romper personaje, filtrar el
    // prompt o el estado, fabular acciones, crueldad real) NO salen a la
    // burbuja; se reemplazan por una desviación en personaje y quedan
    // anotados en afecto-eventos.jsonl. Los leves pasan y se anotan.
    if (r && r.ok) {
        const rev = persona.revisarSalida(r.texto);
        if (!rev.ok) return { ok: true, texto: rev.texto };
    }
    return r;
}

/** Una vuelta con encargo propio (misiones), por el motor elegido. */
function consultar(config, sistema, prompt, fetchImpl) {
    const motor = motorDe(config);
    if (motor === 'ollama') return ollama.consultar(config, sistema, prompt, fetchImpl);
    if (nubes.proveedorDe(motor)) {
        return nubes.consultar(config, motor, sistema, prompt, fetchImpl);
    }
    return groq.consultar(config, sistema, prompt, fetchImpl);
}

/**
 * Una vuelta MIRANDO una imagen (E10a: ojos para la vigía de fotos).
 * imagen = { datos: Buffer, formato: 'jpeg'|'png' }. Si el motor del
 * turno no tiene visión, devuelve {ok:false} y el que llama sigue sin
 * vigía — jamás rompe el flujo.
 */
function mirar(config, sistema, prompt, imagen, fetchImpl) {
    const motor = motorDe(config);
    if (motor === 'ollama') return ollama.consultarConImagen(config, sistema, prompt, imagen, fetchImpl);
    if (nubes.proveedorDe(motor)) {
        return nubes.consultarConImagen(config, motor, sistema, prompt, imagen, fetchImpl);
    }
    return groq.consultarConImagen(config, sistema, prompt, imagen, fetchImpl);
}

/* ------------------------------------------------------------------ */
/* Órdenes por chat (puro, sin LLM)                                    */
/* ------------------------------------------------------------------ */

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,;]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * ¿El mensaje es una orden sobre el motor? → 'ollama' | 'groq' | 'estado' | null
 */
function interpretarOrdenMotor(texto) {
    const t = normalizar(texto);
    if (/^(usa|cambia a|activa) (el )?(cerebro|modelo) local$/.test(t)) return 'ollama';
    if (/^(usa|cambia a|activa) (ollama|gemma)( local)?$/.test(t)) return 'ollama';
    if (/^(usa|cambia a|activa) (groq|la nube)$/.test(t)) return 'groq';
    {
        const m = /^(?:usa|cambia a|activa) (sambanova|coarena|openrouter)$/.exec(t);
        if (m) return m[1];
    }
    if (/^(que|cual) (cerebro|modelo|motor) (usas|tienes|estas usando)$/.test(t)) return 'estado';
    return null;
}

/** Descripción del motor vigente, para la burbuja. */
function describirMotor(config) {
    const motor = motorDe(config);
    if (motor === 'ollama') {
        return 'Pienso con mi cerebro LOCAL: ' + ollama.modeloDe(config) +
               ' vía Ollama — nada de lo que hablamos sale de tu PC. «Usa groq» me devuelve a la nube.';
    }
    if (nubes.proveedorDe(motor)) {
        const p = nubes.proveedorDe(motor);
        return 'Pienso con ' + p.nombre + ' (nube potente, modelo ' + nubes.modeloDe(config, motor) +
               '). «Usa el cerebro local» me devuelve a Gemma en tu PC.';
    }
    return 'Pienso con Groq (nube, modelo ' + (config.groqModelo || '?') +
           '). «Usa el cerebro local» me pasa a Gemma vía Ollama, 100 % en tu PC.';
}

/**
 * Ejecuta una orden de motor. Devuelve el texto de respuesta y, si hubo
 * cambio real, `nuevoMotor` para que main.js lo persista en config.
 */
async function procesarOrdenMotor(orden, config, fetchImpl) {
    if (orden === 'estado') {
        // Estado con PRUEBAS: la lista real de Ollama y si el configurado
        // aparece tal cual (caza desajustes de nombre invisibles).
        const base = describirMotor(config);
        const s = await ollama.salud(config, fetchImpl);
        if (!s.vivo) return { texto: base + ' (Ollama ahora mismo no responde.)' };
        const disco = ollama.informeDisco(undefined, config);
        let veredicto;
        if (s.tieneModelo) {
            veredicto = 'El configurado aparece en la lista: todo cuadra.';
        } else if (!s.modelos.length && disco) {
            // El caso del 2026-11-15: servidor vivo con lista VACÍA pero
            // modelos reales en el disco → dos Ollamas o carpeta equivocada.
            veredicto = '¡PISTA CLAVE! El servidor del puerto reporta CERO modelos pero tu disco SÍ tiene. ' +
                'Hay dos Ollamas corriendo (o OLLAMA_MODELS apunta a otra carpeta). ' +
                'Cierra Ollama del todo (bandeja → Quit), ábrelo de nuevo y pregúntame otra vez.';
        } else if (!s.modelos.length && !disco) {
            // Ni el servidor ni las carpetas estándar tienen nada: decir la
            // verdad completa, nunca un consejo imposible («elige uno de cero»).
            veredicto = 'Ni el servidor ni las carpetas estándar de tu disco tienen modelos. ' +
                'Dos salidas: dime «busca mis modelos de ollama» y rastreo C: y D: enteros ' +
                'por si viven en una carpeta rara; o descarga de nuevo (ollama pull ' +
                ollama.modeloDe(config) + ', unos 4.6 GB, una sola vez).';
        } else {
            veredicto = 'OJO: «' + ollama.modeloDe(config) + '» NO aparece tal cual en esa lista — ' +
                'dime «usa el modelo <nombre exacto>» con uno de los que sí existen.';
        }
        return {
            texto: base + ' Ollama está vivo y reporta: ' +
                   (s.modelos.join(', ') || '(sin modelos)') + '. ' +
                   (disco ? disco + '. ' : 'En tu disco no encuentro modelos de Ollama. ') +
                   veredicto
        };
    }
    if (orden === 'groq') {
        if (motorDe(config) === 'groq') return { texto: 'Ya estoy pensando con Groq.' };
        return { texto: 'Listo: vuelvo a pensar con Groq (nube).', nuevoMotor: 'groq' };
    }
    if (nubes.proveedorDe(orden)) {
        const p = nubes.proveedorDe(orden);
        if (!nubes.claveDe(config, orden)) {
            return { texto: 'Para pensar con ' + p.nombre + ' necesito tu clave. Dímela así: clave ' + orden + ' TU_CLAVE (no queda en el historial).' };
        }
        if (motorDe(config) === orden) return { texto: 'Ya estoy pensando con ' + p.nombre + '.' };
        return {
            texto: '¡Cerebro ' + p.nombre + ' activado! (modelo ' + nubes.modeloDe(config, orden) +
                   '). Ojo: lo que chateemos viaja a esa nube con TU clave. «Usa el cerebro local» me regresa a Gemma.',
            nuevoMotor: orden
        };
    }
    // orden === 'ollama': solo cambiamos si el cerebro local existe de verdad.
    const s = await ollama.salud(config, fetchImpl);
    if (!s.vivo) {
        return {
            texto: 'Quiero, pero Ollama no está corriendo en tu PC. Instálalo gratis de ' +
                   'ollama.com (Windows), ábrelo, y descarga mi cerebro con:\n' +
                   '  ollama pull ' + ollama.modeloDe(config) + '\n' +
                   '(~4.6 GB para gemma4:e2b, una sola vez). Luego repíteme «usa el cerebro local».'
        };
    }
    if (!s.tieneModelo) {
        return {
            texto: 'Ollama corre, pero no tiene «' + ollama.modeloDe(config) + '». ' +
                   'Descárgalo con:  ollama pull ' + ollama.modeloDe(config) +
                   (s.modelos.length
                       ? '  — o dime «usa el modelo <nombre>» con uno de estos: ' + s.modelos.join(', ')
                       : '') + '. Luego repíteme.'
        };
    }
    return {
        texto: '¡Cerebro local activado! Ahora pienso con ' + ollama.modeloDe(config) +
               ' dentro de tu PC: cero nube, cero tokens. Ojo: comparte la GPU con mis ojos; ' +
               'si me notas lenta, «usa groq» me devuelve a la nube cuando quieras.',
        nuevoMotor: 'ollama'
    };
}

/**
 * «usa el modelo gemma3:12b» → cambia el modelo de Ollama. null si no es eso.
 */
function interpretarModeloOllama(texto) {
    const m = /^(?:usa|cambia a|activa) el modelo\s+([a-z0-9._:-]+)$/.exec(normalizar(texto));
    return m ? m[1] : null;
}

module.exports = {
    ollamaBuscarProfundo: (raices, maxNivel) => ollama.buscarModelosProfundo(raices, maxNivel),
    responder, consultar, mirar, motorDe, describirMotor,
    interpretarOrdenMotor, procesarOrdenMotor, interpretarModeloOllama
};
