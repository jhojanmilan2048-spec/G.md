package com.example.marionettassistant.domain.orden

import java.util.Locale

/**
 * Clasificación determinista: extensión → categoría → carpeta destino.
 *
 * Es la base del Ordenador: 100 % predecible y por eso 100 % testeable.
 * Gemma solo entra DESPUÉS, para proponer nombres legibles; nunca decide
 * a qué carpeta va un archivo.
 */
enum class CategoriaArchivo(val carpetaDestino: String) {
    IMAGEN("Marionett/Ordenado/Imágenes"),
    VIDEO("Marionett/Ordenado/Vídeos"),
    AUDIO("Marionett/Ordenado/Audio"),
    DOCUMENTO("Marionett/Ordenado/Documentos"),
    INSTALADOR("Marionett/Ordenado/Instaladores"),
    COMPRIMIDO("Marionett/Ordenado/Comprimidos"),
    OTRO("Marionett/Ordenado/Otros")
}

object ClasificadorArchivos {

    private val IMAGENES = setOf("jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif", "svg")
    private val VIDEOS = setOf("mp4", "mkv", "avi", "mov", "webm", "3gp", "m4v", "ts")
    private val AUDIOS = setOf("mp3", "wav", "ogg", "opus", "flac", "aac", "m4a", "mid", "amr")
    private val DOCUMENTOS = setOf(
        "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
        "txt", "md", "csv", "odt", "ods", "odp", "rtf", "epub"
    )
    private val INSTALADORES = setOf("apk", "apks", "xapk", "apkm", "obb")
    private val COMPRIMIDOS = setOf("zip", "rar", "7z", "tar", "gz", "bz2", "xz")

    /** Extensiones que son basura en cuanto se enfrían: descargas rotas y temporales. */
    private val BASURA = setOf("tmp", "part", "crdownload", "partial", "download", "temp")

    /** Prefijos de nombre críptico de cámara/capturas/escáneres: candidatos a renombrar. */
    private val PREFIJOS_CRIPTICOS = listOf(
        "img_", "img-", "vid_", "vid-", "pxl_", "dsc_", "dcim_",
        "screenshot_", "scan_", "scan", "doc_", "documento_", "cam",
        "whatsapp image", "whatsapp video", "received_", "download_"
    )

    /** Un archivo vacío con más de esta edad se considera basura. */
    const val EDAD_BASURA_MS = 3L * 24 * 60 * 60 * 1000 // 3 días

    fun categoriaDe(extension: String): CategoriaArchivo {
        val ext = extension.lowercase(Locale.ROOT)
        return when {
            ext in IMAGENES -> CategoriaArchivo.IMAGEN
            ext in VIDEOS -> CategoriaArchivo.VIDEO
            ext in AUDIOS -> CategoriaArchivo.AUDIO
            ext in DOCUMENTOS -> CategoriaArchivo.DOCUMENTO
            ext in INSTALADORES -> CategoriaArchivo.INSTALADOR
            ext in COMPRIMIDOS -> CategoriaArchivo.COMPRIMIDO
            else -> CategoriaArchivo.OTRO
        }
    }

    /**
     * ¿Es basura? Temporales/descargas rotas siempre; archivos de 0 bytes
     * solo si llevan fríos más de [EDAD_BASURA_MS] (uno recién creado puede
     * estar aún descargándose).
     */
    fun esBasura(archivo: ArchivoEscaneado, ahoraMs: Long): Boolean {
        val ext = archivo.extension.lowercase(Locale.ROOT)
        if (ext in BASURA) return true
        if (archivo.tamanoBytes == 0L &&
            ahoraMs - archivo.modificadoEpochMs > EDAD_BASURA_MS
        ) return true
        return false
    }

    /**
     * ¿El nombre es críptico y merece uno legible? Detecta los patrones de
     * cámara/captura/escáner y los nombres-hash (solo hex/dígitos largos).
     */
    fun nombreEsCriptico(nombre: String): Boolean {
        val base = nombre.substringBeforeLast('.').lowercase(Locale.ROOT).trim()
        if (base.length < 3) return false
        if (PREFIJOS_CRIPTICOS.any { base.startsWith(it) }) return true
        // Nombres tipo hash: 16+ caracteres y solo [0-9a-f-_]
        if (base.length >= 16 && base.all { it.isDigit() || it in 'a'..'f' || it == '-' || it == '_' }) return true
        // Solo dígitos (p. ej. "1698812345123.pdf")
        if (base.length >= 8 && base.all { it.isDigit() }) return true
        return false
    }

    /**
     * Categoría REAL del archivo (1.30): el CONTENIDO manda y la extensión
     * es el plan B. Un MP3 renombrado a .txt va a Audio; un .dat que es
     * foto va a Imágenes; un archivo sin extensión deja de caer en «Otros»
     * si su firma lo delata.
     * @param cabecera primeros bytes del archivo, o null si no se pudo leer.
     */
    fun categoriaReal(archivo: ArchivoEscaneado, cabecera: ByteArray?): CategoriaArchivo =
        DetectorDeContenido.detectar(cabecera, archivo.extension)
            ?: categoriaDe(archivo.extension)

    /**
     * Carpeta destino de un archivo ya clasificado, con subcarpeta por año-mes
     * para que «Imágenes» no se convierta en el nuevo desorden.
     * El mes sale de la fecha de modificación (la más cercana a su origen real).
     * @param categoria si ya se calculó (p. ej. por contenido); si no, extensión.
     */
    fun destinoDe(archivo: ArchivoEscaneado, anoMes: String, categoria: CategoriaArchivo? = null): String {
        val real = categoria ?: categoriaDe(archivo.extension)
        return "${real.carpetaDestino}/$anoMes"
    }
}
