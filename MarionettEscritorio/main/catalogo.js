/**
 * Catálogo de animaciones para el motor del avatar.
 *
 * Réplica fiel de la clasificación de VrmaLibrary.kt (Android): el motor
 * separa los «Reposos» (los hace solo, con su vida propia y su ánimo) del
 * resto (bailes, saludos…, que se lanzan a pedido). La clasificación es por
 * nombre de archivo, con la misma precedencia que en el teléfono:
 * los saludos mandan aunque el archivo se llame «Idle16_WaveHands».
 *
 * Módulo puro Node: probado con node --test.
 */
'use strict';

/** Misma tabla y precedencia que VrmaLibrary.categoria(). */
function categoria(nombre) {
    const n = String(nombre || '').toLowerCase();
    if (n.includes('dance')) return 'Bailes';
    if (n.includes('greet') || n.includes('wave') || n.includes('bow') || n.includes('curtsy')) return 'Saludos';
    if (n.includes('idle') || n.includes('breath')) return 'Reposos';
    if (n.includes('sit') || n.includes('lying') || n.includes('lazy')) return 'Sentarse';
    if (n.includes('combat')) return 'Acciones';
    if (n.includes('tutorial')) return 'Explicación';
    return 'Otros';
}

/** Nombre legible: "Dance50-boombastic.vrma" → "Dance50 boombastic". */
function etiqueta(nombreArchivo) {
    const sinExtension = String(nombreArchivo || '').replace(/\.vrma$/i, '');
    const texto = sinExtension.replace(/[-_]/g, ' ').trim();
    return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : '';
}

/**
 * Construye el catálogo que espera `window.setCatalogoAnimaciones`:
 * lista de { ruta, nombre, categoria } donde la ruta usa el protocolo
 * local `clips://` (el nombre va codificado por si trae espacios o tildes).
 */
function construirCatalogo(nombresDeArchivo) {
    return (nombresDeArchivo || []).map((archivo) => ({
        ruta: 'clips://' + encodeURIComponent(archivo),
        nombre: etiqueta(archivo),
        categoria: categoria(archivo)
    }));
}

module.exports = { categoria, etiqueta, construirCatalogo };
