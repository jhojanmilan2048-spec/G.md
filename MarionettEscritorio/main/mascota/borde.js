/**
 * C4 (investigación de compañía): ESCONDERSE AL BORDE.
 * La lección de Desktop Mate: si arrastras el avatar al borde de la
 * pantalla y te alejas, ella se oculta; el cursor cerca de ESE mismo
 * borde la devuelve. Modo concentración sin menús.
 *
 * Módulo puro (sin Electron): recibe rectángulos y puntos y decide.
 * Determinismo: mismas entradas = misma decisión; cero azar.
 *
 * Reglas:
 *  - Ocultar solo si el rect está en la banda del borde (margen px) Y el
 *    cursor ya NO está sobre la ventana (evita el parpadeo durante el
 *    arrastre: la barra es zona de arrastre nativa).
 *  - Mostrar solo si el cursor vuelve a la banda del borde guardado.
 *  - Una ventana oculta a mano (botón) no tiene borde guardado: jamás
 *    la regresa este módulo.
 */
'use strict';

const MARGEN_BORDE = 8;    // px de banda del borde para ocultarse
const RADIO_MUESTRA = 90;  // px de proximidad del cursor para reaparecer
const GRACIA_TRAS_ACTIVAR = 5000; // ms: tras activarla a mano, no se esconde

/**
 * Forma del rectángulo: Electron entrega {width,height} (getBounds y
 * workArea) y los tests usan {ancho,alto}. Normaliza EN LA ENTRADA para
 * que la lógica nunca vea undefined (el bug de noviembre: NaN silencioso
 * que dejaba «no se puede activar»).
 */
function aRect(r) {
    if (!r || typeof r !== 'object') return null;
    const x = Number(r.x), y = Number(r.y);
    const ancho = Number(typeof r.ancho === 'number' ? r.ancho : r.width);
    const alto = Number(typeof r.alto === 'number' ? r.alto : r.height);
    // ADVERSARIAL: cualquier NaN/undefined → null: geometría corrupta
    // JAMÁS decide un ocultamiento.
    if (![x, y, ancho, alto].every(Number.isFinite)) return null;
    // M1: rectángulo degenerado (ancho/alto <= 0) tampoco decide.
    if (ancho <= 0 || alto <= 0) return null;
    return { x, y, ancho, alto };
}

/** Borde más cercano del área de trabajo: {borde, gap}. */
function bordeMasCercano(rect, area) {
    const gaps = [
        { borde: 'izquierdo', gap: rect.x - area.x },
        { borde: 'derecho', gap: (area.x + area.ancho) - (rect.x + rect.ancho) },
        { borde: 'superior', gap: rect.y - area.y },
        { borde: 'inferior', gap: (area.y + area.alto) - (rect.y + rect.alto) }
    ];
    gaps.sort((a, b) => a.gap - b.gap);
    return gaps[0];
}

function puntoEnRect(p, rect, margen) {
    return p.x >= rect.x - margen && p.x <= rect.x + rect.ancho + margen &&
        p.y >= rect.y - margen && p.y <= rect.y + rect.alto + margen;
}

/**
 * @param {{x,y,ancho,alto}} rect   bounds de la ventana
 * @param {{x,y,ancho,alto}} area   workArea del display
 * @param {{x,y}} cursor            punto del cursor
 * @returns {'izquierdo'|'derecho'|'superior'|'inferior'|null}
 */
/**
 * ¿El cursor está en la banda de reaparición de ESE borde? Compartida por
 * mostrar y ocultar: así las dos decisiones quedan MUTUAMENTE EXCLUYENTES
 * por construcción (E22 — anti-parpadeo).
 */
function cursorEnBorde(borde, areaEntrada, cursor, radio) {
    const a = aRect(areaEntrada);
    if (!a) return false;
    if (!cursor || typeof cursor !== 'object') return false;
    const x = Number(cursor.x), y = Number(cursor.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const dentroDeTramo = (v, inicio, largo) => v >= inicio - radio && v <= inicio + largo + radio;
    switch (borde) {
        case 'izquierdo': return (x - a.x) <= radio && dentroDeTramo(y, a.y, a.alto);
        case 'derecho': return ((a.x + a.ancho) - x) <= radio && dentroDeTramo(y, a.y, a.alto);
        case 'superior': return (y - a.y) <= radio && dentroDeTramo(x, a.x, a.ancho);
        case 'inferior': return ((a.y + a.alto) - y) <= radio && dentroDeTramo(x, a.x, a.ancho);
        default: return false;
    }
}

function decidirOcultar(rectEntrada, areaEntrada, cursor, op) {
    const rect = aRect(rectEntrada);
    const area = aRect(areaEntrada);
    if (!rect || !area) return null;   // geometría corrupta → no decide
    // M1: cursor ausente o con NaN → no decide (antes: TypeError en
    // puntoEnRect, o decidía con coordenadas inválidas).
    if (!cursor || typeof cursor !== 'object') return null;
    const cx = Number(cursor.x), cy = Number(cursor.y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const punto = { x: cx, y: cy };
    const o = op || {};
    const margen = typeof o.margen === 'number' ? o.margen : MARGEN_BORDE;
    const radio = typeof o.radio === 'number' ? o.radio : RADIO_MUESTRA;
    const { borde, gap } = bordeMasCercano(rect, area);
    if (gap > margen) return null;                 // lejos del borde
    if (puntoEnRect(punto, rect, margen)) return null; // aún lo tiene agarrado
    // E22 — ANTI-PARPADEO: si el cursor está en la banda donde MOSTRARÍA,
    // ocultar solo provoca el show del siguiente tick (y otro hide al
    // siguiente): bucle de 400 ms. Mientras el cursor esté ahí, no se
    // oculta; al alejarse, la lógica normal vuelve a regir.
    if (cursorEnBorde(borde, area, punto, radio)) return null;
    return borde;
}

/**
 * ¿El cursor está en la banda del borde donde se ocultó?
 * @param {{x,y}} cursor
 * @param {{borde:string, area:object}|null} estado
 */
function decidirMostrar(cursor, estado, op) {
    if (!estado || !estado.borde || !estado.area) return false;
    const radio = typeof op === 'object' && op && typeof op.radio === 'number'
        ? op.radio : RADIO_MUESTRA;
    return cursorEnBorde(estado.borde, estado.area, cursor, radio);
}

/**
 * Seguridad del tick de ocultamiento (bug v0.50.3):
 *  - Si NUNCA se movió esta sesión, la ventana no se esconde sola (un
 *    arranque con la geometría guardada junto al borde no debe autodestruirse).
 *  - Si acabas de activarla (bandeja / segunda instancia), hay gracia:
 *    no vuelve a esconderse en GRACIA_TRAS_ACTIVAR ms.
 */
function puedeOcultar(datos) {
    const d = datos || {};
    if (typeof d.graciaHasta === 'number' && d.ahoraMs < d.graciaHasta) return false;
    if (!d.movidaMs) return false;
    return true;
}

/**
 * E25 — ¿qué pasa con la movida tras un evento de move/resize?
 *  - Mientras la RUEDA ajusta el tamaño (A6): no toca la movida previa
 *    y jamás arma desde frío.
 *  - Mientras la MASCOTA camina sola (paseo/alarma): DESARMA — la
 *    ventana no puede esconderse «sola» por haberse caminado hasta el
 *    borde (bug de los 6–8 s: paseo → setPosition → movida armada →
 *    gap ≤ 8 px → hide).
 *  - Evento normal con bounds distintos: arma (usuario de verdad).
 * Puro y testeable: mismas entradas = misma decisión.
 */
function movidaTrasEvento(d) {
    const s = d || {};
    const ahoraMs = Number(s.ahoraMs);
    const movidaMs = Number(s.movidaMs) || 0;
    if (!Number.isFinite(ahoraMs)) return movidaMs;
    if (Number.isFinite(s.ruedaHastaMs) && ahoraMs < s.ruedaHastaMs) return movidaMs;
    if (Number.isFinite(s.internaHastaMs) && ahoraMs < s.internaHastaMs) return 0;
    return s.cambioBounds ? ahoraMs : movidaMs;
}

module.exports = { decidirOcultar, decidirMostrar, cursorEnBorde, bordeMasCercano, puedeOcultar,
    movidaTrasEvento, MARGEN_BORDE, RADIO_MUESTRA, GRACIA_TRAS_ACTIVAR };
