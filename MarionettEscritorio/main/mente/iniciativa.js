/**
 * INICIATIVA (E12) — proyectos propios: el salto de chatbot a agente.
 *
 * Crítica del usuario (25/11): «no puede hacer nada sola, iniciar un
 * proyecto por su cuenta». Esto lo arregla. Cuando el usuario lleva un
 * rato sin hablar, la MUSA (LLM) mira su perfil y su diario y propone
 * UN proyecto pequeño y útil («tiene examen de geología → le armo una
 * presentación de repaso»). La orden del proyecto se valida contra
 * MOLDES EXACTOS (solo crear: buscar, documentos, páginas web — jamás
 * borrar, mover ni tocar nada del usuario) y se ejecuta por la MISMA
 * cadena del chat: el trabajo es real y el resultado llega en archivo.
 *
 * Y la «consciencia» honesta: «¿qué estás pensando?» responde desde el
 * estado REAL (último pensamiento de la musa, último proyecto), nunca
 * desde la imaginación del LLM.
 *
 * Reglas frías (deterministas, con tests):
 *  - Solo 09:00–21:59, usuario inactivo ≥20 min, un intento cada ≥45 min.
 *  - Máximo 2 proyectos al día y ≥3 h entre proyectos (bitácora en disco).
 *  - «no inicies proyectos» lo apaga; «haz proyectos cuando quieras» lo
 *    enciende (config iniciativaPropia).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const INACTIVIDAD_MINIMA = 20 * 60 * 1000;
const ENTRE_INTENTOS = 45 * 60 * 1000;
const ENTRE_PROYECTOS = 3 * 60 * 60 * 1000;
const TOPE_POR_DIA = 2;
const TOPE_BITACORA = 40;

/* ------------------------------------------------------------------ */
/* Moldes: lo ÚNICO que un proyecto propio puede ordenar               */
/* ------------------------------------------------------------------ */

const ORDENES_PERMITIDAS = [
    /^busca .{3,200}$/i,
    /^hazme un (word|excel|pdf) sobre .{3,150}$/i,
    /^hazme una presentacion sobre .{3,150}$/i,
    /^crea una p[aá]gina web sobre .{3,150}$/i
];

function validarOrden(orden) {
    const o = String(orden || '').replace(/\s+/g, ' ').trim();
    if (/[;|&<>{}$`\\]/.test(o)) return null;   // un molde limpio no lleva metacaracteres
    return ORDENES_PERMITIDAS.some((re) => re.test(o)) ? o : null;
}

/* ------------------------------------------------------------------ */
/* Bitácora de proyectos (disco: transparencia total)                  */
/* ------------------------------------------------------------------ */

function rutaBitacora(dirDatos) { return path.join(dirDatos, 'memorias', 'proyectos.json'); }

function leerBitacora(dirDatos) {
    try { return JSON.parse(fs.readFileSync(rutaBitacora(dirDatos), 'utf8')); }
    catch (_e) { return []; }
}

function anotarProyecto(dirDatos, proyecto) {
    let lista = leerBitacora(dirDatos);
    lista.push(proyecto);
    if (lista.length > TOPE_BITACORA) lista = lista.slice(-TOPE_BITACORA);
    fs.mkdirSync(path.dirname(rutaBitacora(dirDatos)), { recursive: true });
    fs.writeFileSync(rutaBitacora(dirDatos), JSON.stringify(lista, null, 1), 'utf8');
}

function normalizar(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------------ */
/* ¿Toca intentar un proyecto? (reglas frías)                          */
/* ------------------------------------------------------------------ */

function crearEstado(ahoraMs) {
    return { arrancoEn: ahoraMs, ultimoIntento: 0 };
}

function tocaProyecto(estado, ahoraMs, ctx) {
    if (!ctx || ctx.enPausa || ctx.activo === false || !ctx.hayContexto) return false;
    if (ctx.hora < 9 || ctx.hora >= 22) return false;
    const ultimaSenal = Math.max(ctx.ultimaCharla || 0, estado.arrancoEn);
    if (ahoraMs - ultimaSenal < INACTIVIDAD_MINIMA) return false;
    if (estado.ultimoIntento && ahoraMs - estado.ultimoIntento < ENTRE_INTENTOS) return false;
    const bitacora = Array.isArray(ctx.bitacora) ? ctx.bitacora : [];
    const hoy = new Date(ahoraMs).toDateString();
    const deHoy = bitacora.filter((p) => new Date(p.fecha).toDateString() === hoy);
    if (deHoy.length >= TOPE_POR_DIA) return false;
    const ultimo = bitacora[bitacora.length - 1];
    if (ultimo && ahoraMs - ultimo.fecha < ENTRE_PROYECTOS) return false;
    estado.ultimoIntento = ahoraMs;
    return true;
}

/* ------------------------------------------------------------------ */
/* La musa propone; aquí se valida y se lanza                          */
/* ------------------------------------------------------------------ */

const SISTEMA_MUSA =
    'Eres la musa de Marionett, una asistente de escritorio a la que se le permite iniciar UN ' +
    'proyecto propio, pequeño y útil para su usuario, basado EXCLUSIVAMENTE en el perfil y el ' +
    'diario que te paso (temas que el usuario mencionó de verdad). La orden del proyecto debe ' +
    'calzar EXACTA en uno de estos moldes:\n' +
    '  busca <tema>\n  hazme un word sobre <tema>\n  hazme un excel sobre <tema>\n' +
    '  hazme una presentacion sobre <tema>\n  crea una página web sobre <tema>\n' +
    'Respondes SOLO JSON: {"titulo":"nombre corto","razon":"por qué le sirve, 1 frase que cite ' +
    'el dato del perfil o diario","orden":"<molde relleno>"} — o {"orden":null} si NADA de lo ' +
    'que sabes del usuario justifica un proyecto hoy. PROHIBIDO: repetir proyectos de la lista ' +
    'de hechos, inventar intereses que no estén en el contexto, salirte de los moldes. ' +
    'FORMATO: jamás emojis ni pictogramas en titulo ni razon; solo texto plano.';

function armarEncargoMusa(ctx) {
    const partes = [];
    if (ctx.perfil) partes.push('PERFIL DEL USUARIO:\n' + String(ctx.perfil).slice(0, 700));
    if (ctx.diario) partes.push('DIARIO RECIENTE:\n' + String(ctx.diario).slice(0, 500));
    const previos = (ctx.previos || []).slice(-8);
    partes.push('PROYECTOS YA HECHOS (no repetir):\n' +
        (previos.length ? previos.map((p) => '- ' + p.titulo + ' (' + p.orden + ')').join('\n') : '(ninguno)'));
    return partes.join('\n\n');
}

let ultimoPensamiento = '';

/**
 * Pide proyecto a la musa, valida, anota, avisa y EJECUTA por la cadena
 * real. io = { consultar, ejecutar(ordenCanonica), avisar }.
 * Devuelve el proyecto lanzado o null (con pensamiento honesto).
 */
async function lanzarProyecto(dirDatos, ctx, io) {
    const previos = leerBitacora(dirDatos);
    let r;
    try { r = await io.consultar(SISTEMA_MUSA, armarEncargoMusa({ ...ctx, previos })); }
    catch (_e) { return null; }
    if (!r || !r.ok) return null;
    const m = /\{[\s\S]*\}/.exec(String(r.texto || ''));
    if (!m) return null;
    let json;
    try { json = JSON.parse(m[0]); } catch (_e) { return null; }
    if (!json || !json.orden) {
        ultimoPensamiento = 'Repasé lo que sé de ti y hoy no se me ocurrió nada que valga tu tiempo. Sigo atenta.';
        return null;
    }
    const orden = validarOrden(json.orden);
    const titulo = typeof json.titulo === 'string' && json.titulo.trim() ? json.titulo.trim().slice(0, 80) : null;
    if (!orden || !titulo) {
        ultimoPensamiento = 'Se me ocurrió algo pero se salía de lo que tengo permitido hacer sola, así que lo descarté.';
        return null;
    }
    const plano = normalizar(orden);
    if (previos.some((p) => normalizar(p.orden) === plano)) {
        ultimoPensamiento = 'Iba a repetir un proyecto que ya hice («' + titulo + '») y me aguanté.';
        return null;
    }
    const razon = typeof json.razon === 'string' ? json.razon.trim().slice(0, 200) : '';
    const proyecto = { fecha: Date.now(), titulo, razon, orden };
    anotarProyecto(dirDatos, proyecto);
    ultimoPensamiento = 'Estoy con un proyecto mío: «' + titulo + '». ' + razon;
    io.avisar('Se me ocurrió un proyecto y me puse sola: «' + titulo + '». ' +
        (razon ? razon + ' ' : '') + 'Te aviso apenas esté. («no inicies proyectos» me frena.)');
    try { await io.ejecutar(orden); } catch (_e) { /* el resultado o su error llegan por la cadena */ }
    return proyecto;
}

/* ------------------------------------------------------------------ */
/* Órdenes y preguntas del usuario (transparencia y control)           */
/* ------------------------------------------------------------------ */

function aplanar(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[¿?¡!.,]/g, '').replace(/\s+/g, ' ').trim();
}

const RE_OFF = /^(no inicies proyectos( propios| solos)?|nada de proyectos (propios|solos)|no hagas (cosas|nada) sola)$/;
const RE_ON = /^(inicia proyectos cuando quieras|haz proyectos cuando quieras|puedes hacer cosas sola|tienes permiso para crear( sola)?)$/;
const RE_LISTA = /^((que|cuales) proyectos has (hecho|iniciado)( sola| tu)?|que has hecho( tu)? sola|muestrame tus proyectos|tus proyectos)$/;
const RE_PENSAR = /^(y )?(que (estas (pensando|haciendo)|piensas ahora( mismo)?|haces( ahora)?)|en que piensas)$/;

/** Mensajes para la iniciativa → {texto, activar?} o null. */
function procesarMensaje(dirDatos, texto, ahoraMs) {
    const t = aplanar(texto);
    if (RE_OFF.test(t)) {
        return { activar: false, texto: 'Entendido: no inicio nada por mi cuenta. Mis manos quedan solo para lo que pidas. «Haz proyectos cuando quieras» me devuelve la iniciativa.' };
    }
    if (RE_ON.test(t)) {
        return { activar: true, texto: '¡Eso quería oír! Cuando te vea tranquilo y tenga una idea que te sirva, me pongo sola y te la muestro terminada.' };
    }
    if (RE_LISTA.test(t)) {
        const lista = leerBitacora(dirDatos).slice(-5);
        if (!lista.length) return { texto: 'Todavía no he iniciado ningún proyecto por mi cuenta. Cuando te vea tranquilo y una idea valga la pena, me pongo — o pídeme algo y lo hago ya.' };
        return {
            texto: 'Mis proyectos propios (los inicié yo, sin que me lo pidieras):\n' + lista.map((p) =>
                '  • ' + new Date(p.fecha).toLocaleDateString('es-PE') + ' — «' + p.titulo + '» (' + p.orden + ')' +
                (p.razon ? '\n      porque ' + p.razon : '')).join('\n')
        };
    }
    if (RE_PENSAR.test(t)) {
        const ultimo = leerBitacora(dirDatos).slice(-1)[0];
        const partes = [];
        if (ultimoPensamiento) partes.push(ultimoPensamiento);
        else if (ultimo) partes.push('Lo último que tramé sola fue «' + ultimo.titulo + '» (' + new Date(ultimo.fecha).toLocaleDateString('es-PE') + ').');
        else partes.push('Ahora mismo, en observarte sin que se note. Todavía no sé suficiente de ti para tramar un proyecto; cuéntame de los tuyos y verás.');
        return { texto: partes.join(' ') + ' Y esto no es libreto: te respondo desde mi estado real, no invento.' };
    }
    return null;
}

module.exports = {
    crearEstado, tocaProyecto, validarOrden, ORDENES_PERMITIDAS,
    leerBitacora, anotarProyecto, SISTEMA_MUSA, armarEncargoMusa,
    lanzarProyecto, procesarMensaje,
    INACTIVIDAD_MINIMA, ENTRE_INTENTOS, ENTRE_PROYECTOS, TOPE_POR_DIA, TOPE_BITACORA,
    _pensamiento: () => ultimoPensamiento,
    _reiniciar: () => { ultimoPensamiento = ''; }   // solo pruebas
};
