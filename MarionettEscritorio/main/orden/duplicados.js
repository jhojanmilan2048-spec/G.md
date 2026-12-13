/**
 * Duplicados exactos, por contenido — nunca por nombre.
 * Porte fiel de DetectorDuplicados.kt (1.29).
 *
 * Dos pasadas baratas: agrupa por tamaño (archivos de distinto tamaño no
 * pueden ser iguales) y solo hashea dentro de los grupos repetidos. El
 * hasher se inyecta: en la app es SHA-256 del archivo; en pruebas, una
 * función cualquiera — por eso el módulo es puro y testeable.
 */
'use strict';

/**
 * @param {Array<{ruta,nombre,tamanoBytes,modificadoEpochMs}>} archivos
 * @param {(archivo)=>string|null} hasher hash hex del contenido, o null si
 *        no se pudo leer (ese archivo queda fuera: ante la duda, no se toca).
 * @returns {Array<{original, copias:Array}>} el original es el más antiguo.
 */
function encontrar(archivos, hasher) {
    const porTamano = new Map();
    for (const archivo of archivos) {
        if (!archivo || archivo.tamanoBytes <= 0) continue;
        const lista = porTamano.get(archivo.tamanoBytes) || [];
        lista.push(archivo);
        porTamano.set(archivo.tamanoBytes, lista);
    }

    const grupos = [];
    for (const mismoTamano of porTamano.values()) {
        if (mismoTamano.length < 2) continue;
        const porHash = new Map();
        for (const archivo of mismoTamano) {
            const hash = hasher(archivo);
            if (!hash) continue;
            const lista = porHash.get(hash) || [];
            lista.push(archivo);
            porHash.set(hash, lista);
        }
        for (const iguales of porHash.values()) {
            if (iguales.length < 2) continue;
            const porAntiguedad = [...iguales].sort((a, b) =>
                (a.modificadoEpochMs - b.modificadoEpochMs) || a.ruta.localeCompare(b.ruta));
            grupos.push({ original: porAntiguedad[0], copias: porAntiguedad.slice(1) });
        }
    }
    return grupos.sort((a, b) => a.original.ruta.localeCompare(b.original.ruta));
}

module.exports = { encontrar };
