package com.example.marionettassistant.service

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.RequiresPermission
import androidx.core.content.ContextCompat
import com.example.marionettassistant.domain.music.AnalisisDePulso

/**
 * Escucha lo que suena por el altavoz y dice a qué ritmo va (M2).
 *
 * Envuelve `AudioRecord` y le pasa las muestras a [AnalisisDePulso], que es donde está
 * toda la cuenta. Esta clase solo se ocupa de lo que Android no deja probar en JVM:
 * abrir el micrófono, leer bloques y no filtrar memoria.
 *
 * Reglas de convivencia:
 * - **Un solo micrófono a la vez.** Si se está escuchando al usuario para dictado, esto
 *   no puede estar abierto: la pantalla que lo usa llama a [detener] antes de grabar.
 * - **Nada se guarda.** Las muestras viven en un búfer circular de 6 s que se pisa todo
 *   el rato; no se escribe a disco ni se envía a ninguna parte.
 * - **Se apaga solo** si no hay permiso o el micrófono está ocupado, en vez de dejar
 *   una excepción en un hilo de fondo.
 */
class DetectorDePulso(
    private val context: Context,
    private val alCambiar: (bpm: Int, confianza: Float) -> Unit
) {

    companion object {
        private const val ETIQUETA = "DetectorDePulso"

        /** 16 kHz es de sobra para un bombo y es lo que usan los motores de voz. */
        const val FRECUENCIA = 16_000

        /** Bloques de 100 ms: suficiente resolución y poco gasto. */
        private const val MUESTRAS_POR_BLOQUE = FRECUENCIA / 10

        /** Se guardan 6 s: el mínimo del análisis son 3, y con 6 se nota el doble. */
        private const val TRAMAS_GUARDADAS = AnalisisDePulso.FPS_ENVOLVENTE * 6

        /** Cada cuántos bloques se recalcula (1 s). Antes de eso no hay nada nuevo. */
        private const val BLOQUES_ENTRE_CALCULOS = 10
    }

    private val hiloPrincipal = Handler(Looper.getMainLooper())

    @Volatile
    private var escuchando = false

    private var hilo: Thread? = null
    private var grabador: AudioRecord? = null

    /** Últimas 6 s de envolvente; se pisa en bucle. */
    private val tramas = FloatArray(TRAMAS_GUARDADAS)
    private var siguiente = 0
    private var llenas = 0

    @Volatile
    private var ultimoBpm = 0

    @Volatile
    private var ultimaConfianza = 0f

    fun puedeEscuchar(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    fun estaEscuchando(): Boolean = escuchando

    /** Último resultado, aunque sea de hace un rato. */
    fun ultimo(): AnalisisDePulso.Resultado =
        AnalisisDePulso.Resultado(ultimoBpm, ultimaConfianza)

    /**
     * Abre el micrófono y empieza a medir. Es idempotente.
     *
     * @return false si no hay permiso o el micrófono no se pudo abrir.
     */
    // `puedeEscuchar()` comprueba el permiso justo antes de abrir el micrófono; se
    // declara aquí para que el compilador y el lint lo sepan y no haya sorpresas.
    @RequiresPermission(Manifest.permission.RECORD_AUDIO)
    @Synchronized
    fun iniciar(): Boolean {
        if (escuchando) return true
        if (!puedeEscuchar()) return false

        val minimo = AudioRecord.getMinBufferSize(
            FRECUENCIA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
        )
        if (minimo <= 0) {
            Log.w(ETIQUETA, "El micrófono no admite 16 kHz: sin detección de pulso")
            return false
        }
        val tamano = maxOf(minimo, MUESTRAS_POR_BLOQUE * 2 * 4)

        val nuevo = try {
            AudioRecord(
                MediaRecorder.AudioSource.MIC,
                FRECUENCIA,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                tamano
            )
        } catch (e: Exception) {
            Log.w(ETIQUETA, "No se pudo crear el AudioRecord: ${e.message}")
            return false
        }
        if (nuevo.state != AudioRecord.STATE_INITIALIZED) {
            nuevo.release()
            return false
        }

        grabador = nuevo
        reiniciarBufer()
        escuchando = true
        hilo = Thread({ bucleDeLectura(nuevo) }, "detector-pulso").apply {
            isDaemon = true
            start()
        }
        return true
    }

    /** Cierra el micrófono. Es idempotente y no lanza. */
    @Synchronized
    fun detener() {
        if (!escuchando && grabador == null) return
        escuchando = false
        try {
            grabador?.stop()
        } catch (e: IllegalStateException) {
            Log.w(ETIQUETA, "Parar el AudioRecord: ${e.message}")
        }
        try {
            grabador?.release()
        } catch (e: Exception) {
            Log.w(ETIQUETA, "Liberar el AudioRecord: ${e.message}")
        }
        grabador = null
        hilo?.interrupt()
        hilo = null
        ultimoBpm = 0
        ultimaConfianza = 0f
        reiniciarBufer()
    }

    private fun reiniciarBufer() {
        siguiente = 0
        llenas = 0
        java.util.Arrays.fill(tramas, 0f)
    }

    private fun bucleDeLectura(grabador: AudioRecord) {
        val filtro = AnalisisDePulso.FiltroGraves(FRECUENCIA)
        val bloque = ShortArray(MUESTRAS_POR_BLOQUE)
        val tramaPorBloque = MUESTRAS_POR_BLOQUE / (FRECUENCIA / AnalisisDePulso.FPS_ENVOLVENTE)
        var sumas = DoubleArray(tramaPorBloque)
        var dentro = 0
        var trama = 0
        var bloques = 0

        try {
            grabador.startRecording()
        } catch (e: Exception) {
            Log.w(ETIQUETA, "Empezar a grabar: ${e.message}")
            escuchando = false
            return
        }

        try {
            while (escuchando) {
                val leidas = try {
                    grabador.read(bloque, 0, bloque.size)
                } catch (e: Exception) {
                    -1
                }
                if (leidas <= 0) {
                    if (!escuchando) break
                    // Un fallo de lectura no debe girar en vacío: se cede el turno.
                    // (detener() interrumpe el hilo: hay que salir, no estallar.)
                    try {
                        Thread.sleep(20)
                    } catch (e: InterruptedException) {
                        Thread.currentThread().interrupt()
                        break
                    }
                    continue
                }
                for (i in 0 until leidas) {
                    val filtrada = filtro.procesar(bloque[i] / 32768.0f)
                    // Crash 2026-12-01 (AIOOBE length=10 index=10): aquí se
                    // acumulaba por MUESTRA (dentro llega a 160) en un array de
                    // TRAMAS por bloque (10). La energía va en la trama actual:
                    // sumas[trama] (0..9) — es lo que ya leía la línea del rms.
                    sumas[trama] += (filtrada.toDouble() * filtrada)
                    dentro++
                    if (dentro == (FRECUENCIA / AnalisisDePulso.FPS_ENVOLVENTE)) {
                        val rms = Math.sqrt(sumas[trama] / dentro).toFloat()
                        tramas[siguiente] = rms
                        siguiente = (siguiente + 1) % TRAMAS_GUARDADAS
                        if (llenas < TRAMAS_GUARDADAS) llenas++
                        java.util.Arrays.fill(sumas, 0.0)
                        trama = (trama + 1) % tramaPorBloque
                        dentro = 0
                    }
                }
                bloques++
                if (bloques >= BLOQUES_ENTRE_CALCULOS) {
                    bloques = 0
                    calcular()
                }
            }
        } catch (e: Exception) {
            // Contrato de la clase: este hilo NUNCA tira la app abajo.
            Log.w(ETIQUETA, "Hilo de pulso detenido con seguridad: ${e.message}")
            escuchando = false
        }
    }

    /** Una pasada del análisis sobre lo último que se ha oído. */
    private fun calcular() {
        if (llenas < (AnalisisDePulso.VENTANA_MINIMA_S * AnalisisDePulso.FPS_ENVOLVENTE).toInt()) return
        val ordenada = FloatArray(llenas)
        for (i in 0 until llenas) {
            ordenada[i] = tramas[(siguiente - llenas + i + TRAMAS_GUARDADAS) % TRAMAS_GUARDADAS]
        }
        val resultado = AnalisisDePulso.bpmDesdeEnvolvente(ordenada)
        if (!resultado.util) {
            // Sin pulso claro: se deja de informar en vez de sostener un número viejo.
            if (ultimoBpm != 0) {
                ultimoBpm = 0
                ultimaConfianza = 0f
                avisar(0, 0f)
            }
            return
        }
        // Histéresis: entre un ritmo y su mitad se queda con el que ya tenía, para
        // que el baile no se acelere y se frene cada segundo.
        val elegido = if (ultimoBpm > 0 && AnalisisDePulso.mismaOctava(resultado.bpm, ultimoBpm)) {
            ultimoBpm
        } else {
            resultado.bpm
        }
        if (elegido == ultimoBpm && resultado.confianza <= ultimaConfianza + 0.02f) {
            // Mismo ritmo y sin mejora: no vale la pena avisar otra vez.
            ultimaConfianza = maxOf(ultimaConfianza, resultado.confianza)
            return
        }
        ultimoBpm = elegido
        ultimaConfianza = resultado.confianza
        avisar(elegido, resultado.confianza)
    }

    private fun avisar(bpm: Int, confianza: Float) {
        hiloPrincipal.post { alCambiar(bpm, confianza) }
    }
}
