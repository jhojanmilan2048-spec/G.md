/**
 * El orquestador del modo mascota: reloj de vida, movimiento suave de la
 * ventana, comentarios espontáneos y recordatorios encarnados.
 *
 * Todo lo decidible vive en los módulos puros (vidaPropia, recordatorios,
 * zonas); aquí solo hay relojes, Electron y ejecución. Se activa/desactiva
 * completo desde la bandeja o la config.
 */
'use strict';

const { screen } = require('electron');
const vidaPropia = require('./vidaPropia');
const recordatorios = require('./recordatorios');
const geometria = require('./geometriaVentanas');

/** Dependencias inyectadas por main.js al activar. */
let deps = null;        // { ventana(), enMotor(expr), decir(texto), comentarioIA(titulo), leerConfig() }
let relojVida = null;
let relojVentanaActiva = null;
let relojComentarios = null;
let relojRecordatorios = null;
let animacion = null;

let estado = 'despierta';
let ultimaVentanaActiva = null;
let cursorAnterior = null;
let msUltimoCursor = Date.now();
let msUltimaActividad = Date.now();
let listaRecordatorios = [];

/** Minutos entre comentarios espontáneos según la intensidad. */
const MINUTOS_COMENTARIO = { tranquila: 30, juguetona: 12, salvaje: 5 };
/** E25: cola tras cada paso — los eventos «move» tardíos siguen siendo internos. */
const MOVER_COLA_MS = 1000;
/** E26: acciones que mueven la VENTANA — ceden al arrastre del usuario. */
const ACCIONES_DE_VENTANA = ['pasear', 'volver', 'perseguir', 'posarse'];

/**
 * E26: ¿el usuario está arrastrando (o acaba de arrastrar) la ventana?
 * Inyectado por main: botón presionado reportado por el preload O movida
 * de usuario hace menos de1 s. Sin depender de azar: ella cede siempre.
 */
function enArrastreDeUsuario() {
    try {
        return !!(deps && typeof deps.enArrastre === 'function' && deps.enArrastre());
    } catch (_e) { return false; }
}

/* ------------------------------------------------------------------ */
/* Activación                                                          */
/* ------------------------------------------------------------------ */

function activar(nuevasDeps) {
    deps = nuevasDeps;
    desactivarRelojes();

    // Reloj de vida: observa el mundo y deja que vidaPropia decida.
    relojVida = setInterval(latido, 2000);

    // Ventana activa (PowerShell): cada 6 s, para posarse y comentar.
    relojVentanaActiva = setInterval(async () => {
        ultimaVentanaActiva = await geometria.ventanaActiva();
    }, 6000);

    // Comentarios espontáneos sobre lo que haces.
    relojComentarios = setInterval(quizasComentar, 60 * 1000);

    // Recordatorios: revisa vencimientos.
    relojRecordatorios = setInterval(revisarRecordatorios, 15 * 1000);
}

function desactivar() {
    desactivarRelojes();
    detenerAnimacion();
    estado = 'despierta';
}

function desactivarRelojes() {
    for (const r of [relojVida, relojVentanaActiva, relojComentarios, relojRecordatorios]) {
        if (r) clearInterval(r);
    }
    relojVida = relojVentanaActiva = relojComentarios = relojRecordatorios = null;
}

function estaActiva() { return relojVida !== null; }

/* ------------------------------------------------------------------ */
/* El latido: contexto → decisión → ejecución                          */
/* ------------------------------------------------------------------ */

function latido() {
    const ventana = deps.ventana();
    if (!ventana || ventana.isDestroyed() || !ventana.isVisible()) return;

    const ahora = Date.now();
    const cursor = screen.getCursorScreenPoint();

    // Velocidad del cursor (px/s) y actividad del usuario.
    let velocidad = 0;
    if (cursorAnterior) {
        const dt = Math.max(1, ahora - msUltimoCursor);
        const dist = Math.hypot(cursor.x - cursorAnterior.x, cursor.y - cursorAnterior.y);
        velocidad = dist / (dt / 1000);
        if (dist > 2) msUltimaActividad = ahora;
    }
    cursorAnterior = cursor;
    msUltimoCursor = ahora;

    const limites = ventana.getBounds();
    const area = screen.getDisplayMatching(limites).workArea;
    const config = deps.leerConfig();

    const decision = vidaPropia.decidir(estado, {
        cursorVelocidadPxS: velocidad,
        msSinActividadUsuario: ahora - msUltimaActividad,
        msDesdeUltimaAccion: 0,
        ventana: { x: limites.x, y: limites.y, ancho: limites.width, alto: limites.height },
        areaTrabajo: { x: area.x, y: area.y, ancho: area.width, alto: area.height },
        cursor,
        ventanaActiva: ultimaVentanaActiva,
        intensidad: config.intensidadMascota || 'salvaje',
        aleatorio: Math.random()
    });
    // E26: mientras TÚ arrastras, ninguna acción mueve la ventana: la
    // mascota cede el control al instante (sin cambiar su estado).
    if (ACCIONES_DE_VENTANA.includes(decision.accion) && enArrastreDeUsuario()) return;
    estado = decision.estado;

    switch (decision.accion) {
        case 'pasear':
        case 'volver':
            moverSuave(ventana, decision.destino, 1400);
            break;
        case 'perseguir':
            deps.enMotor('if (window.setEmotion) window.setEmotion("happy")');
            moverSuave(ventana, decision.destino, 600);
            break;
        case 'posarse':
            moverSuave(ventana, decision.destino, 1000);
            break;
        case 'dormir':
            deps.enMotor('if (window.calidadAvatar) window.calidadAvatar(0)');   // bajo consumo
            deps.enMotor('if (window.pausarVidaPropia) window.pausarVidaPropia(true)');
            break;
        case 'despertar':
            deps.enMotor('if (window.calidadAvatar) window.calidadAvatar(2)');
            deps.enMotor('if (window.pausarVidaPropia) window.pausarVidaPropia(false)');
            deps.decir('¡Volviste! Ya me estaba aburriendo sin ti.');
            break;
        default:
            break;
    }
}

/** E25: avisa a main que ESTE movimiento es de la casa (fecha límite). */
function avisarMovInterno() {
    if (deps && typeof deps.alMoverInterno === 'function') {
        try { deps.alMoverInterno(Date.now() + MOVER_COLA_MS); }
        catch (_e) { /* nada tumba el paseo */ }
    }
}

/** Mueve la ventana con easing (sin teletransportes bruscos). */
function moverSuave(ventana, destino, duracionMs) {
    detenerAnimacion();
    avisarMovInterno();   // E25: desde el primer instante, movimiento propio
    const inicio = ventana.getBounds();
    const t0 = Date.now();
    animacion = setInterval(() => {
        // E26: si el usuario agarró la ventana a mitad de paseo, el
        // paseo se detiene YA (no pelea con el arrastre ni un frame más).
        if (enArrastreDeUsuario()) { detenerAnimacion(); return; }
        const t = Math.min(1, (Date.now() - t0) / duracionMs);
        const suave = t * t * (3 - 2 * t);   // smoothstep
        try {
            ventana.setPosition(
                Math.round(inicio.x + (destino.x - inicio.x) * suave),
                Math.round(inicio.y + (destino.y - inicio.y) * suave)
            );
        } catch (_e) { detenerAnimacion(); return; }
        avisarMovInterno();   // E25: cada paso renueva la cola
        if (t >= 1) detenerAnimacion();
    }, 16);
}

function detenerAnimacion() {
    if (animacion) clearInterval(animacion);
    animacion = null;
}

/* ------------------------------------------------------------------ */
/* Comentarios espontáneos                                             */
/* ------------------------------------------------------------------ */

let msUltimoComentario = 0;

async function quizasComentar() {
    const config = deps.leerConfig();
    if (config.comentariosMascota === false) return;
    if (estado === 'dormida') return;
    const cadaMin = MINUTOS_COMENTARIO[config.intensidadMascota || 'salvaje'] || 12;
    const ahora = Date.now();
    if (ahora - msUltimoComentario < cadaMin * 60 * 1000) return;
    msUltimoComentario = ahora;
    const titulo = ultimaVentanaActiva && ultimaVentanaActiva.titulo;
    await deps.comentarioIA(titulo || null);
}

/* ------------------------------------------------------------------ */
/* Recordatorios                                                       */
/* ------------------------------------------------------------------ */

/** Si el mensaje es un recordatorio lo agenda y devuelve la confirmación. */
function procesarMensaje(texto, ahoraMs) {
    const r = recordatorios.parsear(texto, ahoraMs);
    if (!r) return null;
    listaRecordatorios.push(r);
    return recordatorios.confirmacion(r);
}

function revisarRecordatorios() {
    const { listos, pendientes } = recordatorios.vencidos(listaRecordatorios, Date.now());
    listaRecordatorios = pendientes;
    for (const r of listos) {
        const ventana = deps.ventana();
        if (ventana && !ventana.isDestroyed()) {
            ventana.show();
            // Al centro de la pantalla: una alarma encarnada no se ignora.
            const area = screen.getDisplayMatching(ventana.getBounds()).workArea;
            const b = ventana.getBounds();
            moverSuave(ventana, {
                x: Math.round(area.x + (area.width - b.width) / 2),
                y: Math.round(area.y + (area.height - b.height) / 2)
            }, 700);
        }
        deps.enMotor('if (window.reaccionarAviso) window.reaccionarAviso("recordatorio")');
        deps.decir('¡Oye! Me pediste que te recuerde: ' + r.texto);
    }
}

module.exports = { activar, desactivar, estaActiva, procesarMensaje, moverSuave, MOVER_COLA_MS,
    _latido: () => latido() };
