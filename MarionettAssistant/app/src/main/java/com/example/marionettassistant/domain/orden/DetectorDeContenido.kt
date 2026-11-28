package com.example.marionettassistant.domain.orden

/**
 * Detección de tipo por CONTENIDO (firmas mágicas), no por nombre (1.30).
 *
 * El pedido del usuario: «quiero que analice el archivo: si es un audio,
 * lo organice en esa categoría, igual para todo». Un MP3 renombrado a
 * .txt, un archivo sin extensión o un .dat que es una foto deben ir a su
 * categoría REAL. Regla: el contenido manda; la extensión es el plan B.
 *
 * Objeto puro: recibe la cabecera (primeros KB) y decide. El mismo
 * algoritmo vive en la versión de escritorio (contenido.js): si se toca
 * uno, se toca el otro.
 */
object DetectorDeContenido {

    /** Bytes de cabecera suficientes: 16 KB cubren los índices de los ZIP. */
    const val BYTES_CABECERA = 16384

    /**
     * Detecta la categoría por los bytes, o null si la firma no se
     * reconoce (y entonces decide la extensión, como siempre).
     * @param extension solo para desempatar CFBF (.msi vs .doc viejos).
     */
    fun detectar(cabecera: ByteArray?, extension: String): CategoriaArchivo? {
        if (cabecera == null || cabecera.size < 4) return null
        val ext = extension.lowercase()

        // --- Imágenes -----------------------------------------------------
        if (empiezaCon(cabecera, 0xFF, 0xD8, 0xFF)) return CategoriaArchivo.IMAGEN          // JPEG
        if (empiezaCon(cabecera, 0x89, 0x50, 0x4E, 0x47)) return CategoriaArchivo.IMAGEN     // PNG
        if (texto(cabecera, 0, 4) == "GIF8") return CategoriaArchivo.IMAGEN
        if (texto(cabecera, 0, 4) == "RIFF" && texto(cabecera, 8, 12) == "WEBP") return CategoriaArchivo.IMAGEN
        if (texto(cabecera, 0, 2) == "BM" && cabecera.size > 14) return CategoriaArchivo.IMAGEN

        // --- Audio ----------------------------------------------------------
        if (texto(cabecera, 0, 3) == "ID3") return CategoriaArchivo.AUDIO                    // MP3 con tags
        if ((cabecera[0].toInt() and 0xFF) == 0xFF &&
            (cabecera[1].toInt() and 0xE0) == 0xE0) return CategoriaArchivo.AUDIO            // MP3 crudo
        if (texto(cabecera, 0, 4) == "RIFF" && texto(cabecera, 8, 12) == "WAVE") return CategoriaArchivo.AUDIO
        if (texto(cabecera, 0, 4) == "OggS") return CategoriaArchivo.AUDIO
        if (texto(cabecera, 0, 4) == "fLaC") return CategoriaArchivo.AUDIO

        // --- Familia MP4 (ftyp): el brand decide audio/video/imagen ---------
        if (texto(cabecera, 4, 8) == "ftyp") {
            val marca = texto(cabecera, 8, 12)
            if (marca.startsWith("M4A")) return CategoriaArchivo.AUDIO
            if (marca.startsWith("hei") || marca.startsWith("mif")) return CategoriaArchivo.IMAGEN
            return CategoriaArchivo.VIDEO
        }
        if (empiezaCon(cabecera, 0x1A, 0x45, 0xDF, 0xA3)) return CategoriaArchivo.VIDEO      // MKV/WebM
        if (texto(cabecera, 0, 4) == "RIFF" && texto(cabecera, 8, 12) == "AVI ") return CategoriaArchivo.VIDEO

        // --- Documentos -------------------------------------------------------
        if (texto(cabecera, 0, 4) == "%PDF") return CategoriaArchivo.DOCUMENTO

        // --- ZIP y disfraces (docx/xlsx/pptx/apk son ZIPs por dentro) ---------
        if (texto(cabecera, 0, 2) == "PK") {
            val tripa = texto(cabecera, 0, minOf(cabecera.size, BYTES_CABECERA))
            if ("word/" in tripa) return CategoriaArchivo.DOCUMENTO
            if ("xl/" in tripa) return CategoriaArchivo.DOCUMENTO
            if ("ppt/" in tripa) return CategoriaArchivo.DOCUMENTO
            if ("AndroidManifest.xml" in tripa) return CategoriaArchivo.INSTALADOR
            return CategoriaArchivo.COMPRIMIDO
        }

        // --- Comprimidos e instaladores -----------------------------------------
        if (texto(cabecera, 0, 4) == "Rar!") return CategoriaArchivo.COMPRIMIDO
        if (empiezaCon(cabecera, 0x37, 0x7A, 0xBC, 0xAF)) return CategoriaArchivo.COMPRIMIDO // 7z
        if (empiezaCon(cabecera, 0x1F, 0x8B)) return CategoriaArchivo.COMPRIMIDO             // gzip
        if (empiezaCon(cabecera, 0xFD, 0x37, 0x7A, 0x58, 0x5A)) return CategoriaArchivo.COMPRIMIDO // xz
        if (texto(cabecera, 0, 2) == "MZ") return CategoriaArchivo.INSTALADOR                // EXE
        if (empiezaCon(cabecera, 0xD0, 0xCF, 0x11, 0xE0)) {
            // CFBF: .msi comparte firma con .doc/.xls viejos — desempata la extensión.
            return if (ext in setOf("doc", "xls", "ppt")) CategoriaArchivo.DOCUMENTO
            else CategoriaArchivo.INSTALADOR
        }

        // --- SVG y texto plano ----------------------------------------------------
        val inicio = texto(cabecera, 0, minOf(cabecera.size, 256)).trimStart().lowercase()
        if (inicio.startsWith("<svg") || (inicio.startsWith("<?xml") && "<svg" in inicio)) {
            return CategoriaArchivo.IMAGEN
        }
        if (pareceTexto(cabecera)) return CategoriaArchivo.DOCUMENTO

        return null
    }

    /** ¿El contenido parece texto plano legible? (plan C para documentos) */
    fun pareceTexto(cabecera: ByteArray): Boolean {
        if (cabecera.isEmpty()) return false
        val muestra = cabecera.copyOfRange(0, minOf(cabecera.size, 512))
        var legibles = 0
        for (b in muestra) {
            val v = b.toInt() and 0xFF
            if (v == 0) return false                    // un NUL delata binario
            if (v == 9 || v == 10 || v == 13 || v in 32..126 || v >= 128) legibles++
        }
        return legibles.toDouble() / muestra.size > 0.95
    }

    private fun empiezaCon(cabecera: ByteArray, vararg bytes: Int): Boolean {
        if (cabecera.size < bytes.size) return false
        for (i in bytes.indices) {
            if ((cabecera[i].toInt() and 0xFF) != bytes[i]) return false
        }
        return true
    }

    private fun texto(cabecera: ByteArray, desde: Int, hasta: Int): String {
        if (cabecera.size < hasta) return ""
        return String(cabecera, desde, hasta - desde, Charsets.ISO_8859_1)
    }
}
