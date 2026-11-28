package com.example.marionettassistant.data.local

import android.content.Context
import com.example.marionettassistant.localengine.VisionPerceptorBridge
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Acceso serializado al perceptor visual (FastVLM 0.5B).
 *
 * Se mantiene **aparte** del motor de Gemma a propósito: así Gemma conserva su motor de texto
 * cargado y el perceptor se levanta solo durante una sesión de pantalla y se libera al quedar
 * inactivo. Es la diferencia entre pagar ~0,5 s de arranque una vez y reconstruir 2,59 GB.
 *
 * Se autoexcluye si el modelo no está instalado: en ese caso el llamador sigue con OCR solo.
 */
class VisionPerceptorRepository(
    context: Context,
    private val installer: VisionPerceptorInstaller
) : AutoCloseable {

    private val appContext = context.applicationContext
    private val bridge = VisionPerceptorBridge()
    private val mutex = Mutex()
    private val released = AtomicBoolean(false)
    private val cleanupScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile private var idleCloseJob: Job? = null

    fun isAvailable(): Boolean = !released.get() && installer.isInstalled()

    /**
     * Describe la captura en una o dos frases.
     *
     * @return texto descriptivo, o `null` si el perceptor no está disponible o falló. Nunca
     *   lanza: el análisis de pantalla debe poder continuar solo con OCR.
     */
    suspend fun describe(
        imageBytes: ByteArray,
        prompt: String,
        maxTokens: Int = DEFAULT_MAX_TOKENS,
        preferGpu: Boolean = true
    ): String? = withContext(Dispatchers.IO) {
        if (!isAvailable()) return@withContext null
        if (imageBytes.isEmpty()) return@withContext null

        idleCloseJob?.cancel()
        idleCloseJob = null

        mutex.withLock {
            if (!isAvailable()) return@withLock null
            try {
                if (!bridge.isInitialized()) {
                    bridge.initialize(
                        installer.modelFile.absolutePath,
                        appContext.cacheDir.absolutePath,
                        preferGpu
                    )
                }
                val text = bridge.describe(imageBytes, prompt, maxTokens).trim()
                text.ifBlank { null }
            } catch (_: Exception) {
                // Un fallo del perceptor degrada a OCR; nunca rompe la respuesta.
                runCatching { bridge.close() }
                null
            }
        }.also {
            scheduleIdleClose()
        }
    }

    /** Backend realmente usado ("GPU", "CPU" o "NONE"), útil para el diagnóstico. */
    fun activeBackend(): String = runCatching { bridge.getActiveBackend() }.getOrDefault("NONE")

    private fun scheduleIdleClose() {
        idleCloseJob?.cancel()
        idleCloseJob = cleanupScope.launch {
            delay(IDLE_CLOSE_TIMEOUT_MS)
            mutex.withLock { runCatching { bridge.close() } }
        }
    }

    override fun close() {
        if (!released.compareAndSet(false, true)) return
        idleCloseJob?.cancel()
        idleCloseJob = null
        cleanupScope.launch {
            mutex.withLock { runCatching { bridge.close() } }
            cleanupScope.cancel()
        }
    }

    companion object {
        /** Descripción corta: suficiente para contexto, rápida de generar. */
        const val DEFAULT_MAX_TOKENS = 72

        /** El perceptor se libera solo si nadie lo usa; libera ~1,7 GB de RSS. */
        private const val IDLE_CLOSE_TIMEOUT_MS = 120_000L
    }
}
