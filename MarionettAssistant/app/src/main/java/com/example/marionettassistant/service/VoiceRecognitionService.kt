package com.example.marionettassistant.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import androidx.core.app.NotificationCompat
import com.example.marionettassistant.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * VoiceRecognitionService.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Servicio de reconocimiento de voz continuo.
 * - El chat normal usa SpeechRecognizer; pantalla local exige createOnDeviceSpeechRecognizer.
 * - La ruta local no hace fallback a proveedores remotos.
 * - Se detiene automáticamente cuando TTS está hablando.
 * - Se reinicia automáticamente cuando termina el silencio.
 * - Comunica resultados via StateFlow (singleton en companion object).
 */
class VoiceRecognitionService : Service() {

    companion object {
        private const val TAG                  = "VoiceRecognitionService"
        private const val CHANNEL_ID           = "marionett_voice_channel"
        private const val NOTIFICATION_ID      = 2

        // ── Estado compartido con ChatActivity/ViewModel ──────────────
        private val _textoReconocido = MutableStateFlow<String?>(null)
        val textoReconocido: StateFlow<String?> = _textoReconocido.asStateFlow()

        private val _escuchando = MutableStateFlow(false)
        val escuchando: StateFlow<Boolean> = _escuchando.asStateFlow()

        // ── Control externo ───────────────────────────────────────────
        @Volatile
        var pausadoPorTTS = false

        fun emitirTexto(texto: String) {
            _textoReconocido.value = texto
        }

        fun consumirTexto() {
            _textoReconocido.value = null
        }

        // ── Intents de control ────────────────────────────────────────
        const val ACTION_START  = "com.example.marionettassistant.VOICE_START"
        const val ACTION_START_LOCAL = "com.example.marionettassistant.VOICE_START_ON_DEVICE"
        const val ACTION_STOP   = "com.example.marionettassistant.VOICE_STOP"
        const val ACTION_PAUSE  = "com.example.marionettassistant.VOICE_PAUSE"
        const val ACTION_RESUME = "com.example.marionettassistant.VOICE_RESUME"

        fun isOnDeviceRecognitionAvailable(context: android.content.Context): Boolean =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
    }

    // ─── SpeechRecognizer ─────────────────────────────────────────────
    private var speechRecognizer: SpeechRecognizer? = null
    private var debeMantenerseActivo = false
    private var escuchaActiva = false
    private var localOnlyMode = false

    private fun createRecognizerIntent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
        )
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES")
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, localOnlyMode)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
    }

    // ─── Lifecycle ────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        crearCanalNotificacion()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                crearNotificacion(),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, crearNotificacion())
        }
        actualizarNotificacion()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START,
            ACTION_START_LOCAL -> {
                val requestedLocalMode = intent.action == ACTION_START_LOCAL
                if (localOnlyMode != requestedLocalMode || speechRecognizer == null) {
                    localOnlyMode = requestedLocalMode
                    inicializarSpeechRecognizer()
                }
                debeMantenerseActivo = true
                pausadoPorTTS = false
                iniciarEscucha()
                actualizarNotificacion()
            }
            ACTION_STOP   -> {
                debeMantenerseActivo = false
                detenerEscucha()
                stopSelf()
            }
            ACTION_PAUSE  -> {
                pausadoPorTTS = true
                detenerEscucha()
                actualizarNotificacion()
                Log.d(TAG, "STT pausado temporalmente")
            }
            ACTION_RESUME -> {
                debeMantenerseActivo = true
                pausadoPorTTS = false
                if (debeMantenerseActivo) {
                    // Pequeño delay para que TTS termine completamente
                    android.os.Handler(mainLooper).postDelayed({
                        iniciarEscucha()
                    }, 800L)
                }
                actualizarNotificacion()
                Log.d(TAG, "STT reanudado")
            }
        }
        // Si Android recrea el servicio, redeliver la última acción: START/RESUME
        // solo si estaba activo y PAUSE si la Activity pasó a segundo plano.
        return START_REDELIVER_INTENT
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        debeMantenerseActivo = false
        detenerEscucha()
        speechRecognizer?.destroy()
        speechRecognizer = null
        _escuchando.value = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    // ─── SpeechRecognizer ─────────────────────────────────────────────

    private fun inicializarSpeechRecognizer() {
        speechRecognizer?.destroy()
        speechRecognizer = null

        if (localOnlyMode) {
            if (!isOnDeviceRecognitionAvailable(this)) {
                Log.w(TAG, "El reconocimiento estrictamente local no está disponible; no se usará un proveedor remoto.")
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                speechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this).apply {
                    setRecognitionListener(recognitionListener)
                }
            }
            return
        }

        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            Log.w(TAG, "SpeechRecognizer no disponible en este dispositivo")
            return
        }
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
            setRecognitionListener(recognitionListener)
        }
    }

    private fun iniciarEscucha() {
        if (pausadoPorTTS || !debeMantenerseActivo || escuchaActiva) return
        val recognizer = speechRecognizer
        if (recognizer == null) {
            _escuchando.value = false
            return
        }

        try {
            escuchaActiva = true
            recognizer.startListening(createRecognizerIntent())
            _escuchando.value = true
            Log.d(TAG, "Escuchando...")
        } catch (e: Exception) {
            escuchaActiva = false
            Log.w(TAG, "Error al iniciar escucha: ${e.message}")
            _escuchando.value = false
        }
    }

    private fun detenerEscucha() {
        try {
            speechRecognizer?.stopListening()
            speechRecognizer?.cancel()
        } catch (e: Exception) {
            Log.w(TAG, "Error al detener escucha: ${e.message}")
        }
        escuchaActiva = false
        _escuchando.value = false
    }

    private fun reiniciarEscucha(delayMs: Long = 300L) {
        if (!debeMantenerseActivo || pausadoPorTTS) return
        android.os.Handler(mainLooper).postDelayed({
            if (debeMantenerseActivo && !pausadoPorTTS) {
                iniciarEscucha()
            }
        }, delayMs)
    }

    // ─── RecognitionListener ──────────────────────────────────────────

    private val recognitionListener = object : RecognitionListener {

        override fun onResults(results: Bundle?) {
            escuchaActiva = false
            _escuchando.value = false
            val textos = results
                ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            val texto = textos?.firstOrNull()?.trim() ?: ""

            if (texto.isNotEmpty()) {
                // El transcript vive solo en memoria; nunca se escribe en Logcat.
                emitirTexto(texto)
            }
            // Reiniciar escucha automáticamente
            reiniciarEscucha()
        }

        override fun onError(error: Int) {
            escuchaActiva = false
            _escuchando.value = false
            val descripcion = when (error) {
                SpeechRecognizer.ERROR_NO_MATCH          -> "Sin coincidencia"
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT    -> "Timeout de voz"
                SpeechRecognizer.ERROR_AUDIO             -> "Error de audio"
                SpeechRecognizer.ERROR_NETWORK           -> "Error de red"
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY   -> "Reconocedor ocupado"
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Sin permisos"
                else -> "Error $error"
            }
            Log.w(TAG, "STT Error: $descripcion")

            // Reiniciar con delay mayor en errores de red/audio
            val delay = when (error) {
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> 1500L
                SpeechRecognizer.ERROR_AUDIO           -> 1000L
                SpeechRecognizer.ERROR_NETWORK         -> 2000L
                else                                   -> 500L
            }
            reiniciarEscucha(delay)
        }

        override fun onReadyForSpeech(params: Bundle?) {
            escuchaActiva = true
            _escuchando.value = true
        }

        override fun onBeginningOfSpeech() {
            Log.d(TAG, "Detectando voz...")
        }

        override fun onEndOfSpeech() {
            _escuchando.value = false
        }

        // ── Callbacks requeridos por la interfaz (no usados) ──────────
        override fun onRmsChanged(rmsdB: Float)              {}
        override fun onBufferReceived(buffer: ByteArray?)    {}
        override fun onPartialResults(partialResults: Bundle?){}
        override fun onEvent(eventType: Int, params: Bundle?) {}
    }

    // ─── Notificación Foreground ──────────────────────────────────────

    private fun crearCanalNotificacion() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val canal = NotificationChannel(
                CHANNEL_ID,
                "Marionett Voz",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description    = "Reconocimiento de voz activo"
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java)
                .createNotificationChannel(canal)
        }
    }

    private fun crearNotificacion(): Notification {
        val (titulo, texto) = when {
            !debeMantenerseActivo && speechRecognizer == null ->
                "Preparando reconocimiento de voz" to "Se está verificando el servicio de voz disponible."
            localOnlyMode && speechRecognizer == null ->
                "Voz local no disponible" to
                        "Puedes escribir la pregunta. No se cambiará a un servicio remoto."
            localOnlyMode && (!debeMantenerseActivo || pausadoPorTTS) ->
                "Voz local en pausa" to
                        "La captura de voz se reanudará al volver a primer plano."
            localOnlyMode ->
                "Reconocimiento de voz local" to
                        "La voz se procesa en este dispositivo; no se envía a la nube."
            speechRecognizer == null ->
                "Reconocimiento de voz no disponible" to
                        "Este dispositivo no ofrece el servicio de voz necesario."
            !debeMantenerseActivo || pausadoPorTTS ->
                "Micrófono en pausa" to
                        "El reconocimiento se reanudará al terminar la pausa temporal."
            else ->
                "Marionett te escucha" to
                        "Reconocimiento de voz activo mientras la app está en primer plano."
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setSilent(true)
            .build()
    }

    private fun actualizarNotificacion() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, crearNotificacion())
    }
}