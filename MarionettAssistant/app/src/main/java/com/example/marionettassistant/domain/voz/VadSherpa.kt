package com.example.marionettassistant.domain.voz

import android.content.Context
import android.util.Log
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * G7 (v1.64.32) — VAD con sherpa-onnx (Silero) para el barge-in:
 * mientras Marionett habla, un micro selectivo escucha y, si la persona
 * habla de verdad, ella se calla.
 *
 * El modelo `silero_vad.onnx` (643 854 bytes — medidos en la release
 * oficial `asr-models` de k2-fsa vía api.github.com) se baja la primera
 * vez a `filesDir/vad-silero/` y se verifica por tamaño exacto. La API
 * es la del AAR oficial 1.12.40 (`android/SherpaOnnxAar/.../Vad.kt`).
 */
object VadSherpa {
    private const val TAG = "VadSherpa"

    /** Release oficial de k2-fsa (misma familia que el resto de modelos). */
    const val URL_MODELO =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx"

    /** Tamaño exacto del asset oficial (API de GitHub, tag `asr-models`). */
    const val TAMANO_MODELO = 643_854L

    private const val CARPETA = "vad-silero"
    private const val NOMBRE = "silero_vad.onnx"

    private var vad: Vad? = null

    /** Abre el VAD (descarga el modelo si hace falta). Idempotente. */
    @Synchronized
    fun iniciar(context: Context): Boolean {
        if (vad != null) return true
        val modelo = File(context.filesDir, "$CARPETA/$NOMBRE")
        if (!modelo.isFile || modelo.length() != TAMANO_MODELO) {
            if (!descargar(modelo)) return false
        }
        return try {
            vad = Vad(
                null,
                VadModelConfig(
                    sileroVadModelConfig = SileroVadModelConfig(
                        model = modelo.absolutePath,
                        //0.65 en vez de0.5: con el altavoz sonando, un umbral
                        // bajo se dispara con su propia voz (auto-interrupción).
                        threshold = 0.65F,
                        minSilenceDuration = 0.25F,
                        minSpeechDuration = 0.25F,
                        windowSize = 512,
                        maxSpeechDuration = 5.0F,
                    ),
                    sampleRate = 16_000,
                    numThreads = 1,
                    provider = "cpu",
                    debug = false,
                )
            )
            true
        } catch (e: Throwable) {
            Log.w(TAG, "No se pudo abrir el VAD: ${e.message}")
            vad = null
            false
        }
    }

    /**
     * Alimenta el VAD con muestras float [-1,1] @16 kHz y devuelve si
     * hay voz detectada ahora mismo.
     */
    fun alimentar(muestras: FloatArray): Boolean {
        val v = vad ?: return false
        return try {
            v.acceptWaveform(muestras)
            v.isSpeechDetected()
        } catch (e: Throwable) {
            Log.w(TAG, "VAD falló al alimentar: ${e.message}")
            false
        }
    }

    @Synchronized
    fun liberar() {
        try {
            vad?.release()
        } catch (_: Throwable) {
            // El motor ya podía estar cerrado por el GC nativo.
        }
        vad = null
    }

    /** Descarga con verificación de tamaño y escritura atómica (tmp → final). */
    private fun descargar(destino: File): Boolean = try {
        destino.parentFile?.mkdirs()
        val tmp = File(destino.parentFile, "$NOMBRE.bajando")
        var conexion = URL(URL_MODELO).openConnection() as HttpURLConnection
        conexion.connectTimeout = 15_000
        conexion.readTimeout = 30_000
        // GitHub redirige a objects.githubusercontent: seguir a mano
        // (mismo patrón que la descarga de la voz de Daniela).
        var intentos = 0
        while (conexion.responseCode in 301..302 && intentos < 3) {
            val destinoUrl = conexion.getHeaderField("Location") ?: break
            conexion.disconnect()
            conexion = URL(destinoUrl).openConnection() as HttpURLConnection
            conexion.connectTimeout = 15_000
            conexion.readTimeout = 30_000
            intentos++
        }
        conexion.inputStream.use { entrada ->
            tmp.outputStream().use { salida -> entrada.copyTo(salida) }
        }
        conexion.disconnect()
        if (tmp.length() != TAMANO_MODELO) {
            val llego = tmp.length()
            tmp.delete()
            Log.w(TAG, "silero_vad.onnx llegó con $llego bytes (esperaba $TAMANO_MODELO)")
            false
        } else {
            if (destino.exists()) destino.delete()
            if (tmp.renameTo(destino)) true else { tmp.delete(); false }
        }
    } catch (e: Throwable) {
        Log.w(TAG, "Descarga del VAD falló: ${e.message}")
        false
    }
}
