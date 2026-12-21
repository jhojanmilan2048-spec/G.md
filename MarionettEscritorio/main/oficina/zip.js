/**
 * E13a — EMPAQUETADOR ZIP mínimo y honesto (para fabricar .docx).
 *
 * Un .docx es un ZIP con XMLs adentro. Aquí NO comprimimos (método STORE):
 * los documentos pesan KBs, Word lo acepta igual de bien, y a cambio el
 * formato queda tan simple que las pruebas pueden desarmarlo byte a byte.
 * Cero dependencias, como toda la casa.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* CRC-32 (tabla clásica, polinomio 0xEDB88320)                        */
/* ------------------------------------------------------------------ */

const TABLA = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = TABLA[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

/* ------------------------------------------------------------------ */
/* Empaquetado (STORE, fecha fija para que el mismo doc dé los         */
/* mismos bytes: reproducible = testeable)                             */
/* ------------------------------------------------------------------ */

// 2026-01-01 00:00 en formato DOS (año desde 1980, mes 1..12, día 1..31).
const FECHA_DOS = ((2026 - 1980) << 9) | (1 << 5) | 1;
const HORA_DOS = 0;

function u16(n) { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xFFFF); return b; }
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; }

/**
 * entradas: [{ nombre: 'word/document.xml', datos: Buffer }] → Buffer ZIP.
 * Los nombres van en ASCII/UTF-8 tal cual (los de un docx son ASCII puros).
 */
function empaquetar(entradas) {
    const locales = [];
    const centrales = [];
    let desplazamiento = 0;

    for (const e of entradas) {
        // M9: ni ../ ni rutas absolutas dentro del ZIP (traversal).
        const limpio = String(e.nombre == null ? '' : e.nombre)
            .replace(/^[a-z]:/i, '')
            .replace(/\\/g, '/')
            .split('/')
            .filter((p) => p && p !== '.' && p !== '..')
            .join('/');
        const nombre = Buffer.from(limpio || 'archivo.bin', 'utf8');
        const datos = Buffer.isBuffer(e.datos) ? e.datos : Buffer.from(String(e.datos), 'utf8');
        const crc = crc32(datos);

        const local = Buffer.concat([
            u32(0x04034B50), u16(20), u16(0), u16(0),          // firma, versión, banderas, método STORE
            u16(HORA_DOS), u16(FECHA_DOS),
            u32(crc), u32(datos.length), u32(datos.length),
            u16(nombre.length), u16(0),
            nombre, datos
        ]);
        centrales.push(Buffer.concat([
            u32(0x02014B50), u16(20), u16(20), u16(0), u16(0), // firma, hecho-por, necesita, banderas, método
            u16(HORA_DOS), u16(FECHA_DOS),
            u32(crc), u32(datos.length), u32(datos.length),
            u16(nombre.length), u16(0), u16(0), u16(0), u16(0),
            u32(0), u32(desplazamiento),
            nombre
        ]));
        locales.push(local);
        desplazamiento += local.length;
    }

    const directorio = Buffer.concat(centrales);
    const fin = Buffer.concat([
        u32(0x06054B50), u16(0), u16(0),
        u16(entradas.length), u16(entradas.length),
        u32(directorio.length), u32(desplazamiento),
        u16(0)
    ]);
    return Buffer.concat([...locales, directorio, fin]);
}

module.exports = { empaquetar, crc32 };
