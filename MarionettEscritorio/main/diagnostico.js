/**
 * E17 — CONSOLA DE DIAGNÓSTICO: la terminal de errores.
 *
 * El usuario reporta «muchas funciones dan errores» y antes no había
 * dónde verlos: los relojes se tragaban las excepciones con comentarios
 * tipo «un latido fallido no es noticia». Este módulo guarda TODO en un
 * anillo de últimos500 registros y lo expone en una ventana aparte con
 * su propio icono de bandeja.
 *
 * Puro y testeable: registrar/leer/resumen/limpiar no tocan Electron.
 * La suscripción a eventos globales vive en main.js.
 */
'use strict';

const TOPE = 500;          // anillo: últimos N registros
const DEDUPE_MS = 2000;    // mismo fallo en2 s =1 entrada con contador
const MENSAJE_TOPE = 500;  // caracteres por mensaje
const DETALLE_TOPE = 1500; // caracteres por detalle (stack)

let entradas = [];         // cronológico: [0] = la más vieja
const oyentes = [];        // LOGCAT: callbacks en vivo (main → ventana)

/** Limpia cualquier texto: control, basura y emojis; tope duro. */
function limpiarTexto(s, tope) {
    let t = String(s == null ? '' : s)
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
        .replace(/\p{Extended_Pictographic}/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (t.length > tope) t = t.slice(0, tope - 1) + '…';
    return t;
}

/**
 * Registra un fallo. Dedupe: si el MISMO área+mensaje llega dentro de
 * DEDUPE_MS, sube el contador en la entrada existente (una tormenta de
 * errores iguales no llena la terminal de ruido).
 */
function notificar(entrada) {
    for (const fn of oyentes) {
        try { fn(entrada); } catch (_e) { /* un oyente roto no apaga el log */ }
    }
}

/** LOGCAT en tiempo real: se suscribe quien quiera ver cada línea al nacer. */
function alRegistrar(fn) {
    if (typeof fn === 'function') oyentes.push(fn);
}

/**
 * Nivel estilo logcat: 'E' error (defecto), 'W' aviso, 'I' info.
 * Cualquier otra cosa se normaliza a 'E'.
 */
function normalizarNivel(n) {
    const s = String(n || '').toUpperCase();
    return s === 'I' || s === 'W' ? s : 'E';
}

function reg(area, mensaje, detalle, nivel) {
    const a = limpiarTexto(area, 40) || 'general';
    const m = limpiarTexto(mensaje, MENSAJE_TOPE) || '(sin mensaje)';
    const d = detalle == null ? '' : limpiarTexto(detalle, DETALLE_TOPE);
    const n = normalizarNivel(nivel);
    let ahora = Date.now();
    const ultima = entradas[entradas.length - 1];
    // ADVERSARIAL: si el reloj retrocede (NTP), se ancla al último ms:
    // el orden del log jamás se invierte y el dedupe sigue coherente.
    if (ultima && ahora < ultima.ms) ahora = ultima.ms;
    if (ultima && ultima.area === a && ultima.mensaje === m &&
            ahora - ultima.ms < DEDUPE_MS) {
        ultima.veces += 1;
        ultima.ms = ahora;
        if (d && !ultima.detalle) ultima.detalle = d;
        notificar(ultima);
        return ultima;
    }
    const entrada = { ms: ahora, area: a, mensaje: m, detalle: d, veces: 1, nivel: n };
    entradas.push(entrada);
    if (entradas.length > TOPE) entradas = entradas.slice(-TOPE);
    notificar(entrada);
    return entrada;
}

/** Copia cronológica de las entradas (la UI las revierte). */
function leer() { return entradas.map((e) => ({ ...e })); }

/** «Qué está fallando»: conteos por área, de más a menos. */
function resumen() {
    const porArea = new Map();
    for (const e of entradas) {
        const r = porArea.get(e.area) || { area: e.area, veces: 0, ultimaMs: 0 };
        r.veces += e.veces;
        r.ultimaMs = Math.max(r.ultimaMs, e.ms);
        porArea.set(e.area, r);
    }
    return [...porArea.values()].sort((x, y) =>
        (y.veces - x.veces) || (y.ultimaMs - x.ultimaMs));
}

function limpiar() { entradas = []; }

/** Cuántas veces ha fallado un área en lo que queda en el anillo. */
function contar(area) {
    const a = limpiarTexto(area, 40);
    return entradas.reduce((n, e) => n + (e.area === a ? e.veces : 0), 0);
}

/** Solo para pruebas: arranque limpio. */
function _reiniciar() { entradas = []; }

/* ------------------------------------------------------------------ */
/* E18 — VIGILANCIA ACTIVA: el logcat vigila todas las funciones       */
/* ------------------------------------------------------------------ */

const UMBRAL_LENTA_MS = 5000;   // una llamada más lenta que esto = aviso W
const UMBRAL_LLAMADA_MS = 1000; // llamada de módulo más lenta que esto = W (E21)
const ENVUELTA = Symbol.for('marionett.logcat.envuelta');
let funcionesVigiladas = 0;
const vigias = new Map();       // nombre → fn(ahoraMs) → 'ok' | {estado, detalle}
const salud = new Map();        // nombre → {nombre, estado, detalle, ultimaMs, fallas}
const latidos = new Map();      // nombre → último latido (relojes)
const actividad = new Map();    // nombre → {llamadas, fallos, ultimoMs}

/** Registra una función a vigilar (sondeo cada ciclo de chequeo). */
function vigilar(nombre, fn) {
    if (typeof nombre === 'string' && typeof fn === 'function') vigias.set(nombre, fn);
}

/** Latido de un reloj/loop: si deja de latir, la vigilancia lo detecta. */
function latir(nombre) { latidos.set(nombre, Date.now()); }
function latidoDe(nombre) { return latidos.get(nombre) || 0; }

/**
 * Envuelve CUALQUIER función (canales IPC, loops): cuenta llamadas y
 * fallos, manda la excepción al log con su pila y avisa si tarda más
 * de umbral. `op.relanzar=false` traga el error (canales `on`, donde
 * nadie consume la promesa); por defecto relanza para no cambiar el
 * contrato de `handle`.
 */
function envolver(nombre, fn, op) {
    const o = op || {};
    const umbral = typeof o.umbralMs === 'number' ? o.umbralMs : UMBRAL_LENTA_MS;
    const relanzar = o.relanzar !== false;
    return function (...args) {
        const t0 = Date.now();
        const marcar = (ok, error) => {
            const dur = Date.now() - t0;
            const a = actividad.get(nombre) || { llamadas: 0, fallos: 0, ultimoMs: 0 };
            a.llamadas += 1;
            a.ultimoMs = Date.now();
            if (!ok) { a.fallos += 1; a.ultimoFalloMs = a.ultimoMs; }
            actividad.set(nombre, a);
            if (!ok) {
                const e = error || new Error('desconocido');
                e._vigilado = true;   // el capturador global no lo duplique
                reg(nombre, 'excepción: ' + String(e.message || e), e.stack, 'E');
            } else if (dur > umbral) {
                reg(nombre, 'lenta: ' + dur + ' ms', null, 'W');
            }
        };
        let r;
        try { r = fn.apply(this, args); }
        catch (e) {
            marcar(false, e);
            if (relanzar) throw e;
            return undefined;
        }
        if (r && typeof r.then === 'function') {
            try {
                return r.then(
                    (v) => { marcar(true); return v; },
                    (e) => {
                        marcar(false, e);
                        if (relanzar) throw e;
                        return undefined;
                    });
            } catch (e) {
                // thenable roto: el .then lanza en sincrónico
                marcar(false, e);
                if (relanzar) throw e;
                return undefined;
            }
        }
        marcar(true);
        return r;
    };
}

/* E21 — VIGILANCIA TOTAL: TODAS las funciones exportadas de main/. */

/**
 * Envuelve cada función exportada de un módulo con `envolver`: cuenta
 * llamadas, registra la excepción con el nombre EXACTO de la función y
 * avisa si tarda más de UMBRAL_LLAMADA_MS. Idempotente (ENVUELTA); no
 * toca clases, constructores con prototipo, getters ni propiedades de
 * solo lectura: el comportamiento no cambia, solo se observa.
 */
function instrumentar(nombre, modulo) {
    if (!modulo || typeof modulo !== 'object') return 0;
    let n = 0;
    for (const k of Object.keys(modulo)) {
        let fn, desc;
        try {
            fn = modulo[k];
            desc = Object.getOwnPropertyDescriptor(modulo, k);
        } catch (e) { continue; }
        if (typeof fn !== 'function' || fn[ENVUELTA]) continue;
        if (!desc || desc.writable === false || desc.get) continue;
        let texto = '';
        try { texto = Function.prototype.toString.call(fn); } catch (e) { continue; }
        if (texto.trimStart().startsWith('class')) continue;
        const proto = fn.prototype;
        if (proto && typeof proto === 'object') {
            const ks = Object.keys(proto).filter((x) => x !== 'constructor');
            if (ks.length > 0) continue;   // constructor con métodos: no se toca
        }
        try {
            const envuelta = envolver(nombre + '.' + k, fn, { umbralMs: UMBRAL_LLAMADA_MS });
            envuelta[ENVUELTA] = true;
            Object.defineProperty(envuelta, 'name', { value: fn.name || k });
            modulo[k] = envuelta;
            n += 1;
        } catch (e) { /* módulo de solo lectura u otro: se salta */ }
    }
    return n;
}

/**
 * Recorre require.cache y envuelve TODOS los módulos de main/ ya cargados.
 * Se repite cada60 s desde instalarVigilancia para pillar los que se
 * cargan perezosamente. Devuelve el total acumulado de funciones.
 */
function instrumentarCache() {
    const sep = require('path').sep;
    const prefijo = __dirname + sep;
    for (const ruta of Object.keys(require.cache)) {
        if (!ruta.startsWith(prefijo) || !ruta.endsWith('.js')) continue;
        if (ruta === __filename || ruta === prefijo + 'main.js') continue;
        const m = require.cache[ruta];
        if (!m || !m.exports) continue;
        const nombre = ruta.slice(prefijo.length).replace(/\.js$/, '');
        const n = instrumentar(nombre, m.exports);
        if (n > 0) funcionesVigiladas += n;
    }
    return funcionesVigiladas;
}

/** Latido visible: aunque no falle nada, el log crece y lo demuestra. */
function latido() {
    let llamadas = 0;
    let fallos = 0;
    for (const a of actividadResumen()) { llamadas += a.llamadas; fallos += a.fallos; }
    reg('vigilia', 'latido: ' + funcionesVigiladas + ' funciones vigiladas, ' +
        llamadas + ' llamadas, ' + fallos + ' fallos, ' + vigias.size + ' sondas',
        null, 'I');
}

/** «Qué funciones se están usando y cuáles fallan»: actividad por canal. */
function actividadResumen() {
    return [...actividad.entries()]
        .map(([nombre, a]) => ({ nombre, llamadas: a.llamadas, fallos: a.fallos,
            ultimoMs: a.ultimoMs || 0, ultimoFalloMs: a.ultimoFalloMs || 0 }))
        .sort((x, y) => (y.fallos - x.fallos) || (y.llamadas - x.llamadas) ||
            (y.ultimoMs - x.ultimoMs));
}

function saludLista() { return [...salud.values()].map((s) => ({ ...s })); }

/**
 * Corre TODOS los vigías. Detección de fallas SIN spam: solo escribe en
 * el log cuando el ESTADO CAMBIA (falla nueva, o recuperación tras
 * falla); la caída continua sube el contador, no la línea.
 */
async function chequearSalud(ahora) {
    const ahoraMs = typeof ahora === 'number' ? ahora : Date.now();
    const lista = [];
    for (const [nombre, fn] of vigias) {
        let r;
        try { r = await fn(ahoraMs); }
        catch (e) { r = { estado: 'falla', detalle: String((e && e.message) || e) }; }
        const estado = (r === 'ok' || r == null) ? 'ok'
            : (r.estado === 'falla' || r.estado === 'lento' || r.estado === 'ok')
                ? r.estado : 'falla';
        const detalle = (r && typeof r === 'object' && r.detalle) ? String(r.detalle) : '';
        const previo = salud.get(nombre);
        const cambió = !previo || previo.estado !== estado || previo.detalle !== detalle;
        const registro = {
            nombre, estado, detalle, ultimaMs: ahoraMs,
            fallas: (previo ? previo.fallas : 0) + (estado === 'falla' ? 1 : 0)
        };
        salud.set(nombre, registro);
        if (cambió) {
            if (estado === 'falla') {
                reg('vigilia', 'FALLA ' + nombre + (detalle ? ': ' + detalle : ''), null, 'E');
            } else if (estado === 'lento') {
                reg('vigilia', 'LENTO ' + nombre + (detalle ? ': ' + detalle : ''), null, 'W');
            } else if (previo && previo.estado !== 'ok') {
                reg('vigilia', 'RECUPERADA ' + nombre, null, 'I');
            }
        }
        lista.push(registro);
    }
    return lista;
}

function _reiniciarVigilancia() {
    vigias.clear(); salud.clear(); latidos.clear(); actividad.clear();
}

/** Cuántas funciones de main/ están bajo vigilancia (para tests y la UI). */
function cuantasVigiladas() { return funcionesVigiladas; }

module.exports = { reg, leer, resumen, limpiar, contar, limpiarTexto, alRegistrar,
    normalizarNivel, vigilar, latir, latidoDe, envolver, chequearSalud,
    actividadResumen, saludLista, instrumentar, instrumentarCache, latido, cuantasVigiladas,
    UMBRAL_LENTA_MS, UMBRAL_LLAMADA_MS,
    _reiniciar, _reiniciarVigilancia, TOPE, DEDUPE_MS };
