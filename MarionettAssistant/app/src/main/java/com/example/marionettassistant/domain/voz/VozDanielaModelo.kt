package com.example.marionettassistant.domain.voz

/**
 * v1.31 — La voz de DANIELA en el teléfono: la MISMA voz Piper que
 * Marionett usa en la PC (es_AR-daniela-high, femenina, español latino),
 * corriendo 100% local con sherpa-onnx. Ni una sílaba sale del equipo.
 *
 * Este objeto es la parte PURA (sin Android): URLs FIJADAS, nombres de
 * archivos y las reglas de seguridad del desempacado. Lo demás (red,
 * disco, audio) vive en VozDaniela.
 */
object VozDanielaModelo {

    /** Nombre canónico del paquete de voz en los releases de k2-fsa. */
    const val NOMBRE_MODELO = "vits-piper-es_AR-daniela-high"

    /** Release OFICIAL tts-models de k2-fsa/sherpa-onnx (URL pineada). */
    const val URL_MODELO =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/" +
            "$NOMBRE_MODELO.tar.bz2"

    /**
     * SHA-256 REAL del paquete, calculado por nosotros sobre el archivo
     * oficial descargado (115 562 134 bytes) — verificamos ANTES de
     * desempacar. OJO historia: el primer valor pineado venía de un espejo
     * y estaba MAL; el teléfono del usuario bajó el archivo perfecto dos
     * veces y el guardián lo rechazó. Este es el bueno, medido del original.
     */
    const val SHA256_MODELO =
        "71cbf6b7f646ab74f3c51336151abef41e6c54467ac929ffdb19ed706a07dd7b"

    /** Tamaño aproximado para avisar con honestidad (~110 MB). */
    const val TAMANO_APROX_MB = 110

    /** Versión del AAR oficial de sherpa-onnx vendoreado en libs/. */
    const val VERSION_SHERPA = "1.12.40"

    /** Carpeta (dentro de filesDir) donde vive la voz instalada. */
    const val CARPETA = "voz-daniela"

    /** Carpeta de ensayo: solo al terminar TODO se renombra a CARPETA. */
    const val CARPETA_ENSAYO = "voz-daniela.bajando"

    /** Archivos que DEBEN existir para declarar la voz instalada. */
    val ARCHIVOS_OBLIGATORIOS = listOf(
        "$NOMBRE_MODELO/es_AR-daniela-high.onnx",
        "$NOMBRE_MODELO/tokens.txt",
        "$NOMBRE_MODELO/espeak-ng-data/phontab"
    )

    /** Ruta del .onnx relativa a la carpeta instalada. */
    const val RUTA_ONNX = "$NOMBRE_MODELO/es_AR-daniela-high.onnx"
    const val RUTA_TOKENS = "$NOMBRE_MODELO/tokens.txt"
    const val RUTA_ESPEAK = "$NOMBRE_MODELO/espeak-ng-data"

    /**
     * ¿Esta entrada del tar es segura de escribir? Ni rutas absolutas,
     * ni «..» (escape de carpeta), ni nada fuera del paquete esperado.
     */
    fun esEntradaSegura(nombre: String): Boolean {
        if (nombre.isBlank()) return false
        if (nombre.startsWith("/") || nombre.startsWith("\\")) return false
        if (nombre.contains("..")) return false
        val normal = nombre.removePrefix("./")
        return normal == NOMBRE_MODELO || normal.startsWith("$NOMBRE_MODELO/")
    }

    /**
     * Lo que se LEE no es lo que se escribe (misma regla que en la PC):
     * los *gestos* se actúan, los emojis no se deletrean, las URLs no se
     * recitan letra a letra. El saneador general de la app ya hace parte;
     * esto remata lo específico de una voz neuronal.
     */
    fun limpiarParaDaniela(texto: String): String {
        var t = texto
        t = t.replace(Regex("\\*[^*\\n]{1,80}\\*"), " ")
        t = t.replace(Regex("https?://\\S+"), "el enlace que te escribí")
        t = t.replace(Regex("```[\\s\\S]*?```"), " código aparte. ")
        t = t.replace(Regex("[`#>*_|]+"), " ")
        t = t.replace(Regex("\\s{2,}"), " ").trim()
        return t
    }

    /**
     * Convierte las muestras flotantes del modelo [-1,1] a PCM de 16 bits,
     * RECORTANDO picos fuera de rango (una voz neuronal a veces se pasa
     * de 1.0 y sin recorte eso revienta en chasquidos).
     *
     * ¿Por qué 16 bits y no float? Lección de campo v1.31.1: en varios
     * teléfonos (Xiaomi entre ellos) un AudioTrack ENCODING_PCM_FLOAT en
     * streaming se queda MUDO sin error alguno. PCM 16 bits suena en todo
     * Android desde la era de piedra — y es el mismo formato que usa
     * Piper en la PC.
     */
    /**
     * v1.31.5 — Parte el texto en frases para la tubería de la voz:
     * la frase siguiente se sintetiza MIENTRAS suena la actual (menos
     * latencia, cero huecos) y cada frase avisa a los labios qué decir.
     * Frases kilométricas se trocean por comas o espacios (tope [tope])
     * para que ningún trozo tarde demasiado en sintetizarse.
     */
    fun partirEnFrases(texto: String, tope: Int = 240): List<String> {
        val brutas = texto.split(Regex("(?<=[.!?…;:])\\s+|\\n+"))
        val frases = mutableListOf<String>()
        for (bruta in brutas) {
            var f = bruta.trim()
            while (f.length > tope) {
                var corte = f.lastIndexOf(',', tope)
                if (corte < tope / 3) corte = f.lastIndexOf(' ', tope)
                if (corte < tope / 3) corte = tope
                frases += f.substring(0, corte).trim()
                f = f.substring(corte).trim().trimStart(',').trim()
            }
            if (f.isNotEmpty()) frases += f
        }
        // Las migajas («sí», «ok») se pegan a la frase anterior: no
        // merecen un viaje aparte por la tubería.
        val limpias = mutableListOf<String>()
        for (f in frases) {
            if (limpias.isNotEmpty() && f.length <= 2) {
                limpias[limpias.size - 1] = limpias.last() + " " + f
            } else {
                limpias += f
            }
        }
        return limpias
    }

    /**
     * Cuánto esperar (ms) a que el parlante TERMINE de sonar lo escrito.
     * La síntesis acaba antes que el audio: hasta ~1 s queda en el colchón
     * del AudioTrack, y soltarlo sin drenar se come el final de la frase
     * (campo v1.31.3: «solo habla la mitad»). Duración real + 3 s de gracia.
     */
    fun topeDrenajeMs(frames: Long, sampleRate: Int): Long =
        if (sampleRate <= 0 || frames <= 0) 3000L
        else frames * 1000L / sampleRate + 3000L

    fun aPcm16(muestras: FloatArray): ShortArray {
        val salida = ShortArray(muestras.size)
        for (i in muestras.indices) {
            val v = muestras[i] * 32767f
            salida[i] = when {
                v > 32767f -> Short.MAX_VALUE
                v < -32768f -> Short.MIN_VALUE
                else -> v.toInt().toShort()
            }
        }
        return salida
    }
}
