/**
 * El cerebro determinista del Ordenador de PC: convierte lo que vio el
 * escáner en un plan de acciones. Porte de PlanificadorDeOrden.kt (1.29),
 * sin la parte de residuos de apps (eso era de Android; en Windows los
 * restos de programas son terreno peligroso y quedan fuera por diseño).
 *
 * Prioridades (un archivo cae en la primera que aplique):
 *   1. Basura (temporales, descargas rotas, vacíos fríos) → papelera.
 *   2. Duplicado exacto de otro → papelera (el original no se toca).
 *   3. Archivo suelto en zona de desorden → mover a su carpeta por categoría.
 *
 * Regla de oro: el plan NUNCA contiene un borrado directo. Todo lo que
 * sobra va a `Marionett/Papelera/<fecha>/` y vive ahí 30 días.
 * Módulo puro: ni toca disco ni conoce Electron; el hash se inyecta.
 */
'use strict';

const clasificador = require('./clasificador');

const TIPO = Object.freeze({
    MOVER: 'MOVER',
    CUARENTENA_DUPLICADO: 'CUARENTENA_DUPLICADO',
    CUARENTENA_BASURA: 'CUARENTENA_BASURA'
});

const duplicados = require('./duplicados');

/**
 * @param {Array} archivos        lo que vio el escáner (rutas absolutas, con /).
 * @param {string} raizDestino    raíz donde cuelga Marionett/ (p. ej. C:/Users/X).
 * @param {string} papeleraDelDia ruta absoluta de la papelera de hoy.
 * @param {number} ahoraMs        reloj inyectado (determinismo en pruebas).
 * @param {(archivo)=>string|null} hasher
 * @param {(archivo)=>Buffer|null} [lectorCabecera] primeros bytes del archivo,
 *        para clasificar por CONTENIDO (el contenido manda sobre la extensión).
 */
function construir(archivos, raizDestino, papeleraDelDia, ahoraMs, hasher, lectorCabecera) {
    const leerCabecera = lectorCabecera || (() => null);
    const acciones = [];
    const yaDecididos = new Set();

    // 1) Basura: temporales y vacíos fríos.
    for (const archivo of archivos) {
        if (!clasificador.esBasura(archivo, ahoraMs)) continue;
        acciones.push({
            tipo: TIPO.CUARENTENA_BASURA,
            origen: archivo.ruta,
            destino: papeleraDelDia + '/' + archivo.nombre,
            motivo: archivo.tamanoBytes === 0 ? 'archivo vacío desde hace días'
                                              : 'temporal o descarga incompleta',
            bytes: archivo.tamanoBytes
        });
        yaDecididos.add(archivo.ruta);
    }

    // 2) Duplicados exactos entre lo que queda.
    const vivos = archivos.filter((a) => !yaDecididos.has(a.ruta));
    for (const grupo of duplicados.encontrar(vivos, hasher)) {
        for (const copia of grupo.copias) {
            acciones.push({
                tipo: TIPO.CUARENTENA_DUPLICADO,
                origen: copia.ruta,
                destino: papeleraDelDia + '/' + copia.nombre,
                motivo: 'idéntico a ' + grupo.original.nombre,
                bytes: copia.tamanoBytes
            });
            yaDecididos.add(copia.ruta);
        }
    }

    // 3) Los demás: a su carpeta por categoría REAL (contenido > extensión)
    //    y año-mes.
    for (const archivo of archivos) {
        if (yaDecididos.has(archivo.ruta)) continue;
        const categoria = clasificador.categoriaReal(archivo, leerCabecera(archivo));
        const anoMes = anoMesDe(archivo.modificadoEpochMs);
        const destino = raizDestino + '/' + clasificador.destinoDe(archivo, anoMes, categoria) + '/' + archivo.nombre;
        if (destino !== archivo.ruta) {
            const discrepa = categoria !== clasificador.categoriaDe(archivo.extension);
            acciones.push({
                tipo: TIPO.MOVER,
                origen: archivo.ruta,
                destino,
                motivo: 'archivar ' + categoria.toLowerCase() + ' de ' + archivo.zona +
                        (discrepa ? ' (detectado por contenido, el nombre engañaba)' : ''),
                bytes: archivo.tamanoBytes
            });
        }
    }

    return { acciones };
}

/** "2026-11" a partir de epoch ms (mes de la fecha de modificación). */
function anoMesDe(epochMs) {
    const fecha = new Date(epochMs);
    return fecha.getFullYear() + '-' + String(fecha.getMonth() + 1).padStart(2, '0');
}

/** Resumen en una frase, listo para la burbuja del chat (como en el teléfono). */
function resumen(plan) {
    const acciones = plan.acciones || [];
    if (!acciones.length) return 'No encontré nada que ordenar: tu PC ya está en orden.';
    const cuenta = (tipo) => acciones.filter((a) => a.tipo === tipo).length;
    const movimientos = cuenta(TIPO.MOVER);
    const dup = cuenta(TIPO.CUARENTENA_DUPLICADO);
    const bas = cuenta(TIPO.CUARENTENA_BASURA);
    const partes = [];
    if (movimientos) partes.push(movimientos + ' para archivar por categoría');
    if (dup) partes.push(dup + ' duplicados a papelera');
    if (bas) partes.push(bas + ' temporales o rotos a papelera');
    const bytes = acciones
        .filter((a) => a.tipo !== TIPO.MOVER)
        .reduce((suma, a) => suma + (a.bytes || 0), 0);
    const mb = Math.floor(bytes / (1024 * 1024));
    return partes.join(', ') + (mb > 0 ? ' (~' + mb + ' MB recuperables)' : '');
}

module.exports = { TIPO, construir, anoMesDe, resumen };
