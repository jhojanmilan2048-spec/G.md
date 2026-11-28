package com.example.marionettassistant.data.local

import android.content.Context
import com.example.marionettassistant.localengine.LiteRtLmBridge
import com.example.marionettassistant.localengine.LocalToolDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.concurrent.atomic.AtomicBoolean

data class LocalHistoryTurn(
    val role: String,
    val content: String
)

data class LocalInferenceOutput(
    val text: String,
    val backend: String
)

class LocalModelUnavailableException(message: String) : Exception(message)

/**
 * Un único motor Gemma por proceso. Serializa las inferencias de chat, documentos,
 * pantalla y WhatsApp para evitar copias concurrentes; lo libera tras dos minutos o
 * cuando se cierra el último repositorio.
 */
private object SharedLocalModelEngine {
    val bridge = LiteRtLmBridge()
    val mutex = Mutex()

    private val referenceLock = Any()
    private var repositoryReferences = 0
    private var idleCloseVersion = 0L
    private var idleCloseJob: Job? = null
    private val cleanupScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun acquire() {
        synchronized(referenceLock) {
            repositoryReferences++
            idleCloseVersion++
            idleCloseJob?.cancel()
            idleCloseJob = null
        }
    }

    fun cancelScheduledClose() {
        synchronized(referenceLock) {
            idleCloseVersion++
            idleCloseJob?.cancel()
            idleCloseJob = null
        }
    }

    fun scheduleIdleClose() {
        val version = synchronized(referenceLock) {
            if (repositoryReferences == 0) return
            idleCloseJob?.cancel()
            idleCloseVersion++
            idleCloseVersion
        }
        val job = cleanupScope.launch {
            delay(IDLE_CLOSE_TIMEOUT_MS)
            mutex.withLock {
                synchronized(referenceLock) {
                    if (version == idleCloseVersion && repositoryReferences > 0) {
                        idleCloseJob = null
                        bridge.close()
                    }
                }
            }
        }
        synchronized(referenceLock) {
            if (version == idleCloseVersion) idleCloseJob = job else job.cancel()
        }
    }

    fun release() {
        val shouldCheck = synchronized(referenceLock) {
            if (repositoryReferences > 0) repositoryReferences--
            if (repositoryReferences == 0) {
                idleCloseVersion++
                idleCloseJob?.cancel()
                idleCloseJob = null
            }
            repositoryReferences == 0
        }
        if (!shouldCheck) return

        cleanupScope.launch {
            mutex.withLock {
                synchronized(referenceLock) {
                    if (repositoryReferences == 0) bridge.close()
                }
            }
        }
    }

    private const val IDLE_CLOSE_TIMEOUT_MS = 120_000L
}

class LocalModelRepository(
    context: Context,
    private val installer: OfflineModelInstaller
) : AutoCloseable {
    private val appContext = context.applicationContext
    private val bridge = SharedLocalModelEngine.bridge
    private val released = AtomicBoolean(false)

    init {
        SharedLocalModelEngine.acquire()
    }

    suspend fun generate(
        systemInstruction: String,
        history: List<LocalHistoryTurn>,
        userMessage: String,
        toolSchemas: List<String> = emptyList(),
        dispatcher: LocalToolDispatcher? = null,
        maxToolCalls: Int = 2,
        maxOutputTokens: Int = 384,
        preferGpu: Boolean = true
    ): LocalInferenceOutput = withContext(Dispatchers.IO) {
        ensureOpen()
        if (!installer.isInstalled()) {
            throw LocalModelUnavailableException("El modelo local no está instalado o no pasó la verificación.")
        }
        if (userMessage.length > MAX_LOCAL_INPUT_CHARS) {
            throw LocalModelUnavailableException("El mensaje es demasiado largo para el modo offline; acórtalo e inténtalo de nuevo.")
        }

        SharedLocalModelEngine.cancelScheduledClose()
        try {
            SharedLocalModelEngine.mutex.withLock {
                SharedLocalModelEngine.cancelScheduledClose()
                ensureOpen()
                val modelFile = installer.modelFile
                if (!bridge.isInitialized()) {
                    bridge.initialize(
                        modelFile.absolutePath,
                        appContext.cacheDir.absolutePath,
                        preferGpu
                    )
                }

                val roles = history.map { it.role }
                val contents = history.map { it.content }
                val answer = bridge.generate(
                    systemInstruction,
                    roles,
                    contents,
                    userMessage,
                    toolSchemas,
                    dispatcher,
                    maxToolCalls,
                    maxOutputTokens
                )
                LocalInferenceOutput(answer, bridge.activeBackend)
            }
        } finally {
            SharedLocalModelEngine.scheduleIdleClose()
        }
    }

    /** Una sola pregunta y una captura; no carga historial, herramientas ni persistencia. */
    suspend fun analyzeScreen(
        systemInstruction: String,
        userQuestion: String,
        imageBytes: ByteArray,
        maxOutputTokens: Int = 384,
        preferGpu: Boolean = true
    ): LocalInferenceOutput = withContext(Dispatchers.IO) {
        try {
            ensureOpen()
            if (!installer.isInstalled()) {
                throw LocalModelUnavailableException("El modelo local no está instalado o no pasó la verificación.")
            }
            if (userQuestion.isBlank() || userQuestion.length > MAX_SCREEN_QUESTION_CHARS) {
                throw LocalModelUnavailableException("La pregunta debe tener entre 1 y 1.200 caracteres.")
            }
            if (imageBytes.isEmpty() || imageBytes.size > MAX_SCREEN_IMAGE_BYTES) {
                throw LocalModelUnavailableException("La captura local no es válida o supera el límite de tamaño.")
            }

            SharedLocalModelEngine.cancelScheduledClose()
            try {
                SharedLocalModelEngine.mutex.withLock {
                    SharedLocalModelEngine.cancelScheduledClose()
                    ensureOpen()
                    val modelFile = installer.modelFile
                    if (!bridge.isVisionEnabled()) {
                        bridge.initialize(
                            modelFile.absolutePath,
                            appContext.cacheDir.absolutePath,
                            preferGpu,
                            true
                        )
                    }

                    val answer = bridge.generateWithImage(
                        systemInstruction,
                        userQuestion,
                        imageBytes,
                        maxOutputTokens
                    )
                    LocalInferenceOutput(answer, bridge.activeBackend)
                }
            } finally {
                SharedLocalModelEngine.scheduleIdleClose()
            }
        } finally {
            imageBytes.fill(0)
        }
    }

    private fun ensureOpen() {
        check(!released.get()) { "El repositorio local ya fue cerrado." }
    }

    override fun close() {
        if (released.compareAndSet(false, true)) SharedLocalModelEngine.release()
    }

    companion object {
        private const val MAX_LOCAL_INPUT_CHARS = 8_000
        private const val MAX_SCREEN_QUESTION_CHARS = 1_200
        private const val MAX_SCREEN_IMAGE_BYTES = 1_500_000
    }
}
