/**
 * Configuración persistente de Marionett Escritorio.
 *
 * Se guarda como JSON plano en la carpeta de datos del usuario
 * (`%APPDATA%/marionett-escritorio/config.json` en Windows). La clave de
 * Groq la pone el usuario a mano o desde la interfaz: NUNCA viaja en el
 * paquete de la app, igual que en la versión Android (`local.properties`).
 *
 * El módulo es puro Node (sin dependencias de Electron) para poder
 * probarlo con `node --test` pasándole un directorio temporal.
 */
'use strict';

const fs = require('fs');
const path = require('path');

/** Valores por defecto de toda la configuración. */
const CONFIG_POR_DEFECTO = Object.freeze({
    /** Clave de la API de Groq aportada por el usuario (vacía = sin nube). */
    groqApiKey: '',
    /** Modelo de Groq para el chat. */
    groqModelo: 'openai/gpt-oss-20b',
    /** La ventana del avatar permanece sobre las demás. */
    siempreEncima: true,
    /** Posición y tamaño recordados de la ventana del avatar. */
    ventana: { x: null, y: null, ancho: 420, alto: 640 },
    /** Nivel de autonomía del Ordenador: 'sugerir' | 'confirmar' | 'automatico'. */
    autonomia: 'confirmar',
    /** Personalidad de la voz (V1): 'tsundere' (motor afectivo) | 'calida' (clásica). */
    personalidad: 'tsundere',
    /** E6d: vigilancia de descargas del guardaespaldas (Defender aparte). */
    guardiaActiva: true,
    /** Carpetas a ordenar (vacío = Descargas y Escritorio del usuario). */
    carpetasOrden: [],
    /** Modo mascota: vida propia en el escritorio (pasea, persigue, se trepa). */
    modoMascota: true,
    /** Carácter de la mascota: 'tranquila' | 'juguetona' | 'salvaje'. */
    intensidadMascota: 'salvaje',
    /** Comentarios espontáneos sobre la ventana activa (solo el título viaja a Groq). */
    comentariosMascota: true,
    /** Puerto del servidor local de visión (OmniParser, E4). */
    visionPuerto: 8765,
    /** Puerto del servidor local de voz (faster-whisper, E5b). */
    vozPuerto: 8777,
    /** El oído está encendido (se cambia por chat: «activa/apaga la voz»). */
    vozActiva: false,
    /** C7: modo del micrófono — 'auto' (VAD + llamado «Marionett») o
     *  'manual' (el botón del micro abre8 s de escucha, sin llamado). */
    vozModo: 'auto',
    /** E6e: motor del oído: 'python' (clásico, faster-whisper en venv) o
     *  'cpp' (oido.exe: whisper.cpp oficial, sin Python). Se cambia por
     *  chat: «usa el oído nuevo» / «usa el oído clásico». */
    oidoMotor: 'python',
    /** E11: el Pulso — saludos e iniciativa espontánea de compañera.
     *  Se apaga por chat: «no comentes sola» / vuelve con «comenta cuando quieras». */
    pulsoActivo: true,
    /** E12: proyectos propios — Marionett inicia trabajo sola cuando el
     *  usuario está tranquilo. «No inicies proyectos» lo apaga por chat. */
    iniciativaPropia: true,
    /** E6e: ruta de whisper-server.exe tras «instala mi oído nuevo». */
    oidoExe: '',
    /** E6e: modelo ggml del oído nuevo (vive junto al exe). */
    oidoModelo: 'ggml-small-q5_1.bin',
    /** P1: habla en voz alta (Piper local). Apagada hasta que él la pida. */
    hablaActiva: false,
    /** P1: ruta de piper.exe tras «instala tu voz». */
    hablaExe: '',
    /** P1: voz instalada (es_AR-daniela-high = Daniela, femenina, latam). */
    hablaModelo: 'es_AR-daniela-high',
    /** Tope duro de turnos por misión con ojos (el «juez con presupuesto»). */
    presupuestoMision: 20,
    /** Motor del cerebro: 'groq' (nube) u 'ollama' (local, E5a).
     *  Se cambia por chat: «usa el cerebro local» / «usa groq». */
    motor: 'groq',
    /** Modelo local de Ollama (gemma4:e2b, 4.6 GB: cabe junto a los ojos). */
    ollamaModelo: 'gemma4:e2b',
    /** Puerto del servidor local de Ollama. */
    ollamaPuerto: 11434,
    /** Bodega de modelos hallada por el rastreador («busca mis modelos
     *  de ollama»): el mayordomo arranca su serve apuntando AQUÍ.
     *  Vacía = usar las carpetas estándar. */
    ollamaDirModelos: '',
    /** Nubes potentes del usuario (E6b): claves y modelos. */
    sambanovaApiKey: '',
    sambanovaModelo: 'DeepSeek-V3.1',
    coarenaApiKey: '',
    coarenaModelo: 'deepseek-v4-1-flash-1017',
    openrouterApiKey: '',
    openrouterModelo: 'qwen/qwen3-coder:free',
    /** Claves EXTRA por empresa (2da cuenta, 3ra…): se ROTA entre ellas
     *  para esquivar los límites de la capa gratuita. */
    groqApiKeys: [],
    sambanovaApiKeys: [],
    coarenaApiKeys: [],
    openrouterApiKeys: [],
    /** Migraciones one-shot ya aplicadas (jamás pisar al usuario dos veces). */
    migracionesHechas: [],
    /** Cerebro de la Programadora: 'auto' elige el más potente con clave. */
    programadoraMotor: 'auto',
    /** Rondas máximas del ciclo escribir→ejecutar→corregir. */
    programadoraRondas: 3,
    /** Puerto del vínculo teléfono↔PC (E5c, LAN sin nube). */
    vinculoPuerto: 8790,
    /** Token secreto del vínculo ('' = teléfono sin vincular). */
    vinculoToken: '',
    /** Decisión del usuario (2026-11-14): capturas a la nube permitidas.
     *  Hoy el flujo manda SOLO textos de elementos a Groq; este permiso
     *  habilita adjuntar capturas si algún día hay modelo de visión. */
    capturasANube: true
});

/** Ruta del archivo de configuración dentro de `dirDatos`. */
function rutaConfig(dirDatos) {
    return path.join(dirDatos, 'config.json');
}

/**
 * Lee la configuración fusionada con los valores por defecto.
 * Un archivo corrupto o ausente nunca tumba la app: se vuelve al defecto.
 */
function leerConfig(dirDatos) {
    try {
        const crudo = fs.readFileSync(rutaConfig(dirDatos), 'utf8');
        const datos = JSON.parse(crudo);
        return {
            ...CONFIG_POR_DEFECTO,
            ...datos,
            ventana: sanitizarVentana({ ...CONFIG_POR_DEFECTO.ventana, ...(datos.ventana || {}) })
        };
    } catch (_e) {
        return { ...CONFIG_POR_DEFECTO, ventana: { ...CONFIG_POR_DEFECTO.ventana } };
    }
}

/**
 * Guarda la configuración (escritura atómica: tmp + rename) y la devuelve
 * ya fusionada. Solo persiste claves conocidas para no acumular basura.
 */
/**
 * ADVERSARIAL: la geometría SOLO admite números finitos. Un string en
 * x/ancho (config envenenada por IPC) tumbaba el próximo arranque:
 * BrowserWindow recibe width:'boom' y revienta.
 */
function sanitizarVentana(v) {
    const src = (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
    const limpio = {};
    for (const k of ['x', 'y']) {
        if (typeof src[k] === 'number' && Number.isFinite(src[k])) limpio[k] = src[k];
    }
    // A5: ancho/alto además deben ser POSITIVOS (una ventana de -50 o 0
    // abría invisible o revienta al reabrir).
    for (const k of ['ancho', 'alto']) {
        if (typeof src[k] === 'number' && Number.isFinite(src[k]) &&
                src[k] > 0 && src[k] <= 20000) limpio[k] = src[k];
    }
    return limpio;
}

function guardarConfig(dirDatos, cambios) {
    const actual = leerConfig(dirDatos);
    const limpio = filtrarClavesConocidas(cambios);
    // M8: tipos y rangos — basura (puertos negativos, claves que no son
    // listas) NUNCA pisa la config buena.
    for (const k of ['visionPuerto', 'vozPuerto']) {
        if (k in limpio) {
            const v = limpio[k];
            if (!Number.isInteger(v) || v < 1 || v > 65535) delete limpio[k];
        }
    }
    for (const k of ['groqApiKeys', 'sambanovaApiKeys', 'coarenaApiKeys', 'openrouterApiKeys']) {
        if (k in limpio) {
            const v = limpio[k];
            if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) delete limpio[k];
        }
    }
    const nueva = {
        ...actual,
        ...limpio,
        ventana: sanitizarVentana({ ...actual.ventana,
            ...((cambios && cambios.ventana &&
                typeof cambios.ventana === 'object' && !Array.isArray(cambios.ventana))
                ? cambios.ventana : {}) })
    };
    fs.mkdirSync(dirDatos, { recursive: true });
    const tmp = rutaConfig(dirDatos) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(nueva, null, 2), 'utf8');
    fs.renameSync(tmp, rutaConfig(dirDatos));
    return nueva;
}

/** Deja pasar únicamente claves que existen en la configuración por defecto. */
function filtrarClavesConocidas(cambios) {
    const limpio = {};
    if (!cambios || typeof cambios !== 'object') return limpio;
    for (const clave of Object.keys(CONFIG_POR_DEFECTO)) {
        if (clave in cambios && clave !== 'ventana') limpio[clave] = cambios[clave];
    }
    return limpio;
}

/**
 * Migraciones ONE-SHOT al arrancar. 2026-11: el defecto viejo de Coarena
 * (claude-fable-5) resultó DE PAGO (402) y el usuario pidió pasar de
 * gpt-6-luna a deepseek-v4-1-flash-1017. Se corrige UNA vez y se anota:
 * si después él elige otro modelo, nadie se lo vuelve a pisar.
 */
function migrarConfig(dirDatos) {
    const actual = leerConfig(dirDatos);
    const hechas = Array.isArray(actual.migracionesHechas) ? actual.migracionesHechas : [];
    const MARCA = 'coarena-flash-1017';
    if (hechas.includes(MARCA)) return actual;
    const cambios = { migracionesHechas: hechas.concat(MARCA) };
    if (actual.coarenaModelo === 'claude-fable-5' || actual.coarenaModelo === 'gpt-6-luna') {
        cambios.coarenaModelo = 'deepseek-v4-1-flash-1017';
    }
    return guardarConfig(dirDatos, cambios);
}

/**
 * C6 (investigación de compañía): tamaño ajustable del avatar.
 * Relación fija de la ventana base (420x640); ancho acotado a 300–700.
 * Mismo ancho = mismo alto, siempre (determinista).
 */
const TAMANO_MIN = 300;
const TAMANO_MAX = 700;
const ANCHO_BASE = 420;
const ALTO_BASE = 640;

const PASO_RUEDA = 24;   // px de alto por muesca de rueda (E23)

/**
 * E23 — ALTURA CON LA RUEDA: deltaY estándar (±100 por muesca); subir la
 * rueda = más alta. Convierte a ancho proporcional y reaprovecha
 * tamanoProporcional (mismo acote [TAMANO_MIN, TAMANO_MAX] y redondeo de
 * a10 que el slider de Configuración). Basura → null: no toca nada.
 */
function tamanoPorRueda(altoActual, deltaY) {
    // B2: sin coerción — true / [-100] no son números de rueda.
    if (typeof altoActual !== 'number' || typeof deltaY !== 'number') return null;
    const alto = altoActual;
    const dy = deltaY;
    if (!Number.isFinite(alto) || !Number.isFinite(dy) || dy === 0) return null;
    const nuevoAlto = alto - (dy / 100) * PASO_RUEDA;
    return tamanoProporcional((nuevoAlto * ANCHO_BASE) / ALTO_BASE);
}

function tamanoProporcional(ancho) {
    let a = Number(ancho);
    if (!Number.isFinite(a)) a = ANCHO_BASE;
    a = Math.min(TAMANO_MAX, Math.max(TAMANO_MIN, Math.round(a / 10) * 10));
    return { ancho: a, alto: Math.round((a * ALTO_BASE) / ANCHO_BASE) };
}

module.exports = { CONFIG_POR_DEFECTO, leerConfig, guardarConfig, rutaConfig,
    migrarConfig, tamanoProporcional, tamanoPorRueda, PASO_RUEDA,
    TAMANO_MIN, TAMANO_MAX };
