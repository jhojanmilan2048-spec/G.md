package com.example.marionettassistant.data.local

/**
 * Catálogo del modelo de percepción visual rápida.
 *
 * El modelo es un "ojo" pequeño que describe la pantalla en una fracción de segundo para
 * que Gemma reciba **texto** en lugar de una imagen: así el chat de pantalla deja de pagar
 * el coste del codificador de visión de Gemma, que es lo que hoy lo hace inutilizable en
 * tiempo real.
 *
 * Reglas (idénticas a las del instalador de Gemma):
 * - La URL queda fijada a una revisión concreta del repositorio; nunca se acepta una URL
 *   proporcionada por un modelo ni un valor de configuración remoto.
 * - Se verifican tamaño exacto y SHA-256 antes de dar el modelo por instalado.
 * - El archivo se guarda en el almacenamiento privado de la app y se excluye de backups.
 *
 * Este objeto no depende de Android para poder probarse en JVM.
 */
object VisionPerceptorCatalog {

    /** Nombre visible en la interfaz. */
    const val MODEL_NAME = "FastVLM 0.5B"

    /** Rol dentro de la app; se usa en los textos de consentimiento. */
    const val MODEL_ROLE = "percepción visual rápida"

    /** Nombre del archivo en el almacenamiento privado de la app. */
    const val MODEL_FILE_NAME = "fastvlm-0.5b.litertlm"

    /**
     * Tamaño exacto del archivo en la revisión fijada.
     *
     * Fuente: `x-linked-size` de la respuesta `resolve` y campo `size` de
     * `api/models/litert-community/FastVLM-0.5B/tree/<revisión>?expand=true`.
     */
    const val MODEL_SIZE_BYTES = 1_156_349_952L

    /**
     * SHA-256 del contenido, en la revisión fijada.
     *
     * Fuente: `x-linked-etag` de la respuesta `resolve` y `lfs.oid` del árbol de la API.
     * Ambos coinciden; no confundirlo con el `oid` del árbol, que es el SHA-1 de Git.
     */
    const val MODEL_SHA256 = "87114d1331e0543455d57d81ceacf28a0d80d49d98691e1b24792e51903cf8c4"

    /** Tamaño legible para la interfaz. */
    const val MODEL_DISPLAY_SIZE = "1,16 GB"

    /** Licencia del modelo convertido; se muestra antes de descargar. */
    const val MODEL_LICENSE = "Apple Machine Learning Research Model License"

    /** Commit exacto al que está fijada la descarga. */
    const val MODEL_REVISION = "7efe797131a776360c0b54d603bf698ad700cbf3"

    /** Repositorio de origen, solo informativo. */
    const val MODEL_REPOSITORY = "litert-community/FastVLM-0.5B"

    /** URL inmutable: revisión fijada, no la rama principal. */
    const val MODEL_URL =
        "https://huggingface.co/litert-community/FastVLM-0.5B/resolve/" +
            MODEL_REVISION + "/FastVLM-0.5B.litertlm?download=true"

    /** Margen de espacio libre exigido además del tamaño del archivo. */
    const val REQUIRED_FREE_SPACE_MARGIN_BYTES = 256L * 1024L * 1024L

    /**
     * El modelo necesita al menos 6 GB de RAM para convivir con Gemma; por debajo se
     * mantiene la ruta de OCR y Gemma texto sin perceptor.
     */
    const val MIN_DEVICE_RAM_MB = 6_000L

    /** `true` si la URL está fijada a un commit (40 hex) y no a una rama móvil. */
    fun isPinnedUrl(url: String): Boolean {
        if (!url.startsWith("https://")) return false
        if (!url.contains(MODEL_REVISION)) return false
        return !url.contains("/resolve/main/") && !url.contains("/resolve/latest/")
    }

    /** `true` si el valor es un SHA-256 hexadecimal en minúsculas (64 caracteres). */
    fun isSha256Hex(value: String): Boolean =
        value.length == 64 && value.all { it in '0'..'9' || it in 'a'..'f' }

    /** Espacio total necesario para descargar con margen de seguridad. */
    fun requiredFreeSpaceBytes(): Long = MODEL_SIZE_BYTES + REQUIRED_FREE_SPACE_MARGIN_BYTES

    /** Tamaño legible a partir de un número de bytes, para los mensajes de error. */
    fun formatBytes(bytes: Long): String {
        // Unidades decimales, como las usa MODEL_DISPLAY_SIZE y el propio repositorio.
        val billions = bytes / 1_000_000_000.0
        val millions = bytes / 1_000_000.0
        return when {
            billions >= 1.0 -> "%.2f GB".format(billions)
            millions >= 1.0 -> "%.0f MB".format(millions)
            else -> "$bytes bytes"
        }
    }

    /**
     * Mensaje para una descarga truncada. Distinguirlo del fallo de huella es importante:
     * el truncamiento se arregla reintentando, la huella distinta no.
     */
    fun sizeMismatchMessage(actualBytes: Long): String =
        "La descarga quedó incompleta: llegaron ${formatBytes(actualBytes)} de " +
            "${formatBytes(MODEL_SIZE_BYTES)}. Se eliminó el archivo; vuelve a intentarlo con " +
            "una conexión estable."

    /** Mensaje para un archivo completo cuyo contenido no coincide con la huella. */
    fun hashMismatchMessage(actualSha256: String): String {
        val recibida = actualSha256.take(12)
        val esperada = MODEL_SHA256.take(12)
        return "El archivo llegó completo, pero su huella no coincide " +
            "(recibida $recibida…, esperada $esperada…). Se eliminó. Si se repite, el archivo " +
            "del origen cambió o tu red está alterando la descarga."
    }
}
