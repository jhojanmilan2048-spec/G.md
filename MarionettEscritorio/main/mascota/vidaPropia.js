/**
 * La vida propia de Marionett en el escritorio — el cerebro de la mascota.
 *
 * Puro y determinista: recibe un contexto (dónde está el cursor, qué tan
 * rápido se mueve, cuánto llevas sin tocar la PC, dónde está su ventana,
 * el azar inyectado) y decide UNA acción. Quien la ejecuta (mascota.js)
 * es otro; por eso esto se puede probar al milímetro con node --test.
 *
 * Estados: despierta | dormida | posada
 * Acciones: nada | pasear | perseguir | posarse | dormir | despertar | volver
 *
 * Intensidades (el dial de autonomía que pidió el usuario «mil veces
 * superior al teléfono»):
 *   tranquila → se mueve poco, no persigue.
 *   juguetona → pasea y persigue de vez en cuando.
 *   salvaje   → vive su vida: pasea seguido, persigue, se trepa a ventanas.
 */
'use strict';

/** Umbral de velocidad del cursor para que le den ganas de perseguirlo (px/s). */
const CURSOR_RAPIDO_PXS = 900;
/** Sin actividad del usuario durante esto, se duerme. */
const MS_PARA_DORMIR = 5 * 60 * 1000;
/** Tamaño del paso de paseo como fracción del área de trabajo. */
const PASO_PASEO = 0.35;

const PROBABILIDADES = Object.freeze({
    tranquila: { pasear: 0.04, posarse: 0.00, perseguir: false },
    juguetona: { pasear: 0.10, posarse: 0.05, perseguir: true },
    salvaje:   { pasear: 0.22, posarse: 0.12, perseguir: true }
});

/**
 * @param {string} estado  'despierta' | 'dormida' | 'posada'
 * @param {object} ctx {
 *   cursorVelocidadPxS, msSinActividadUsuario, msDesdeUltimaAccion,
 *   ventana: {x,y,ancho,alto}, areaTrabajo: {x,y,ancho,alto},
 *   cursor: {x,y}, ventanaActiva: null|{x,y,ancho,alto,titulo},
 *   intensidad: 'tranquila'|'juguetona'|'salvaje',
 *   aleatorio: 0..1 (inyectado)
 * }
 * @returns {{accion:string, destino?:{x,y}, estado:string}}
 */
function decidir(estado, ctx) {
    const p = PROBABILIDADES[ctx.intensidad] || PROBABILIDADES.juguetona;

    // 1) Sueño y despertar mandan sobre todo lo demás.
    if (estado !== 'dormida' && ctx.msSinActividadUsuario >= MS_PARA_DORMIR) {
        return { accion: 'dormir', estado: 'dormida' };
    }
    if (estado === 'dormida') {
        if (ctx.msSinActividadUsuario < 2000) return { accion: 'despertar', estado: 'despierta' };
        return { accion: 'nada', estado: 'dormida' };
    }

    // 2) Un cursor frenético despierta a la cazadora (si su carácter da).
    if (p.perseguir && ctx.cursorVelocidadPxS >= CURSOR_RAPIDO_PXS) {
        return {
            accion: 'perseguir',
            destino: haciaElCursor(ctx),
            estado: 'despierta'
        };
    }

    // 3) Si está posada, de vez en cuando baja a pasear.
    if (estado === 'posada') {
        if (ctx.aleatorio < p.pasear) {
            return { accion: 'volver', destino: paseoAleatorio(ctx), estado: 'despierta' };
        }
        return { accion: 'nada', estado: 'posada' };
    }

    // 4) Treparse a la ventana activa (solo si hay una y no es la suya).
    if (ctx.ventanaActiva && ctx.aleatorio < p.posarse) {
        return {
            accion: 'posarse',
            destino: bordeDeVentana(ctx.ventanaActiva, ctx.ventana, ctx.areaTrabajo),
            estado: 'posada'
        };
    }

    // 5) Paseo espontáneo.
    if (ctx.aleatorio < p.pasear + p.posarse) {
        return { accion: 'pasear', destino: paseoAleatorio(ctx), estado: 'despierta' };
    }

    return { accion: 'nada', estado };
}

/** Punto cerca del cursor, sin salirse del área de trabajo. */
function haciaElCursor(ctx) {
    const destinoX = ctx.cursor.x - ctx.ventana.ancho / 2;
    const destinoY = ctx.cursor.y - ctx.ventana.alto * 0.6; // que lo mire desde arriba
    return sujetar({ x: destinoX, y: destinoY }, ctx.ventana, ctx.areaTrabajo);
}

/** Da un paso aleatorio alrededor de donde está, dentro del área. */
function paseoAleatorio(ctx) {
    const a = ctx.areaTrabajo;
    const pasoX = (ctx.aleatorio * 2 - 1) * a.ancho * PASO_PASEO;
    // segundo "azar" derivado, para no pedir dos números: detalle de diseño
    const pasoY = ((ctx.aleatorio * 7919) % 1 * 2 - 1) * a.alto * PASO_PASEO * 0.5;
    return sujetar({ x: ctx.ventana.x + pasoX, y: ctx.ventana.y + pasoY }, ctx.ventana, ctx.areaTrabajo);
}

/** Esquina superior derecha de la ventana activa, con los pies en su título. */
function bordeDeVentana(activa, ventana, area) {
    const x = activa.x + activa.ancho - ventana.ancho - 24;
    const y = activa.y - ventana.alto + 56;   // leve solape: sentada en el borde
    return sujetar({ x, y }, ventana, area);
}

/** Nunca fuera del área de trabajo visible. */
function sujetar(punto, ventana, area) {
    return {
        x: Math.round(Math.max(area.x, Math.min(punto.x, area.x + area.ancho - ventana.ancho))),
        y: Math.round(Math.max(area.y, Math.min(punto.y, area.y + area.alto - ventana.alto)))
    };
}

module.exports = {
    decidir, sujetar, bordeDeVentana,
    CURSOR_RAPIDO_PXS, MS_PARA_DORMIR, PROBABILIDADES
};
