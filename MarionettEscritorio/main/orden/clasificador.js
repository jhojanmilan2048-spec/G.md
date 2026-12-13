/**
 * Clasificación determinista: extensión → categoría → carpeta destino.
 * Porte fiel de ClasificadorArchivos.kt (1.29), adaptado a Windows:
 * los instaladores ahora son .exe/.msi además de los .apk del teléfono.
 *
 * Gemma/renombrado llegará con la fase E5 (Ollama); esta clase nunca
 * decide nombres, solo carpetas. Módulo puro: probado con node --test.
 */
'use strict';

const CATEGORIAS = Object.freeze({
    IMAGEN: 'Marionett/Ordenado/Imágenes',
    VIDEO: 'Marionett/Ordenado/Vídeos',
    AUDIO: 'Marionett/Ordenado/Audio',
    DOCUMENTO: 'Marionett/Ordenado/Documentos',
    INSTALADOR: 'Marionett/Ordenado/Instaladores',
    COMPRIMIDO: 'Marionett/Ordenado/Comprimidos',
    OTRO: 'Marionett/Ordenado/Otros'
});

const IMAGENES = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'svg']);
const VIDEOS = new Set(['mp4', 'mkv', 'avi', 'mov', 'webm', '3gp', 'm4v', 'ts']);
const AUDIOS = new Set(['mp3', 'wav', 'ogg', 'opus', 'flac', 'aac', 'm4a', 'mid', 'amr']);
const DOCUMENTOS = new Set([
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
    'txt', 'md', 'csv', 'odt', 'ods', 'odp', 'rtf', 'epub'
]);
/** En la PC los instaladores son .exe/.msi/.msix; los .apk se conservan por si guarda APKs. */
const INSTALADORES = new Set(['exe', 'msi', 'msix', 'appx', 'apk', 'apks', 'xapk', 'apkm', 'obb']);
const COMPRIMIDOS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso']);

/** Basura en cuanto se enfría: temporales y descargas rotas. */
const BASURA = new Set(['tmp', 'part', 'crdownload', 'partial', 'download', 'temp']);

/** Un archivo vacío con más de esta edad se considera basura. */
const EDAD_BASURA_MS = 3 * 24 * 60 * 60 * 1000; // 3 días

/** Edad mínima para tocar un archivo: uno recién modificado puede estar en uso. */
const EDAD_MINIMA_MS = 60 * 60 * 1000; // 1 hora

function categoriaDe(extension) {
    const ext = String(extension || '').toLowerCase();
    if (IMAGENES.has(ext)) return 'IMAGEN';
    if (VIDEOS.has(ext)) return 'VIDEO';
    if (AUDIOS.has(ext)) return 'AUDIO';
    if (DOCUMENTOS.has(ext)) return 'DOCUMENTO';
    if (INSTALADORES.has(ext)) return 'INSTALADOR';
    if (COMPRIMIDOS.has(ext)) return 'COMPRIMIDO';
    return 'OTRO';
}

function carpetaDeCategoria(categoria) {
    return CATEGORIAS[categoria] || CATEGORIAS.OTRO;
}

/**
 * ¿Es basura? Temporales/descargas rotas siempre; archivos de 0 bytes solo
 * si llevan fríos más de EDAD_BASURA_MS (uno nuevo puede estar bajándose).
 */
function esBasura(archivo, ahoraMs) {
    const ext = String(archivo.extension || '').toLowerCase();
    if (BASURA.has(ext)) return true;
    if (archivo.tamanoBytes === 0 && ahoraMs - archivo.modificadoEpochMs > EDAD_BASURA_MS) return true;
    return false;
}

const contenido = require('./contenido');

/**
 * Categoría REAL del archivo: el contenido manda, la extensión es plan B.
 * @param {Buffer|null} cabecera primeros bytes (null = no se pudo leer).
 */
function categoriaReal(archivo, cabecera) {
    const porContenido = contenido.detectar(cabecera, archivo.extension);
    if (porContenido) return porContenido;
    return categoriaDe(archivo.extension);
}

/** Carpeta destino relativa, con subcarpeta año-mes para no crear otro desorden. */
function destinoDe(archivo, anoMes, categoria) {
    return carpetaDeCategoria(categoria || categoriaDe(archivo.extension)) + '/' + anoMes;
}

module.exports = {
    CATEGORIAS, EDAD_BASURA_MS, EDAD_MINIMA_MS,
    categoriaDe, categoriaReal, carpetaDeCategoria, esBasura, destinoDe
};
