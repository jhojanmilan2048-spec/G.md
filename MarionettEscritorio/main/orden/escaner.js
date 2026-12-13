/**
 * Escáner de zonas de desorden en la PC.
 *
 * Mira SOLO el primer nivel de cada zona (Descargas, Escritorio…): las
 * subcarpetas son organización del usuario y no se tocan. Equivalente en
 * espíritu a EscanerDeAlmacenamiento.kt, con las vedas de Windows:
 *
 *  - ocultos y de sistema: desktop.ini, thumbs.db, .algo
 *  - accesos directos: .lnk y .url (¡el Escritorio vive de ellos!)
 *  - lo propio: cualquier ruta bajo Marionett/
 *  - archivos modificados hace menos de 1 hora (pueden estar en uso)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const clasificador = require('./clasificador');

const NOMBRES_VETADOS = new Set(['desktop.ini', 'thumbs.db', 'ntuser.dat']);
const EXTENSIONES_VETADAS = new Set(['lnk', 'url', 'ini', 'sys']);

/** Normaliza separadores a «/» para que el dominio sea idéntico en pruebas. */
function conBarras(ruta) {
    return String(ruta).split(path.sep).join('/');
}

/**
 * Escanea las zonas dadas y devuelve ArchivoEscaneado[] (rutas con «/»).
 * @param {string[]} zonas   rutas absolutas de carpetas a revisar.
 * @param {number} ahoraMs   reloj inyectado.
 */
function escanear(zonas, ahoraMs) {
    const archivos = [];
    for (const zona of zonas || []) {
        let nombres;
        try { nombres = fs.readdirSync(zona); } catch (_e) { continue; }
        const etiquetaZona = path.basename(zona);
        for (const nombre of nombres) {
            if (debeIgnorarse(nombre)) continue;
            const rutaCompleta = path.join(zona, nombre);
            let info;
            try { info = fs.statSync(rutaCompleta); } catch (_e) { continue; }
            if (!info.isFile()) continue;                                  // subcarpetas: jamás
            if (ahoraMs - info.mtimeMs < clasificador.EDAD_MINIMA_MS) continue; // muy caliente
            archivos.push({
                ruta: conBarras(rutaCompleta),
                nombre,
                extension: path.extname(nombre).replace('.', '').toLowerCase(),
                tamanoBytes: info.size,
                modificadoEpochMs: Math.floor(info.mtimeMs),
                zona: etiquetaZona
            });
        }
    }
    return archivos;
}

function debeIgnorarse(nombre) {
    const n = nombre.toLowerCase();
    if (n.startsWith('.') || n.startsWith('~$')) return true;   // ocultos / lock de Office
    if (NOMBRES_VETADOS.has(n)) return true;
    const ext = path.extname(n).replace('.', '');
    if (EXTENSIONES_VETADAS.has(ext)) return true;
    return false;
}

module.exports = { escanear, debeIgnorarse, conBarras };
