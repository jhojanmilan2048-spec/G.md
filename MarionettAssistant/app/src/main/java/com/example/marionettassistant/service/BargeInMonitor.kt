package com.example.marionettassistant.service

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.util.Log
import androidx.core.content.ContextCompat
import com.example.marionettassistant.domain.voz.VadSherpa

/**
 * G7 (v1.64.32) — micro selectivo durante la reproducción (barge-in):
 * mientras Marionett habla, este monitor captura audio y lo alimenta al
 * VAD de sherpa; si la persona habla de forma sostenida (~300 ms),
 * dispara [alInterrumpir] — ella se calla y pasa a escuchar.
 *
 * Micrófono con el patrón de `DetectorDePulso` (16 kHz mono PCM16, hilo
 * propio, idempotente). Fuente `VOICE_COMMUNICATION` (AEC/hardware de
 * duplex) con respaldo a `MIC` + `AcousticEchoCanceler` si existe. Solo
 * corre mientras `speaking` está en true: el reconocedor está quieto en
 * ese tramo, así que nunca hay dos micrófonos a la vez.
 */
class BargeInMonitor(
    private val context: Context,
    private val alInterrumpir: () -> Unit,
) {
    companion object {
        private const val TAG = "BargeInMonitor"
        private const val FRECUENCIA = 16_000
        private const val MUESTRAS_POR_BLOQUE = FRECUENCIA / 10 // 100 ms

        /** Detección sostenida necesaria: 3 bloques = 300 ms de voz seguida. */
        private const val BLOQUES_SOSTENIDOS = 3
    }

    @Volatile private var corriendo = false
    @Volatile private var disparado = false
    private var grabador: AudioRecord? = null
    private var hilo: Thread? = null
    private var aec: AcousticEchoCanceler? = null

    /**
     * Arranca en un hilo propio (la primera vez puede estar bajando el
     * modelo del VAD: eso no puede bloquear el hilo principal).
     */
    @Synchronized
    fun iniciar(): Boolean {
        if (corriendo) return true
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        corriendo = true
        disparado = false
        hilo = Thread({ prepararYCorrer() }, "barge-in-vad").apply {
            isDaemon = true
            start()
        }
        return true
    }

    /** Cierra el micro y el VAD. Idempotente y no lanza. */
    @Synchronized
    fun detener() {
        if (!corriendo && grabador == null) return
        corriendo = false
        hilo = null
        cerrarGrabador()
        try {
            aec?.release()
        } catch (_: Exception) {
            // Ya podía estar liberado.
        }
        aec = null
        VadSherpa.liberar()
    }

    private fun prepararYCorrer() {
        if (!VadSherpa.iniciar(context)) {
            corriendo = false
            Log.w(TAG, "VAD no disponible: sin barge-in en esta sesión")
            return
        }
        if (!corriendo) {
            VadSherpa.liberar()
            return
        }
        val minimo = AudioRecord.getMinBufferSize(
            FRECUENCIA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        )
        if (minimo <= 0) {
            corriendo = false
            VadSherpa.liberar()
            return
        }
        val tamano = maxOf(minimo, MUESTRAS_POR_BLOQUE * 2 * 4)
        val nuevo = abrirGrabador(tamano) ?: run {
            corriendo = false
            VadSherpa.liberar()
            return
        }
        if (!corriendo) {
            try { nuevo.release() } catch (_: Exception) {}
            VadSherpa.liberar()
            return
        }
        grabador = nuevo
        adjuntarAec(nuevo)
        bucle(nuevo)
    }

    private fun abrirGrabador(tamano: Int): AudioRecord? {
        // VOICE_COMMUNICATION trae el AEC del hardware en la mayoría de
        // dispositivos; si no inicializa, caemos a MIC + efecto AEC.
        val fuentes = intArrayOf(
            MediaRecorder.AudioSource.VOICE_COMMUNICATION,
            MediaRecorder.AudioSource.MIC,
        )
        for (fuente in fuentes) {
            val candidato = try {
                AudioRecord(
                    fuente, FRECUENCIA,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    tamano,
                )
            } catch (e: Exception) {
                Log.w(TAG, "AudioRecord($fuente) falló: ${e.message}")
                continue
            }
            if (candidato.state == AudioRecord.STATE_INITIALIZED) return candidato
            candidato.release()
        }
        Log.w(TAG, "Ninguna fuente de audio inicializó")
        return null
    }

    private fun adjuntarAec(grabador: AudioRecord) {
        try {
            if (AcousticEchoCanceler.isAvailable()) {
                aec = AcousticEchoCanceler.create(grabador.audioSessionId)?.also {
                    it.enabled = true
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "AEC no disponible: ${e.message}")
            aec = null
        }
    }

    private fun bucle(grabador: AudioRecord) {
        val bloque = ShortArray(MUESTRAS_POR_BLOQUE)
        val flotante = FloatArray(MUESTRAS_POR_BLOQUE)
        var seguidos = 0
        try {
            grabador.startRecording()
        } catch (e: Exception) {
            Log.w(TAG, "Empezar a grabar: ${e.message}")
            corriendo = false
            return
        }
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
            val hayVoz = VadSherpa.alimentar(muestra)
            seguidos = if (hayVoz) seguidos + 1 else 0
            if (seguidos >= BLOQUES_SOSTENIDOS && !disparado && corriendo) {
                disparado = true
                Log.i(TAG, "Voz sostenida detectada durante reproducción → barge-in")
                alInterrumpir()
            }
        }
    }

    private fun cerrarGrabador() {
        val actual = grabador ?: return
        grabador = null
        try {
            actual.stop()
        } catch (_: IllegalStateException) {
            // Nunca llegó a grabar.
        }
        try {
            actual.release()
        } catch (_: Exception) {
            // Ya liberado.
        }
    }
}
