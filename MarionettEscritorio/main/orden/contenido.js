/**
 * Detección de tipo por CONTENIDO (firmas mágicas), no por nombre.
 *
 * El pedido del usuario: «quiero que analice el archivo: si es un audio,
 * lo organice en esa categoría, igual para todo». Un MP3 renombrado a
 * .txt, un archivo sin extensión o un .dat que es una foto deben ir a su
 * categoría REAL. Regla: el contenido manda; la extensión es el plan B.
 *
 * Módulo puro: recibe un Buffer con la cabecera (primeros KB) y decide.
 */
'use strict';

/** ¿El buffer empieza con estos bytes (en el offset dado)? */
function empiezaCon(buffer, bytes, offset = 0) {
    if (!buffer || buffer.length < offset + bytes.length) return false;
    for (let i = 0; i < bytes.length; i++) {
        if (buffer[offset + i] !== bytes[i]) return false;
    }
    return true;
}

function ascii(buffer, desde, hasta) {
    return buffer ? buffer.slice(desde, hasta).toString('latin1') : '';
}

/** ¿El contenido parece texto plano legible? (plan C para documentos) */
function pareceTexto(buffer) {
    if (!buffer || buffer.length === 0) return false;
    const muestra = buffer.slice(0, 512);
    let legibles = 0;
    for (const b of muestra) {
        if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 128) legibles++;
        if (b === 0) return false;   // un NUL delata binario
    }
    return legibles / muestra.length > 0.95;
}

/**
 * Detecta la categoría por los bytes. Devuelve una categoría del
 * clasificador ('IMAGEN', 'AUDIO'…) o null si la firma no se reconoce.
 * @param {Buffer} cabecera primeros bytes del archivo (ideal ≥16 KB para ZIP).
 * @param {string} extension extensión declarada (solo para desempatar ZIP/CFBF).
 */
function detectar(cabecera, extension) {
    if (!cabecera || cabecera.length < 4) return null;
    const ext = String(extension || '').toLowerCase();

    // --- Imágenes -----------------------------------------------------
    if (empiezaCon(cabecera, [0xFF, 0xD8, 0xFF])) return 'IMAGEN';                    // JPEG
    if (empiezaCon(cabecera, [0x89, 0x50, 0x4E, 0x47])) return 'IMAGEN';              // PNG
    if (ascii(cabecera, 0, 4) === 'GIF8') return 'IMAGEN';                            // GIF
    if (ascii(cabecera, 0, 4) === 'RIFF' && ascii(cabecera, 8, 12) === 'WEBP') return 'IMAGEN';
    if (ascii(cabecera, 0, 2) === 'BM' && cabecera.length > 14) return 'IMAGEN';      // BMP

    // --- Audio ----------------------------------------------------------
    if (ascii(cabecera, 0, 3) === 'ID3') return 'AUDIO';                              // MP3 con tags
    if (cabecera[0] === 0xFF && (cabecera[1] & 0xE0) === 0xE0) return 'AUDIO';        // MP3 frame sync
    if (ascii(cabecera, 0, 4) === 'RIFF' && ascii(cabecera, 8, 12) === 'WAVE') return 'AUDIO';
    if (ascii(cabecera, 0, 4) === 'OggS') return 'AUDIO';                             // OGG/Opus
    if (ascii(cabecera, 0, 4) === 'fLaC') return 'AUDIO';                             // FLAC

    // --- Familia MP4 (ftyp): el brand decide audio/video/imagen ---------
    if (ascii(cabecera, 4, 8) === 'ftyp') {
        const marca = ascii(cabecera, 8, 12);
        if (marca.startsWith('M4A')) return 'AUDIO';
        if (marca.startsWith('hei') || marca.startsWith('mif')) return 'IMAGEN';      // HEIC
        return 'VIDEO';                                                                // isom/mp42/avc1…
    }
    if (empiezaCon(cabecera, [0x1A, 0x45, 0xDF, 0xA3])) return 'VIDEO';               // MKV/WebM
    if (ascii(cabecera, 0, 4) === 'RIFF' && ascii(cabecera, 8, 12) === 'AVI ') return 'VIDEO';

    // --- Documentos -------------------------------------------------------
    if (ascii(cabecera, 0, 4) === '%PDF') return 'DOCUMENTO';

    // --- ZIP y disfraces (docx/xlsx/pptx/apk son ZIPs por dentro) ---------
    if (ascii(cabecera, 0, 2) === 'PK') {
        const tripa = ascii(cabecera, 0, Math.min(cabecera.length, 16384));
        if (tripa.includes('word/')) return 'DOCUMENTO';                              // .docx
        if (tripa.includes('xl/')) return 'DOCUMENTO';                                // .xlsx
        if (tripa.includes('ppt/')) return 'DOCUMENTO';                               // .pptx
        if (tripa.includes('AndroidManifest.xml')) return 'INSTALADOR';               // .apk
        return 'COMPRIMIDO';
    }

    // --- Comprimidos e instaladores -----------------------------------------
    if (ascii(cabecera, 0, 4) === 'Rar!') return 'COMPRIMIDO';
    if (empiezaCon(cabecera, [0x37, 0x7A, 0xBC, 0xAF])) return 'COMPRIMIDO';          // 7z
    if (empiezaCon(cabecera, [0x1F, 0x8B])) return 'COMPRIMIDO';                      // gzip
    if (empiezaCon(cabecera, [0xFD, 0x37, 0x7A, 0x58, 0x5A])) return 'COMPRIMIDO';    // xz
    if (ascii(cabecera, 0, 2) === 'MZ') return 'INSTALADOR';                          // EXE/DLL
    if (empiezaCon(cabecera, [0xD0, 0xCF, 0x11, 0xE0])) {                             // CFBF:
        // .msi comparte firma con .doc/.xls viejos: la extensión desempata.
        if (['doc', 'xls', 'ppt'].includes(ext)) return 'DOCUMENTO';
        return 'INSTALADOR';
    }

    // --- SVG y texto plano ----------------------------------------------------
    const inicio = ascii(cabecera, 0, 256).trimStart().toLowerCase();
    if (inicio.startsWith('<svg') || (inicio.startsWith('<?xml') && inicio.includes('<svg'))) return 'IMAGEN';
    if (pareceTexto(cabecera)) return 'DOCUMENTO';

    return null;   // firma desconocida: que decida la extensión
}

module.exports = { detectar, pareceTexto };
