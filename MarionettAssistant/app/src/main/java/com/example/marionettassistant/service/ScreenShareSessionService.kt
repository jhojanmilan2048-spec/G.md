package com.example.marionettassistant.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import android.util.Size
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.min

/** Estado temporal de pantalla; no contiene imágenes persistidas ni datos de red. */
enum class LiveSharePhase { IDLE, CONNECTING, ACTIVE, ERROR }

data class LiveShareUiState(
    val phase: LiveSharePhase = LiveSharePhase.IDLE,
    val detail: String = "",
    val localMode: Boolean = false,
    val isAnalyzing: Boolean = false,
    val lastQuestion: String = "",
    val lastAnswer: String = "",
    val microphoneEnabled: Boolean = false
) {
    val isRunning: Boolean
        get() = phase == LiveSharePhase.CONNECTING || phase == LiveSharePhase.ACTIVE
}

object LiveShareSessionState {
    private val _state = kotlinx.coroutines.flow.MutableStateFlow(LiveShareUiState())
    val state: kotlinx.coroutines.flow.StateFlow<LiveShareUiState> = _state

    internal fun update(transform: (LiveShareUiState) -> LiveShareUiState) {
        _state.update(transform)
    }

    internal fun set(value: LiveShareUiState) {
        _state.value = value
    }
}

/** Mantiene únicamente el último JPEG en memoria volátil; nunca lo escribe a disco. */
object LocalScreenFrameStore {
    private const val MAX_FRAME_BYTES = 1_500_000
    private var latestFrame: ByteArray? = null

    @Synchronized
    fun publish(frame: ByteArray) {
        if (frame.isEmpty() || frame.size > MAX_FRAME_BYTES) {
            latestFrame?.fill(0)
            latestFrame = null
            return
        }
        latestFrame?.fill(0)
        latestFrame = frame.copyOf()
    }

    @Synchronized
    fun snapshot(): ByteArray? = latestFrame?.copyOf()

    @Synchronized
    fun clear() {
        latestFrame?.fill(0)
        latestFrame = null
    }
}

/** Captura MediaProjection en el dispositivo y conserva solo el fotograma más reciente. */
class ScreenShareSessionService : Service() {
    companion object {
        private const val TAG = "LocalScreenShare"
        private const val CHANNEL_ID = "marionett_local_screen_share"
        private const val NOTIFICATION_ID = 31
        private const val MAX_CAPTURE_DIMENSION = 1280
        private const val MIN_CAPTURE_INTERVAL_MS = 1_000L

        const val ACTION_START = "com.example.marionettassistant.LOCAL_SCREEN_START"
        const val ACTION_STOP = "com.example.marionettassistant.LOCAL_SCREEN_STOP"
        const val EXTRA_RESULT_CODE = "projection_result_code"
        const val EXTRA_RESULT_DATA = "projection_result_data"

        fun isRunning(): Boolean = LiveShareSessionState.state.value.isRunning
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val tearingDown = AtomicBoolean(false)

    private var projection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null
    @Volatile private var lastFrameCapturedAt = 0L
    @Volatile private var pendingCaptureSize: Size? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
                @Suppress("DEPRECATION")
                val resultData = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA) as? Intent
                }
                if (resultData == null) {
                    failAndStop("Android no devolvió el permiso de captura de pantalla.")
                } else {
                    startSession(resultCode, resultData)
                }
            }
            ACTION_STOP -> stopSession()
            else -> stopSelf(startId)
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        if (!tearingDown.get()) {
            tearingDown.set(true)
            teardownResources(projectionAlreadyStopped = false)
            LocalScreenFrameStore.clear()
            if (LiveShareSessionState.state.value.isRunning) {
                LiveShareSessionState.set(LiveShareUiState())
            }
        }
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun startSession(resultCode: Int, resultData: Intent) {
        if (projection != null) return
        tearingDown.set(false)
        LocalScreenFrameStore.clear()
        lastFrameCapturedAt = 0L
        pendingCaptureSize = null

        try {
            startAsForegroundService()
            val manager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val createdProjection = manager.getMediaProjection(resultCode, resultData)
                ?: throw IOException("Android no pudo iniciar la captura de pantalla.")
            projection = createdProjection
            registerProjectionCallbacks(createdProjection)
            LiveShareSessionState.set(
                LiveShareUiState(
                    phase = LiveSharePhase.CONNECTING,
                    detail = "Preparando la captura local…",
                    localMode = true
                )
            )

            serviceScope.launch {
                try {
                    startVirtualDisplay()
                    if (!tearingDown.get()) {
                        LiveShareSessionState.set(
                            LiveShareUiState(
                                phase = LiveSharePhase.ACTIVE,
                                detail = "Pantalla solo en este teléfono. Pregunta por texto o voz; Gemma analiza al preguntar.",
                                localMode = true
                            )
                        )
                        updateNotification()
                    }
                } catch (error: Exception) {
                    Log.w(TAG, "Falló la captura local (${error.javaClass.simpleName}).")
                    failAndStop("No se pudo iniciar la captura local autorizada de pantalla.")
                }
            }
        } catch (error: Exception) {
            Log.w(TAG, "No se pudo inicializar MediaProjection (${error.javaClass.simpleName}).")
            failAndStop("No se pudo iniciar la captura autorizada de pantalla.")
        }
    }

    private fun startAsForegroundService() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun registerProjectionCallbacks(mediaProjection: MediaProjection) {
        val callback = object : MediaProjection.Callback() {
            override fun onStop() {
                if (!tearingDown.get()) stopSession(projectionAlreadyStopped = true)
            }

            override fun onCapturedContentResize(width: Int, height: Int) {
                if (width > 0 && height > 0) {
                    val requested = Size(width, height)
                    pendingCaptureSize = requested
                    resizeCaptureSurface(requested)
                }
            }
        }
        projectionCallback = callback
        mediaProjection.registerCallback(callback, Handler(mainLooper))
    }

    private suspend fun startVirtualDisplay() = withContext(Dispatchers.Main.immediate) {
        val mediaProjection = projection ?: throw IOException("La proyección ya no está activa.")
        if (virtualDisplay != null) return@withContext

        val requestedSize = pendingCaptureSize ?: screenSize()
        val outputSize = scaledSize(requestedSize.width, requestedSize.height)
        val reader = createImageReader(outputSize)
        val display = try {
            mediaProjection.createVirtualDisplay(
                "Marionett Local Screen",
                outputSize.width,
                outputSize.height,
                resources.displayMetrics.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                captureHandler
            ) ?: throw IOException("Android no pudo crear la pantalla virtual.")
        } catch (error: Exception) {
            reader.setOnImageAvailableListener(null, null)
            reader.close()
            throw error
        }
        imageReader = reader
        virtualDisplay = display
    }

    private fun createImageReader(size: Size): ImageReader {
        if (captureThread == null) {
            captureThread = HandlerThread("MarionettLocalCapture").apply { start() }
            captureHandler = Handler(captureThread!!.looper)
        }
        return ImageReader.newInstance(
            size.width,
            size.height,
            PixelFormat.RGBA_8888,
            2
        ).also { reader ->
            reader.setOnImageAvailableListener(::onImageAvailable, captureHandler)
        }
    }

    private fun resizeCaptureSurface(requested: Size) {
        val display = virtualDisplay ?: return
        val oldReader = imageReader ?: return
        val nextSize = scaledSize(requested.width, requested.height)
        if (nextSize.width == oldReader.width && nextSize.height == oldReader.height) return

        val nextReader = try {
            createImageReader(nextSize)
        } catch (error: Exception) {
            Log.w(TAG, "No se pudo actualizar el tamaño de captura local.")
            return
        }
        try {
            display.resize(nextSize.width, nextSize.height, resources.displayMetrics.densityDpi)
            display.setSurface(nextReader.surface)
            imageReader = nextReader
            oldReader.setOnImageAvailableListener(null, null)
            oldReader.close()
        } catch (error: Exception) {
            nextReader.setOnImageAvailableListener(null, null)
            nextReader.close()
            Log.w(TAG, "No se pudo redimensionar la pantalla virtual.")
        }
    }

    private fun screenSize(): Size {
        val windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val bounds = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            windowManager.maximumWindowMetrics.bounds
        } else {
            @Suppress("DEPRECATION")
            val display = windowManager.defaultDisplay
            val metrics = android.util.DisplayMetrics()
            @Suppress("DEPRECATION")
            display.getRealMetrics(metrics)
            Rect(0, 0, metrics.widthPixels, metrics.heightPixels)
        }
        return Size(bounds.width().coerceAtLeast(1), bounds.height().coerceAtLeast(1))
    }

    private fun scaledSize(width: Int, height: Int): Size {
        val safeWidth = width.coerceAtLeast(1)
        val safeHeight = height.coerceAtLeast(1)
        val scale = min(1f, MAX_CAPTURE_DIMENSION.toFloat() / max(safeWidth, safeHeight))
        return Size(
            (safeWidth * scale).toInt().coerceAtLeast(1),
            (safeHeight * scale).toInt().coerceAtLeast(1)
        )
    }

    private fun onImageAvailable(reader: ImageReader) {
        val image = try {
            reader.acquireLatestImage()
        } catch (_: IllegalStateException) {
            null
        } ?: return

        try {
            if (LiveShareSessionState.state.value.phase != LiveSharePhase.ACTIVE) return
            val now = SystemClock.elapsedRealtime()
            if (now - lastFrameCapturedAt < MIN_CAPTURE_INTERVAL_MS) return
            lastFrameCapturedAt = now
            val jpeg = imageToJpeg(image) ?: return
            try {
                LocalScreenFrameStore.publish(jpeg)
            } finally {
                jpeg.fill(0)
            }
        } catch (error: Exception) {
            Log.w(TAG, "Se descartó un fotograma local (${error.javaClass.simpleName}).")
        } finally {
            image.close()
        }
    }

    private fun imageToJpeg(image: Image): ByteArray? {
        val plane = image.planes.firstOrNull() ?: return null
        val pixelStride = plane.pixelStride
        if (pixelStride <= 0) return null
        val paddedWidth = plane.rowStride / pixelStride
        if (paddedWidth < image.width) return null

        var padded: Bitmap? = null
        var cropped: Bitmap? = null
        var scaled: Bitmap? = null
        try {
            val paddedBitmap = Bitmap.createBitmap(paddedWidth, image.height, Bitmap.Config.ARGB_8888)
            padded = paddedBitmap
            paddedBitmap.copyPixelsFromBuffer(plane.buffer)
            val croppedBitmap = if (paddedWidth == image.width) paddedBitmap else {
                Bitmap.createBitmap(paddedBitmap, 0, 0, image.width, image.height)
            }
            cropped = croppedBitmap
            val outputSize = scaledSize(image.width, image.height)
            val scaledBitmap = if (outputSize.width == image.width && outputSize.height == image.height) {
                croppedBitmap
            } else {
                Bitmap.createScaledBitmap(croppedBitmap, outputSize.width, outputSize.height, true)
            }
            scaled = scaledBitmap
            return ByteArrayOutputStream().use { output ->
                if (!scaledBitmap.compress(Bitmap.CompressFormat.JPEG, 72, output)) return null
                output.toByteArray()
            }
        } finally {
            if (scaled != null && scaled !== cropped && scaled !== padded) scaled.recycle()
            if (cropped != null && cropped !== padded) cropped.recycle()
            padded?.recycle()
        }
    }

    private fun stopSession(projectionAlreadyStopped: Boolean = false) {
        terminate(error = null, projectionAlreadyStopped = projectionAlreadyStopped)
    }

    private fun failAndStop(message: String) {
        serviceScope.launch(Dispatchers.Main.immediate) {
            terminate(error = message)
        }
    }

    private fun terminate(error: String?, projectionAlreadyStopped: Boolean = false) {
        if (!tearingDown.compareAndSet(false, true)) return
        teardownResources(projectionAlreadyStopped)
        LocalScreenFrameStore.clear()
        val nextState = if (error == null) {
            LiveShareUiState()
        } else {
            LiveShareUiState(
                phase = LiveSharePhase.ERROR,
                detail = error,
                localMode = true
            )
        }
        LiveShareSessionState.set(nextState)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun teardownResources(projectionAlreadyStopped: Boolean) {
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.setOnImageAvailableListener(null, null)
        runCatching { imageReader?.close() }
        imageReader = null
        captureThread?.quitSafely()
        captureThread = null
        captureHandler = null

        val activeProjection = projection
        projection = null
        val callback = projectionCallback
        projectionCallback = null
        if (activeProjection != null && callback != null) {
            runCatching { activeProjection.unregisterCallback(callback) }
        }
        if (!projectionAlreadyStopped) runCatching { activeProjection?.stop() }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Pantalla local de Marionett",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Captura de pantalla únicamente en este dispositivo; no se envían fotogramas a Internet."
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val stopIntent = Intent(this, ScreenShareSessionService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this,
            NOTIFICATION_ID,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("Captura local de pantalla activa")
            .setContentText("Solo en este teléfono · análisis Gemma al preguntar")
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_media_pause, "Detener", stopPendingIntent)
            .build()
    }

    private fun updateNotification() {
        if (tearingDown.get()) return
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, buildNotification())
    }
}
