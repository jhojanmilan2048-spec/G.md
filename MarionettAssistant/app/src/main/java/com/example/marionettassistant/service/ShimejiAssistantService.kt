package com.example.marionettassistant.service

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.example.marionettassistant.AppDatabase
import com.example.marionettassistant.domain.avatar.AnimationTriggers
import com.example.marionettassistant.domain.voz.VozDaniela
import com.example.marionettassistant.R
import com.example.marionettassistant.data.remote.GroqRepository
import com.example.marionettassistant.ui.chat.ChatActivity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID
import kotlin.math.abs

/**
 * Mantiene una escucha de palabra clave estrictamente on-device. Tras reconocer
 * «Marionett, actívate», muestra el Chibi y envía a Groq únicamente las
 * transcripciones de esa sesión de voz (nunca audio crudo ni fallback local).
 */
class ShimejiAssistantService : Service() {

    companion object {
        private const val TAG = "ShimejiAssistant"
        private const val PREFS_NAME = "MarionettShimeji"
        private const val KEY_WAKE_ENABLED = "wake_word_enabled"
        private const val KEY_OVERLAY_X = "overlay_x"
        private const val KEY_OVERLAY_Y = "overlay_y"
        private const val CHANNEL_ID = "marionett_shimeji_voice"
        private const val NOTIFICATION_ID = 510
        private const val ERROR_NOTIFICATION_ID = 511
        private const val MAX_SESSION_MESSAGES = 12
        private const val MAX_SPOKEN_CHARS = 1_200
        private const val MAX_BUBBLE_CHARS = 260

        const val ACTION_START = "com.example.marionettassistant.SHIMEJI_WAKE_START"
        const val ACTION_STOP = "com.example.marionettassistant.SHIMEJI_WAKE_STOP"

        fun isWakeEnabled(context: Context): Boolean = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_WAKE_ENABLED, false)

        fun setWakeEnabled(context: Context, enabled: Boolean) {
            context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_WAKE_ENABLED, enabled)
                .apply()
        }

        fun start(context: Context) {
            val intent = Intent(context, ShimejiAssistantService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    private enum class ListeningMode { WAKE_WORD, CONVERSATION, STOPPED }
    private data class VoiceTurn(val isUser: Boolean, val text: String)

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val sessionHistory = mutableListOf<VoiceTurn>()
    private var responseJob: Job? = null
    private var speechRecognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var groqRepository: GroqRepository? = null
    private var windowManager: WindowManager? = null
    private var overlayRoot: LinearLayout? = null
    private var overlayBubble: TextView? = null
    private var overlayMouth: ShimejiLipSyncView? = null
    private var overlayAnimator: ObjectAnimator? = null
    private var overlayImage: ImageView? = null
    private var overlayReaction: android.animation.Animator? = null
    private var overlayParams: WindowManager.LayoutParams? = null
    private var listeningMode = ListeningMode.WAKE_WORD
    private var recognitionActive = false
    private var ttsReady = false
    private var ttsInitializationComplete = false
    // G7 (v1.64.32) — barge-in: al empezar a hablar se abre el micro
    // selectivo con el VAD de sherpa; al parar, se cierra. Todos los
    // caminos de speaking pasan por este setter.
    private val bargeIn = BargeInMonitor(this) {
        mainHandler.post { alDetectarVozEnReproduccion() }
    }
    // G7 (v1.64.33) — KWS «Marionett»: en WAKE_WORD manda el KWS y el
    // reconocedor NO arranca (nunca dos micrófonos). Si el KWS no puede
    // prepararse, alFallar devuelve el mando al reconocedor de siempre.
    @Volatile private var kwsIntentado = false
    // Cerrar voz (M12): despedida hablada → tras el TTS, vuelta a reposo.
    @Volatile private var cierrePendiente = false
    private val kwMonitor = KwMonitor(
        this,
        mainHandler,
        alFallar = {
            kwsIntentado = false
            startRecognitionIfAllowed()
        },
        alPalabraClave = {
            if (listeningMode == ListeningMode.WAKE_WORD) activateShimeji("")
        },
    )
    private var speaking = false
        set(value) {
            val antes = field
            field = value
            if (value && !antes) bargeIn.iniciar()
            else if (!value && antes) bargeIn.detener()
        }
    private var waitingForGroq = false
    private var pendingSpeech: String? = null
    private var currentUtteranceId: String? = null
    private var currentSpeechText = ""
    private var lastLipSyncRangeAt = 0L
    private var fallbackMouthOpen = false
    private var consecutiveRecognizerErrors = 0
    private var consecutiveStartFailures = 0
    private var notificationStatus = "Reconocimiento on-device activo. Di: «Marionett, actívate»."
    private var touchDownX = 0f
    private var touchDownY = 0f
    private var touchOriginX = 0
    private var touchOriginY = 0
    private var touchMoved = false
    private val recognitionRestart = Runnable { startRecognitionIfAllowed() }
    private val closeMouthRunnable = Runnable {
        if (speaking) overlayMouth?.animateOpening(0f, 70L)
    }
    private val lipSyncFallback = object : Runnable {
        override fun run() {
            if (!speaking || currentUtteranceId == null ||
                listeningMode != ListeningMode.CONVERSATION
            ) {
                overlayMouth?.animateOpening(0f, 70L)
                return
            }
            val now = SystemClock.uptimeMillis()
            if (lastLipSyncRangeAt == 0L || now - lastLipSyncRangeAt >= 420L) {
                fallbackMouthOpen = !fallbackMouthOpen
                overlayMouth?.animateOpening(if (fallbackMouthOpen) 0.88f else 0f, 75L)
            }
            mainHandler.postDelayed(this, 145L)
        }
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        createNotificationChannel()
        initializeTextToSpeech()
        VozDaniela.precalentar(this)   // v1.31.5: que la primera frase no pague el arranque
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopAssistant(clearPreference = true)
            return START_NOT_STICKY
        }
        if (!isWakeEnabled(this)) {
            stopSelf(startId)
            return START_NOT_STICKY
        }

        try {
            val notification = buildNotification()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (error: Exception) {
            Log.w(TAG, "Android no permitió iniciar el servicio de micrófono: ${error.javaClass.simpleName}")
            failAndStop("Android no permitió iniciar el micrófono en primer plano.")
            return START_NOT_STICKY
        }

        if (!VoiceRecognitionService.isOnDeviceRecognitionAvailable(this)) {
            failAndStop("El reconocimiento de voz on-device no está disponible; la activación quedó apagada.")
            return START_NOT_STICKY
        }

        if (speechRecognizer == null) initializeOnDeviceRecognizer()
        else if (!recognitionActive && !speaking && !waitingForGroq) startRecognitionIfAllowed()
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        listeningMode = ListeningMode.STOPPED
        kwMonitor.detener()
        mainHandler.removeCallbacksAndMessages(null)
        responseJob?.cancel()
        responseJob = null
        speechRecognizer?.cancel()
        speechRecognizer?.destroy()
        speechRecognizer = null
        removeOverlay()
        tts?.stop()
        tts?.shutdown()
        tts = null
        serviceScope.cancel()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun initializeOnDeviceRecognizer() {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
                !SpeechRecognizer.isOnDeviceRecognitionAvailable(this)
            ) {
                failAndStop("Este teléfono no ofrece reconocimiento de voz estrictamente local.")
                return
            }
            speechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this).apply {
                setRecognitionListener(recognitionListener)
            }
            listeningMode = ListeningMode.WAKE_WORD
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED
            ) {
                kwsIntentado = true
                kwMonitor.iniciar()
            }
            startRecognitionIfAllowed()
        } catch (error: Exception) {
            Log.w(TAG, "No se pudo crear el reconocedor on-device: ${error.javaClass.simpleName}")
            failAndStop("No se pudo iniciar el reconocimiento local. No se usará uno remoto.")
        }
    }

    private fun createRecognizerIntent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES")
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1_300L)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L)
    }

    private fun startRecognitionIfAllowed() {
        if (listeningMode == ListeningMode.STOPPED || recognitionActive || speaking || waitingForGroq) return
        // G7: el KWS de palabra clave manda en WAKE_WORD (si puede).
        if (listeningMode == ListeningMode.WAKE_WORD && kwsIntentado) return
        val recognizer = speechRecognizer ?: return
        try {
            recognitionActive = true
            recognizer.startListening(createRecognizerIntent())
            consecutiveStartFailures = 0
        } catch (error: SecurityException) {
            recognitionActive = false
            failAndStop("Falta permiso de micrófono. La activación por voz quedó apagada.")
        } catch (error: Exception) {
            recognitionActive = false
            consecutiveStartFailures++
            Log.w(TAG, "No se pudo iniciar la escucha local: ${error.javaClass.simpleName}")
            if (consecutiveStartFailures >= 5) {
                failAndStop("El reconocedor local no pudo iniciar. La palabra clave quedó apagada.")
            } else {
                scheduleRecognitionRestart(1_000L)
            }
        }
    }

    private fun stopRecognition() {
        mainHandler.removeCallbacks(recognitionRestart)
        recognitionActive = false
        try {
            speechRecognizer?.cancel()
        } catch (_: Exception) {
            // El servicio puede estar ya cerrando la sesión actual.
        }
    }

    private fun scheduleRecognitionRestart(delayMs: Long = 350L) {
        // Si la despedida no pudo hablar (TTS caído), el cierre no se
        // dispara mágicamente después: cualquier reanudación limpie el flag.
        // Los caminos de cierre REAL (finishSpeaking/Daniela) no llegan aquí.
        cierrePendiente = false
        mainHandler.removeCallbacks(recognitionRestart)
        mainHandler.postDelayed(recognitionRestart, delayMs)
    }

    private val recognitionListener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {
            recognitionActive = true
            consecutiveRecognizerErrors = 0
            consecutiveStartFailures = 0
            if (listeningMode == ListeningMode.CONVERSATION && !waitingForGroq && !speaking) {
                setOverlayBubble("Escuchando…")
                reaccionarOverlay("escucha")
            }
        }

        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit

        override fun onResults(results: Bundle?) {
            recognitionActive = false
            consecutiveRecognizerErrors = 0
            val transcript = results
                ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull()
                ?.trim()
                .orEmpty()
            if (transcript.isNotBlank()) handleTranscript(transcript)
            else scheduleRecognitionRestart()
        }

        override fun onError(error: Int) {
            recognitionActive = false
            when (error) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                    failAndStop("Falta permiso de micrófono. La activación por voz quedó apagada.")
                    return
                }
                SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED,
                SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> {
                    failAndStop("El teléfono no tiene reconocimiento local disponible para español.")
                    return
                }
            }

            if (error == SpeechRecognizer.ERROR_NO_MATCH ||
                error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT
            ) {
                consecutiveRecognizerErrors = 0
                scheduleRecognitionRestart(250L)
                return
            }

            consecutiveRecognizerErrors++
            if (consecutiveRecognizerErrors >= 8) {
                failAndStop("El reconocedor local no está respondiendo. No se usó un servicio remoto.")
                return
            }
            if (error == SpeechRecognizer.ERROR_NETWORK ||
                error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ||
                error == SpeechRecognizer.ERROR_SERVER
            ) {
                notificationStatus = "Problema con reconocimiento local; no se envía audio a la nube."
                updateNotification()
            }
            val retryDelay = if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) 1_200L else 600L
            scheduleRecognitionRestart(retryDelay)
        }
    }

    private fun handleTranscript(transcript: String) {
        when (listeningMode) {
            ListeningMode.WAKE_WORD -> {
                if (!ShimejiWakePhraseParser.containsWakePhrase(transcript)) {
                    scheduleRecognitionRestart()
                    return
                }
                val initialQuestion = ShimejiWakePhraseParser.textAfterWakePhrase(transcript)
                activateShimeji(initialQuestion)
            }
            ListeningMode.CONVERSATION -> {
                when {
                    ShimejiWakePhraseParser.isSleepCommand(transcript) ->
                        returnToWakeWordMode()
                    // Cerrar voz (M12): «adiós/chau/…» → despedida hablada
                    // y vuelta a reposo. Determinista (regla M): no pasa
                    // por Groq, no charla de más, cierra siempre igual.
                    AnimationTriggers.esDespedida(transcript) -> {
                        // Si Groq estaba respondiendo, que no se solape
                        // con la despedida: mandamos callar esa tanda.
                        responseJob?.cancel()
                        responseJob = null
                        waitingForGroq = false
                        cierrePendiente = true
                        speakResponse("Hasta pronto. Aquí estaré.")
                    }
                    else -> sendTranscriptToGroq(transcript)
                }
            }
            ListeningMode.STOPPED -> Unit
        }
    }

    private fun activateShimeji(initialQuestion: String) {
        if (listeningMode == ListeningMode.CONVERSATION) return  // doble disparo (KWS/reconocedor)
        kwMonitor.detener()
        if (!Settings.canDrawOverlays(this)) {
            failAndStop("Falta el permiso «Mostrar sobre otras apps». La activación quedó apagada.")
            return
        }
        listeningMode = ListeningMode.CONVERSATION
        sessionHistory.clear()
        waitingForGroq = false
        if (!showOverlay()) {
            failAndStop("No se pudo mostrar el Chibi flotante; la activación quedó apagada.")
            return
        }
        notificationStatus = "Escucha local; a Groq solo se envía la transcripción, nunca audio."
        updateNotification()
        reaccionarOverlay("saludo")
        com.example.marionettassistant.data.local.DiarioStore.agregar(
            this, "shimeji", "Se activó el Chibi flotante"
        )
        if (initialQuestion.isNotBlank()) sendTranscriptToGroq(initialQuestion)
        else speakResponse("Ya estoy aquí. Te escucho.")
    }

    private fun sendTranscriptToGroq(transcript: String) {
        val message = transcript.trim().take(MAX_SPOKEN_CHARS)
        if (message.isBlank() || listeningMode != ListeningMode.CONVERSATION) {
            scheduleRecognitionRestart()
            return
        }
        stopRecognition()
        waitingForGroq = true
        setOverlayBubble("Pensando…")
        reaccionarOverlay("pensando")
        com.example.marionettassistant.data.local.DiarioStore.agregar(
            this, "shimeji", "Le preguntó algo por el Chibi"
        )
        notificationStatus = "Consulta de voz: esperando respuesta de Groq."
        updateNotification()

        val history = sessionHistory.map { it.isUser to it.text }
        responseJob?.cancel()
        responseJob = serviceScope.launch {
            try {
                val repo = groqRepository ?: GroqRepository(
                    applicationContext,
                    AppDatabase.getDatabase(applicationContext).memoriaDao()
                ).also { groqRepository = it }
                val result = repo.responderSesionVoz(message, history)
                if (listeningMode != ListeningMode.CONVERSATION) return@launch
                waitingForGroq = false
                val response = result.getOrNull()
                if (response != null) {
                    rememberTurn(isUser = true, message)
                    rememberTurn(isUser = false, response)
                    notificationStatus = "Marionett respondió por Groq; reconocimiento local activo."
                    updateNotification()
                    speakResponse(response)
                } else {
                    val errorText = groqErrorMessage(result.exceptionOrNull())
                    notificationStatus = "Groq no respondió; sin fallback local."
                    updateNotification()
                    speakResponse(errorText)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (listeningMode != ListeningMode.CONVERSATION) return@launch
                waitingForGroq = false
                Log.w(TAG, "Error no detallado en la sesión Groq: ${error.javaClass.simpleName}")
                notificationStatus = "Groq no respondió; sin fallback local."
                updateNotification()
                speakResponse("No pude contactar a Groq. No cambiaré a una respuesta local.")
            }
        }
    }

    private fun rememberTurn(isUser: Boolean, text: String) {
        sessionHistory += VoiceTurn(isUser, text.take(MAX_SPOKEN_CHARS))
        while (sessionHistory.size > MAX_SESSION_MESSAGES) sessionHistory.removeAt(0)
    }

    private fun groqErrorMessage(error: Throwable?): String = when (error) {
        is GroqRepository.MissingApiKeyException ->
            "Groq no está configurado en esta instalación. No usaré un modelo local para esta sesión."
        is GroqRepository.NoInternetException ->
            "No hay conexión con Groq. No cambiaré a un modelo local."
        is GroqRepository.TimeoutException ->
            "Groq tardó demasiado en responder. Inténtalo otra vez."
        is GroqRepository.ApiException -> when (error.code) {
            401, 403 -> "Groq rechazó la solicitud. Revisa la configuración de esta instalación."
            429 -> "Groq alcanzó un límite de uso. No cambiaré a un modelo local."
            else -> "Groq tuvo un problema. No cambiaré a un modelo local."
        }
        else -> "No pude contactar a Groq. No cambiaré a un modelo local."
    }

    private fun speakResponse(text: String) {
        val spokenText = text.trim().take(MAX_SPOKEN_CHARS)
        if (spokenText.isBlank() || listeningMode != ListeningMode.CONVERSATION) {
            scheduleRecognitionRestart()
            return
        }
        setOverlayBubble(spokenText.take(MAX_BUBBLE_CHARS))
        stopRecognition()
        val engine = tts
        if (!ttsReady || engine == null) {
            if (ttsInitializationComplete) {
                speaking = false
                pendingSpeech = null
                notificationStatus = "TTS no disponible; la respuesta permanece visible en el Chibi."
                updateNotification()
                scheduleRecognitionRestart(250L)
            } else {
                speaking = true
                pendingSpeech = spokenText
                notificationStatus = "Respuesta lista; el TTS local aún se está preparando."
                updateNotification()
            }
            return
        }
        speakNow(spokenText)
    }

    /**
     * G7 — barge-in: la persona habló mientras Marionett reproducía →
     * se calla, cierra labios y pasa a escuchar. Idempotente: si el
     * TTS ya terminó solo, no hace nada.
     */
    private fun alDetectarVozEnReproduccion() {
        if (!speaking) return
        Log.i(TAG, "Barge-in: voz durante la reproducción → interrumpo y escucho")
        cierrePendiente = false   // interrumpió la despedida → no se cierra
        VozDaniela.detener()
        runCatching { tts?.stop() }
        currentUtteranceId = null
        currentSpeechText = ""
        pendingSpeech = null
        speaking = false   // el setter cierra el monitor
        stopLipSync()
        overlayMouth?.animateOpening(0f, 70L)
        notificationStatus = "Te escucho: interrumpiste a Marionett."
        updateNotification()
        if (listeningMode == ListeningMode.CONVERSATION) {
            scheduleRecognitionRestart(150L)
        }
    }

    private fun speakNow(text: String) {
        // v1.31 — Daniela primero: misma voz Piper que en la PC, local.
        // Respeta el contrato del servicio: micrófono quieto mientras
        // habla, labios animados, y al terminar se reanuda la escucha.
        if (listeningMode == ListeningMode.CONVERSATION && VozDaniela.disponible(this)) {
            stopRecognition()
            speaking = true
            currentSpeechText = text
            val arranco = VozDaniela.hablar(
                this, text,
                alEmpezar = { mainHandler.post { beginLipSync() } },
                alTerminar = {
                    mainHandler.post {
                        speaking = false
                        currentSpeechText = ""
                        stopLipSync()
                        if (cierrePendiente) {
                            cierrePendiente = false
                            returnToWakeWordMode()
                        } else {
                            scheduleRecognitionRestart()
                        }
                    }
                },
                alFallar = {
                    // v1.31.2 — Daniela arrancó pero NO sonó: que hable el
                    // sistema YA (la app jamás muda). El camino del sistema
                    // rearma speaking/lipSync/restart él solo.
                    mainHandler.post {
                        stopLipSync()
                        speakNowConSistema(text)
                    }
                }
            )
            if (arranco) return
            speaking = false   // Daniela ocupada o rota: sigue el sistema
        }
        speakNowConSistema(text)
    }

    private fun speakNowConSistema(text: String) {
        val engine = tts
        if (engine == null || !ttsReady || listeningMode != ListeningMode.CONVERSATION) {
            speaking = false
            pendingSpeech = null
            scheduleRecognitionRestart()
            return
        }
        stopRecognition()
        speaking = true
        val utteranceId = UUID.randomUUID().toString()
        currentUtteranceId = utteranceId
        currentSpeechText = text
        val result = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        if (result == TextToSpeech.ERROR) {
            currentUtteranceId = null
            currentSpeechText = ""
            speaking = false
            stopLipSync()
            notificationStatus = "TTS no disponible; la respuesta permanece visible en el Chibi."
            updateNotification()
            scheduleRecognitionRestart(500L)
        } else {
            beginLipSync()
        }
    }

    private fun beginLipSync() {
        mainHandler.removeCallbacks(closeMouthRunnable)
        mainHandler.removeCallbacks(lipSyncFallback)
        lastLipSyncRangeAt = 0L
        fallbackMouthOpen = false
        overlayMouth?.animateOpening(0f, 35L)
        mainHandler.postDelayed(lipSyncFallback, 150L)
    }

    private fun stopLipSync() {
        mainHandler.removeCallbacks(closeMouthRunnable)
        mainHandler.removeCallbacks(lipSyncFallback)
        lastLipSyncRangeAt = 0L
        fallbackMouthOpen = false
        overlayMouth?.animateOpening(0f, 75L)
    }

    private fun mouthOpeningFor(segment: String): Float {
        val letters = segment.lowercase(Locale.ROOT).filter { it.isLetter() }
        return when {
            letters.any { it == 'a' || it == 'o' } -> 1f
            letters.any { it == 'e' } -> 0.78f
            letters.any { it == 'i' || it == 'u' } -> 0.48f
            letters.isNotEmpty() -> 0.22f
            else -> 0f
        }
    }

    private fun initializeTextToSpeech() {
        try {
            tts = TextToSpeech(this) { status ->
                mainHandler.post {
                    ttsInitializationComplete = true
                    if (listeningMode == ListeningMode.STOPPED) return@post
                    if (status != TextToSpeech.SUCCESS) {
                        ttsReady = false
                        val queued = pendingSpeech
                        pendingSpeech = null
                        speaking = false
                        notificationStatus = "TTS no disponible; las respuestas se muestran en el Chibi."
                        updateNotification()
                        if (queued != null) scheduleRecognitionRestart(250L)
                        return@post
                    }

                    val engine = tts ?: return@post
                    val localSpanishVoice = engine.voices.orEmpty()
                        .filter {
                            it.locale.language.equals("es", ignoreCase = true) &&
                                !it.isNetworkConnectionRequired
                        }
                        .sortedBy {
                            when (it.locale.country.uppercase(Locale.ROOT)) {
                                "PE" -> 0
                                "ES" -> 1
                                else -> 2
                            }
                        }
                        .firstOrNull()
                    if (localSpanishVoice == null) {
                        ttsReady = false
                        val queued = pendingSpeech
                        pendingSpeech = null
                        speaking = false
                        notificationStatus = "No hay voz española local instalada; la respuesta aparece en el Chibi."
                        updateNotification()
                        if (queued != null) scheduleRecognitionRestart(250L)
                        return@post
                    }
                    engine.voice = localSpanishVoice
                    ttsReady = true
                    engine.setOnUtteranceProgressListener(utteranceListener)

                    val queued = pendingSpeech
                    pendingSpeech = null
                    if (queued != null && listeningMode == ListeningMode.CONVERSATION) speakNow(queued)
                    else if (listeningMode == ListeningMode.CONVERSATION) scheduleRecognitionRestart(200L)
                }
            }
        } catch (error: Exception) {
            ttsInitializationComplete = true
            ttsReady = false
            Log.w(TAG, "No se pudo preparar TTS: ${error.javaClass.simpleName}")
        }
    }

    private val utteranceListener = object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) = Unit

        override fun onRangeStart(utteranceId: String?, start: Int, end: Int, frame: Int) {
            val id = utteranceId ?: return
            mainHandler.post {
                if (id != currentUtteranceId || !speaking) return@post
                val safeStart = start.coerceIn(0, currentSpeechText.length)
                val safeEnd = end.coerceIn(safeStart, currentSpeechText.length)
                val segment = if (safeEnd > safeStart) {
                    currentSpeechText.substring(safeStart, safeEnd)
                } else {
                    currentSpeechText.getOrNull(safeStart)?.toString().orEmpty()
                }
                val opening = mouthOpeningFor(segment)
                lastLipSyncRangeAt = SystemClock.uptimeMillis()
                fallbackMouthOpen = false
                mainHandler.removeCallbacks(closeMouthRunnable)
                overlayMouth?.animateOpening(opening, 50L)
                val rangeDuration = segment.count { it.isLetter() }
                    .let { (it * 55L).coerceIn(110L, 350L) }
                mainHandler.postDelayed(
                    closeMouthRunnable,
                    if (opening > 0.05f) rangeDuration else 65L
                )
            }
        }

        override fun onDone(utteranceId: String?) {
            mainHandler.post { finishSpeaking(utteranceId) }
        }

        @Deprecated("Deprecated in Java")
        override fun onError(utteranceId: String?) {
            mainHandler.post { finishSpeaking(utteranceId) }
        }
    }

    private fun finishSpeaking(utteranceId: String?) {
        if (utteranceId != currentUtteranceId) return
        currentUtteranceId = null
        currentSpeechText = ""
        speaking = false
        stopLipSync()
        if (listeningMode == ListeningMode.CONVERSATION) {
            cancelarReaccionOverlay()
            if (cierrePendiente) {
                cierrePendiente = false
                returnToWakeWordMode()
            } else if (!waitingForGroq) {
                setOverlayBubble("Te escucho…")
                scheduleRecognitionRestart(350L)
            }
        }
    }

    private fun showOverlay(): Boolean {
        if (!Settings.canDrawOverlays(this)) return false
        if (overlayRoot != null) return true
        return try {
            val density = resources.displayMetrics.density
            val layout = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                clipChildren = false
                clipToPadding = false
                setBackgroundColor(Color.TRANSPARENT)
            }
            val bubble = TextView(this).apply {
                text = "Te escucho…"
                textSize = 12f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
                maxLines = 4
                ellipsize = android.text.TextUtils.TruncateAt.END
                setPadding(dp(12), dp(8), dp(12), dp(8))
                background = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 16f * density
                    setColor(Color.argb(232, 43, 21, 38))
                    setStroke(dp(1), Color.rgb(218, 122, 158))
                }
                layoutParams = LinearLayout.LayoutParams(dp(200), LinearLayout.LayoutParams.WRAP_CONTENT)
            }
            val avatarFrame = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(dp(200), dp(220))
                clipChildren = false
                clipToPadding = false
            }
            val image = ImageView(this).apply {
                setImageResource(R.drawable.marionett_chibi)
                scaleType = ImageView.ScaleType.FIT_CENTER
                contentDescription = "Marionett, Shimeji Chibi"
                isClickable = true
            }
            avatarFrame.addView(
                image,
                FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
            )
            val mouth = ShimejiLipSyncView(this)
            avatarFrame.addView(
                mouth,
                FrameLayout.LayoutParams(dp(28), dp(20), Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply {
                    topMargin = dp(80)
                }
            )
            val closeButton = TextView(this).apply {
                text = "×"
                textSize = 20f
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                contentDescription = "Dormir a Marionett y cerrar el Chibi"
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.rgb(101, 37, 65))
                    setStroke(dp(1), Color.rgb(241, 177, 198))
                }
                isClickable = true
                isFocusable = false
                setOnClickListener { returnToWakeWordMode() }
            }
            val closeParams = FrameLayout.LayoutParams(dp(32), dp(32), Gravity.END or Gravity.TOP).apply {
                topMargin = dp(6)
                marginEnd = dp(7)
            }
            avatarFrame.addView(closeButton, closeParams)
            image.setOnTouchListener(overlayTouchListener)
            overlayImage = image
            layout.addView(bubble)
            layout.addView(avatarFrame)

            val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                x = prefs.getInt(KEY_OVERLAY_X, dp(12))
                y = prefs.getInt(KEY_OVERLAY_Y, dp(90))
            }
            windowManager?.addView(layout, params)
            overlayRoot = layout
            overlayBubble = bubble
            overlayMouth = mouth
            overlayParams = params
            // M26 — el respirar era de4dp (invisible): ahora10dp de
            // subida + unbalanceo suave de1.6 grados — se VE que vive.
            val bob = ObjectAnimator.ofFloat(
                avatarFrame,
                "translationY",
                0f,
                -dp(10).toFloat()
            ).apply {
                duration = 1100L
                repeatMode = ValueAnimator.REVERSE
                repeatCount = ValueAnimator.INFINITE
            }
            val sway = ObjectAnimator.ofFloat(
                avatarFrame,
                "rotation",
                -1.6f,
                1.6f
            ).apply {
                duration = 2300L
                repeatMode = ValueAnimator.REVERSE
                repeatCount = ValueAnimator.INFINITE
            }
            overlayAnimator = bob
            bob.start()
            sway.start()
            true
        } catch (error: Exception) {
            Log.w(TAG, "No se pudo mostrar el Chibi flotante: ${error.javaClass.simpleName}")
            false
        }
    }

    private val overlayTouchListener = View.OnTouchListener { view, event ->
        val params = overlayParams
        val root = overlayRoot
        val manager = windowManager
        if (params == null || root == null || manager == null) return@OnTouchListener false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                touchDownX = event.rawX
                touchDownY = event.rawY
                touchOriginX = params.x
                touchOriginY = params.y
                touchMoved = false
                true
            }
            MotionEvent.ACTION_MOVE -> {
                val dx = event.rawX - touchDownX
                val dy = event.rawY - touchDownY
                if (abs(dx) > ViewConfiguration.get(this).scaledTouchSlop ||
                    abs(dy) > ViewConfiguration.get(this).scaledTouchSlop
                ) touchMoved = true
                if (touchMoved) {
                    params.x = (touchOriginX + dx).toInt().coerceAtLeast(0)
                    params.y = (touchOriginY + dy).toInt().coerceAtLeast(0)
                    try {
                        manager.updateViewLayout(root, params)
                    } catch (_: Exception) {
                        return@OnTouchListener true
                    }
                }
                true
            }
            MotionEvent.ACTION_UP -> {
                if (touchMoved) {
                    getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                        .putInt(KEY_OVERLAY_X, params.x)
                        .putInt(KEY_OVERLAY_Y, params.y)
                        .apply()
                } else {
                    onOverlayTapped()
                }
                view.performClick()
                true
            }
            MotionEvent.ACTION_CANCEL -> true
            else -> false
        }
    }

    private fun onOverlayTapped() {
        if (listeningMode != ListeningMode.CONVERSATION) return
        if (speaking) {
            tts?.stop()
            currentUtteranceId = null
            currentSpeechText = ""
            speaking = false
            stopLipSync()
        }
        if (!waitingForGroq) {
            setOverlayBubble("Te escucho…")
            scheduleRecognitionRestart(100L)
        }
    }

    private fun setOverlayBubble(text: String) {
        overlayBubble?.text = text
    }

    /**
     * Reacciones del Chibi por estado (v1.64.19): antes solo se movía la boca.
     * «escucha» = pulso suave, «pensando» = inclinación, «saludo» = brinco
     * único. Se cancela solo al cambiar de estado o al quitar el overlay.
     */
    private fun reaccionarOverlay(tipo: String) {
        val image = overlayImage ?: return
        overlayReaction?.cancel()
        // ValueAnimator + listener: AnimatorSet NO tiene repeatMode/repeatCount
        // (error de compilación de la1.64.19, corregido aquí).
        overlayReaction = when (tipo) {
            "escucha" -> ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 620L
                repeatMode = ValueAnimator.REVERSE
                repeatCount = ValueAnimator.INFINITE
                addUpdateListener { a ->
                    val f = 1f + 0.05f * (a.animatedValue as Float)
                    image.scaleX = f
                    image.scaleY = f
                }
            }
            "pensando" -> ObjectAnimator.ofFloat(image, "rotation", -3.5f, 3.5f).apply {
                duration = 480L
                repeatMode = ValueAnimator.REVERSE
                repeatCount = ValueAnimator.INFINITE
            }
            "saludo" -> ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 340L
                repeatMode = ValueAnimator.REVERSE
                repeatCount = 1
                addUpdateListener { a ->
                    val f = 1f + 0.14f * (a.animatedValue as Float)
                    image.scaleX = f
                    image.scaleY = f
                }
            }
            else -> null
        }
        overlayReaction?.start()
    }

    private fun cancelarReaccionOverlay() {
        overlayReaction?.cancel()
        overlayReaction = null
        val image = overlayImage ?: return
        image.scaleX = 1f
        image.scaleY = 1f
        image.rotation = 0f
    }

    private fun removeOverlay() {
        stopLipSync()
        cancelarReaccionOverlay()
        overlayImage = null
        overlayAnimator?.cancel()
        overlayAnimator = null
        val root = overlayRoot
        if (root != null) {
            try {
                windowManager?.removeView(root)
            } catch (_: Exception) {
                // La ventana ya pudo ser retirada por Android.
            }
        }
        overlayRoot = null
        overlayBubble = null
        overlayMouth = null
        overlayParams = null
    }

    private fun returnToWakeWordMode() {
        if (listeningMode == ListeningMode.STOPPED) return
        responseJob?.cancel()
        responseJob = null
        waitingForGroq = false
        pendingSpeech = null
        speaking = false
        currentUtteranceId = null
        currentSpeechText = ""
        tts?.stop()
        stopRecognition()
        sessionHistory.clear()
        removeOverlay()
        listeningMode = ListeningMode.WAKE_WORD
        cierrePendiente = false
        // G7: el KWS se detuvo al activar; si manda (kwsIntentado), hay
        // que reabrirlo — si no puede, devuelve el mando al reconocedor
        // (si no, la palabra clave quedaría MUERTA: reconocedor bloqueado
        // por el guard y KWS apagado).
        if (kwsIntentado && !kwMonitor.iniciar()) kwsIntentado = false
        notificationStatus = "Reconocimiento on-device activo. Di: «Marionett, actívate»."
        updateNotification()
        scheduleRecognitionRestart(350L)
    }

    private fun stopAssistant(clearPreference: Boolean) {
        if (clearPreference) setWakeEnabled(this, false)
        listeningMode = ListeningMode.STOPPED
        kwMonitor.detener()
        responseJob?.cancel()
        responseJob = null
        waitingForGroq = false
        pendingSpeech = null
        currentUtteranceId = null
        currentSpeechText = ""
        speaking = false
        stopRecognition()
        removeOverlay()
        tts?.stop()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun failAndStop(message: String) {
        kwMonitor.detener()
        notificationStatus = message
        postErrorNotification(message)
        stopAssistant(clearPreference = true)
    }

    private fun buildNotification(): Notification {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, ChatActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, ShimejiAssistantService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Marionett · Shimeji por voz")
            .setContentText(notificationStatus)
            .setContentIntent(openApp)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setSilent(true)
            .addAction(android.R.drawable.ic_media_pause, "Desactivar", stopIntent)
            .build()
    }

    private fun updateNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun postErrorNotification(message: String) {
        val openApp = PendingIntent.getActivity(
            this,
            2,
            Intent(this, ChatActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Activación por voz desactivada")
            .setContentText(message)
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        getSystemService(NotificationManager::class.java).notify(ERROR_NOTIFICATION_ID, notification)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Shimeji por voz",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Indicador persistente de escucha local de Marionett"
            setShowBadge(false)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
