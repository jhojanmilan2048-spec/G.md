/**
 * Biblioteca de animaciones `.vrma` del usuario en el escritorio.
 *
 * Igual que en Android: el pack de animaciones lo aporta el usuario y la
 * app NUNCA lo redistribuye. Aquí solo se copian los `.vrma` que él elija
 * a la carpeta de datos (`<userData>/animaciones/`) y se listan para que
 * el motor los cargue mediante el protocolo local `clips://`.
 *
 * Módulo puro Node (sin Electron) para poder probarlo con node --test.
 */
'use strict';

const fs = require('fs');
const path = require('path');

/** Carpeta donde viven los clips importados dentro de `dirDatos`. */
function carpetaAnimaciones(dirDatos) {
    return path.join(dirDatos, 'animaciones');
}

/**
 * Copia a la biblioteca los `.vrma` de las rutas dadas (archivos o carpetas;
 * las carpetas se recorren un solo nivel, suficiente para un pack descomprimido).
 *
 * @returns {{importados: string[], omitidos: string[]}} nombres copiados y
 *          entradas ignoradas (extensión distinta o duplicado exacto de nombre).
 */
function importarRutas(dirDatos, rutas) {
    const destino = carpetaAnimaciones(dirDatos);
    fs.mkdirSync(destino, { recursive: true });
    const importados = [];
    const omitidos = [];
    for (const ruta of rutas || []) {
        for (const archivo of expandirRuta(ruta)) {
            const nombre = path.basename(archivo);
            if (!nombre.toLowerCase().endsWith('.vrma')) { omitidos.push(nombre); continue; }
            const destinoArchivo = path.join(destino, nombre);
            if (fs.existsSync(destinoArchivo)) { omitidos.push(nombre); continue; }
            fs.copyFileSync(archivo, destinoArchivo);
            importados.push(nombre);
        }
    }
    return { importados, omitidos };
}

/** Si la ruta es carpeta devuelve sus archivos (1 nivel); si es archivo, ella misma. */
function expandirRuta(ruta) {
    try {
        const info = fs.statSync(ruta);
        if (info.isDirectory()) {
            return fs.readdirSync(ruta)
                .map((nombre) => path.join(ruta, nombre))
                .filter((hijo) => { try { return fs.statSync(hijo).isFile(); } catch (_e) { return false; } });
        }
        return [info.isFile() ? ruta : null].filter(Boolean);
    } catch (_e) {
        return [];
    }
}

/** Lista los clips disponibles, ordenados alfabéticamente. */
function listarClips(dirDatos) {
    try {
        return fs.readdirSync(carpetaAnimaciones(dirDatos))
            .filter((nombre) => nombre.toLowerCase().endsWith('.vrma'))
            .sort((a, b) => a.localeCompare(b, 'es'));
    } catch (_e) {
        return [];
    }
}

/**
 * Resuelve un nombre de clip pedido por `clips://<nombre>` a su ruta real,
 * negándose a salir de la biblioteca (sin `..`, sin rutas absolutas).
 * @returns {string|null} ruta absoluta o null si el nombre es sospechoso.
 */
function resolverClip(dirDatos, nombre) {
    const limpio = path.basename(decodeURIComponent(nombre || ''));
    if (!limpio.toLowerCase().endsWith('.vrma')) return null;
    const ruta = path.join(carpetaAnimaciones(dirDatos), limpio);
    return fs.existsSync(ruta) ? ruta : null;
}

module.exports = { carpetaAnimaciones, importarRutas, listarClips, resolverClip };
