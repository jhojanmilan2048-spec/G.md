package com.example.marionettassistant.domain.voz

import android.content.Context
import android.util.Log
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * G7 (v1.64.33) — KWS «Marionett» con sherpa-onnx (absorbe el rol de
 * openWakeWord): palabra clave SIEMPRE ACTIVA y ligera, sin girar el
 * reconocedor completo.
 *
 * Modelo oficial `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01`
 * (release `kws-models`, 17 626 723 bytes medidos vía api.github.com).
 *
 * SEGURIDAD ANTI-CRASH: sherpa llama a `exit(-1)` si un token del
 * keywords file no está en `tokens.txt` (SHERPA_ONNX_EXIT en
 * InitKeywords). Por eso:
 *  1. el keywords file lo escribimos NOSOTROS tras validar cada token
 *     contra el `tokens.txt` real del modelo descargado;
 *  2. candidatos en orden (mayúsculas primero: la doc del modelo muestra
 *     piezas «L», «IGHT», « UP» — GigaSpeech va en mayúsculas);
 *  3. si NINGÚN candidato es100 % vocab → devolvemos null y el servicio
 *     cae al camino del reconocedor de siempre (fallback intacto).
 */
object KwSherpa {
    private const val TAG = "KwSherpa"

    const val URL_MODELO =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/" +
            "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2"

    /** Tamaño exacto del asset oficial (API de GitHub, tag `kws-models`). */
    const val TAMANO_MODELO = 17_626_723L

    private const val CARPETA = "kws-gigaspeech"
    private const val DIR_MODELO = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
    private const val ENC = "$DIR_MODELO/encoder-epoch-12-avg-2-chunk-16-left-64.onnx"
    private const val DEC = "$DIR_MODELO/decoder-epoch-12-avg-2-chunk-16-left-64.onnx"
    private const val JOIN = "$DIR_MODELO/joiner-epoch-12-avg-2-chunk-16-left-64.onnx"
    private const val TOKENS = "$DIR_MODELO/tokens.txt"
    private const val KEYWORDS = "marionett-keywords.txt"

    /** Candidatos «Marionett» en orden de preferencia (validados100 % contra el vocab). */
    private val CANDIDATOS = listOf(
        "M A R I O N E T T",
        "m a r i o n e t t",
        " M A R I O N E T T",
        " m a r i o n e t t",
    )

    /**
     * Prepara el spotter KWS o devuelve null (el servicio usa el
     * reconocedor de siempre como fallback). Nunca lanza.
     */
    @Synchronized
    fun crearSpotter(context: Context): KeywordSpotter? {
        return try {
            val base = File(context.filesDir, CARPETA)
            if (!modelosListos(base) && !descargarYDesempacar(base)) return null
            val tokensFile = File(base, TOKENS)
            val vocab = leerVocabulario(tokensFile)
            if (vocab == null) {
                Log.w(TAG, "No pude leer el vocabulario del modelo KWS")
                return null
            }
            val linea = CANDIDATOS.firstOrNull { c ->
                c.split(" ").all { it.isNotEmpty() && it in vocab }
            }
            if (linea == null) {
                Log.w(TAG, "Ningún candidato de «Marionett» es100 % vocab — sin KWS")
                return null
            }
            Log.i(TAG, "Keywords KWS validados contra tokens.txt: «$linea»")
            val keywordsFile = File(base, KEYWORDS)
            keywordsFile.writeText("$linea @Marionett\n")
            KeywordSpotter(
            null,
            KeywordSpotterConfig(
                featConfig = FeatureConfig(sampleRate = 16_000, featureDim = 80),
                modelConfig = OnlineModelConfig(
                    transducer = OnlineTransducerModelConfig(
                        encoder = File(base, ENC).absolutePath,
                        decoder = File(base, DEC).absolutePath,
                        joiner = File(base, JOIN).absolutePath,
                    ),
                    tokens = tokensFile.absolutePath,
                    numThreads = 1,
                    provider = "cpu",
                    modelType = "zipformer2",
                ),
                keywordsFile = keywordsFile.absolutePath,
            ),
            )
        } catch (t: Throwable) {
            Log.w(TAG, "No se pudo crear el KWS: ${t.message}")
            null
        }
    }

    private fun modelosListos(base: File): Boolean =
        File(base, ENC).isFile && File(base, DEC).isFile &&
            File(base, JOIN).isFile && File(base, TOKENS).isFile

    /** tokens.txt = `símbolo\tid` por línea (las piezas con espacio inicial van en la col0). */
    private fun leerVocabulario(archivo: File): Set<String>? = try {
        val vocab = mutableSetOf<String>()
        archivo.forEachLine { linea ->
            val cols = linea.split('\t')
            val simbolo = when {
                cols.size >= 2 && cols[1].trim().toIntOrNull() != null -> cols[0]
                cols.size >= 2 && cols[0].trim().toIntOrNull() != null -> cols[1]
                else -> null
            }
            if (simbolo != null && simbolo.isNotEmpty()) vocab.add(simbolo)
        }
        if (vocab.isEmpty()) null else vocab
    } catch (e: Exception) {
        Log.w(TAG, "tokens.txt ilegible: ${e.message}")
        null
    }

    private fun descargarYDesempacar(base: File): Boolean {
        val tar = File(base.parentFile, "$CARPETA.tar.bz2.bajando")
        if (!descargar(tar)) return false
        val ensayo = File(base.parentFile, "$CARPETA.bajando")
        ensayo.deleteRecursively()
        return try {
            desempacar(tar, ensayo)
            tar.delete()
            if (!modelosListos(ensayo)) {
                Log.w(TAG, "El tar no traía los archivos esperados")
                ensayo.deleteRecursively()
                false
            } else {
                base.deleteRecursively()
                if (!ensayo.renameTo(base)) {
                    ensayo.deleteRecursively()
                    false
                } else true
            }
        } catch (e: Throwable) {
            Log.w(TAG, "Desempaquetado del KWS falló: ${e.message}")
            ensayo.deleteRecursively()
            false
        }
    }

    /** Mismo patrón de descarga de VadSherpa (sigue redirecciones y verifica tamaño). */
    private fun descargar(destino: File): Boolean = try {
        destino.parentFile?.mkdirs()
        val tmp = File(destino.parentFile, "${destino.name}.part")
        var conexion = URL(URL_MODELO).openConnection() as HttpURLConnection
        conexion.connectTimeout = 15_000
        conexion.readTimeout = 60_000
        var intentos = 0
        while (conexion.responseCode in 301..302 && intentos < 3) {
            val destinoUrl = conexion.getHeaderField("Location") ?: break
            conexion.disconnect()
            conexion = URL(destinoUrl).openConnection() as HttpURLConnection
            conexion.connectTimeout = 15_000
            conexion.readTimeout = 60_000
            intentos++
        }
        conexion.inputStream.use { entrada ->
            tmp.outputStream().use { salida -> entrada.copyTo(salida) }
        }
        conexion.disconnect()
        if (tmp.length() != TAMANO_MODELO) {
            val llego = tmp.length()
            tmp.delete()
            Log.w(TAG, "El tar del KWS llegó con $llego bytes (esperaba $TAMANO_MODELO)")
            false
        } else {
            if (destino.exists()) destino.delete()
            if (tmp.renameTo(destino)) true else { tmp.delete(); false }
        }
    } catch (e: Throwable) {
        Log.w(TAG, "Descarga del KWS falló: ${e.message}")
        false
    }

    /** Solo entradas dentro de DIR_MODELO (ni «..», ni rutas absolutas). */
    private fun desempacar(tar: File, destino: File) {
        TarArchiveInputStream(
            BZip2CompressorInputStream(BufferedInputStream(tar.inputStream()))
        ).use { entrada ->
            while (true) {
                val e = entrada.nextEntry ?: break
                val nombre = e.name.removePrefix("./")
                val seguro = nombre == DIR_MODELO ||
                    nombre.startsWith("$DIR_MODELO/") ||
                    nombre.startsWith("$DIR_MODELO\\")
                if (!seguro || nombre.contains("..")) continue
                val salida = File(destino, nombre)
                if (e.isDirectory) {
                    salida.mkdirs()
                } else {
                    salida.parentFile?.mkdirs()
                    FileOutputStream(salida).use { f -> entrada.copyTo(f) }
                }
            }
        }
    }
}
