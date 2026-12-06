package com.example.marionettassistant.service

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.util.Log
import androidx.core.content.ContextCompat
import com.example.marionettassistant.domain.voz.KwSherpa
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.OnlineStream

/**
 * G7 (v1.64.33) — monitor de palabra clave «Marionett» con el KWS de
 * sherpa: micro16 kHz propio, siempre activo en modo WAKE_WORD (ligero,
 * sin girar el reconocedor). Al escuchar la palabra → [alPalabraClave].
 *
 * Si el modelo no puede prepararse (descarga, vocab, permiso) →
 * [alFallar] y el servicio vuelve al reconocedor de siempre.
 * Mismo patrón de micro que DetectorDePulso / BargeInMonitor.
 */
class KwMonitor(
    private val context: Context,
    private val hiloPrincipal: Handler,
    private val alFallar: () -> Unit,
    private val alPalabraClave: () -> Unit,
) {
    companion object {
        private const val TAG = "KwMonitor"
        private const val FRECUENCIA = 16_000
        private const val MUESTRAS_POR_BLOQUE = FRECUENCIA / 10 // 100 ms
    }

    @Volatile private var corriendo = false
    @Volatile private var disparado = false
    private var spotter: KeywordSpotter? = null
    private var stream: OnlineStream? = null
    private var grabador: AudioRecord? = null

    /** Arranca en hilo propio (la primera vez puede estar bajando17 MB). */
    fun iniciar(): Boolean {
        if (corriendo) return true
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) return false
        corriendo = true
        disparado = false
        Thread({ prepararYCorrer() }, "kws-wake").apply {
            isDaemon = true
            start()
        }
        return true
    }

    /** ¿El KWS está (o está a punto de estar) mandando en WAKE_WORD? */
    fun estaActivo(): Boolean = corriendo

    /** Idempotente y no lanza. */
    @Synchronized
    fun detener() {
        corriendo = false
        try {
            stream?.release()
        } catch (_: Throwable) {
        }
        stream = null
        try {
            spotter?.release()
        } catch (_: Throwable) {
        }
        spotter = null
        cerrarGrabador()
    }

    private fun prepararYCorrer() {
        val kws = try {
            KwSherpa.crearSpotter(context)
        } catch (t: Throwable) {
            Log.w(TAG, "crearSpotter lanzó: ${t.message}")
            null
        }
        if (kws == null) {
            corriendo = false
            hiloPrincipal.post { alFallar() }
            return
        }
        if (!corriendo) {
            try { kws.release() } catch (_: Throwable) {}
            return
        }
        spotter = kws
        val st = try {
            kws.createStream()
        } catch (t: Throwable) {
            Log.w(TAG, "createStream falló: ${t.message}")
            null
        }
        if (st == null) {
            corriendo = false
            try { kws.release() } catch (_: Throwable) {}
            spotter = null
            hiloPrincipal.post { alFallar() }
            return
        }
        stream = st
        if (!corriendo) {
            detener()
            return
        }
        val minimo = AudioRecord.getMinBufferSize(
            FRECUENCIA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        )
        if (minimo <= 0) {
            detener()
            hiloPrincipal.post { alFallar() }
            return
        }
        val tamano = maxOf(minimo, MUESTRAS_POR_BLOQUE * 2 * 4)
        val nuevo = try {
            AudioRecord(
                MediaRecorder.AudioSource.MIC, FRECUENCIA,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                tamano,
            )
        } catch (e: Exception) {
            Log.w(TAG, "AudioRecord falló: ${e.message}")
            null
        }
        if (nuevo == null || nuevo.state != AudioRecord.STATE_INITIALIZED) {
            nuevo?.release()
            detener()
            hiloPrincipal.post { alFallar() }
            return
        }
        grabador = nuevo
        bucle(nuevo)
    }

    private fun bucle(grabador: AudioRecord) {
        val bloque = ShortArray(MUESTRAS_POR_BLOQUE)
        val flotante = FloatArray(MUESTRAS_POR_BLOQUE)
        try {
            grabador.startRecording()
        } catch (e: Exception) {
            Log.w(TAG, "Empezar a grabar: ${e.message}")
            detener()
            hiloPrincipal.post { alFallar() }
            return
        }
        Log.i(TAG, "KWS «Marionett» activo (siempre escuchando)")
        val kws = spotter ?: return
        val st = stream ?: return
        while (corriendo) {
            val leidas = try {
                grabador.read(bloque, 0, bloque.size)
            } catch (_: Exception) {
                -1
            }
            if (leidas <= 0) {
                if (!corriendo) break
                continue
            }
            for (i in 0 until leidas) flotante[i] = bloque[i] / 32768f
            val muestra = if (leidas == flotante.size) flotante else flotante.copyOf(leidas)
            try {
                st.acceptWaveform(muestra, FRECUENCIA)
                while (kws.isReady(st)) kws.decode(st)
                val palabra = kws.getResult(st).keyword
                if (palabra.isNotBlank() && !disparado && corriendo) {
                    disparado = true
                    Log.i(TAG, "Palabra clave detectada: «$palabra»")
                    try { kws.reset(st) } catch (_: Throwable) {}
                    alPalabraClave()
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Decodificación KWS falló: ${t.message}")
                detener()
                hiloPrincipal.post { alFallar() }
                return
            }
        }
    }

    private fun cerrarGrabador() {
        val actual = grabador ?: return
        grabador = null
        try {
            actual.stop()
        } catch (_: IllegalStateException) {
        }
        try {
            actual.release()
        } catch (_: Exception) {
        }
    }
}
