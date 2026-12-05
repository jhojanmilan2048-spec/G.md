package com.example.marionettassistant.ui.chat

import com.example.marionettassistant.domain.juegos.BoostJuegos

import android.Manifest
import android.app.Activity
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.graphics.Color
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.content.Context
import android.content.ComponentName
import android.content.ClipData
import android.content.Intent
import android.content.ActivityNotFoundException
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.os.Bundle
import android.util.Log
import android.provider.Settings
import android.provider.ContactsContract
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.text.Editable
import android.text.TextWatcher
import android.provider.CalendarContract
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.text.InputFilter
import android.text.format.DateFormat
import android.view.Gravity
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.ListView
import android.widget.LinearLayout
import android.widget.ProgressBar
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.example.marionettassistant.AprendizajeWorker
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.OfflineModelStatus
import com.example.marionettassistant.data.local.VisionPerceptorInstaller
import com.example.marionettassistant.data.local.VisionPerceptorStatus
import com.example.marionettassistant.data.local.VisionPerceptorCatalog
import kotlinx.coroutines.Job
import com.example.marionettassistant.data.local.LocalDocumentPayload
import com.example.marionettassistant.data.local.PickedImageLoader
import com.example.marionettassistant.data.local.LocalDocumentReader
import com.example.marionettassistant.data.local.LocalModelUnavailableException
import com.example.marionettassistant.domain.agent.AgentSelfState
import com.example.marionettassistant.domain.voz.VozDaniela
import com.example.marionettassistant.domain.agent.ChatEnginePreference
import com.example.marionettassistant.domain.agent.EngineType
import com.example.marionettassistant.domain.model.ChatMessage
import com.example.marionettassistant.domain.model.ConversationState
import com.example.marionettassistant.domain.model.Emotion
import com.example.marionettassistant.service.MusicControl
import com.example.marionettassistant.service.WhatsAppAccessibilityService
import com.example.marionettassistant.service.WhatsAppAutomationPrefs
import com.example.marionettassistant.service.ScheduledWhatsAppMessage
import com.example.marionettassistant.service.WhatsAppScheduledMessageInput
import com.example.marionettassistant.service.WhatsAppScheduledMessagePrefs
import com.example.marionettassistant.service.WhatsAppScheduledMessageScheduler
import com.example.marionettassistant.service.WhatsAppSendDiagnostics
import com.example.marionettassistant.service.LiveSharePhase
import com.example.marionettassistant.service.LiveShareSessionState
import com.example.marionettassistant.service.LocalActionPrefs
import com.example.marionettassistant.service.LocalActionTask
import com.example.marionettassistant.service.LocalActionRoutine
import com.example.marionettassistant.service.AlarmaExacta
import com.example.marionettassistant.service.LocalActionScheduler
import com.example.marionettassistant.service.LocalActionTime
import com.example.marionettassistant.service.LocalActionNotification
import com.example.marionettassistant.data.local.MemoriaAfectiva
import com.example.marionettassistant.domain.foto.FotoAvatar
import com.example.marionettassistant.domain.music.MusicReactionPolicy
import com.example.marionettassistant.domain.voz.Visemas
import com.example.marionettassistant.service.DetectorDePulso
import com.example.marionettassistant.service.NowPlayingWatcher
import com.example.marionettassistant.service.LiveShareUiState
import com.example.marionettassistant.service.LocalScreenFrameStore
import com.example.marionettassistant.service.ScreenShareSessionService
import com.example.marionettassistant.service.ShimejiAssistantService
import com.example.marionettassistant.service.VoiceRecognitionService
import com.example.marionettassistant.domain.avatar.AnimationTriggers
import com.example.marionettassistant.ui.avatar.AvatarController
import com.example.marionettassistant.ui.avatar.MusicReactionController
import com.example.marionettassistant.domain.avatar.CoreografiaDeBaile
import com.example.marionettassistant.domain.avatar.Rutinas
import com.example.marionettassistant.domain.avatar.SeleccionDeClips
import com.example.marionettassistant.ui.avatar.MetadatosClips
import com.example.marionettassistant.ui.avatar.BpmConocido
import com.example.marionettassistant.ui.avatar.PreferenciasClips
import com.example.marionettassistant.ui.avatar.VrmaLibrary
import com.example.marionettassistant.ui.avatar.AvatarView
import com.example.marionettassistant.ui.home.HomeLauncherActivity
import com.example.marionettassistant.ui.juegos.PanelJuegosActivity
import com.example.marionettassistant.ui.music.ReproductorActivity
import com.example.marionettassistant.ui.study.StudyActivity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt

class ChatActivity : AppCompatActivity(), TextToSpeech.OnInitListener {

    companion object {
        private const val PREF_TTS = "MarionettTts"
        private const val KEY_ULTIMO_ID_TTS = "ultimo_mensaje_leido"
        private const val PREF_AUDIO = "MarionettAudio"
        private const val KEY_MIC_ENABLED = "microfono_habilitado_por_usuario"
        private const val PREF_UI = "MarionettUi"
        private const val KEY_MESSAGE_TEXT_SIZE = "chat_text_size_sp"
    }

    // ─── ViewModel ────────────────────────────────────────────────────
    private val viewModel: ChatViewModel by viewModels()

    // ─── Views ────────────────────────────────────────────────────────
    private lateinit var recyclerView : RecyclerView
    private lateinit var userInput    : EditText
    private lateinit var sendButton   : ImageButton
    private lateinit var micButton    : ImageButton
    private lateinit var shareScreenButton: ImageButton
    private lateinit var attachImageButton: ImageButton
    private lateinit var attachmentPreview: View
    private lateinit var attachmentThumbnail: ImageView
    private lateinit var attachmentName: TextView
    private lateinit var attachmentRemoveButton: ImageButton
    private lateinit var liveShareStatusText: TextView
    private lateinit var importDocumentButton: Button
    private lateinit var whatsappAutomationButton: Button
    private lateinit var scheduleWhatsAppButton: Button
    private lateinit var shimejiVoiceButton: MaterialButton
    private lateinit var studyButton: Button
    private lateinit var offlineModelButton: Button
    private lateinit var chatModeButton: Button
    private lateinit var offlineModelStatusText: TextView
    private lateinit var agentDeviceStateText: TextView
    private lateinit var offlineModelProgress: ProgressBar
    private lateinit var loadingIndicator: ProgressBar
    private lateinit var avatarView   : AvatarView
    private lateinit var welcomePanel: View
    private lateinit var quickActionsScroll: View
    private lateinit var avatarGestureHint: View
    private lateinit var inputContainerView: View
    private lateinit var toolsButton: ImageButton
    private lateinit var quickExplainButton: Button
    private lateinit var quickIdeasButton: Button
    private lateinit var quickTaskButton: Button
    private lateinit var quickStudyButton: Button

    // ─── Avatar ───────────────────────────────────────────────────────
    private lateinit var avatarController: AvatarController

    // ─── Adapter ──────────────────────────────────────────────────────
    private val chatAdapter = ChatAdapter()

    // ─── TTS ──────────────────────────────────────────────────────────
    private var motorVoz      : TextToSpeech? = null

    /**
     * M6: el texto que el TTS está leyendo ahora, tal como se le entregó. Hace
     * falta porque `onRangeStart` avisa con índices sobre ese texto, no con la
     * palabra. Se escribe en el hilo de la interfaz y se lee desde el hilo del
     * TTS; `@Volatile` garantiza que el lector vea el último valor.
     */
    @Volatile private var textoTtsEnCurso: String? = null
    private var ttsListo       = false
    private var ultimoIdLeido  = -1L
    private var mensajeTtsPendiente: Pair<Long, String>? = null
    private var ttsHablando = false

    /**
     * v1.31.5 — Visemas para la voz de Daniela: ella no emite onRangeStart,
     * así que las palabras de cada frase se programan sobre el reloj REAL
     * del parlante (alFrase trae duración y retraso medidos del AudioTrack).
     */
    private val visemasDaniela = android.os.Handler(android.os.Looper.getMainLooper())

    private fun cancelarVisemasDaniela() {
        visemasDaniela.removeCallbacksAndMessages(null)
    }

    private fun programarVisemasDaniela(frase: String, duracionMs: Long, retrasoMs: Long) {
        val palabras = frase.split(Regex("\\s+")).filter { it.isNotBlank() }
        if (palabras.isEmpty() || duracionMs <= 0) return
        // Cada palabra pesa según su largo: «extraordinario» ocupa más
        // tiempo de boca que «y». Misma lógica que el oído humano espera.
        val pesos = palabras.map { it.length + 1 }
        val total = pesos.sum().toFloat()
        var acumulado = 0f
        palabras.forEachIndexed { i, palabra ->
            val cuando = retrasoMs + (duracionMs * (acumulado / total)).toLong()
            acumulado += pesos[i]
            visemasDaniela.postDelayed({
                if (ttsHablando) {
                    val json = Visemas.jsonDePalabra(palabra)
                    if (json != "[]") avatarController.hablarVisemas(json)
                }
            }, cuando)
        }
    }
    private var microfonoHabilitadoPorUsuario = true
    private var shimejiActivationPending = false
    private var voiceServiceStarted = false
    private var voiceServiceLocalOnly = false
    private var liveShareRunning = false
    private var liveShareStarting = false
    private var keyboardVisible = false
    private var gestosAvatar: GestosAvatar? = null
    private var pendingMemoryExportText: String? = null

    // ─── Permiso micrófono ────────────────────────────────────────────
    private val permisosLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        val screenState = LiveShareSessionState.state.value
        if (screenState.isRunning && screenState.localMode) {
            if (concedido && microfonoHabilitadoPorUsuario) {
                sincronizarMicrofonoPantallaLocal()
            } else if (!concedido) {
                Toast.makeText(
                    this,
                    "La pantalla seguirá siendo local. Puedes escribir preguntas; no se usará voz remota.",
                    Toast.LENGTH_LONG
                ).show()
            }
        } else if (concedido && microfonoHabilitadoPorUsuario &&
            !ShimejiAssistantService.isWakeEnabled(this)
        ) {
            iniciarVoiceService()
        } else if (!concedido) {
            Toast.makeText(
                this,
                "Sin permiso de micrófono. Escribe o concede el permiso con el botón.",
                Toast.LENGTH_LONG
            ).show()
        }
        solicitarPermisoNotificaciones()
    }

    private val mediaProjectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { resultado ->
        val data = resultado.data
        if (resultado.resultCode == Activity.RESULT_OK && data != null) {
            val serviceIntent = Intent(this, ScreenShareSessionService::class.java).apply {
                action = ScreenShareSessionService.ACTION_START
                putExtra(ScreenShareSessionService.EXTRA_RESULT_CODE, resultado.resultCode)
                putExtra(ScreenShareSessionService.EXTRA_RESULT_DATA, data)
            }
            try {
                ContextCompat.startForegroundService(this, serviceIntent)
            } catch (error: Exception) {
                liveShareStarting = false
                LiveShareSessionState.set(
                    LiveShareUiState(
                        phase = LiveSharePhase.ERROR,
                        detail = "Android no permitió iniciar la captura local de pantalla.",
                        localMode = true
                    )
                )
                actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
                reanudarMicrofonoNormalSiCorresponde()
                Toast.makeText(
                    this,
                    "Android no permitió iniciar la compartición de pantalla.",
                    Toast.LENGTH_LONG
                ).show()
            }
        } else {
            liveShareStarting = false
            LiveShareSessionState.set(LiveShareUiState())
            actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
            reanudarMicrofonoNormalSiCorresponde()
        }
    }

    private val permisosNotificacionesLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* El usuario puede continuar sin notificaciones en el chat habitual. */ }

    private val shimejiMicrophonePermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!shimejiActivationPending) return@registerForActivityResult
        if (granted) continuarActivacionShimeji()
        else cancelarActivacionShimeji("Sin permiso de micrófono, Shimeji por voz no se activará.")
    }

    private val shimejiNotificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!shimejiActivationPending) return@registerForActivityResult
        if (granted) continuarActivacionShimeji()
        else cancelarActivacionShimeji("La notificación persistente es necesaria para mantener visible el estado del micrófono.")
    }

    private val shimejiOverlaySettingsLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        if (!shimejiActivationPending) return@registerForActivityResult
        if (Settings.canDrawOverlays(this)) continuarActivacionShimeji()
        else cancelarActivacionShimeji("Sin permiso «Mostrar sobre otras apps», no se activará el Shimeji.")
    }

    private val exportarMemoriaLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("text/csv")
    ) { uri ->
        val csv = pendingMemoryExportText
        pendingMemoryExportText = null
        if (uri == null || csv == null) return@registerForActivityResult
        lifecycleScope.launch {
            val saved = runCatching {
                withContext(Dispatchers.IO) {
                    val output = contentResolver.openOutputStream(uri)
                        ?: throw IllegalStateException("No se pudo abrir el destino elegido.")
                    output.bufferedWriter(Charsets.UTF_8).use { it.write(csv) }
                }
            }.isSuccess
            Toast.makeText(
                this@ChatActivity,
                if (saved) R.string.memory_export_saved else R.string.memory_export_failed,
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private val elegirImagenLauncher = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) procesarImagenElegida(uri)
    }

    private val importarAnimacionesLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNullOrEmpty()) return@registerForActivityResult
        procesarImportacionAnimaciones(uris)
    }

    private val seleccionarDocumentoLocalLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        uri?.let(::procesarDocumentoLocal)
    }

    private val seleccionarTxtMemoriaLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        uri?.let(::encolarImportacionDocumento)
    }

    // ─── onCreate ─────────────────────────────────────────────────────
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        VozDaniela.precalentar(this)   // v1.31.5: que la primera frase no pague el arranque
        WindowCompat.setDecorFitsSystemWindows(window, false)
        ultimoIdLeido = getSharedPreferences(PREF_TTS, MODE_PRIVATE)
            .getLong(KEY_ULTIMO_ID_TTS, -1L)
        microfonoHabilitadoPorUsuario = getSharedPreferences(PREF_AUDIO, MODE_PRIVATE)
            .getBoolean(KEY_MIC_ENABLED, true)
        setContentView(R.layout.activity_main)
        chatAdapter.messageTextSizeSp = getSharedPreferences(PREF_UI, MODE_PRIVATE)
            .getFloat(KEY_MESSAGE_TEXT_SIZE, 15f)

        inicializarVistas()
        configurarInsetsSistema()
        inicializarAvatar()
        gestosAvatar = GestosAvatar(
            avatar = avatarView,
            zonaRapida = quickActionsScroll,
            zonaPista = avatarGestureHint,
            zonaInput = inputContainerView,
            zonaEstado = liveShareStatusText,
            zonaCarga = loadingIndicator,
            touchSlop = ViewConfiguration.get(this).scaledTouchSlop.toFloat(),
            dpPx = { v -> (v * resources.displayMetrics.density).toInt() }
        )
        inicializarTTS()
        configurarRecyclerView()
        configurarListeners()
        observarViewModel()
        musicReactionController.start()
        aplicarAnimo()
        observarAvisosDelSistema()
        observarMusicaParaBailar()
        observarErroresDeAnimacion()
        // Sin esto, tras reiniciar la app el motor no conocía ningún clip:
        // ni reposos automáticos ni baile con animación. Solo se enviaba al importar.
        actualizarCatalogoAnimaciones()
        verificarPermisoMicrofono()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            contactosInicioLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            ubicacionInicioLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
        }
        if (intent.getBooleanExtra(LocalActionNotification.EXTRA_OPEN_ACTION_CENTER, false)) {
            window.decorView.post { mostrarCentroAcciones() }
            intent.removeExtra(LocalActionNotification.EXTRA_OPEN_ACTION_CENTER)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(LocalActionNotification.EXTRA_OPEN_ACTION_CENTER, false)) {
            window.decorView.post { mostrarCentroAcciones() }
            intent.removeExtra(LocalActionNotification.EXTRA_OPEN_ACTION_CENTER)
        }
    }

    /** Observa los gestos del avatar sin consumirlos: la UI subyacente conserva sus eventos. */
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        gestosAvatar?.observar(event)
        return super.dispatchTouchEvent(event)
    }

    private fun dpPx(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    // ─── Inicialización ───────────────────────────────────────────────

    private fun inicializarVistas() {
        recyclerView = findViewById(R.id.recyclerChat)
        userInput    = findViewById(R.id.userInput)
        sendButton   = findViewById(R.id.sendButton)
        attachImageButton = findViewById(R.id.attachImageButton)
        attachmentPreview = findViewById(R.id.attachmentPreview)
        attachmentThumbnail = findViewById(R.id.attachmentThumbnail)
        attachmentName = findViewById(R.id.attachmentName)
        attachmentRemoveButton = findViewById(R.id.attachmentRemoveButton)
        micButton    = findViewById(R.id.micButton)
        shareScreenButton = findViewById(R.id.shareScreenButton)
        liveShareStatusText = findViewById(R.id.liveShareStatusText)
        importDocumentButton = findViewById(R.id.importDocumentButton)
        whatsappAutomationButton = findViewById(R.id.whatsappAutomationButton)
        scheduleWhatsAppButton = findViewById(R.id.scheduleWhatsAppButton)
        shimejiVoiceButton = findViewById(R.id.shimejiVoiceButton)
        studyButton = findViewById(R.id.studyButton)
        offlineModelButton = findViewById(R.id.offlineModelButton)
        chatModeButton = findViewById(R.id.chatModeButton)
        offlineModelStatusText = findViewById(R.id.offlineModelStatusText)
        agentDeviceStateText = findViewById(R.id.agentDeviceStateText)
        offlineModelProgress = findViewById(R.id.offlineModelProgress)
        loadingIndicator = findViewById(R.id.loadingIndicator)
        avatarView   = findViewById(R.id.avatarView)
        welcomePanel = findViewById(R.id.welcomePanel)
        quickActionsScroll = findViewById(R.id.quickActionsScroll)
        avatarGestureHint = findViewById(R.id.avatarGestureHint)
        inputContainerView = findViewById(R.id.inputContainer)
        toolsButton = findViewById(R.id.toolsButton)
        quickExplainButton = findViewById(R.id.quickExplainButton)
        quickIdeasButton = findViewById(R.id.quickIdeasButton)
        quickTaskButton = findViewById(R.id.quickTaskButton)
        quickStudyButton = findViewById(R.id.quickStudyButton)
    }

    private fun configurarInsetsSistema() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            @Suppress("DEPRECATION")
            window.statusBarColor = Color.TRANSPARENT
            @Suppress("DEPRECATION")
            window.navigationBarColor = Color.TRANSPARENT
        }

        val root = findViewById<View>(R.id.rootLayout)
        val headerCard = findViewById<View>(R.id.headerCard)
        val quickActions = findViewById<View>(R.id.quickActionsScroll)
        val gestureHint = avatarGestureHint
        val welcomePanel = findViewById<View>(R.id.welcomePanel)
        val inputContainer = findViewById<View>(R.id.inputContainer)
        val headerParams = headerCard.layoutParams as ViewGroup.MarginLayoutParams
        val hintParams = gestureHint.layoutParams as ViewGroup.MarginLayoutParams
        val welcomeParams = welcomePanel.layoutParams as ViewGroup.MarginLayoutParams
        val inputParams = inputContainer.layoutParams as ViewGroup.MarginLayoutParams
        val headerTop = headerParams.topMargin
        val headerLeft = headerParams.leftMargin
        val headerRight = headerParams.rightMargin
        val hintLeft = hintParams.leftMargin
        val hintRight = hintParams.rightMargin
        val welcomeLeft = welcomeParams.leftMargin
        val welcomeRight = welcomeParams.rightMargin
        val quickLeft = quickActions.paddingLeft
        val quickRight = quickActions.paddingRight
        val listLeft = recyclerView.paddingLeft
        val listRight = recyclerView.paddingRight
        val listTop = recyclerView.paddingTop
        val listBottom = recyclerView.paddingBottom
        val inputBottom = inputParams.bottomMargin
        val inputLeft = inputParams.leftMargin
        val inputRight = inputParams.rightMargin

        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { _, windowInsets ->
            val safeInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                        WindowInsetsCompat.Type.displayCutout()
            )
            val keyboardBottom = windowInsets
                .getInsets(WindowInsetsCompat.Type.ime())
                .bottom
            keyboardVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())

            (headerCard.layoutParams as ViewGroup.MarginLayoutParams).apply {
                topMargin = headerTop + safeInsets.top
                leftMargin = headerLeft + safeInsets.left
                rightMargin = headerRight + safeInsets.right
            }.also { headerCard.layoutParams = it }

            (gestureHint.layoutParams as ViewGroup.MarginLayoutParams).apply {
                leftMargin = hintLeft + safeInsets.left
                rightMargin = hintRight + safeInsets.right
            }.also { gestureHint.layoutParams = it }

            (welcomePanel.layoutParams as ViewGroup.MarginLayoutParams).apply {
                leftMargin = welcomeLeft + safeInsets.left
                rightMargin = welcomeRight + safeInsets.right
            }.also { welcomePanel.layoutParams = it }

            quickActions.setPadding(
                quickLeft + safeInsets.left,
                quickActions.paddingTop,
                quickRight + safeInsets.right,
                quickActions.paddingBottom
            )
            recyclerView.setPadding(
                listLeft + safeInsets.left,
                listTop,
                listRight + safeInsets.right,
                listBottom
            )

            (inputContainer.layoutParams as ViewGroup.MarginLayoutParams).apply {
                bottomMargin = inputBottom + maxOf(safeInsets.bottom, keyboardBottom)
                leftMargin = inputLeft + safeInsets.left
                rightMargin = inputRight + safeInsets.right
            }.also { inputContainer.layoutParams = it }

            actualizarPanelInicio()
            windowInsets
        }
        ViewCompat.requestApplyInsets(root)
    }

    private fun inicializarAvatar() {
        avatarController = AvatarController(avatarView)
    }

    private fun configurarRecyclerView() {
        recyclerView.layoutManager = LinearLayoutManager(this).apply {
            stackFromEnd  = true
            reverseLayout = false
        }
        recyclerView.adapter = chatAdapter
        recyclerView.addOnLayoutChangeListener {
                _, _, _, _, bottom, _, _, _, oldBottom ->
            if (bottom < oldBottom) {
                recyclerView.postDelayed({ scrollAlFinal() }, 100)
            }
        }
    }

    private fun configurarListeners() {
        sendButton.setOnClickListener { enviarMensaje() }

        userInput.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEND ||
                actionId == EditorInfo.IME_ACTION_DONE) {
                enviarMensaje(); true
            } else false
        }

        attachImageButton.setOnClickListener { elegirImagen() }
        attachmentRemoveButton.setOnClickListener { limpiarImagenPendiente() }
        micButton.setOnClickListener { toggleMicrofono() }
        shareScreenButton.setOnClickListener { toggleCompartirPantalla() }
        liveShareStatusText.setOnClickListener {
            val state = LiveShareSessionState.state.value
            if (state.lastAnswer.isNotBlank()) {
                MaterialAlertDialogBuilder(this)
                    .setTitle("Respuesta de Gemma local")
                    .setMessage("Pregunta: ${state.lastQuestion}\n\n${state.lastAnswer}\n\nEsta respuesta solo permanece en la sesión actual.")
                    .setNeutralButton(R.string.local_action_task_from_screen) { _, _ ->
                        mostrarFormularioTarea(
                            tituloInicial = getString(R.string.local_action_from_screen_title),
                            origen = "Captura de pantalla local (la imagen no se conserva)"
                        )
                    }
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
            }
        }
        importDocumentButton.setOnClickListener { mostrarAccionesDocumentos() }
        whatsappAutomationButton.setOnClickListener { mostrarControlWhatsApp() }
        scheduleWhatsAppButton.setOnClickListener { mostrarMenuProgramacionWhatsApp() }
        shimejiVoiceButton.setOnClickListener { toggleShimejiVoice() }
        studyButton.setOnClickListener { abrirEstudio() }
        offlineModelButton.setOnClickListener { abrirControlModeloLocal() }
        chatModeButton.setOnClickListener { mostrarControlModoChat() }
        toolsButton.setOnClickListener { mostrarMenuHerramientas() }
        findViewById<android.widget.ImageButton>(R.id.vistaToggleButton).setOnClickListener {
            modoAvatarGrande = !modoAvatarGrande
            aplicarModoVista()
            Toast.makeText(
                this,
                if (modoAvatarGrande) R.string.vista_modo_avatar else R.string.vista_modo_chat,
                Toast.LENGTH_SHORT
            ).show()
        }
        aplicarModoVista()

        // Orden automático (1.29): si quedó activado, el worker diario debe
        // seguir en pie aunque el sistema haya limpiado la cola.
        if (com.example.marionettassistant.data.local.orden
                .OrdenadorDeArchivos(applicationContext).ordenAutomatico
        ) {
            com.example.marionettassistant.worker.OrdenAutomaticoWorker.programar(applicationContext)
        }
        quickExplainButton.setOnClickListener {
            insertarPrompt(getString(R.string.quick_prompt_explain))
        }
        quickIdeasButton.setOnClickListener {
            insertarPrompt(getString(R.string.quick_prompt_ideas))
        }
        quickTaskButton.setOnClickListener { mostrarFormularioTarea() }
        quickStudyButton.setOnClickListener { abrirEstudio() }
        userInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable?) = actualizarPanelInicio()
        })
        actualizarModoChatUI(viewModel.chatEnginePreference.value)
        actualizarShimejiVoiceButton()
        actualizarPanelInicio()
    }

    private fun abrirEstudio() {
        startActivity(Intent(this, StudyActivity::class.java))
    }

    private fun insertarPrompt(prompt: String) {
        userInput.setText("$prompt ")
        userInput.setSelection(userInput.text.length)
        userInput.requestFocus()
        getSystemService(Context.INPUT_METHOD_SERVICE)
            .let { it as InputMethodManager }
            .showSoftInput(userInput, InputMethodManager.SHOW_IMPLICIT)
    }

    private fun actualizarPanelInicio() {
        // 1.27: en modo «avatar grande» la conversación se esconde entera;
        // esta función es la única compuerta de visibilidad, así que basta
        // con cortar aquí para que ningún otro camino la vuelva a enseñar.
        if (modoAvatarGrande) {
            recyclerView.visibility = View.GONE
            welcomePanel.visibility = View.GONE
            return
        }
        val hayMensajes = chatAdapter.itemCount > 0
        recyclerView.visibility = if (hayMensajes) View.VISIBLE else View.GONE
        val screen = LiveShareSessionState.state.value
        welcomePanel.visibility = if (
            !hayMensajes && userInput.text.isNullOrBlank() && !keyboardVisible &&
            !screen.isRunning && !liveShareStarting &&
            viewModel.estado.value !is ConversationState.Loading
        ) View.VISIBLE else View.GONE
    }

    // ─── Modo de vista (1.27) ─────────────────────────────────────────
    // Dos modos a un botón de distancia: «chat limpio» (la conversación delante,
    // el avatar atenuado al fondo) y «avatar grande» (la conversación se esconde
    // y el avatar se ve entero). Se recuerda entre sesiones.
    private val prefsInterfaz by lazy { getSharedPreferences("MarionettInterfaz", MODE_PRIVATE) }

    private var modoAvatarGrande: Boolean
        get() = prefsInterfaz.getBoolean("modo_avatar_grande", false)
        set(valor) { prefsInterfaz.edit().putBoolean("modo_avatar_grande", valor).apply() }

    private fun aplicarModoVista() {
        val densidad = resources.displayMetrics.density
        if (modoAvatarGrande) {
            // El avatar sube por encima de la lista (pero no de la cabecera ni
            // de la entrada, que tienen elevación 16) y se ve a plena luz.
            avatarView.alpha = 1f
            avatarView.translationZ = 8f * densidad
        } else {
            // Al fondo del todo y atenuado: las burbujas opacas se leen encima.
            avatarView.alpha = 0.40f
            avatarView.translationZ = 0f
        }
        actualizarPanelInicio()
    }

    /** Una herramienta del menú: su texto y qué hace al tocarla. */
    private data class Herramienta(val titulo: String, val accion: () -> Unit)

    /**
     * 1.27: las 18 herramientas, que vivían en una lista plana imposible de
     * recorrer, ahora van en una hoja inferior agrupadas por categorías.
     * Ninguna función se quita ni se renombra: solo se ordenan.
     */
    private fun mostrarMenuHerramientas() {
        val categorias: List<Pair<String, List<Herramienta>>> = listOf(
            getString(R.string.tools_cat_conversacion) to listOf(
                Herramienta(getString(R.string.tools_change_engine)) { mostrarControlModoChat() },
                Herramienta(getString(R.string.tools_search_chat)) { mostrarBusquedaChat() },
                Herramienta(getString(R.string.tools_manage_memory)) { mostrarAccionesMemoria() },
                Herramienta(getString(R.string.tools_manage_tasks)) { mostrarCentroAcciones() },
                Herramienta(getString(R.string.tools_documents)) { mostrarAccionesDocumentos() },
                Herramienta(getString(R.string.tools_text_size)) { mostrarPreferenciaTamanoTexto() },
                Herramienta(getString(R.string.tools_call_contact)) { pedirLlamarAContacto() },
                Herramienta(getString(R.string.tools_answer_calls)) { alternarContestarLlamadas() }
            ),
            getString(R.string.tools_cat_ia) to listOf(
                Herramienta(getString(R.string.tools_local_ai)) { abrirControlModeloLocal() },
                Herramienta(getString(R.string.tools_fast_vision)) { abrirControlVisionRapida() }
            ),
            getString(R.string.tools_cat_avatar) to listOf(
                Herramienta(getString(R.string.tools_dance_gestures)) { mostrarBaileYGestos() },
                Herramienta(getString(R.string.tools_my_player)) { abrirReproductor() },
                Herramienta(getString(R.string.tools_music_reactions)) { mostrarMusicaYReacciones() },
                Herramienta(getString(R.string.tools_game_panel)) { abrirPanelJuegos() },
                Herramienta(getString(R.string.tools_home)) { abrirPantallaInicio() },
                Herramienta(getString(R.string.tools_animations)) { mostrarAnimaciones() },
                Herramienta(getString(R.string.tools_import_animations)) { importarAnimaciones() },
                Herramienta(getString(R.string.tools_delete_animations)) { mostrarBorrarAnimaciones() },
                Herramienta(getString(R.string.tools_sync_music)) { mostrarRitmoYCancion() },
                Herramienta(getString(R.string.tools_animo)) { mostrarAnimoAfectivo() },
                Herramienta(getString(R.string.tools_foto)) { tomarFotoAvatar() },
                Herramienta(getString(R.string.tools_ensayo)) { ensayarBaileConCancion() },
                Herramienta(getString(R.string.tools_extreme)) { mostrarModoExtremo() }
            ),
            getString(R.string.tools_cat_orden) to listOf(
                Herramienta(getString(R.string.orden_menu_ordenar)) { ordenarArchivosAhora() },
                Herramienta(getString(R.string.orden_menu_auto)) { alternarOrdenAutomatico() },
                Herramienta(getString(R.string.orden_menu_papelera)) { mostrarPapeleraDeOrden() },
                Herramienta(getString(R.string.orden_menu_deshacer)) { deshacerUltimoOrden() }
            ),
            getString(R.string.tools_cat_diagnostico) to listOf(
                Herramienta(getString(R.string.animations_check)) { comprobarAnimaciones() },
                Herramienta(getString(R.string.music_diagnose)) { mostrarDiagnosticoMusica() }
            )
        )

        val hoja = com.google.android.material.bottomsheet.BottomSheetDialog(this)
        val densidad = resources.displayMetrics.density
        fun dp(v: Int) = (v * densidad).toInt()

        val raiz = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        raiz.addView(TextView(this).apply {
            text = getString(R.string.tools_menu_title)
            setTextColor(getColor(R.color.marionett_gold))
            textSize = 17f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(dp(20), dp(16), dp(20), dp(4))
        })
        // Buscador en vivo: con27 herramientas (13 de avatar) scrollear a ciegas
        // era el mayor problema de la hoja.
        val buscador = EditText(this).apply {
            hint = getString(R.string.tools_search_hint)
            setHintTextColor(getColor(R.color.marionett_muted))
            setTextColor(getColor(R.color.marionett_text))
            textSize = 15f
            isSingleLine = true
            setPadding(dp(20), dp(2), dp(20), dp(8))
        }
        raiz.addView(buscador, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ))
        val lista = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(4), dp(20), dp(24))
        }
        raiz.addView(android.widget.ScrollView(this).apply {
            addView(lista)
        }, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ))

        fun pintar(filtro: String) {
            lista.removeAllViews()
            val q = filtro.trim().lowercase(Locale.ROOT)
            var alguna = false
            var primera = true
            for ((categoria, herramientas) in categorias) {
                val visibles = if (q.isEmpty()) herramientas else herramientas.filter {
                    it.titulo.lowercase(Locale.ROOT).contains(q) ||
                        categoria.lowercase(Locale.ROOT).contains(q)
                }
                if (visibles.isEmpty()) continue
                alguna = true
                if (!primera) {
                    lista.addView(View(this).apply {
                        setBackgroundColor(getColor(R.color.marionett_border))
                    }, LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(1)
                    ).apply { topMargin = dp(8); bottomMargin = dp(2) })
                }
                primera = false
                lista.addView(TextView(this).apply {
                    text = "${categoria.uppercase(Locale.ROOT)} (${visibles.size})"
                    setTextColor(getColor(R.color.marionett_gold_soft))
                    textSize = 11f
                    letterSpacing = 0.08f
                    setPadding(0, dp(12), 0, dp(2))
                })
                for (h in visibles) {
                    val fila = LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        val fondo = android.util.TypedValue()
                        theme.resolveAttribute(
                            android.R.attr.selectableItemBackground, fondo, true
                        )
                        setBackgroundResource(fondo.resourceId)
                        setPadding(0, dp(4), dp(4), dp(4))
                        setOnClickListener {
                            hoja.dismiss()
                            com.example.marionettassistant.data.local.DiarioStore.agregar(
                                this@ChatActivity, "herramienta", "Abrió «${h.titulo}»"
                            )
                            h.accion()
                        }
                    }
                    // Barrita dorada a la izquierda: ancla visual de cada fila.
                    fila.addView(View(this).apply {
                        setBackgroundColor(getColor(R.color.marionett_gold))
                    }, LinearLayout.LayoutParams(dp(2), ViewGroup.LayoutParams.MATCH_PARENT)
                        .apply { rightMargin = dp(10) })
                    fila.addView(TextView(this).apply {
                        text = h.titulo
                        setTextColor(getColor(R.color.marionett_text))
                        textSize = 15f
                    }, LinearLayout.LayoutParams(
                        0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
                    ))
                    fila.addView(TextView(this).apply {
                        text = "›"
                        textSize = 16f
                        setTextColor(getColor(R.color.marionett_muted))
                        setPadding(dp(6), 0, 0, 0)
                    }, LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
                    ))
                    lista.addView(fila, LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { topMargin = dp(2); bottomMargin = dp(2) })
                }
            }
            if (!alguna) {
                lista.addView(TextView(this).apply {
                    text = getString(R.string.tools_no_results)
                    setTextColor(getColor(R.color.marionett_muted))
                    textSize = 14f
                    setPadding(0, dp(16), 0, 0)
                })
            }
        }
        pintar("")
        // Se ata aquí (y no al crear el campo) porque `pintar` se declara debajo.
        buscador.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {
                pintar(s?.toString().orEmpty())
            }
            override fun afterTextChanged(s: android.text.Editable?) {}
        })

        hoja.setContentView(raiz)
        hoja.show()
    }

    // ─── Baile, gestos y música ───────────────────────────────────────

    /** Reposos espontáneos: el avatar cambia de postura solo. */
    private val prefsAnimaciones by lazy {
        getSharedPreferences("MarionettAnimaciones", MODE_PRIVATE)
    }
    private var repososAutomaticosActivos: Boolean
        get() = prefsAnimaciones.getBoolean("reposos_automaticos", true)
        set(valor) {
            prefsAnimaciones.edit().putBoolean("reposos_automaticos", valor).apply()
            avatarController.repososAutomaticos(valor)
        }

    // ─── Memoria afectiva (M3) ────────────────────────────────────────
    // Un ánimo que se mueve despacio con la conversación. No guarda texto: solo el
    // número y cuándo se tocó. Se puede apagar desde Herramientas → «Ánimo».
    private val memoriaAfectiva by lazy { MemoriaAfectiva(this) }

    /** Aplica el ánimo guardado al avatar (al abrir la pantalla, al cambiarlo, al resetear). */
    private fun aplicarAnimo() {
        val animo = memoriaAfectiva.leer()
        avatarController.animo(animo, memoriaAfectiva.activa)
    }

    /** Lee el mensaje de la persona y mueve la aguja. Nunca guarda el texto. */
    private fun registrarAnimoDelMensaje(texto: String) {
        val nuevo = memoriaAfectiva.registrarMensaje(texto) ?: return
        avatarController.animo(nuevo, true)
    }

    // ─── Pulso real (M2) ──────────────────────────────────────────────
    // El ritmo se mide escuchando lo que suena con el micrófono. Es opcional y
    // está apagado por defecto: es un micrófono abierto, y eso se pide, no se
    // supone. Las muestras no se guardan: el detector solo lleva una envolvente
    // de 6 s en memoria que se va pisando.
    private var detectorDePulso: DetectorDePulso? = null

    private val prefsPulso by lazy { getSharedPreferences("MarionettPulso", MODE_PRIVATE) }

    private var pulsoActivado: Boolean
        get() = prefsPulso.getBoolean("medir_pulso", false)
        set(valor) {
            prefsPulso.edit().putBoolean("medir_pulso", valor).apply()
            actualizarDetectorDePulso()
        }

    /**
     * Enciende o apaga el detector según lo que toque **ahora**.
     *
     * Se apaga cuando: no está activado, no hay música sonando, falta el permiso de
     * micrófono o se está escuchando la voz (el micrófono es uno solo y el dictado
     * manda). En cualquier otro caso se enciende.
     */
    private fun actualizarDetectorDePulso(forzarApagado: Boolean = false) {
        val estado = musicReactionController.state.value
        val hayMusica = estado.nowPlaying?.isPlaying == true
        val escuchandoVoz = VoiceRecognitionService.escuchando.value
        val debeEscuchar = !forzarApagado && pulsoActivado && hayMusica && !escuchandoVoz &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

        if (!debeEscuchar) {
            val detector = detectorDePulso
            if (detector != null && detector.estaEscuchando()) {
                detector.detener()
                musicReactionController.olvidarPulso()
            }
            return
        }
        val detector = detectorDePulso ?: DetectorDePulso(this) { bpm, confianza ->
            musicReactionController.setPulsoDetectado(bpm, confianza)
        }.also { detectorDePulso = it }
        if (!detector.estaEscuchando() && !detector.iniciar()) {
            Log.w("ChatActivity", "No se pudo abrir el micrófono para medir el pulso")
        }
    }

    /** Clip que está sonando ahora mismo, para no reiniciarlo en cada refresco. */
    private var baileAnimadoActivo: String? = null
    private var bpmAplicado = 0

    /**
     * M10: elige el clip base cuyo ritmo se acerca más al de la música.
     *
     * Determinista: gana el más cercano y, si empantan, el de nombre más
     * pequeño. Solo entre bases (una preferida que no sea base la ignora
     * `programar`). Vacío si ningún candidato tiene BPM conocido: entonces se
     * sigue con el azar de siempre.
     */
    private fun elegirBasePorRitmo(
        candidatos: List<CoreografiaDeBaile.Candidato>,
        medidas: Map<String, MetadatosClips.Medida>,
        bpmMusica: Int
    ): String? {
        val bases = CoreografiaDeBaile.clasificar(candidatos).first
            .map { it.ruta }
            .toSet()
        val conRitmo = candidatos.mapNotNull { c ->
            if (c.ruta !in bases) return@mapNotNull null
            val bpm = medidas[c.ruta]?.bpm?.takeIf { it > 0 }
                ?: BpmConocido.porRuta(c.ruta).takeIf { it > 0 }
                ?: return@mapNotNull null
            c.ruta to bpm
        }
        if (conRitmo.isEmpty()) return null
        return conRitmo.minWithOrNull(
            compareBy({ kotlin.math.abs(it.second - bpmMusica) }, { it.first })
        )?.first
    }

    /**
     * Cuando hay música y hay bailes importados, el avatar baila con un clip
     * real a la velocidad que marque la canción.
     */
    private fun observarMusicaParaBailar() {
        lifecycleScope.launch {
            musicReactionController.state.collect { estado ->
                // M2: el micrófono solo se abre con música sonando y si la persona
                // lo pidió; se apaga solo cuando deja de haber nada que medir.
                actualizarDetectorDePulso()
                if (!estado.usaAnimacion) {
                    if (baileAnimadoActivo != null) {
                        baileAnimadoActivo = null
                        bpmAplicado = 0
                        avatarController.detenerAnimacion()
                    }
                    return@collect
                }
                // `bpmParaClip` vale 0 mientras el ritmo no esté medido: el ritmo
                // «de la canción» sale de un hash del título y no tiene que ver con
                // la música, así que estirar el clip contra él lo aceleraba o frenaba
                // sin motivo. Con 0 el motor lo reproduce a su velocidad natural.
                val bpmClip = estado.bpmParaClip
                if (baileAnimadoActivo != null) {
                    // Ya está bailando: solo se le ajusta el ritmo.
                    if (bpmClip != bpmAplicado) {
                        bpmAplicado = bpmClip
                        avatarController.ajustarRitmo(bpmClip)
                    }
                    return@collect
                }
                val bailes = withContext(Dispatchers.IO) { VrmaLibrary.bailes(this@ChatActivity) }
                if (bailes.isEmpty()) return@collect

                // M1: coreografía en vez de un clip suelto. Se arma con lo que se
                // sabe de cada clip (F1): las bases de 1,5–35 s se repiten y los
                // cortos entran como remates. Así los 9 clips de menos de 1,5 s y
                // los 2 de más de 35 s dejan de descartarse.
                val medidas = MetadatosClips.todas(this@ChatActivity)
                val candidatos = bailes.map {
                    CoreografiaDeBaile.Candidato(it.ruta, medidas[it.ruta]?.duracion)
                }
                // F9: si hay una pareja aprobada para esta canción, abre ella.
                val cancionAhora = NowPlayingWatcher.nowPlaying.value
                val huellaAhora = MusicReactionPolicy.huellaTema(
                    cancionAhora?.title, cancionAhora?.artist
                )
                val pareja = parejaGuardada(huellaAhora)
                // M10: sin pareja aprobada, manda el ritmo: el base cuyo BPM se
                // acerca más al de la música (medido en la galería o conocido del
                // pack). Sin ritmo medido (0) se mantiene el azar de siempre.
                val porRitmo = if (pareja == null && bpmClip > 0) {
                    elegirBasePorRitmo(candidatos, medidas, bpmClip)
                } else {
                    null
                }
                val programa = CoreografiaDeBaile.programar(
                    candidatos, kotlin.random.Random.nextDouble(),
                    preferida = pareja ?: porRitmo
                )
                if (programa.isEmpty()) return@collect
                if (baileAnimadoActivo == null) {
                    com.example.marionettassistant.data.local.DiarioStore.agregar(
                        this@ChatActivity, "marionett", "Bailó con la música que sonaba"
                    )
                }
                baileAnimadoActivo = programa.first().ruta
                bpmAplicado = bpmClip
                // El motivo lo pone el motor ('baile'): es lo que permite volver al
                // baile procedural si el clip falla.
                avatarController.bailarCoreografia(
                    CoreografiaDeBaile.comoJson(programa), bpmClip, bucle = true
                )
            }
        }
    }

    /**
     * Saludo y despedida: se lanzan cuando el mensaje es *solo* un saludo.
     * El avatar se interrumpe si estaba en un reposo espontáneo.
     */
    private fun animarSegunMensaje(texto: String) {
        // M1: «ve a tu mundo» / «vuelve conmigo» — entra o sale del cuarto 3D.
        val mundo = com.example.marionettassistant.domain.avatar.OrdenDeMundo.interpretar(texto)
        if (mundo != null) {
            avatarController.interrumpirReposo()
            avatarController.mundo(mundo)
            if (mundo) {
                // M5/M6: nivel, etapa de misión y ETAPA CORPORAL desde el 1er frame.
                sincronizarCuerpo()
            }
            Toast.makeText(
                this,
                if (mundo) "Marionett entró a su cuarto" else "Marionett volvió contigo",
                Toast.LENGTH_SHORT
).show()
            return
        }
        // M5 — SU CUERPO (primera misión): ANTES del gimnasio para que
        // «entrena tu cuerpo» no arranque un «entrena» de gimnasio.
        com.example.marionettassistant.domain.cuerpo.OrdenDeCuerpo
            .interpretar(texto)?.let { orden ->
                if (orden.tipo != com.example.marionettassistant.domain.cuerpo
                        .OrdenDeCuerpo.Tipo.CONSULTAR
                ) {
                    sincronizarCuerpo()
                    val motor = if (orden.tipo == com.example.marionettassistant.domain.cuerpo
                            .OrdenDeCuerpo.Tipo.ACTUAL
                    ) com.example.marionettassistant.domain.cuerpo.OrdenDeCuerpo
                        .motorDe(com.example.marionettassistant.data.local.CuerpoStore.etapa(this))
                    else orden.tipo.name.lowercase()
                    val pasos = if (motor == "inventar") {
                        val idx = com.example.marionettassistant.data.local
                            .CuerpoStore.cargar(this).movimientos.size
                        com.example.marionettassistant.domain.cuerpo.Cuerpo
                            .componerMovimiento(idx).also { movimientoEnCurso = it }
                    } else emptyList()
                    avatarController.cuerpoMision(motor, pasos.ifEmpty { null })
                    Toast.makeText(this, "Misión de cuerpo: $motor", Toast.LENGTH_SHORT).show()
                }
                return
            }
        // M4 — habilidades: drills (memoria/identidad) y habilidades creadas.
        val habOrd = com.example.marionettassistant.domain.habilidades
            .OrdenDeHabilidades.interpretar(texto)
        if (habOrd != null && habOrd.accion ==
            com.example.marionettassistant.domain.habilidades.OrdenDeHabilidades.Accion.ENTRENAR
        ) {
            val clave = habOrd.habilidad ?: ""
            val drillClave = clave.takeIf {
                com.example.marionettassistant.domain.habilidades
                    .CatalogoDeHabilidades.esDrill(it)
            }
            val creada = if (drillClave == null) {
                com.example.marionettassistant.data.local.HabilidadStore.porNombre(this, clave)
                    ?: com.example.marionettassistant.data.local.HabilidadStore.porId(this, clave)
            } else null
            when {
                drillClave != null -> {
                    avatarController.interrumpirReposo()
                    com.example.marionettassistant.data.local.HabilidadStore.cola = listOf(drillClave)
                    avatarController.hudMundo("ENTRENA $drillClave", false)
                    viewModel.iniciarDrill(drillClave) { aviso ->
                        runOnUiThread {
                            Toast.makeText(this, aviso, Toast.LENGTH_LONG).show()
                            if (aviso.startsWith("Todavía")) {
                                com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
                            } else {
                                avatarController.hudMundo(aviso, false)
                            }
                        }
                    }
                    return
                }
                creada != null -> {
                    avatarController.interrumpirReposo()
                    Toast.makeText(this, "Ella entrena: ${creada.nombre}", Toast.LENGTH_SHORT).show()
                    avatarController.hudMundo("ENTRENA ${creada.nombre}", false)
                    if (creada.tipo == "compuesta") {
                        com.example.marionettassistant.data.local.HabilidadStore.cola = creada.primitivas
                        avanzarCola()
                    } else {
                        ejecutarCodigo(creada)
                    }
                    return
                }
            }
        }
        // M2/M3 — gimnasio: «entrena saltos», «ve al gimnasio», «para de
        // entrenar». Solo EMPEZAR/PARAR mueven el avatar; las consultas
        // (diario/XP) las contesta el ChatViewModel con cifras verificadas.
        val entreno = com.example.marionettassistant.domain.entrenamiento
            .OrdenDeEntrenamiento.interpretar(texto)
        if (entreno != null && entreno.accion ==
            com.example.marionettassistant.domain.entrenamiento
                .OrdenDeEntrenamiento.Accion.EMPEZAR
        ) {
            avatarController.interrumpirReposo()
            sincronizarCuerpo()
            // M4: una orden directa de cuerpo redirige (rompe colas viejas).
            com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
            com.example.marionettassistant.data.local.HabilidadStore.completarDrill()
            val tipo = entreno.tipo ?: com.example.marionettassistant.data.local
                .EntrenadorStore.elegirTipo(this)
            val meta = entreno.meta ?: 0
            avatarController.entrenar(tipo, meta)
            Toast.makeText(
                this,
                if (meta > 0) "Marionett va al gimnasio: $tipo ×$meta"
                else "Marionett va al gimnasio: $tipo",
                Toast.LENGTH_SHORT
            ).show()
            return
        }
        if (entreno != null && entreno.accion ==
            com.example.marionettassistant.domain.entrenamiento
                .OrdenDeEntrenamiento.Accion.PARAR
        ) {
            avatarController.interrumpirReposo()
            avatarController.entrenarParar()
            // M5: parar cancela TAMBIÉN la misión del cuerpo.
            avatarController.cuerpoParar()
            // M4: parar cancela TAMBIÉN drills y colas de habilidades.
            com.example.marionettassistant.data.local.HabilidadStore.fallarDrill()
            com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
            avatarController.hudMundoOcultar()
            Toast.makeText(
                this,
                "Marionett para de entrenar (abortar no da XP)",
                Toast.LENGTH_SHORT
            ).show()
            return
        }
        // M5 — objetos de SU CUARTO por voz (tras el gimnasio: «ve al gimnasio»
        // lo resuelve él; «abre la puerta» cae aquí).
        com.example.marionettassistant.domain.cuerpo.OrdenDeObjetos
            .interpretar(texto)?.let { it2 ->
                avatarController.interrumpirReposo()
                sincronizarCuerpo()
                avatarController.interactuar(it2.objeto, it2.accion)
                Toast.makeText(this, "Voy a ${it2.accion}: ${it2.objeto}", Toast.LENGTH_SHORT).show()
                return
            }
        // F3: «baila boombastic» pone ESE clip, no uno al azar. Si el nombre no
        // se parece a ninguno, se sigue con el comportamiento normal (el mensaje
        // lo contesta el modelo como cualquier otro).
        val pedido = SeleccionDeClips.pedidoDeBaile(texto)
        if (pedido != null) {
            val encontrados = VrmaLibrary.buscar(this, pedido)
            if (encontrados.isNotEmpty()) {
                val clip = encontrados.first()
                avatarController.interrumpirReposo()
                avatarController.animar(clip.ruta, bucle = true, motivo = "manual")
                com.example.marionettassistant.data.local.DiarioStore.agregar(
                    this, "marionett", "Bailó «${clip.nombre}»"
                )
                Toast.makeText(
                    this,
                    getString(R.string.animations_started, clip.nombre),
                    Toast.LENGTH_SHORT
                ).show()
                return
            }
        }
        val categoria = when {
            AnimationTriggers.esSaludo(texto) -> VrmaLibrary.CATEGORIA_SALUDOS
            AnimationTriggers.esDespedida(texto) -> VrmaLibrary.CATEGORIA_SALUDOS
            else -> return
        }
        val clip = VrmaLibrary.elegirDeCategoria(this, categoria) ?: return
        avatarController.interrumpirReposo()
        avatarController.animar(clip.ruta, bucle = false, motivo = "saludo")
    }

    /** Gestos de explicación cuando la respuesta enumera pasos. */
    private fun animarExplicacion(respuesta: String) {
        if (!AnimationTriggers.esExplicacion(respuesta)) return
        val clip = VrmaLibrary.elegirDeCategoria(this, VrmaLibrary.CATEGORIA_EXPLICACION) ?: return
        avatarController.animar(clip.ruta, bucle = false, motivo = "explicacion")
    }

    /**
     * Si un clip importado no se puede reproducir, se avisa y —si era el baile
     * de la música— se vuelve al baile procedural. Nunca quedarse sin baile.
     */
    /** Evita repetir el mismo aviso de motor en cada fotograma. */
    private var errorMotorAvisado = false

    private fun observarErroresDeAnimacion() {
        avatarController.onErrorMotor = { mensaje ->
            runOnUiThread {
                if (!errorMotorAvisado && !isFinishing) {
                    errorMotorAvisado = true
                    Toast.makeText(
                        this@ChatActivity,
                        getString(R.string.avatar_engine_error, mensaje.take(120)),
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }
        avatarController.onAnimacionError = { mensaje, motivo ->
            runOnUiThread {
                Toast.makeText(
                    this@ChatActivity,
                    getString(R.string.animations_error, mensaje.take(140)),
                    Toast.LENGTH_LONG
                ).show()
                if (motivo == "baile") {
                    baileAnimadoActivo = null
                    bpmAplicado = 0
                    musicReactionController.descartarAnimaciones()
                }
            }
        }
        avatarController.onClipsMedidos = { json ->
            val cuantas = MetadatosClips.guardar(this, json)
            Log.d("ChatActivity", "Clips medidos: $cuantas")
        }
        avatarController.onDiagnostico = { informe ->
            runOnUiThread { mostrarInformeAnimaciones(informe) }
        }
        // M2: el motor acaba una misión → la única puerta de XP del libro.
        avatarController.onMisionCumplida = { json ->
            val xpPrev = com.example.marionettassistant.data.local.EntrenadorStore
                .xpTotal(applicationContext)
            val ok = com.example.marionettassistant.data.local.EntrenadorStore
                .registrarDesdeMotor(applicationContext, json)
            if (ok) {
                val xpNuevo = com.example.marionettassistant.data.local.EntrenadorStore
                    .xpTotal(applicationContext) - xpPrev
                // M4/M5: entrada real en el diario de identidad + avance de cola.
                try {
                    val o = org.json.JSONObject(json)
                    val tipo = o.optString("tipo", "")
                    val medida = o.optInt("medida", 0)
                    com.example.marionettassistant.data.local.DiarioStore.agregar(
                        applicationContext, "logro",
                        "Misión $tipo ×$medida (+$xpNuevo XP)"
                    )
                    if (tipo.startsWith("cuerpo_")) {
                        // M5: su cuerpo acumula práctica REAL y decide etapa.
                        if (tipo == "cuerpo_inventar" && movimientoEnCurso.isNotEmpty()) {
                            com.example.marionettassistant.data.local.CuerpoStore
                                .registrarMovimiento(applicationContext, movimientoEnCurso)
                            movimientoEnCurso = emptyList()
                        }
                        val seg = o.optInt("seg", 0)
                        val nuevaEtapa = com.example.marionettassistant.data.local.CuerpoStore
                            .misionCumplida(applicationContext, tipo, medida, seg)
                        com.example.marionettassistant.data.local.IdentidadStore.registrar(
                            applicationContext, "entrenamiento",
                            "Mi cuerpo completó $tipo ×$medida (+$xpNuevo XP)"
                        )
                        runOnUiThread {
                            sincronizarCuerpo()
                            avatarController.hudMundo("CUERPO +$xpNuevo XP", true)
                            if (nuevaEtapa != null) {
                                val titulo = com.example.marionettassistant.domain.cuerpo
                                    .Cuerpo.nombreDe(nuevaEtapa)
                                Toast.makeText(
                                    this, "¡Etapa $nuevaEtapa/4: $titulo!",
                                    Toast.LENGTH_LONG
                                ).show()
                                com.example.marionettassistant.data.local.IdentidadStore.registrar(
                                    applicationContext, "avance",
                                    "Avancé a la etapa $nuevaEtapa/4: $titulo"
                                )
                            }
                        }
                    } else {
                        com.example.marionettassistant.data.local.IdentidadStore.registrar(
                            applicationContext, "entrenamiento",
                            "Completé $medida $tipo en el gimnasio"
                        )
                    }
                } catch (_: Throwable) { /* sin evento, sin entrada */ }
                runOnUiThread {
                    if (com.example.marionettassistant.data.local.HabilidadStore.cola.isNotEmpty()) {
                        com.example.marionettassistant.data.local.HabilidadStore.cola =
                            com.example.marionettassistant.data.local.HabilidadStore.cola.drop(1)
                        avanzarCola()
                    }
                }
            }
        }
        // M4: resultados de drills (XP ya registrada en el VM).
        viewModel.onResultadoDrill = { exito, _tipo, _xp, mensaje ->
            runOnUiThread {
                Toast.makeText(this@ChatActivity, mensaje, Toast.LENGTH_LONG).show()
                avatarController.hudMundo(mensaje, exito)
                if (exito && com.example.marionettassistant.data.local.HabilidadStore.cola.isNotEmpty()) {
                    com.example.marionettassistant.data.local.HabilidadStore.cola =
                        com.example.marionettassistant.data.local.HabilidadStore.cola.drop(1)
                    avanzarCola()
                }
            }
        }
        // M4: código de verdad de ella → validarlo en el motor y guardarlo.
        viewModel.onCodigoHabilidad = { js ->
            validarYGuardarCodigo(js)
        }
        // M4: eventos de la arena (su código corriendo en el Worker).
        avatarController.onHabilidadEvento = { json ->
            runOnUiThread { procesarEventoHabilidad(json) }
        }
        // M4/autonomía: pide entrenar cuando está libre en su mundo.
        avatarController.onEntrenamientoAutonomo = { autonomiaSolicitada() }
        // M7.9: conciencia — ella inicia conversación sola.
        avatarController.onPensamiento = { json ->
            runOnUiThread { pensamientoLlegado(json) }
        }
        // M6: dolor, caída o alcance fallido → HECHO REAL en su diario.
        avatarController.onCuerpoEvento = { json ->
            runOnUiThread {
                try {
                    val o = org.json.JSONObject(json)
                    if (o.optString("tipo") == "sincronizar") {
                        // El motor lo pide al entrar al mundo (cualquier camino).
                        sincronizarCuerpo()
                        return@runOnUiThread
                    }
                    val texto = when (o.optString("tipo")) {
                        "practica" -> {
                            // M6.3: paseo autónomo — sin XP, solo práctica real.
                            com.example.marionettassistant.data.local.CuerpoStore
                                .acumularPractica(this, o.optInt("seg", 0))
                            sincronizarCuerpo()
                            ""
                        }
                        "dolor" -> "Me lastimé intentando «${o.optString("pose")}» " +
                            "en la etapa corporal ${o.optInt("etapa")} (me pasé del límite)"
                        "caida" -> "Me caí caminando (etapa corporal " +
                            "${o.optInt("etapa")}) y me levanté sola"
                        "alcance" -> "Intenté alcanzar «${o.optString("objeto")}» " +
                            "y no llego todavía (etapa corporal ${o.optInt("etapa")})"
                        else -> ""
                    }
                    if (texto.isNotBlank()) {
                        com.example.marionettassistant.data.local.IdentidadStore.registrar(
                            this, "cuerpo", texto
                        )
                        com.example.marionettassistant.data.local.DiarioStore.agregar(
                            this, "cuerpo", texto
                        )
                        Toast.makeText(this, texto, Toast.LENGTH_LONG).show()
                    }
                } catch (_: Throwable) { /* sin evento, sin entrada */ }
            }
        }
        // M5: tocó/uso un objeto de SU cuarto → hecho real en el diario.
        avatarController.onObjetoTocado = { json ->
            runOnUiThread {
                try {
                    val o = org.json.JSONObject(json)
                    val obj = o.optString("objeto", "")
                    if (obj.isNotBlank()) {
                        com.example.marionettassistant.data.local.IdentidadStore.registrar(
                            this, "interaccion", "Interactué con $obj en mi cuarto"
                        )
                    }
                } catch (_: Throwable) { /* sin evento, sin entrada */ }
            }
        }
    }

    /** M4: resultado REAL del Worker (tiempo medido en Kotlin, no autoinformado). */
    private var habilidadInicioMs = 0L

    /** M5: pasos del movimiento que está inventando (para guardarlo al cumplir). */
    private var movimientoEnCurso: List<String> = emptyList()

    /** M6: manda al motor nivel + etapa de misión + ETAPA CORPORAL reales. */
    private fun sincronizarCuerpo() {
        val st = com.example.marionettassistant.data.local.CuerpoStore
        avatarController.cuerpoNivel(st.nivel(this), st.etapa(this), st.etapaCorporal(this))
    }

    private fun procesarEventoHabilidad(json: String) {
        try {
            val o = org.json.JSONObject(json)
            when (o.optString("tipo")) {
                "inicio" -> {
                    habilidadInicioMs = System.currentTimeMillis()
                    avatarController.hudMundo("EJECUTANDO SU CÓDIGO…", false)
                }
                "avance" -> {
                    val n = o.optInt("n", 0)
                    avatarController.hudMundo("CÓDIGO · avance $n", false)
                }
                "completado" -> {
                    val id = o.optString("id", "")
                    val ms = (System.currentTimeMillis() - habilidadInicioMs)
                        .coerceIn(1_000L, 30_000L)
                    val seg = ((ms + 999) / 1000).toInt().coerceIn(1, 30)
                    val hc = com.example.marionettassistant.data.local.HabilidadStore.porId(this, id)
                    val xp = com.example.marionettassistant.data.local.EntrenadorStore
                        .registrarHabilidad(this, id, hc?.xpPorUnidad ?: 4, seg) ?: 0
                    com.example.marionettassistant.data.local.IdentidadStore.registrar(
                        this, "descubrimiento",
                        "Ejecuté mi código «${hc?.nombre ?: id}» $seg s sin errores (+$xp XP)"
                    )
                    val msg = "Código ejecutado $seg s: +$xp XP"
                    Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                    avatarController.hudMundo(msg, true)
                    avatarController.entrenarHabilidadParar()
                }
                "fin" -> {
                    Toast.makeText(this, "Terminó sin completar: sin XP", Toast.LENGTH_LONG).show()
                    avatarController.hudMundo("SIN COMPLETAR · SIN XP", false)
                    avatarController.entrenarHabilidadParar()
                }
                "error" -> {
                    val err = o.optString("mensaje", "error")
                    Toast.makeText(this, "Error en tu código: $err", Toast.LENGTH_LONG).show()
                    avatarController.hudMundo("ERROR EN EL CÓDIGO", false)
                    avatarController.entrenarHabilidadParar()
                }
            }
        } catch (t: Throwable) {
            Log.w("ChatActivity", "Evento de habilidad ilegible: ${t.message}")
        }
    }

    // ─── M4: orquestación de habilidades ──────────────────────────────

    /** Arranca el siguiente paso de una habilidad compuesta (o termina). */
    private fun avanzarCola() {
        val sig = com.example.marionettassistant.data.local.HabilidadStore.cola.firstOrNull() ?: return
        when {
            com.example.marionettassistant.domain.habilidades
                .CatalogoDeHabilidades.esDrill(sig) -> {
                avatarController.hudMundo("ENTRENA $sig", false)
                viewModel.iniciarDrill(sig) { aviso ->
                    runOnUiThread {
                        Toast.makeText(this, aviso, Toast.LENGTH_LONG).show()
                        if (aviso.startsWith("Todavía")) {
                            com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
                        } else {
                            avatarController.hudMundo(aviso, false)
                        }
                    }
                }
            }
            com.example.marionettassistant.domain.habilidades
                .CatalogoDeHabilidades.porId(sig) != null -> {
                avatarController.entrenar(sig, 0) // cuerpo → su gimnasio
            }
            else -> com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
        }
    }

    /** Ejecuta una habilidad de CÓDIGO en su arena (Worker sin puentes). */
    private fun ejecutarCodigo(hc: com.example.marionettassistant.domain.habilidades.HabilidadCreada) {
        val archivo = com.example.marionettassistant.data.local.HabilidadStore.archivoDe(this, hc)
        if (archivo == null) {
            Toast.makeText(this, "No encuentro el archivo de «${hc.nombre}»", Toast.LENGTH_SHORT).show()
            return
        }
        avatarController.entrenarHabilidad(archivo.readText())
    }

    /** Valida la sintaxis en el motor y, si pasa, guarda la habilidad. */
    private fun validarYGuardarCodigo(js: String) {
        avatarController.validarSintaxis(js) { ok, error ->
            runOnUiThread {
                if (!ok) {
                    Toast.makeText(this, "Código rechazado: $error", Toast.LENGTH_LONG).show()
                    return@runOnUiThread
                }
                val nombre = com.example.marionettassistant.domain.habilidades
                    .CodigoDeHabilidades.nombreDe(js, "habilidad") ?: "habilidad"
                val archivo = com.example.marionettassistant.domain.habilidades
                    .CompositorDeHabilidades.slug(nombre) + ".js"
                val hc = com.example.marionettassistant.domain.habilidades
                    .CompositorDeHabilidades.deCodigo(nombre, archivo)
                if (hc == null) {
                    Toast.makeText(this, "Nombre de habilidad inválido", Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                val creado = com.example.marionettassistant.data.local.HabilidadStore.crear(this, hc) &&
                    com.example.marionettassistant.data.local.HabilidadStore.guardarCodigo(this, hc, js)
                if (creado) {
                    com.example.marionettassistant.data.local.IdentidadStore.registrar(
                        this, "habilidad",
                        "Programé la habilidad «${hc.nombre}» en código real"
                    )
                    Toast.makeText(this, "Habilidad creada: «${hc.nombre}»", Toast.LENGTH_LONG).show()
                    avatarController.hudMundo("HABILIDAD CREADA: ${hc.nombre}", true)
                } else {
                    Toast.makeText(this, "Ya existe una habilidad con ese nombre", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    /** M4/autonomía: el motor avisa que está libre en su mundo → ella elige. */
    // M7.9: sus pensamientos autónomos. Enfriamiento defensivo aquí; el
    // ritmo fino lo lleva el motor. La burbuja y el TTS son los de
    // siempre: cualquier mensaje suyo nuevo se pinta y se lee en voz
    // alta, y queda en el historial (continuidad: la próxima vez
    // recordará lo que dijo sin que se lo pidan).
    private var ultimoPensamiento = 0L
    private fun pensamientoLlegado(json: String) {
        try {
            val o = org.json.JSONObject(json)
            val texto = o.optString("texto").trim()
            if (texto.isEmpty() || ttsHablando) return
            val ahora = System.currentTimeMillis()
            if (ahora - ultimoPensamiento < 45_000L) return
            val estadoAhora = viewModel.estado.value
            if (estadoAhora is ConversationState.Loading ||
                estadoAhora is ConversationState.Speaking
            ) return
            ultimoPensamiento = ahora
            val em = o.optString("emocion", "NEUTRAL")
            runCatching {
                avatarController.setEmotion(
                    com.example.marionettassistant.domain.model.Emotion.valueOf(em)
                )
            }
            viewModel.pensamientoAutonomo(json)
        } catch (_: Exception) {
            // Un pensamiento malformado no debe romper el chat.
        }
    }

    private fun autonomiaSolicitada() {
        if (com.example.marionettassistant.data.local.HabilidadStore.drill != null) return
        if (com.example.marionettassistant.data.local.HabilidadStore.cola.isNotEmpty()) return
        if (!com.example.marionettassistant.data.local.HabilidadStore.puedeAutonomia(this)) return
        com.example.marionettassistant.data.local.HabilidadStore.marcarAutonomia(this)
        val conteo = com.example.marionettassistant.data.local.EntrenadorStore.conteo(this)
        // M5: su PRIMERA misión es su cuerpo — hasta dominar las etapas (o
        // completar la práctica diaria de caminar), su autonomía es el cuerpo.
        val etapaC = com.example.marionettassistant.data.local.CuerpoStore.etapa(this)
        val nivelC = com.example.marionettassistant.data.local.CuerpoStore.nivel(this)
        val practicarCaminar = nivelC < 10 && (conteo["cuerpo_caminar"] ?: 0) == 0
        if (etapaC < 3 || practicarCaminar) {
            val motor = if (etapaC < 3)
                com.example.marionettassistant.domain.cuerpo.OrdenDeCuerpo.motorDe(etapaC)
            else "caminar"
            sincronizarCuerpo()
            val pasosM = if (motor == "inventar") {
                val idx = com.example.marionettassistant.data.local
                    .CuerpoStore.cargar(this).movimientos.size
                com.example.marionettassistant.domain.cuerpo.Cuerpo
                    .componerMovimiento(idx).also { movimientoEnCurso = it }
            } else emptyList()
            Toast.makeText(this, "Por su cuenta: cuerpo · $motor", Toast.LENGTH_SHORT).show()
            avatarController.hudMundo("ELLA DECIDE: CUERPO · $motor.uppercase()", false)
            avatarController.cuerpoMision(motor, pasosM.ifEmpty { null })
            return
        }
        val creadas = com.example.marionettassistant.data.local.HabilidadStore.idsCreadas(this)
        val dia = java.time.LocalDate.now().dayOfMonth
        val elegida = com.example.marionettassistant.domain.habilidades
            .CatalogoDeHabilidades.elegirMenosEntrenada(conteo, dia, creadas)
        Toast.makeText(this, "Por su cuenta: entrena $elegida", Toast.LENGTH_SHORT).show()
        avatarController.hudMundo("ELLA DECIDE: ENTRENA $elegida", false)
        when {
            com.example.marionettassistant.domain.habilidades
                .CatalogoDeHabilidades.esDrill(elegida) -> {
                com.example.marionettassistant.data.local.HabilidadStore.cola = listOf(elegida)
                viewModel.iniciarDrill(elegida) { aviso ->
                    runOnUiThread {
                        Toast.makeText(this, aviso, Toast.LENGTH_LONG).show()
                        if (aviso.startsWith("Todavía")) {
                            com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
                        }
                    }
                }
            }
            com.example.marionettassistant.domain.habilidades
                .CatalogoDeHabilidades.porId(elegida) != null -> {
                com.example.marionettassistant.data.local.HabilidadStore.cola = emptyList()
                avatarController.entrenar(elegida, 0)
            }
            else -> {
                val hc = com.example.marionettassistant.data.local.HabilidadStore.porId(this, elegida)
                if (hc != null && hc.tipo == "compuesta") {
                    com.example.marionettassistant.data.local.HabilidadStore.cola = hc.primitivas
                    avanzarCola()
                } else if (hc != null) {
                    ejecutarCodigo(hc)
                }
            }
        }
    }

    /** Muestra el informe paso a paso del diagnóstico. */
    private fun mostrarInformeAnimaciones(informe: String) {
        // El mismo camino pinta dos cosas distintas: el diagnóstico de un clip
        // concreto y el autodiagnóstico completo (F7). Este último trae "casos".
        val esAutodiagnostico = try {
            org.json.JSONObject(informe).has("casos")
        } catch (e: Exception) {
            false
        }
        val texto = try {
            val json = org.json.JSONObject(informe)
            buildString {
                appendLine(getString(if (json.optBoolean("ok")) R.string.animations_ok else R.string.animations_problem))
                val archivo = json.optString("archivo")
                if (archivo.isNotBlank()) appendLine(archivo.substringAfterLast('/'))
                appendLine()
                json.optJSONArray("pasos")?.let { pasos ->
                    for (i in 0 until pasos.length()) {
                        val paso = pasos.getJSONObject(i)
                        val marca = if (paso.optBoolean("ok")) "ok" else "—"
                        appendLine("$marca  ${paso.optString("paso")}: ${paso.optString("detalle")}")
                    }
                }
            }
        } catch (e: Exception) {
            informe
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_check)
            .setMessage(texto)
            .setPositiveButton(
                if (esAutodiagnostico) R.string.animations_probar_otra_vez
                else R.string.animations_retry
            ) { _, _ ->
                if (esAutodiagnostico) {
                    val clip = VrmaLibrary.bailes(this).firstOrNull()?.ruta
                    avatarController.autodiagnostico(clip)
                } else {
                    musicReactionController.reintentarAnimaciones()
                    mostrarAnimaciones()
                }
            }
            .setNegativeButton(android.R.string.ok, null)
            .show()
    }

    private fun mostrarBaileYGestos() {
        val bailes = arrayOf("Groove", "Rebote", "Balanceo", "Giro", "Fiesta")
        val estilos = arrayOf("groove", "rebote", "balanceo", "giro", "fiesta")
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.avatar_dance_title)
            .setItems(bailes) { _, index ->
                avatarController.bailar(estilos[index], 104)
                Toast.makeText(
                    this,
                    getString(R.string.avatar_dance_started, bailes[index]),
                    Toast.LENGTH_SHORT
                ).show()
            }
            .setNeutralButton(R.string.avatar_stop_dance) { _, _ ->
                avatarController.detenerBaile()
            }
            .setPositiveButton(R.string.avatar_gestures_title) { _, _ -> mostrarGestos() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /**
     * Rutinas (M4): secuencias que el motor encadena solo.
     *
     * Los pasos viven en `assets/rutinas.json`; aquí solo se elige cuál y se
     * manda. Si el archivo falta, se avisa en vez de abrir una lista vacía.
     */
    private fun mostrarRutinas() {
        val contenido = try {
            assets.open("rutinas.json").bufferedReader().use { it.readText() }
        } catch (e: Exception) {
            null
        }
        val rutinas = Rutinas.leer(contenido)
        if (rutinas.isEmpty()) {
            Toast.makeText(this, R.string.animations_rutinas_vacio, Toast.LENGTH_SHORT).show()
            return
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_rutinas_title)
            .setItems(rutinas.map { it.titulo }.toTypedArray()) { _, indice ->
                val rutina = rutinas[indice]
                avatarController.interrumpirReposo()
                avatarController.rutina(Rutinas.pasosComoJson(rutina))
                Toast.makeText(
                    this,
                    getString(R.string.animations_rutinas_empezando, rutina.titulo),
                    Toast.LENGTH_SHORT
                ).show()
            }
            .setNeutralButton(R.string.animations_rutinas_parar) { _, _ ->
                avatarController.cancelarRutina()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /**
     * Favoritos y vetos (F2). Se marca lo que se quiere **ocultar**, que es lo
     * que la persona viene a hacer aquí: quitarse de encima un clip.
     *
     * Lo vetado no sale nunca al azar ni por nombre, pero se puede recuperar
     * desde aquí mismo: el veto no borra el archivo.
     */
    private fun mostrarVetos() {
        val clips = VrmaLibrary.listar(this)
        if (clips.isEmpty()) {
            Toast.makeText(this, R.string.animations_empty, Toast.LENGTH_SHORT).show()
            return
        }
        val vetados = PreferenciasClips.vetados(this)
        val etiquetas = clips.map { "${it.categoria} · ${it.nombre}" }.toTypedArray()
        val marcados = clips.map { it.archivo in vetados }.toBooleanArray()
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_vetos_title)
            .setMultiChoiceItems(etiquetas, marcados) { _, indice, seleccionado ->
                marcados[indice] = seleccionado
            }
            .setPositiveButton(android.R.string.ok) { _, _ ->
                // Se aplica de una vez: marcar mientras se pulsa no hacía falta
                // y dejaba la lista a medio guardar si se cerraba el diálogo.
                for ((indice, clip) in clips.withIndex()) {
                    val debeEstarVetado = marcados[indice]
                    if (debeEstarVetado != (clip.archivo in vetados)) {
                        PreferenciasClips.alternarVetado(this, clip.archivo)
                    }
                }
                Toast.makeText(this, R.string.animations_vetos_saved, Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarAnimaciones() {
        val clips = VrmaLibrary.listar(this)
        if (clips.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.animations_title)
                .setMessage(R.string.animations_empty)
                .setPositiveButton(R.string.animations_import) { _, _ -> importarAnimaciones() }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        // La galería: los favoritos primero y con estrella, lo vetado fuera.
        // Vetar es lo que quita de encima un clip que no gusta, así que lo
        // vetado ni siquiera aparece aquí (sí en «Favoritos y vetos», para
        // poder recuperarlo).
        val favoritos = PreferenciasClips.favoritos(this)
        val visibles = clips
            .filterNot { it.archivo in PreferenciasClips.vetados(this) }
            .sortedWith(compareBy({ it.archivo !in favoritos }, { it.categoria }, { it.nombre }))
        if (visibles.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.animations_title)
                .setMessage(R.string.animations_all_hidden)
                .setPositiveButton(R.string.animations_vetos) { _, _ -> mostrarVetos() }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        // Dos entradas fijas al principio: detener, y el interruptor de reposos
        // automáticos (antes iba en un botón, que ahora ocupa «Favoritos y vetos»).
        val interruptorReposos = getString(
            if (repososAutomaticosActivos) R.string.animations_idle_on
            else R.string.animations_idle_off
        )
        // Lo que se sabe de cada clip se mide una vez y se guarda: así la lista
        // dice «12,3 s · 118 BPM» en vez de solo el nombre (F1).
        val medidas = MetadatosClips.todas(this)
        val faltan = MetadatosClips.sinMedir(this, visibles.map { it.ruta })
        if (faltan.isNotEmpty() && avatarController.estaListo()) {
            avatarController.medirClips(faltan)
        }
        val probarAvatar = getString(R.string.animations_probar_avatar)
        val rutinasTxt = getString(R.string.animations_rutinas)
        val etiquetas = (listOf(
            getString(R.string.animations_stop), interruptorReposos, probarAvatar, rutinasTxt
        ) +
            visibles.map {
                val estrella = if (it.archivo in favoritos) "◆ " else ""
                val medida = medidas[it.ruta]?.let { m ->
                    " · " + m.resumen() + if (!m.esAptoParaBailar()) " (no apta)" else ""
                } ?: ""
                "$estrella${it.categoria} · ${it.nombre}$medida"
            }).toTypedArray()
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_title)
            .setItems(etiquetas) { _, index ->
                if (index == 0) {
                    baileAnimadoActivo = null
                    bpmAplicado = 0
                    avatarController.detenerAnimacion()
                    Toast.makeText(this, R.string.animations_stopped, Toast.LENGTH_SHORT).show()
                    return@setItems
                }
                if (index == 3) {
                    mostrarRutinas()
                    return@setItems
                }
                if (index == 2) {
                    // F7: corre las comprobaciones dentro del propio avatar y
                    // enseña el informe. Sirve para saber qué falla en ESTE
                    // teléfono sin tener que adivinar por chat.
                    val clip = VrmaLibrary.bailes(this).firstOrNull()?.ruta
                    avatarController.autodiagnostico(clip)
                    Toast.makeText(this, R.string.animations_probar_avatar_aviso, Toast.LENGTH_SHORT).show()
                    return@setItems
                }
                if (index == 1) {
                    repososAutomaticosActivos = !repososAutomaticosActivos
                    Toast.makeText(
                        this,
                        if (repososAutomaticosActivos) R.string.animations_idle_enabled
                        else R.string.animations_idle_disabled,
                        Toast.LENGTH_SHORT
                    ).show()
                    return@setItems
                }
                val clip = visibles[index - 4]
                avatarController.animar(clip.ruta, bucle = true)
                Toast.makeText(
                    this,
                    getString(R.string.animations_started, clip.nombre),
                    Toast.LENGTH_SHORT
                ).show()
            }
            .setNeutralButton(R.string.animations_vetos) { _, _ -> mostrarVetos() }
            .setPositiveButton(R.string.animations_import) { _, _ -> importarAnimaciones() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Prueba el primer clip disponible y explica paso a paso dónde falla. */
    private fun comprobarAnimaciones() {
        val clips = VrmaLibrary.listar(this)
        if (clips.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.animations_check)
                .setMessage(R.string.animations_none)
                .setPositiveButton(R.string.animations_import) { _, _ -> importarAnimaciones() }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        val clip = clips.firstOrNull { it.categoria == VrmaLibrary.CATEGORIA_BAILES } ?: clips.first()
        Toast.makeText(this, R.string.animations_checking, Toast.LENGTH_SHORT).show()
        avatarController.diagnosticar(clip.ruta)
    }

    private fun importarAnimaciones() {
        try {
            importarAnimacionesLauncher.launch(arrayOf("*/*"))
        } catch (e: Exception) {
            Toast.makeText(this, R.string.animations_import_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun procesarImportacionAnimaciones(uris: List<android.net.Uri>) {
        Toast.makeText(this, R.string.animations_importing, Toast.LENGTH_SHORT).show()
        lifecycleScope.launch {
            val resultado = withContext(Dispatchers.IO) {
                try {
                    VrmaLibrary.importar(applicationContext, uris)
                } catch (e: Exception) {
                    // Sin log aquí: ChatActivity no tiene logger propio; el
                    // resultado ya se informa en pantalla.
                    VrmaLibrary.Resultado(rechazadas = 1, detalleRechazos = listOf(e.message ?: ""))
                }
            }
            actualizarCatalogoAnimaciones()
            val mensaje = when {
                resultado.agregadas > 0 && resultado.rechazadas > 0 ->
                    getString(R.string.animations_import_mixed, resultado.agregadas, resultado.rechazadas)
                resultado.agregadas > 0 ->
                    getString(R.string.animations_import_ok, resultado.agregadas)
                resultado.repetidas > 0 ->
                    getString(R.string.animations_import_dupes, resultado.repetidas)
                else -> getString(R.string.animations_import_failed)
            }
            Toast.makeText(this@ChatActivity, mensaje, Toast.LENGTH_LONG).show()
            if (resultado.agregadas > 0) mostrarAnimaciones()
        }
    }

    /**
     * M7 — apartado para BORRAR las animaciones importadas (solo las de
     * filesDir/anim; las incluidas en el APK no se tocan). Tras borrar se
     * refresca el catálogo del motor con la misma rutina de la importación.
     */
    private fun mostrarBorrarAnimaciones() {
        val importados = VrmaLibrary.listar(this).filter { !it.incluida }
        if (importados.isEmpty()) {
            Toast.makeText(this, R.string.animations_delete_empty, Toast.LENGTH_LONG).show()
            return
        }
        val nombres = importados.map { "${it.nombre} · ${it.tamanoKb} KB" }.toTypedArray()
        val marcados = BooleanArray(importados.size)
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_delete_title)
            .setMultiChoiceItems(nombres, marcados) { _, i, on -> marcados[i] = on }
            .setPositiveButton(R.string.animations_delete_selected) { _, _ ->
                val elegidos = marcados.withIndex()
                    .filter { it.value }
                    .map { importados[it.index] }
                if (elegidos.isEmpty()) {
                    Toast.makeText(this, R.string.animations_delete_none, Toast.LENGTH_SHORT).show()
                } else {
                    confirmarBorrado(elegidos)
                }
            }
            .setNeutralButton(R.string.animations_delete_all) { _, _ ->
                confirmarBorrado(importados)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** M7.3: modo entrenamiento extremo — progreso ×3 y dolor más frecuente. */
    private fun mostrarModoExtremo() {
        avatarView.leerModoEntrenamiento { actual ->
            val modos = arrayOf("normal", "extremo", "evolucion")
            val opciones = arrayOf(
                getString(R.string.extreme_normal),
                getString(R.string.extreme_on),
                getString(R.string.extreme_evolution)
            )
            val avisos = intArrayOf(
                R.string.extreme_disabled,
                R.string.extreme_enabled,
                R.string.evolution_enabled
            )
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.extreme_title)
                .setSingleChoiceItems(opciones, actual.coerceIn(0, 2)) { dialog, i ->
                    avatarView.modoEntrenamiento(modos[i])
                    Toast.makeText(this, avisos[i], Toast.LENGTH_LONG).show()
                    dialog.dismiss()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }
    }

    /** M7.1: UNA confirmación para toda la tanda (nada de una por una). */
    private fun confirmarBorrado(clipes: List<VrmaLibrary.Clip>) {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animations_delete_title)
            .setMessage(getString(R.string.animations_delete_confirm_n, clipes.size))
            .setPositiveButton(android.R.string.ok) { _, _ -> borrarVarias(clipes) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Borra la tanda entera en IO y refresca el catálogo UNA vez. */
    private fun borrarVarias(clipes: List<VrmaLibrary.Clip>) {
        lifecycleScope.launch {
            val ok = withContext(Dispatchers.IO) {
                clipes.count { VrmaLibrary.borrar(applicationContext, it.archivo) }
            }
            actualizarCatalogoAnimaciones()
            Toast.makeText(
                this@ChatActivity,
                getString(R.string.animations_delete_done, ok),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    /** Mantiene la lista del motor al día tras importar o borrar. */
    private fun actualizarCatalogoAnimaciones() {
        val clips = VrmaLibrary.listar(this)
        avatarController.sincronizarAnimaciones(clips.map { it.ruta to it.categoria })
        avatarController.repososAutomaticos(repososAutomaticosActivos)
        val bailes = clips.count { it.categoria == VrmaLibrary.CATEGORIA_BAILES }
        musicReactionController.setAnimacionesDisponibles(bailes)
    }

    private fun mostrarGestos() {
        val etiquetas = arrayOf(
            "Saludar", "Pensar", "Avergonzarse", "Aburrirse", "Dormir",
            "Reír", "Negar", "Asentir", "Encogerse de hombros", "Estirarse", "Confundida"
        )
        val nombres = arrayOf(
            "saludar", "pensar", "avergonzar", "aburrirse", "dormir",
            "reir", "negar", "asentir", "encogerse", "estirar", "confundida"
        )
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.avatar_gestures_title)
            .setItems(etiquetas) { _, index ->
                avatarController.gesto(nombres[index])
            }
            .setNeutralButton(R.string.avatar_party_toggle) { _, _ -> alternarFiesta() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun alternarFiesta() {
        modoFiestaActivo = !modoFiestaActivo
        avatarController.modoFiesta(modoFiestaActivo)
        if (modoFiestaActivo) avatarController.bailar("fiesta", 120)
        Toast.makeText(
            this,
            if (modoFiestaActivo) R.string.avatar_party_on else R.string.avatar_party_off,
            Toast.LENGTH_SHORT
        ).show()
    }

    /** M8.3: el cuarto como pantalla de inicio (vista previa). */
    private fun abrirPantallaInicio() {
        startActivity(Intent(this, HomeLauncherActivity::class.java))
    }

    /** M8.1: panel de juegos — boost y rendimiento con Shizuku. */
    private fun abrirPanelJuegos() {
        startActivity(Intent(this, PanelJuegosActivity::class.java))
    }

    /** M7.11: reproductor propio de música local (biblioteca + controles). */
    private fun abrirReproductor() {
        startActivity(Intent(this, ReproductorActivity::class.java))
    }

    private fun mostrarMusicaYReacciones() {
        musicReactionController.refresh()
        val estado = musicReactionController.state.value
        // M7.12 — estado de la conexión en línea (se calcula fuera del
        // buildString para no depender de `this@` dentro del lambda).
        val enLinea = MusicControl.nombreReproductorEnLinea(this)
        val mensaje = buildString {
            append(getString(R.string.music_reactions_body))
            append("\n\n")
            if (estado.permissionGranted) {
                append(getString(R.string.music_permission_ok))
                val cancion = estado.nowPlaying
                if (cancion != null) {
                    append("\n").append(getString(R.string.music_now_playing, cancion.describe()))
                } else {
                    append("\n").append(getString(R.string.music_nothing_playing))
                }
                append("\n").append(estado.detail)
            } else {
                append(getString(R.string.music_permission_missing))
            }
            // M7.12 — estado de la conexión en línea (Mochy-Music u otro).
            append("\n\n")
            append(
                if (enLinea != null) getString(R.string.music_connected, enLinea)
                else getString(R.string.music_not_connected)
            )
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.tools_music_reactions)
            .setMessage(mensaje)
            .setPositiveButton(
                if (estado.permissionGranted) R.string.music_open_settings
                else R.string.music_grant_permission
            ) { _, _ -> abrirAjustesAccesoNotificaciones() }
            .setNeutralButton(
                if (estado.danceWithMusic) R.string.music_dance_on else R.string.music_dance_off
            ) { _, _ ->
                musicReactionController.setDanceWithMusic(!estado.danceWithMusic)
                if (!estado.danceWithMusic) avatarController.bailar("groove", 104)
                else avatarController.detenerBaile()
                mostrarMusicaYReacciones()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()

        // Un segundo diálogo, más discreto, para lo que se ajusta a mano.
        if (estado.permissionGranted && estado.nowPlaying != null) {
            // (se ofrece desde el menú para no saturar esta pantalla)
        }
    }

    /**
     * Pantalla para que la persona marque el pulso de la canción que suena.
     *
     * El BPM que la app deduce del título es una estimación: puede sonar «a
     * destiempo». Aquí se mide de verdad, tocando al compás, y queda guardado
     * para esa canción.
     */
    /**
     * Informe de todo lo que hace falta para que la música funcione.
     * Sin esto, «no baila» puede ser cinco cosas distintas.
     */
    private fun mostrarDiagnosticoMusica() {
        val estado = musicReactionController.state.value
        val permiso = NowPlayingWatcher.isPermissionGranted(this)
        val sesiones = NowPlayingWatcher.listarSesiones(this)
        val bailes = VrmaLibrary.bailes(this).size
        val vivo = NowPlayingWatcher.conectado

        val texto = buildString {
            appendLine(getString(if (permiso) R.string.music_diag_permission_ok else R.string.music_diag_permission_no))
            appendLine(getString(if (vivo) R.string.music_diag_service_ok else R.string.music_diag_service_no))
            appendLine()
            appendLine(getString(R.string.music_diag_sessions, sesiones.size))
            sesiones.take(4).forEach { appendLine("• $it") }
            if (sesiones.isEmpty()) appendLine(getString(R.string.music_diag_sessions_empty))
            appendLine()
            appendLine(getString(R.string.music_diag_dances, bailes))
            val si = getString(android.R.string.yes)
            val no = getString(android.R.string.no)
            appendLine(
                getString(
                    R.string.music_diag_switch,
                    if (estado.danceWithMusic) si else no,
                    if (estado.danceWithAnimations) si else no
                )
            )
            appendLine(
                getString(
                    R.string.music_diag_decision,
                    if (estado.dancing) si else no,
                    estado.bpm,
                    estado.detail
                )
            )
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.music_diagnose)
            .setMessage(texto)
            .setPositiveButton(R.string.music_grant_permission) { _, _ ->
                abrirAjustesAccesoNotificaciones()
            }
            .setNeutralButton(R.string.music_diag_retry) { _, _ ->
                NowPlayingWatcher.sincronizarSesiones(this)
                musicReactionController.refresh()
                Toast.makeText(this, R.string.music_diag_resynced, Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton(android.R.string.ok, null)
            .show()
    }

    private fun mostrarRitmoYCancion() {
        musicReactionController.refresh()
        val estado = musicReactionController.state.value
        val cancion = estado.nowPlaying
        if (cancion == null) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.sync_title)
                .setMessage(R.string.sync_no_track)
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }

        val etiqueta = TextView(this).apply {
            setPadding(48, 32, 48, 8)
            textSize = 15f
            text = getString(R.string.sync_explain, cancion.describe())
        }
        val lectura = TextView(this).apply {
            setPadding(48, 8, 48, 24)
            textSize = 28f
            gravity = Gravity.CENTER
            text = getString(R.string.sync_ready)
        }
        val boton = Button(this).apply {
            text = getString(R.string.sync_tap)
            setOnClickListener(null)
        }
        // M2: la otra forma de medir, sin tocar la pantalla. Apagada por defecto:
        // abre el micrófono, y eso se pide.
        val detectado = TextView(this).apply {
            setPadding(48, 0, 48, 12)
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.marionett_muted))
            visibility = View.GONE
        }
        val interruptor = android.widget.CheckBox(this).apply {
            setPadding(36, 24, 36, 8)
            text = getString(R.string.sync_auto_toggle)
            isChecked = pulsoActivado
        }
        val aviso = TextView(this).apply {
            setPadding(48, 0, 48, 8)
            textSize = 13f
            setTextColor(getColor(R.color.marionett_muted))
            text = getString(R.string.sync_auto_explain)
            visibility = View.GONE
        }
        val contenedor = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(etiqueta)
            addView(lectura)
            addView(boton)
            addView(interruptor)
            addView(aviso)
            addView(detectado)
        }

        val marcas = mutableListOf<Long>()
        var bpmMedido = 0
        // Lo último que midió el micrófono, para poder guardarlo sin marcar nada.
        var bpmEscuchado = 0
        val dialogo = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.sync_title)
            .setView(contenedor)
            .setPositiveButton(R.string.sync_save, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()

        interruptor.setOnCheckedChangeListener { _, marcado ->
            if (marcado && ContextCompat.checkSelfPermission(
                    this, Manifest.permission.RECORD_AUDIO
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                // Sin permiso no hay micrófono: se pide y se deja la casilla como estaba.
                permisosLauncher.launch(Manifest.permission.RECORD_AUDIO)
                interruptor.isChecked = false
                return@setOnCheckedChangeListener
            }
            pulsoActivado = marcado
            aviso.visibility = if (marcado) View.VISIBLE else View.GONE
            detectado.visibility = if (marcado) View.VISIBLE else View.GONE
            if (!marcado) {
                bpmEscuchado = 0
                detectado.text = ""
            }
        }

        // Sondeo ligero mientras el diálogo está abierto: el detector avisa cuando
        // cambia, pero la pantalla necesita pintarlo sin depender de un listener.
        val manejador = android.os.Handler(android.os.Looper.getMainLooper())
        val refrescar = object : Runnable {
            override fun run() {
                if (interruptor.isChecked) {
                    val pulso = musicReactionController.state.value
                    if (pulso.bpmDetectado > 0) {
                        bpmEscuchado = pulso.bpmDetectado
                        val pct = (pulso.confianzaDetectada * 100).toInt()
                        detectado.text = getString(R.string.sync_detected, pulso.bpmDetectado, pct)
                    } else {
                        detectado.text = getString(R.string.sync_no_pulse)
                    }
                }
                manejador.postDelayed(this, 700)
            }
        }

        boton.setOnClickListener {
            val ahora = SystemClock.elapsedRealtime()
            if (marcas.isNotEmpty() && ahora - marcas.last() > 2000) marcas.clear()
            marcas.add(ahora)
            if (marcas.size >= 4) {
                // mediana de intervalos: aguanta bien un toque flojo
                val intervalos = marcas.zipWithNext { a, b -> b - a }.sorted()
                val medio = intervalos[intervalos.size / 2]
                bpmMedido = (60_000.0 / medio).toInt().coerceIn(60, 200)
                lectura.text = getString(R.string.sync_measured, bpmMedido)
            } else {
                lectura.text = getString(R.string.sync_taps, marcas.size)
            }
        }

        dialogo.setOnShowListener {
            if (interruptor.isChecked) {
                aviso.visibility = View.VISIBLE
                detectado.visibility = View.VISIBLE
            }
            manejador.post(refrescar)
            dialogo.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                // Si no se marcó nada, vale lo que oyó el micrófono: es el mismo
                // número, medido de otra forma.
                val propuesto = if (bpmMedido > 0) bpmMedido else bpmEscuchado
                if (propuesto <= 0) {
                    Toast.makeText(this, R.string.sync_need_taps, Toast.LENGTH_SHORT).show()
                    return@setOnClickListener
                }
                bpmMedido = propuesto
                val guardado = musicReactionController.guardarRitmoManual(bpmMedido)
                Toast.makeText(
                    this,
                    if (guardado) getString(R.string.sync_saved, bpmMedido)
                    else getString(R.string.sync_save_failed),
                    Toast.LENGTH_SHORT
                ).show()
                // Si estaba bailando sin clip, se reinicia con el ritmo nuevo.
                baileAnimadoActivo = null
                bpmAplicado = 0
                dialogo.dismiss()
            }
        }
        dialogo.setOnDismissListener { manejador.removeCallbacks(refrescar) }
        dialogo.show()
    }

    /**
     * M3: ver el ánimo, apagarlo o volver al neutro.
     *
     * Se muestra en porcentaje y con una palabra porque un número de 0 a 1 no dice nada.
     * Y se dice en voz alta lo que **no** se guarda, que es lo primero que preocupa de algo
     * que «recuerda»: solo el número y la marca de tiempo, nunca lo escrito.
     */
    private fun mostrarAnimoAfectivo() {
        val resumen = memoriaAfectiva.resumen()
        val porcentaje = (resumen.animo * 100).roundToInt()
        val mensaje = if (resumen.activa) {
            getString(R.string.animo_estado, resumen.descripcion, porcentaje) +
                "\n\n" + getString(R.string.animo_no_se_guarda)
        } else {
            getString(R.string.animo_apagado)
        }
        val casilla = android.widget.CheckBox(this).apply {
            setPadding(48, 16, 48, 8)
            text = getString(R.string.animo_activar)
            isChecked = resumen.activa
        }
        val contenedor = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, 8, 0, 0)
            addView(TextView(this@ChatActivity).apply {
                setPadding(48, 24, 48, 8)
                textSize = 15f
                text = mensaje
            })
            addView(casilla)
        }
        val dialogo = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.animo_titulo)
            .setView(contenedor)
            .setPositiveButton(R.string.animo_reiniciar) { _, _ ->
                memoriaAfectiva.reiniciar()
                aplicarAnimo()
                Toast.makeText(this, R.string.animo_reiniciado, Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        casilla.setOnCheckedChangeListener { _, marcado ->
            memoriaAfectiva.activa = marcado
            aplicarAnimo()
            // El texto de arriba depende del estado: se reapunta el diálogo.
            casilla.post {
                if (marcado) {
                    val r = memoriaAfectiva.resumen()
                    (contenedor.getChildAt(0) as? TextView)?.text =
                        getString(R.string.animo_estado, r.descripcion, (r.animo * 100).roundToInt()) +
                            "\n\n" + getString(R.string.animo_no_se_guarda)
                } else {
                    (contenedor.getChildAt(0) as? TextView)?.text = getString(R.string.animo_apagado)
                }
            }
        }
        dialogo.show()
    }

    // ─── F4: modo foto ────────────────────────────────────────────────

    /**
     * Pide la foto al motor y la guarda en la galería. El motor renderiza y
     * captura en el mismo tick (el renderer no conserva el búfer); aquí solo se
     * valida el PNG y se escribe en MediaStore, que desde Android 10 no pide
     * ningún permiso de almacenamiento.
     */
    private fun tomarFotoAvatar() {
        if (!avatarController.estaListo()) {
            Toast.makeText(this, R.string.foto_error, Toast.LENGTH_SHORT).show()
            return
        }
        avatarController.onFotoLista = { dataUrl -> guardarFotoEnGaleria(dataUrl) }
        avatarController.tomarFoto()
    }

    private fun guardarFotoEnGaleria(dataUrl: String) {
        val bytes = FotoAvatar.decodificar(dataUrl)
        if (bytes == null) {
            Toast.makeText(this, R.string.foto_error, Toast.LENGTH_SHORT).show()
            return
        }
        val nombre = FotoAvatar.nombreDeArchivo(System.currentTimeMillis())
        val exito = runCatching {
            val valores = android.content.ContentValues().apply {
                put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, nombre)
                put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(
                    android.provider.MediaStore.Images.Media.RELATIVE_PATH,
                    android.os.Environment.DIRECTORY_PICTURES + "/Marionett"
                )
            }
            val uri = contentResolver.insert(
                android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, valores
            ) ?: return@runCatching false
            contentResolver.openOutputStream(uri)?.use { it.write(bytes) } != null
        }.getOrDefault(false)
        val mensaje = if (exito) getString(R.string.foto_guardada, nombre)
        else getString(R.string.foto_error)
        Toast.makeText(this, mensaje, Toast.LENGTH_LONG).show()
    }

    // ─── F5: reaccionar a los avisos del sistema ──────────────────────

    /**
     * El servicio de notificaciones publica avisos ya clasificados y limitados
     * (tipo y marca de tiempo, nunca texto). Aquí solo se reenvían al motor, que
     * además cede el paso si el avatar baila o habla.
     */
    private fun observarAvisosDelSistema() {
        lifecycleScope.launch {
            NowPlayingWatcher.ultimoAviso.collect { aviso ->
                if (aviso == null) return@collect
                avatarController.reaccionarAviso(aviso.tipo)
            }
        }
    }

    // ─── F9: ensayo de baile ──────────────────────────────────────────

    private val prefsParejasBaile by lazy {
        getSharedPreferences("MarionettParejasBaile", MODE_PRIVATE)
    }

    /** F9: el clip aprobado para una canción, si sigue existiendo. */
    private fun parejaGuardada(huella: String?): String? {
        if (huella == null) return null
        return prefsParejasBaile.getString("baile_$huella", null)
    }

    /**
     * F9: «¿quieres que baile esto con esta canción?» — un ensayo de 3 s y la
     * decisión. La pareja se guarda bajo la huella de la canción (un hash;
     * nunca el título en claro) y desde entonces la coreografía arranca con
     * ese clip. «Probar otro» repite con otro baile al azar.
     */
    private fun ensayarBaileConCancion(rutaAnterior: String? = null) {
        val cancion = NowPlayingWatcher.nowPlaying.value
        val huella = MusicReactionPolicy.huellaTema(cancion?.title, cancion?.artist)
        if (huella == null) {
            Toast.makeText(this, R.string.ensayo_sin_musica, Toast.LENGTH_SHORT).show()
            return
        }
        // Si la canción ya tiene pareja y no venimos de «probar otro», primero se
        // ofrece quitarla: si no, no habría forma de volver al azar.
        val guardada = parejaGuardada(huella)
        if (guardada != null && rutaAnterior == null) {
            val nombreGuardado = VrmaLibrary.bailes(this)
                .firstOrNull { it.ruta == guardada }?.nombre ?: guardada
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.tools_ensayo)
                .setMessage(getString(R.string.ensayo_guardado, nombreGuardado))
                .setPositiveButton(R.string.ensayo_otro) { _, _ ->
                    ensayarBaileConCancion(rutaAnterior = guardada)
                }
                .setNeutralButton(R.string.ensayo_quitar) { _, _ ->
                    prefsParejasBaile.edit().remove("baile_$huella").apply()
                    Toast.makeText(this, R.string.ensayo_quitado, Toast.LENGTH_SHORT).show()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        val bailes = VrmaLibrary.bailes(this)
        if (bailes.isEmpty()) {
            Toast.makeText(this, R.string.ensayo_sin_bailes, Toast.LENGTH_SHORT).show()
            return
        }
        // Solo las bases pueden abrir una coreografía: se ensaya entre ellas.
        val medidas = MetadatosClips.todas(this)
        val candidatos = bailes.map { CoreografiaDeBaile.Candidato(it.ruta, medidas[it.ruta]?.duracion) }
        // M10: sin pareja guardada, el ritmo de la canción elige el base (el
        // mismo criterio del modo automático); sin ritmo medido, el azar.
        val bpmAhora = musicReactionController.state.value.bpmParaClip
        val porRitmoEnsayo = if (bpmAhora > 0) {
            elegirBasePorRitmo(candidatos, medidas, bpmAhora)
        } else {
            null
        }
        val programa = CoreografiaDeBaile.programar(
            candidatos, kotlin.random.Random.nextDouble(), preferida = porRitmoEnsayo
        )
        if (programa.isEmpty()) {
            Toast.makeText(this, R.string.ensayo_sin_bailes, Toast.LENGTH_SHORT).show()
            return
        }
        var ruta = programa.first().ruta
        if (ruta == rutaAnterior && bailes.size > 1) {
            // «Probar otro» debe ser otro de verdad.
            ruta = bailes.map { it.ruta }.first { it != rutaAnterior }
        }
        val clip = bailes.firstOrNull { it.ruta == ruta } ?: return
        avatarController.interrumpirReposo()
        avatarController.ensayarClip(clip.ruta, 3000)
        // El diálogo llega cuando el ensayo ya se vio: 3 s de clip + a su aire.
        android.os.Handler(mainLooper).postDelayed({
            if (isFinishing || isDestroyed) return@postDelayed
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.tools_ensayo)
                .setMessage(getString(R.string.ensayo_pregunta, clip.nombre))
                .setPositiveButton(R.string.ensayo_guardar) { _, _ ->
                    prefsParejasBaile.edit().putString("baile_$huella", clip.ruta).apply()
                    Toast.makeText(
                        this, getString(R.string.ensayo_guardado, clip.nombre), Toast.LENGTH_LONG
                    ).show()
                }
                .setNeutralButton(R.string.ensayo_otro) { _, _ ->
                    ensayarBaileConCancion(rutaAnterior = clip.ruta)
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }, 3400)
    }

    private fun abrirAjustesAccesoNotificaciones() {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.music_settings_unavailable, Toast.LENGTH_LONG).show()
        }
    }

    private fun mostrarPreferenciaTamanoTexto() {
        val sizes = floatArrayOf(14f, 15f, 19f)
        val labels = arrayOf(
            getString(R.string.chat_text_size_compact),
            getString(R.string.chat_text_size_normal),
            getString(R.string.chat_text_size_large)
        )
        val currentIndex = sizes.indices.minByOrNull { index ->
            kotlin.math.abs(sizes[index] - chatAdapter.messageTextSizeSp)
        } ?: 1
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.chat_text_size_title)
            .setSingleChoiceItems(labels, currentIndex) { dialog, which ->
                val size = sizes.getOrElse(which) { sizes[1] }
                chatAdapter.messageTextSizeSp = size
                getSharedPreferences(PREF_UI, MODE_PRIVATE).edit()
                    .putFloat(KEY_MESSAGE_TEXT_SIZE, size)
                    .apply()
                dialog.dismiss()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarBusquedaChat() {
        val messages = chatAdapter.currentList.toList()
        if (messages.isEmpty()) {
            Toast.makeText(this, R.string.chat_search_no_results, Toast.LENGTH_SHORT).show()
            return
        }

        val density = resources.displayMetrics.density
        fun dp(value: Int) = (value * density).toInt()
        val searchInput = EditText(this).apply {
            hint = getString(R.string.chat_search_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT
            filters = arrayOf(InputFilter.LengthFilter(120))
        }
        val resultCount = TextView(this).apply {
            setPadding(dp(4), dp(8), dp(4), dp(6))
            setTextColor(ContextCompat.getColor(this@ChatActivity, R.color.marionett_muted))
            textSize = 12f
        }
        val resultMessageIds = mutableListOf<Long>()
        val resultLabels = mutableListOf<String>()
        val resultsAdapter = ArrayAdapter<String>(this, android.R.layout.simple_list_item_1)
        val resultsList = ListView(this).apply {
            adapter = resultsAdapter
            dividerHeight = dp(1)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(250)
            )
        }
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), 0, dp(20), 0)
            addView(searchInput)
            addView(resultCount)
            addView(resultsList)
        }
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.chat_search_title)
            .setView(content)
            .setNegativeButton(android.R.string.cancel, null)
            .create()

        fun updateResults(query: String) {
            resultMessageIds.clear()
            resultLabels.clear()
            if (query.isNotBlank()) {
                messages.forEach { message ->
                    if (!message.isLoading && message.content.contains(query, ignoreCase = true)) {
                        resultMessageIds += message.id
                        val speaker = when (message.sender) {
                            ChatMessage.Sender.USER -> "Tú"
                            ChatMessage.Sender.MARIONETT -> "Marionett"
                            ChatMessage.Sender.SYSTEM -> "Sistema"
                        }
                        val preview = message.content.replace(Regex("\\s+"), " ").trim().take(96)
                        resultLabels += "$speaker · $preview"
                    }
                }
            }
            resultsAdapter.clear()
            resultsAdapter.addAll(resultLabels)
            resultCount.text = if (query.isBlank()) {
                getString(R.string.chat_search_tap_hint)
            } else if (resultMessageIds.isEmpty()) {
                getString(R.string.chat_search_no_results)
            } else {
                getString(R.string.chat_search_count, resultMessageIds.size)
            }
        }
        searchInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                updateResults(s?.toString().orEmpty())
            }
            override fun afterTextChanged(s: Editable?) = Unit
        })
        resultsList.setOnItemClickListener { _, _, position, _ ->
            val messageId = resultMessageIds.getOrNull(position) ?: return@setOnItemClickListener
            val messagePosition = chatAdapter.currentList.indexOfFirst { it.id == messageId }
            if (messagePosition < 0) return@setOnItemClickListener
            dialog.dismiss()
            recyclerView.post { recyclerView.smoothScrollToPosition(messagePosition) }
        }
        dialog.setOnShowListener { searchInput.requestFocus() }
        updateResults("")
        dialog.show()
    }

    // ─── Permiso y VoiceService ───────────────────────────────────────

    private fun verificarPermisoMicrofono() {
        if (ShimejiAssistantService.isWakeEnabled(this)) {
            actualizarIconoMicrofono()
            actualizarShimejiVoiceButton()
            return
        }
        if (LiveShareSessionState.state.value.isRunning) {
            actualizarIconoMicrofono()
            solicitarPermisoNotificaciones()
            return
        }
        if (!microfonoHabilitadoPorUsuario) {
            actualizarIconoMicrofono()
            solicitarPermisoNotificaciones()
            return
        }

        if (ContextCompat.checkSelfPermission(
                this, Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            if (microfonoHabilitadoPorUsuario) iniciarVoiceService()
            solicitarPermisoNotificaciones()
        } else {
            permisosLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    private fun solicitarPermisoNotificaciones() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(
                this, Manifest.permission.POST_NOTIFICATIONS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            permisosNotificacionesLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun iniciarVoiceService(localOnly: Boolean = false): Boolean {
        val screenState = LiveShareSessionState.state.value
        if (liveShareStarting ||
            (screenState.isRunning && !(screenState.localMode && localOnly)) ||
            !microfonoHabilitadoPorUsuario ||
            ShimejiAssistantService.isWakeEnabled(this)
        ) return false
        if (localOnly && !VoiceRecognitionService.isOnDeviceRecognitionAvailable(this)) return false
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) return false

        if (voiceServiceStarted && voiceServiceLocalOnly == localOnly) return true
        if (voiceServiceStarted) {
            stopService(Intent(this, VoiceRecognitionService::class.java))
            voiceServiceStarted = false
        }
        return try {
            Intent(this, VoiceRecognitionService::class.java).also {
                it.action = if (localOnly) {
                    VoiceRecognitionService.ACTION_START_LOCAL
                } else {
                    VoiceRecognitionService.ACTION_START
                }
                ContextCompat.startForegroundService(this, it)
                voiceServiceStarted = true
                voiceServiceLocalOnly = localOnly
            }
            true
        } catch (error: Exception) {
            voiceServiceStarted = false
            voiceServiceLocalOnly = false
            false
        }
    }

    private fun detenerVoiceService() {
        VoiceRecognitionService.consumirTexto()
        if (voiceServiceStarted) stopService(Intent(this, VoiceRecognitionService::class.java))
        voiceServiceStarted = false
        voiceServiceLocalOnly = false
    }

    private fun pausarVoiceService() {
        if (!voiceServiceStarted) return
        Intent(this, VoiceRecognitionService::class.java).also {
            it.action = VoiceRecognitionService.ACTION_PAUSE
            startService(it)
        }
        VoiceRecognitionService.consumirTexto()
    }

    private fun reanudarVoiceService() {
        if (!voiceServiceStarted || liveShareStarting || LiveShareSessionState.state.value.isRunning) return
        Intent(this, VoiceRecognitionService::class.java).also {
            it.action = VoiceRecognitionService.ACTION_RESUME
            startService(it)
        }
    }

    private fun guardarPreferenciaMicrofono() {
        getSharedPreferences(PREF_AUDIO, MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_MIC_ENABLED, microfonoHabilitadoPorUsuario)
            .apply()
    }

    private fun actualizarShimejiVoiceButton() {
        if (!::shimejiVoiceButton.isInitialized) return
        val activo = ShimejiAssistantService.isWakeEnabled(this)
        shimejiVoiceButton.setText(
            if (activo) R.string.shimeji_voice_disable else R.string.shimeji_voice_enable
        )
        shimejiVoiceButton.isSelected = activo
        shimejiVoiceButton.isEnabled = !shimejiActivationPending
        shimejiVoiceButton.contentDescription = getString(
            R.string.shimeji_voice_button_description
        ) + if (activo) ". Escucha local activa." else ". Escucha local apagada."
    }

    private fun toggleShimejiVoice() {
        if (shimejiActivationPending) return
        if (ShimejiAssistantService.isWakeEnabled(this)) {
            desactivarShimejiVoice(reanudarMicrofono = true)
            Toast.makeText(this, R.string.shimeji_voice_disabled, Toast.LENGTH_SHORT).show()
            return
        }
        if (LiveShareSessionState.state.value.isRunning || liveShareStarting) {
            Toast.makeText(
                this,
                "Termina primero la sesión de pantalla local para evitar dos capturas de micrófono.",
                Toast.LENGTH_LONG
            ).show()
            return
        }
        if (!VoiceRecognitionService.isOnDeviceRecognitionAvailable(this)) {
            Toast.makeText(this, R.string.shimeji_voice_not_supported, Toast.LENGTH_LONG).show()
            return
        }
        if (!microfonoHabilitadoPorUsuario) {
            Toast.makeText(
                this,
                "El micrófono está apagado manualmente. Actívalo primero para usar Shimeji por voz.",
                Toast.LENGTH_LONG
            ).show()
            return
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.shimeji_voice_title)
            .setMessage(R.string.shimeji_voice_explanation)
            .setPositiveButton("Continuar") { _, _ -> iniciarFlujoPermisosShimeji() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun iniciarFlujoPermisosShimeji() {
        shimejiActivationPending = true
        actualizarShimejiVoiceButton()
        continuarActivacionShimeji()
    }

    private fun continuarActivacionShimeji() {
        if (!shimejiActivationPending) return
        if (!microfonoHabilitadoPorUsuario ||
            LiveShareSessionState.state.value.isRunning || liveShareStarting
        ) {
            cancelarActivacionShimeji("No se puede activar Shimeji por voz mientras el micrófono está apagado o se comparte pantalla.")
            return
        }
        if (!VoiceRecognitionService.isOnDeviceRecognitionAvailable(this)) {
            cancelarActivacionShimeji(getString(R.string.shimeji_voice_not_supported))
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            shimejiMicrophonePermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            shimejiNotificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            return
        }
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) {
            cancelarActivacionShimeji("Activa las notificaciones de Marionett para que el micrófono tenga un indicador persistente.")
            return
        }
        if (!Settings.canDrawOverlays(this)) {
            try {
                val settingsIntent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName")
                )
                shimejiOverlaySettingsLauncher.launch(settingsIntent)
            } catch (_: Exception) {
                cancelarActivacionShimeji("Android no abrió el ajuste «Mostrar sobre otras apps».")
            }
            return
        }
        activarServicioShimeji()
    }

    private fun activarServicioShimeji() {
        detenerVoiceService()
        VozDaniela.detener()   // v1.31.4: Daniela también calla al cambiar de modo
        cancelarVisemasDaniela()
        if (ttsHablando) {
            motorVoz?.stop()
            ttsHablando = false
            if (::avatarController.isInitialized) avatarController.onTtsStop()
        }
        ShimejiAssistantService.setWakeEnabled(this, true)
        try {
            ShimejiAssistantService.start(this)
            shimejiActivationPending = false
            actualizarShimejiVoiceButton()
            Toast.makeText(
                this,
                "Iniciando escucha local. Di: «Marionett, actívate». Para dormirla, di «Marionett, duerme» o toca ×.",
                Toast.LENGTH_LONG
            ).show()
        } catch (_: Exception) {
            ShimejiAssistantService.setWakeEnabled(this, false)
            shimejiActivationPending = false
            actualizarShimejiVoiceButton()
            Toast.makeText(
                this,
                "Android no permitió iniciar la escucha en primer plano.",
                Toast.LENGTH_LONG
            ).show()
            reanudarMicrofonoNormalSiCorresponde()
        }
    }

    private fun cancelarActivacionShimeji(mensaje: String) {
        shimejiActivationPending = false
        actualizarShimejiVoiceButton()
        Toast.makeText(this, mensaje, Toast.LENGTH_LONG).show()
        if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            reanudarMicrofonoNormalSiCorresponde()
        }
    }

    private fun desactivarShimejiVoice(reanudarMicrofono: Boolean) {
        ShimejiAssistantService.setWakeEnabled(this, false)
        stopService(Intent(this, ShimejiAssistantService::class.java))
        actualizarShimejiVoiceButton()
        if (reanudarMicrofono) reanudarMicrofonoNormalSiCorresponde()
    }

    private fun asegurarShimejiActivoAlVolver() {
        if (!ShimejiAssistantService.isWakeEnabled(this)) {
            actualizarShimejiVoiceButton()
            return
        }
        val motivoInvalido = when {
            !microfonoHabilitadoPorUsuario -> "El micrófono está apagado manualmente; Shimeji por voz se desactivó."
            ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
                PackageManager.PERMISSION_GRANTED -> "Se revocó el permiso de micrófono; Shimeji por voz se desactivó."
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED -> "Se revocó el permiso de notificaciones; Shimeji por voz se desactivó."
            !NotificationManagerCompat.from(this).areNotificationsEnabled() ->
                "Las notificaciones de Marionett están apagadas; Shimeji por voz se desactivó."
            !Settings.canDrawOverlays(this) -> "Se revocó el permiso de superposición; Shimeji por voz se desactivó."
            !VoiceRecognitionService.isOnDeviceRecognitionAvailable(this) ->
                getString(R.string.shimeji_voice_not_supported)
            LiveShareSessionState.state.value.isRunning || liveShareStarting ->
                "La escucha por palabra clave se detuvo para evitar conflicto con la sesión de pantalla."
            else -> null
        }
        if (motivoInvalido != null) {
            desactivarShimejiVoice(reanudarMicrofono = false)
            Toast.makeText(this, motivoInvalido, Toast.LENGTH_LONG).show()
            actualizarShimejiVoiceButton()
            return
        }
        detenerVoiceService()
        try {
            ShimejiAssistantService.start(this)
        } catch (_: Exception) {
            ShimejiAssistantService.setWakeEnabled(this, false)
            Toast.makeText(this, "Android no pudo reanudar el Shimeji de voz.", Toast.LENGTH_LONG).show()
            reanudarMicrofonoNormalSiCorresponde()
        }
        actualizarShimejiVoiceButton()
    }

    private fun toggleMicrofono() {
        val screenState = LiveShareSessionState.state.value
        if (screenState.isRunning && screenState.localMode) {
            microfonoHabilitadoPorUsuario = !microfonoHabilitadoPorUsuario
            guardarPreferenciaMicrofono()
            if (!microfonoHabilitadoPorUsuario) {
                detenerVoiceService()
                if (ShimejiAssistantService.isWakeEnabled(this)) {
                    desactivarShimejiVoice(reanudarMicrofono = false)
                }
                LiveShareSessionState.update { it.copy(microphoneEnabled = false) }
            } else if (ContextCompat.checkSelfPermission(
                    this, Manifest.permission.RECORD_AUDIO
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                permisosLauncher.launch(Manifest.permission.RECORD_AUDIO)
            } else {
                sincronizarMicrofonoPantallaLocal()
            }
            actualizarIconoMicrofono()
            return
        }
        if (screenState.isRunning) return

        if (liveShareStarting) {
            microfonoHabilitadoPorUsuario = !microfonoHabilitadoPorUsuario
            guardarPreferenciaMicrofono()
            if (!microfonoHabilitadoPorUsuario && ShimejiAssistantService.isWakeEnabled(this)) {
                desactivarShimejiVoice(reanudarMicrofono = false)
            }
            actualizarIconoMicrofono()
            return
        }

        if (ContextCompat.checkSelfPermission(
                this, Manifest.permission.RECORD_AUDIO
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            if (ShimejiAssistantService.isWakeEnabled(this)) {
                desactivarShimejiVoice(reanudarMicrofono = false)
            }
            if (!microfonoHabilitadoPorUsuario) {
                microfonoHabilitadoPorUsuario = true
                guardarPreferenciaMicrofono()
            }
            permisosLauncher.launch(Manifest.permission.RECORD_AUDIO)
            return
        }

        microfonoHabilitadoPorUsuario = !microfonoHabilitadoPorUsuario
        guardarPreferenciaMicrofono()
        if (microfonoHabilitadoPorUsuario) {
            if (!ttsHablando && lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
                if (voiceServiceStarted) reanudarVoiceService() else iniciarVoiceService()
            }
        } else {
            if (ShimejiAssistantService.isWakeEnabled(this)) {
                desactivarShimejiVoice(reanudarMicrofono = false)
            }
            if (voiceServiceStarted) detenerVoiceService()
        }
        actualizarIconoMicrofono()
    }

    private fun toggleCompartirPantalla() {
        if (LiveShareSessionState.state.value.isRunning) {
            startService(Intent(this, ScreenShareSessionService::class.java).apply {
                action = ScreenShareSessionService.ACTION_STOP
            })
            return
        }
        if (liveShareStarting) return
        if (ShimejiAssistantService.isWakeEnabled(this)) {
            desactivarShimejiVoice(reanudarMicrofono = false)
            Toast.makeText(
                this,
                "La palabra clave de Shimeji se pausó para iniciar la captura local de pantalla.",
                Toast.LENGTH_LONG
            ).show()
        }

        liveShareStarting = true
        LiveShareSessionState.set(
            LiveShareUiState(
                detail = "Comprobando Gemma y memoria disponible…",
                localMode = true
            )
        )
        actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
        lifecycleScope.launch {
            val readinessError = try {
                viewModel.validarRequisitosPantallaLocal()
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                "No se pudo comprobar la disponibilidad de Gemma local. Inténtalo de nuevo."
            }
            if (!lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
                liveShareStarting = false
                LiveShareSessionState.set(LiveShareUiState())
                return@launch
            }
            if (readinessError != null) {
                liveShareStarting = false
                LiveShareSessionState.set(LiveShareUiState())
                actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
                reanudarMicrofonoNormalSiCorresponde()
                mostrarProblemaRequisitosPantalla(readinessError)
                return@launch
            }
            mostrarConsentimientoPantallaLocal()
        }
    }

    private fun mostrarProblemaRequisitosPantalla(mensaje: String) {
        val modeloListo = viewModel.offlineModelStatus.value == OfflineModelStatus.Ready
        MaterialAlertDialogBuilder(this)
            .setTitle(if (modeloListo) "Memoria insuficiente" else "Gemma local requerido")
            .setMessage(mensaje)
            .setPositiveButton(if (modeloListo) android.R.string.ok else R.string.offline_model_button) { _, _ ->
                if (!modeloListo) abrirControlModeloLocal()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarConsentimientoPantallaLocal() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.local_screen_consent_title)
            .setMessage(R.string.local_screen_consent_message)
            .setPositiveButton(R.string.local_screen_consent_continue) { _, _ ->
                ocultarTeclado()
                userInput.text.clear()
                LiveShareSessionState.set(
                    LiveShareUiState(
                        detail = "Esperando el permiso de captura de Android…",
                        localMode = true
                    )
                )
                actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
                prepararVozNormalParaPantalla()
                iniciarConsentimientoSistemaCompartirPantalla()
            }
            .setNegativeButton(android.R.string.cancel) { _, _ -> cancelarPreparacionPantallaLocal() }
            .setOnCancelListener { cancelarPreparacionPantallaLocal() }
            .show()
    }

    private fun cancelarPreparacionPantallaLocal() {
        liveShareStarting = false
        LiveShareSessionState.set(LiveShareUiState())
        actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
        reanudarMicrofonoNormalSiCorresponde()
    }

    private fun iniciarConsentimientoSistemaCompartirPantalla() {
        liveShareStarting = true
        actualizarDisponibilidadChat()
        prepararVozNormalParaPantalla()
        try {
            val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            mediaProjectionLauncher.launch(manager.createScreenCaptureIntent())
        } catch (error: Exception) {
            liveShareStarting = false
            LiveShareSessionState.set(
                LiveShareUiState(
                    phase = LiveSharePhase.ERROR,
                    detail = "Android no pudo abrir el permiso de captura local de pantalla.",
                    localMode = true
                )
            )
            actualizarEstadoCompartirUI(LiveShareSessionState.state.value)
            reanudarMicrofonoNormalSiCorresponde()
            Toast.makeText(
                this,
                "Android no pudo abrir el permiso de captura de pantalla.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun prepararVozNormalParaPantalla() {
        VozDaniela.detener()   // v1.31.4: QUEUE_FLUSH también aplica a Daniela
        cancelarVisemasDaniela()
        motorVoz?.stop()
        if (ttsHablando) {
            ttsHablando = false
            avatarController.onTtsStop()
        }
        detenerVoiceService()
    }

    private fun sincronizarMicrofonoPantallaLocal() {
        val state = LiveShareSessionState.state.value
        if (!state.isRunning || !state.localMode) return
        if (!lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            LiveShareSessionState.update { it.copy(microphoneEnabled = false) }
            return
        }
        if (!microfonoHabilitadoPorUsuario) {
            detenerVoiceService()
            LiveShareSessionState.update { it.copy(microphoneEnabled = false) }
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            LiveShareSessionState.update { it.copy(microphoneEnabled = false) }
            return
        }
        if (!VoiceRecognitionService.isOnDeviceRecognitionAvailable(this)) {
            detenerVoiceService()
            LiveShareSessionState.update { it.copy(microphoneEnabled = false) }
            return
        }
        val started = iniciarVoiceService(localOnly = true)
        LiveShareSessionState.update { it.copy(microphoneEnabled = started) }
        if (!started && lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            Toast.makeText(
                this,
                "No se pudo iniciar el reconocimiento local. Puedes escribir la pregunta.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun pausarMicrofonoPantallaLocal(paused: Boolean) {
        val state = LiveShareSessionState.state.value
        if (!state.isRunning || !state.localMode || !voiceServiceStarted || !voiceServiceLocalOnly) return
        Intent(this, VoiceRecognitionService::class.java).also {
            it.action = if (paused) VoiceRecognitionService.ACTION_PAUSE else VoiceRecognitionService.ACTION_RESUME
            startService(it)
        }
        if (paused) VoiceRecognitionService.consumirTexto()
    }

    private fun reanudarMicrofonoNormalSiCorresponde() {
        val screenState = LiveShareSessionState.state.value
        if (liveShareStarting || screenState.isRunning ||
            ShimejiAssistantService.isWakeEnabled(this) ||
            !microfonoHabilitadoPorUsuario || ttsHablando ||
            !lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) ||
            ContextCompat.checkSelfPermission(
                this, Manifest.permission.RECORD_AUDIO
            ) != PackageManager.PERMISSION_GRANTED
        ) return
        if (voiceServiceStarted && voiceServiceLocalOnly) detenerVoiceService()
        if (voiceServiceStarted) reanudarVoiceService() else iniciarVoiceService()
    }

    private fun actualizarDisponibilidadChat() {
        val state = LiveShareSessionState.state.value
        val preguntaLocalPermitida = state.isRunning && state.localMode &&
            state.phase == LiveSharePhase.ACTIVE && !state.isAnalyzing
        val habilitado = (preguntaLocalPermitida || (!liveShareRunning && !liveShareStarting)) &&
            viewModel.estado.value !is ConversationState.Loading
        userInput.isEnabled = habilitado
        sendButton.isEnabled = habilitado
        if (::attachImageButton.isInitialized) {
            attachImageButton.isEnabled = habilitado && !liveShareRunning && !liveShareStarting
            attachImageButton.alpha = if (attachImageButton.isEnabled) 1f else 0.4f
        }
        val localScreenMode = state.isRunning && state.localMode
        userInput.isSaveEnabled = !localScreenMode
        userInput.imeOptions = EditorInfo.IME_ACTION_SEND or
            (if (localScreenMode) EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING else 0)
        userInput.hint = getString(
            if (localScreenMode) R.string.chat_input_hint_screen
            else R.string.chat_input_hint_normal
        )
    }

    private fun actualizarIconoMicrofono() {
        val estadoLive = LiveShareSessionState.state.value
        val encendido = if (estadoLive.isRunning && estadoLive.localMode) {
            estadoLive.microphoneEnabled && microfonoHabilitadoPorUsuario
        } else if (estadoLive.isRunning) {
            estadoLive.microphoneEnabled
        } else {
            VoiceRecognitionService.escuchando.value && microfonoHabilitadoPorUsuario
        }
        micButton.setImageResource(
            if (encendido) R.drawable.ic_mic_on else R.drawable.ic_mic_off
        )
        micButton.contentDescription = getString(
            if (encendido) R.string.mic_button_mute_description
            else R.string.mic_button_enable_description
        )
    }

    private fun actualizarEstadoModeloUI(estado: OfflineModelStatus) {
        val (etiquetaBoton, detalle, progresoVisible) = when (estado) {
            OfflineModelStatus.NotInstalled -> Triple(
                getString(R.string.offline_model_button),
                getString(R.string.offline_model_not_installed),
                false
            )
            is OfflineModelStatus.Downloading -> Triple(
                "Gemma ${estado.percent}%",
                "Descargando Gemma 4 E2B · ${formatearGb(estado.downloadedBytes)} / ${formatearGb(estado.totalBytes)}",
                true
            )
            OfflineModelStatus.Verifying -> Triple(
                "Verificando…",
                "Comprobando tamaño e integridad SHA-256 del modelo.",
                true
            )
                OfflineModelStatus.Ready -> Triple(
                    "IA local",
                    "Gemma 4 E2B verificado · chat y pantalla sin nube",
                    false
                )
            is OfflineModelStatus.Failed -> Triple(
                "Reintentar IA local",
                estado.userMessage,
                false
            )
        }
        offlineModelButton.text = etiquetaBoton
        offlineModelButton.contentDescription = detalle
        // Una sola línea: el layout ya trae maxLines=1 y ellipsize; con dos
        // líneas el encabezado crecía y empujaba todo lo demás (captura2026-12-05).
        if (offlineModelStatusText.text?.toString() != detalle) {
            offlineModelStatusText.text = detalle
        }
        offlineModelProgress.visibility = if (progresoVisible) View.VISIBLE else View.GONE
        when (estado) {
            is OfflineModelStatus.Downloading -> {
                offlineModelProgress.isIndeterminate = false
                offlineModelProgress.progress = estado.percent
            }
            OfflineModelStatus.Verifying -> offlineModelProgress.isIndeterminate = true
            else -> offlineModelProgress.progress = 0
        }
    }

    private fun actualizarModoChatUI(preference: ChatEnginePreference) {
        if (!::chatModeButton.isInitialized) return
        val (label, description) = when (preference) {
            ChatEnginePreference.AUTOMATIC ->
                R.string.chat_mode_normal to R.string.chat_mode_normal_message
            ChatEnginePreference.GROQ ->
                R.string.chat_mode_groq to R.string.chat_mode_groq_message
            ChatEnginePreference.GEMMA ->
                R.string.chat_mode_local to R.string.chat_mode_local_on_message
        }
        chatModeButton.setText(label)
        chatModeButton.isSelected = preference != ChatEnginePreference.AUTOMATIC
        chatModeButton.contentDescription = getString(
            R.string.chat_mode_button_description,
            getString(label)
        ) + " " + getString(description)
    }

    private fun mostrarControlModoChat() {
        val options = arrayOf(
            getString(R.string.chat_mode_option_auto),
            getString(R.string.chat_mode_option_groq),
            getString(R.string.chat_mode_option_gemma)
        )
        val selectedIndex = when (viewModel.chatEnginePreference.value) {
            ChatEnginePreference.AUTOMATIC -> 0
            ChatEnginePreference.GROQ -> 1
            ChatEnginePreference.GEMMA -> 2
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.chat_mode_title)
            .setMessage(R.string.chat_mode_explanation)
            .setSingleChoiceItems(options, selectedIndex) { dialog, which ->
                val preference = when (which) {
                    1 -> ChatEnginePreference.GROQ
                    2 -> ChatEnginePreference.GEMMA
                    else -> ChatEnginePreference.AUTOMATIC
                }
                viewModel.establecerPreferenciaMotorChat(preference)
                actualizarModoChatUI(preference)
                if (preference == ChatEnginePreference.GEMMA &&
                    viewModel.offlineModelStatus.value != OfflineModelStatus.Ready
                ) {
                    Toast.makeText(this, R.string.chat_mode_model_missing, Toast.LENGTH_LONG).show()
                }
                dialog.dismiss()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun actualizarEstadoDispositivoUI(estado: AgentSelfState?) {
        if (estado == null) {
            agentDeviceStateText.visibility = View.GONE
            return
        }
        val motor = when (estado.activeEngine) {
            EngineType.GROQ_API -> "Groq"
            EngineType.LITERT_LM_LOCAL -> "LiteRT-LM local"
            EngineType.NONE -> "sin respuesta"
        }
        val conexion = if (estado.isOnline) "en línea" else "sin línea"
        val ram = BoostJuegos.formatoGbMb(estado.availableRamMb)
        val bateria = estado.batteryLevel?.let { nivel ->
            "batería $nivel%${if (estado.isCharging) " · cargando" else ""}"
        } ?: "batería sin dato"
        val memoria = if (estado.isLowMemory) " · Android indica poca memoria" else ""
        // Versión corta (una línea) y solo se toca el TextView si cambió: el
        // layout ya trae maxLines=1 con ellipsize.
        val linea = "$motor · $conexion · RAM $ram · $bateria$memoria"
        agentDeviceStateText.visibility = View.VISIBLE
        if (agentDeviceStateText.text?.toString() != linea) {
            agentDeviceStateText.text = linea
        }
    }

    private val visionPerceptorInstaller by lazy { VisionPerceptorInstaller(this) }

    /** Reacciona a la música del teléfono (solo si la persona da acceso a notificaciones). */
    private val musicReactionController by lazy {
        MusicReactionController(this, lifecycleScope, avatarController)
    }

    /** Imagen elegida y aún no enviada. Vive solo en memoria: nunca se guarda ni se persiste. */
    private val pickedImageLoader by lazy { PickedImageLoader(this) }
    private var pendingImage: PickedImageLoader.LoadedImage? = null
    private var modoFiestaActivo = false
    private var cargandoImagen = false
    private var visionDialog: AlertDialog? = null
    private var visionDownloadJob: Job? = null

    /**
     * Gestión del perceptor visual: mismo procedimiento que Gemma (consentimiento,
     * descarga del sistema, verificación SHA-256 y borrado explícito).
     */
    private fun abrirControlVisionRapida() {
        lifecycleScope.launch {
            when (val estado = visionPerceptorInstaller.readCurrentStatus()) {
                // La descarga terminó con la app cerrada: hay que ejecutar la verificación,
                // no solo mostrar el texto «verificando» (antes se quedaba colgado aquí).
                VisionPerceptorStatus.Verifying -> observarDescargaVisionPerceptor(
                    visionPerceptorInstaller.currentDownloadId()
                )
                else -> mostrarEstadoVisionPerceptor(estado)
            }
        }
    }

    private fun mostrarEstadoVisionPerceptor(estado: VisionPerceptorStatus) {
        visionDialog?.dismiss()
        when (estado) {
            VisionPerceptorStatus.NotInstalled -> {
                visionDialog = MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.vision_model_title)
                    .setMessage(R.string.vision_model_consent_message)
                    .setPositiveButton(R.string.vision_model_download_wifi) { _, _ ->
                        iniciarDescargaVisionPerceptor(permitirDatosMoviles = false)
                    }
                    .setNeutralButton(R.string.vision_model_download_mobile) { _, _ ->
                        iniciarDescargaVisionPerceptor(permitirDatosMoviles = true)
                    }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            }

            is VisionPerceptorStatus.Downloading -> {
                visionDialog = MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.vision_model_title)
                    .setMessage(progresoVisionPerceptor(estado))
                    .setPositiveButton(R.string.vision_model_background, null)
                    .setNegativeButton(R.string.vision_model_cancel_download) { _, _ ->
                        cancelarDescargaVisionPerceptor()
                    }
                    .show()
            }

            VisionPerceptorStatus.Verifying -> {
                visionDialog = MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.vision_model_title)
                    .setMessage(R.string.vision_model_verifying)
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
            }

            VisionPerceptorStatus.Ready -> {
                visionDialog = MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.vision_model_title)
                    .setMessage(R.string.vision_model_ready)
                    .setPositiveButton(android.R.string.ok, null)
                    .setNeutralButton(R.string.vision_model_delete) { _, _ ->
                        confirmarBorradoVisionPerceptor()
                    }
                    .show()
            }

            is VisionPerceptorStatus.Failed -> {
                visionDialog = MaterialAlertDialogBuilder(this)
                    .setTitle(R.string.vision_model_title)
                    .setMessage(estado.userMessage)
                    .setPositiveButton(R.string.vision_model_download_wifi) { _, _ ->
                        iniciarDescargaVisionPerceptor(permitirDatosMoviles = false)
                    }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            }
        }
    }

    private fun progresoVisionPerceptor(estado: VisionPerceptorStatus.Downloading): String {
        val descargado = formatearGb(estado.downloadedBytes)
        val total = formatearGb(estado.totalBytes)
        return "Descarga: ${estado.percent}% ($descargado de $total). " +
            "Puedes dejarla continuar en segundo plano o cancelarla."
    }

    private fun iniciarDescargaVisionPerceptor(permitirDatosMoviles: Boolean) {
        visionDownloadJob?.cancel()
        visionDownloadJob = lifecycleScope.launch {
            val id = try {
                visionPerceptorInstaller.enqueueDownload(permitirDatosMoviles)
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                mostrarEstadoVisionPerceptor(
                    VisionPerceptorStatus.Failed(
                        e.message ?: "No se pudo iniciar la descarga del perceptor visual."
                    )
                )
                return@launch
            }
            if (id < 0L) {
                mostrarEstadoVisionPerceptor(VisionPerceptorStatus.Ready)
                return@launch
            }
            // El seguimiento vive en su propio job: así no se cancela a sí mismo.
            observarDescargaVisionPerceptor(id)
        }
    }

    /** Sigue una descarga ya encolada (nueva o retomada tras cerrar la app). */
    private fun observarDescargaVisionPerceptor(id: Long?) {
        if (id == null || id < 0L) {
            mostrarEstadoVisionPerceptor(VisionPerceptorStatus.NotInstalled)
            return
        }
        visionDownloadJob = lifecycleScope.launch {
            try {
                visionPerceptorInstaller.monitorDownload(id) { estado ->
                    runOnUiThread {
                        when (estado) {
                            is VisionPerceptorStatus.Downloading -> {
                                // Actualiza el porcentaje sin cerrar el diálogo.
                                visionDialog?.setMessage(progresoVisionPerceptor(estado))
                            }
                            else -> mostrarEstadoVisionPerceptor(estado)
                        }
                    }
                }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: Exception) {
                runOnUiThread {
                    mostrarEstadoVisionPerceptor(
                        VisionPerceptorStatus.Failed(
                            e.message ?: "No se pudo comprobar la descarga del perceptor visual."
                        )
                    )
                }
            }
        }
    }

    private fun cancelarDescargaVisionPerceptor() {
        visionDownloadJob?.cancel()
        visionDownloadJob = null
        lifecycleScope.launch {
            visionPerceptorInstaller.cancelDownload()
            mostrarEstadoVisionPerceptor(VisionPerceptorStatus.NotInstalled)
        }
    }

    private fun confirmarBorradoVisionPerceptor() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.vision_model_title)
            .setMessage(R.string.vision_model_delete_confirm)
            .setPositiveButton(R.string.vision_model_delete) { _, _ ->
                lifecycleScope.launch {
                    visionPerceptorInstaller.deleteInstallation()
                    Toast.makeText(
                        this@ChatActivity,
                        R.string.vision_model_deleted,
                        Toast.LENGTH_LONG
                    ).show()
                    mostrarEstadoVisionPerceptor(VisionPerceptorStatus.NotInstalled)
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun abrirControlModeloLocal() {
        when (val estado = viewModel.offlineModelStatus.value) {
            OfflineModelStatus.NotInstalled -> mostrarConsentimientoModeloOffline()
            is OfflineModelStatus.Failed -> MaterialAlertDialogBuilder(this)
                .setTitle(R.string.offline_model_download_title)
                .setMessage(estado.userMessage)
                .setPositiveButton(R.string.offline_model_wifi) { _, _ ->
                    mostrarConsentimientoModeloOffline()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            is OfflineModelStatus.Downloading -> MaterialAlertDialogBuilder(this)
                .setTitle(R.string.offline_model_download_title)
                .setMessage(
                    "Descarga: ${estado.percent}% (${formatearGb(estado.downloadedBytes)} de ${formatearGb(estado.totalBytes)}). Puedes dejarla continuar en segundo plano o cancelarla."
                )
                .setPositiveButton("Seguir en segundo plano", null)
                .setNegativeButton(R.string.offline_model_cancel_download) { _, _ ->
                    viewModel.cancelarDescargaModeloOffline()
                }
                .show()
            OfflineModelStatus.Verifying -> MaterialAlertDialogBuilder(this)
                .setTitle(R.string.offline_model_download_title)
                .setMessage("La descarga terminó. Se está calculando SHA-256 para comprobar que el modelo no esté dañado o alterado.")
                .setPositiveButton(android.R.string.ok, null)
                .show()
            OfflineModelStatus.Ready -> MaterialAlertDialogBuilder(this)
                .setTitle("IA local disponible")
                .setMessage("Gemma 4 E2B está instalado y verificado. El chat normal conserva su enrutado actual; las preguntas sobre la pantalla se procesan siempre con Gemma en el teléfono, incluso si hay internet.")
                .setPositiveButton(android.R.string.ok, null)
                .show()
        }
    }

    private fun mostrarConsentimientoModeloOffline() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.offline_model_consent_title)
            .setMessage(R.string.offline_model_consent_message)
            .setPositiveButton(R.string.offline_model_wifi) { _, _ ->
                viewModel.descargarModeloOffline(permitirDatosMoviles = false)
            }
            .setNeutralButton(R.string.offline_model_mobile_data) { _, _ ->
                viewModel.descargarModeloOffline(permitirDatosMoviles = true)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun formatearGb(bytes: Long): String =
        String.format(Locale.ROOT, "%.2f GB", bytes / 1_000_000_000.0)

    private fun actualizarEstadoWhatsApp() {
        val enabledByUser = WhatsAppAutomationPrefs.isEnabled(this)
        val enabledInSystem = isWhatsAppAccessibilityEnabled()
        whatsappAutomationButton.setText(
            when {
                enabledByUser && enabledInSystem -> R.string.whatsapp_automation_active
                enabledByUser -> R.string.whatsapp_automation_paused
                else -> R.string.whatsapp_automation_button
            }
        )
        whatsappAutomationButton.isSelected = enabledByUser && enabledInSystem
    }

    private fun isWhatsAppAccessibilityEnabled(): Boolean {
        val component = ComponentName(this, WhatsAppAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        return enabled.split(':').any { raw ->
            raw.equals(component.flattenToString(), ignoreCase = true) ||
                ComponentName.unflattenFromString(raw) == component
        }
    }

    private fun mostrarControlWhatsApp() {
        val automationEnabled = WhatsAppAutomationPrefs.isEnabled(this)
        val accessibilityEnabled = isWhatsAppAccessibilityEnabled()
        if (automationEnabled && accessibilityEnabled) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.whatsapp_pause_title)
                .setMessage(R.string.whatsapp_pause_message)
                .setPositiveButton(R.string.whatsapp_pause_automation) { _, _ ->
                    WhatsAppAutomationPrefs.setEnabled(this, false)
                    actualizarEstadoWhatsApp()
                }
                .setNeutralButton(R.string.whatsapp_manage_accessibility) { _, _ ->
                    abrirAjustesAccesibilidad()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }

        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.whatsapp_consent_title)
            .setMessage(R.string.whatsapp_consent_message)
            .setPositiveButton(R.string.whatsapp_enable_accessibility) { _, _ ->
                WhatsAppAutomationPrefs.setEnabled(this, true)
                actualizarEstadoWhatsApp()
                if (!accessibilityEnabled) abrirAjustesAccesibilidad()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarMenuProgramacionWhatsApp() {
        val actions = arrayOf(
            getString(R.string.whatsapp_schedule_new),
            getString(R.string.whatsapp_schedule_manage)
        )
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.whatsapp_schedule_menu_title)
            .setItems(actions) { _, index ->
                when (index) {
                    0 -> iniciarProgramacionWhatsApp()
                    1 -> mostrarMensajesProgramados()
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun iniciarProgramacionWhatsApp() {
        if (!WhatsAppAutomationPrefs.isEnabled(this) || !isWhatsAppAccessibilityEnabled()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.whatsapp_schedule_button)
                .setMessage(R.string.whatsapp_schedule_access_required)
                .setPositiveButton(R.string.whatsapp_schedule_enable_access) { _, _ ->
                    mostrarControlWhatsApp()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        if (!WhatsAppScheduledMessageScheduler.isWhatsAppInstalled(this)) {
            Toast.makeText(this, R.string.whatsapp_schedule_not_installed, Toast.LENGTH_LONG).show()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            Toast.makeText(this, R.string.whatsapp_schedule_notifications_required, Toast.LENGTH_LONG).show()
            solicitarPermisoNotificaciones()
            return
        }
        mostrarFormularioProgramarWhatsApp()
    }

    // ── Agenda para programar WhatsApp (v1.64.7) ──────────────────────
    private var waPhoneInput: EditText? = null
    private var waTitleInput: EditText? = null
    private var contactoPendiente = false

    /** v1.64.22: pide la agenda AL ABRIR — sin ella solo hay números, sin nombres. */
    private val contactosInicioLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            Toast.makeText(this, R.string.contacts_permission_needed, Toast.LENGTH_LONG).show()
        }
    }

    /** v1.64.23: ubicación para clima/dónde está (se usa al abrir; sin ella, ciudad a mano). */
    private val ubicacionInicioLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            Toast.makeText(this, R.string.location_permission_needed, Toast.LENGTH_LONG).show()
        }
    }

    private val contactosPermisoLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (concedido) {
            if (contactoPendiente) lanzarSelectorContacto()
        } else {
            Toast.makeText(this, R.string.whatsapp_schedule_contact_no_permission, Toast.LENGTH_LONG).show()
        }
        contactoPendiente = false
    }

    // ─── Llamadas (v1.64.21) ─────────────────────────────────────
    /** (nombre, número) esperando el permiso CALL_PHONE. */
    private var llamadaPendiente: Pair<String, String>? = null
    /** Eligiendo contacto desde Herramientas. */
    private var agendaPendienteDeLlamada = false
    /** Nombre pedido por voz/texto esperando permiso de contactos. */
    private var nombreLlamadaVoz: String? = null

    private val permisoLlamadaLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        val pendiente = llamadaPendiente
        llamadaPendiente = null
        if (pendiente != null) marcarDirecto(pendiente.first, pendiente.second, concedido)
    }

    private val permisoAgendaLlamadaLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            agendaPendienteDeLlamada = false
            nombreLlamadaVoz = null
            Toast.makeText(this, R.string.call_contacts_needed, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        val voz = nombreLlamadaVoz
        nombreLlamadaVoz = null
        when {
            voz != null -> resolverContacto(voz)
            agendaPendienteDeLlamada -> { agendaPendienteDeLlamada = false; elegirContactoParaLlamar() }
        }
    }

    private val contactoLlamadaLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { resultado ->
        val uri = resultado.data?.data
        if (uri == null) return@registerForActivityResult
        val contacto = leerContactoDeAgenda(uri)
        if (contacto == null) {
            Toast.makeText(this, R.string.call_contact_unreadable, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        dialogarLlamada(contacto.second ?: contacto.first, contacto.first)
    }

    /** Herramientas → Llamar a un contacto. */
    private fun pedirLlamarAContacto() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            elegirContactoParaLlamar()
        } else {
            agendaPendienteDeLlamada = true
            permisoAgendaLlamadaLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    private fun elegirContactoParaLlamar() {
        runCatching {
            contactoLlamadaLauncher.launch(
                Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
            )
        }.onFailure {
            Toast.makeText(this, R.string.call_contact_unreadable, Toast.LENGTH_LONG).show()
        }
    }

    private fun dialogarLlamada(nombre: String, numero: String) {
        // Si solo hay número (marcado a mano o por voz), buscar el título real (v1.64.22).
        val titulo = if (nombre == numero || nombre.count { it.isDigit() } >= 6) {
            nombreDeNumero(numero) ?: nombre
        } else {
            nombre
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.call_confirm_title)
            .setMessage(getString(R.string.call_confirm_message, titulo, numero))
            .setPositiveButton(R.string.call_confirm_yes) { _, _ ->
                ejecutarLlamada(titulo, numero)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Pide CALL_PHONE si hace falta; con él marca directo, sin él abre el marcador. */
    private fun ejecutarLlamada(nombre: String, numero: String) {
        val limpio = numero.replace(Regex("[^+0-9]"), "")
        if (limpio.length < 6) {
            Toast.makeText(this, R.string.call_invalid_number, Toast.LENGTH_LONG).show()
            return
        }
        val concedido = ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE) ==
            PackageManager.PERMISSION_GRANTED
        if (concedido) {
            marcarDirecto(nombre, limpio, true)
        } else {
            llamadaPendiente = nombre to limpio
            permisoLlamadaLauncher.launch(Manifest.permission.CALL_PHONE)
        }
    }

    /** ACTION_CALL verificado en AOSP; sin permiso → ACTION_DIAL (marcador). */
    private fun marcarDirecto(nombre: String, limpio: String, directa: Boolean) {
        val accion = if (directa) Intent.ACTION_CALL else Intent.ACTION_DIAL
        try {
            startActivity(Intent(accion, Uri.parse("tel:$limpio")))
            com.example.marionettassistant.data.local.DiarioStore.agregar(
                this, "llamada",
                if (directa) "Llamó a $nombre" else "Marcó el número de $nombre"
            )
        } catch (_: Exception) {
            Toast.makeText(this, R.string.call_failed, Toast.LENGTH_LONG).show()
        }
    }

    /** «llama a mamá» / «contesta la llamada» — devuelve true si lo tomó. */
    private fun intentarLlamadaPorTexto(texto: String): Boolean {
        val t = texto.trim().lowercase(Locale.ROOT)
        if ((t.contains("contesta") || t.contains("contestar")) && t.contains("llamad")) {
            val contesto = WhatsAppAccessibilityService.instancia
                ?.intentarContestar(forzar = true) ?: false
            Toast.makeText(
                this,
                if (contesto) R.string.call_answered else R.string.call_no_incoming,
                Toast.LENGTH_SHORT
            ).show()
            return true
        }
        val m = Regex("\\b(?:llama|llamar|marca|marcar)\\s+(?:al|a la|a)\\s+(.{2,60})$")
            .find(t) ?: return false
        val nombre = m.groupValues[1].trim().trimEnd('.', ',', '!', '?')
        if (nombre.isEmpty()) return false
        if (nombre.any { it.isDigit() }) {
            dialogarLlamada(nombre, nombre)
            return true
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            resolverContacto(nombre)
        } else {
            nombreLlamadaVoz = nombre
            permisoAgendaLlamadaLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
        return true
    }

    /** Busca por nombre en la agenda (LIKE) y confirma antes de marcar. */
    private fun resolverContacto(nombre: String) {
        val proyeccion = arrayOf(
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
        )
        val cursor = try {
            contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                proyeccion,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?",
                arrayOf("%$nombre%"),
                null
            )
        } catch (_: Exception) { null }
        cursor?.use { c ->
            if (c.moveToFirst()) {
                dialogarLlamada(c.getString(1) ?: nombre, c.getString(0))
                return
            }
        }
        Toast.makeText(this, R.string.call_no_match, Toast.LENGTH_LONG).show()
    }

    /** Herramientas → Contestar llamadas (automático). */
    private fun alternarContestarLlamadas() {
        val prefs = getSharedPreferences("MarionettLlamadas", MODE_PRIVATE)
        val activado = !prefs.getBoolean("contestar_activo", false)
        if (activado && WhatsAppAccessibilityService.instancia == null) {
            Toast.makeText(this, R.string.call_need_accessibility, Toast.LENGTH_LONG).show()
            abrirAjustesAccesibilidad()
            return
        }
        prefs.edit().putBoolean("contestar_activo", activado).apply()
        Toast.makeText(
            this,
            if (activado) R.string.call_answer_on else R.string.call_answer_off,
            Toast.LENGTH_SHORT
        ).show()
        com.example.marionettassistant.data.local.DiarioStore.agregar(
            this, "llamada",
            if (activado) "Activó el contestar llamadas" else "Apagó el contestar llamadas"
        )
    }

    private val contactosLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uri = result.data?.data
        if (uri == null) return@registerForActivityResult
        val contacto = leerContactoDeAgenda(uri)
        if (contacto == null) {
            Toast.makeText(this, R.string.whatsapp_schedule_contact_failed, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        val (numeroCrudo, nombre) = contacto
        val limpio = numeroCrudo.replace(Regex("[^0-9+]"), "")
        val conPais = when {
            limpio.startsWith("+") -> limpio
            limpio.startsWith("00") -> "+" + limpio.drop(2)
            else -> limpio
        }
        waPhoneInput?.setText(conPais)
        if (!nombre.isNullOrBlank()) waTitleInput?.setText(nombre)
        if (!conPais.startsWith("+") && !conPais.startsWith("00")) {
            Toast.makeText(this, R.string.whatsapp_schedule_contact_no_country, Toast.LENGTH_LONG).show()
        } else {
            Toast.makeText(this, R.string.whatsapp_schedule_contact_filled, Toast.LENGTH_LONG).show()
        }
    }

    private fun lanzarSelectorContacto() {
        runCatching {
            contactosLauncher.launch(
                Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
            )
        }.onFailure {
            Toast.makeText(this, R.string.whatsapp_schedule_contact_failed, Toast.LENGTH_LONG).show()
        }
    }

    /** Título real de un número (PhoneLookup) — «sabe el título del número» (v1.64.22). */
    private fun nombreDeNumero(numero: String): String? {
        val limpio = numero.replace(Regex("[^+0-9]"), "")
        if (limpio.length < 6) return null
        return try {
            val filtro = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(limpio)
            )
            contentResolver.query(
                filtro,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null, null, null
            )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        } catch (_: Exception) { null }
    }

    /** Número + nombre (PhoneLookup: como está guardado en la agenda). */
    private fun leerContactoDeAgenda(uri: Uri): Pair<String, String?>? {
        val numero = try {
            contentResolver.query(
                uri,
                arrayOf(ContactsContract.CommonDataKinds.Phone.NUMBER),
                null, null, null
            )?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        } catch (_: Exception) { null }
        if (numero.isNullOrBlank()) return null
        val nombre = try {
            val filtro = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(numero.trim())
            )
            contentResolver.query(
                filtro,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null, null, null
            )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        } catch (_: Exception) { null }
        return numero.trim() to nombre
    }

    private fun mostrarFormularioProgramarWhatsApp() {
        val density = resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val phoneInput = EditText(this).apply {
            hint = getString(R.string.whatsapp_schedule_phone_hint)
            inputType = android.text.InputType.TYPE_CLASS_PHONE
            setText("+51 ")
            filters = arrayOf(InputFilter.LengthFilter(25))
        }
        val chatTitleInput = EditText(this).apply {
            hint = getString(R.string.whatsapp_schedule_chat_title_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            filters = arrayOf(InputFilter.LengthFilter(WhatsAppScheduledMessageInput.MAX_CHAT_TITLE_CHARS))
        }
        val messageInput = EditText(this).apply {
            hint = getString(R.string.whatsapp_schedule_message_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 3
            maxLines = 5
            filters = arrayOf(InputFilter.LengthFilter(WhatsAppScheduledMessagePrefs.MAX_MESSAGE_CHARS))
        }
        val scheduledAt = Calendar.getInstance().apply {
            add(Calendar.MINUTE, 5)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val scheduleLabel = TextView(this).apply {
            textSize = 15f
            setTextColor(getColor(R.color.marionett_gold))
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        // Botón contornado con el oro de la app (antes gris material genérico).
        fun botónContornado(texto: Int) = MaterialButton(this).apply {
            setText(texto)
            isAllCaps = false
            setTextColor(getColor(R.color.marionett_gold))
            strokeColor = android.content.res.ColorStateList.valueOf(getColor(R.color.marionett_border))
            strokeWidth = dp(1)
            backgroundTintList =
                android.content.res.ColorStateList.valueOf(android.graphics.Color.TRANSPARENT)
        }
        val dateButton = botónContornado(R.string.whatsapp_schedule_date_button)
        val timeButton = botónContornado(R.string.whatsapp_schedule_time_button)
        val contactButton = Button(this).apply {
            setText(R.string.whatsapp_schedule_pick_contact)
            isAllCaps = false
            setTextColor(getColor(R.color.marionett_gold))
            backgroundTintList =
                android.content.res.ColorStateList.valueOf(android.graphics.Color.TRANSPARENT)
        }

        fun updateScheduleLabel() {
            scheduleLabel.text = SimpleDateFormat("EEE d MMM yyyy · HH:mm", Locale.getDefault())
                .format(Date(scheduledAt.timeInMillis))
        }
        updateScheduleLabel()

        dateButton.setOnClickListener {
            DatePickerDialog(
                this,
                { _, year, month, day ->
                    scheduledAt.set(Calendar.YEAR, year)
                    scheduledAt.set(Calendar.MONTH, month)
                    scheduledAt.set(Calendar.DAY_OF_MONTH, day)
                    updateScheduleLabel()
                },
                scheduledAt.get(Calendar.YEAR),
                scheduledAt.get(Calendar.MONTH),
                scheduledAt.get(Calendar.DAY_OF_MONTH)
            ).apply {
                datePicker.minDate = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }.timeInMillis
            }.show()
        }
        timeButton.setOnClickListener {
            TimePickerDialog(
                this,
                { _, hour, minute ->
                    scheduledAt.set(Calendar.HOUR_OF_DAY, hour)
                    scheduledAt.set(Calendar.MINUTE, minute)
                    scheduledAt.set(Calendar.SECOND, 0)
                    scheduledAt.set(Calendar.MILLISECOND, 0)
                    updateScheduleLabel()
                },
                scheduledAt.get(Calendar.HOUR_OF_DAY),
                scheduledAt.get(Calendar.MINUTE),
                DateFormat.is24HourFormat(this)
            ).show()
        }

        // Aviso corto arriba y el texto completo a un toque: antes el párrafo
        // largo venía siempre y tapaba el formulario.
        val notaCorta = TextView(this).apply {
            text = getString(R.string.whatsapp_schedule_short_note)
            textSize = 13f
            setTextColor(getColor(R.color.marionett_muted))
        }
        val detallesTexto = TextView(this).apply {
            text = getString(R.string.whatsapp_schedule_instructions)
            textSize = 13f
            setTextColor(getColor(R.color.marionett_muted))
            visibility = View.GONE
        }
        val detallesBoton = TextView(this).apply {
            text = getString(R.string.whatsapp_schedule_more_details)
            textSize = 13f
            setTextColor(getColor(R.color.marionett_gold))
            setOnClickListener {
                val abierto = detallesTexto.visibility == View.VISIBLE
                detallesTexto.visibility = if (abierto) View.GONE else View.VISIBLE
                text = getString(
                    if (abierto) R.string.whatsapp_schedule_more_details
                    else R.string.whatsapp_schedule_hide_details
                )
            }
        }
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val padding = dp(20)
            setPadding(padding, dp(4), padding, 0)
            fun addField(view: View, margen: Int = 8) {
                addView(view, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(margen) })
            }
            fun seccion(texto: Int) {
                addView(TextView(this@ChatActivity).apply {
                    text = getString(texto)
                    textSize = 11f
                    letterSpacing = 0.08f
                    setTextColor(getColor(R.color.marionett_gold_soft))
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    setPadding(0, dp(10), 0, dp(2))
                }, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ))
            }
            addField(notaCorta, 0)
            addField(detallesBoton, 2)
            addField(detallesTexto, 4)
            seccion(R.string.whatsapp_schedule_section_destino)
            addField(phoneInput)
            addField(contactButton)
            addField(chatTitleInput)
            seccion(R.string.whatsapp_schedule_section_mensaje)
            addField(messageInput)
            seccion(R.string.whatsapp_schedule_section_cuando)
            addField(scheduleLabel, 4)
            addView(LinearLayout(this@ChatActivity).apply {
                orientation = LinearLayout.HORIZONTAL
                addView(dateButton, LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
                ).apply { rightMargin = dp(4) })
                addView(timeButton, LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
                ).apply { leftMargin = dp(4) })
            }, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(8) })
        }

        contactButton.setOnClickListener {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) ==
                PackageManager.PERMISSION_GRANTED
            ) {
                lanzarSelectorContacto()
            } else {
                contactoPendiente = true
                contactosPermisoLauncher.launch(Manifest.permission.READ_CONTACTS)
            }
        }
        waPhoneInput = phoneInput
        waTitleInput = chatTitleInput
        // v1.64.22: si el número existe en tu agenda, el TÍTULO se rellena solo
        // (aunque el número se teclee o se pegue). El título que escribas tú se respeta.
        var tituloAuto: String? = null
        val buscarTituloRunnable = Runnable {
            if (waTitleInput == null) return@Runnable
            val actual = chatTitleInput.text?.toString()?.trim().orEmpty()
            if (actual.isNotEmpty() && actual != tituloAuto) return@Runnable
            val nombre = nombreDeNumero(phoneInput.text?.toString().orEmpty())
                ?: return@Runnable
            tituloAuto = nombre
            chatTitleInput.setText(nombre)
        }
        phoneInput.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun afterTextChanged(s: android.text.Editable?) {
                phoneInput.removeCallbacks(buscarTituloRunnable)
                val digitos = s?.toString()?.count { it.isDigit() } ?: 0
                if (digitos >= 7) phoneInput.postDelayed(buscarTituloRunnable, 500)
            }
        })

        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.whatsapp_schedule_dialog_title)
            .setView(form)
            .setPositiveButton(R.string.whatsapp_schedule_confirm, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnDismissListener {
            waPhoneInput = null
            waTitleInput = null
        }
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val phone = WhatsAppScheduledMessageInput.normalizePhoneNumber(
                    phoneInput.text?.toString().orEmpty()
                )
                if (phone == null) {
                    phoneInput.error = getString(R.string.whatsapp_schedule_invalid_phone)
                    return@setOnClickListener
                }
                var expectedTitle = WhatsAppScheduledMessageInput.normalizeChatTitle(
                    chatTitleInput.text?.toString().orEmpty()
                )
                if (expectedTitle == null) {
                    // Título vacío: si el número está en la agenda, su nombre lo sabe ella.
                    val auto = nombreDeNumero(phone)
                    if (auto != null) {
                        chatTitleInput.setText(auto)
                        expectedTitle = WhatsAppScheduledMessageInput.normalizeChatTitle(auto)
                    }
                }
                if (expectedTitle == null) {
                    chatTitleInput.error = getString(R.string.whatsapp_schedule_invalid_title)
                    return@setOnClickListener
                }
                val text = WhatsAppScheduledMessageInput.normalizeMessage(
                    messageInput.text?.toString().orEmpty()
                )
                if (text == null) {
                    messageInput.error = getString(R.string.whatsapp_schedule_invalid_message)
                    return@setOnClickListener
                }
                val now = System.currentTimeMillis()
                if (!WhatsAppScheduledMessageInput.isTimeValid(scheduledAt.timeInMillis, now)) {
                    Toast.makeText(this@ChatActivity, R.string.whatsapp_schedule_invalid_time, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                val record = ScheduledWhatsAppMessage(
                    id = UUID.randomUUID().toString(),
                    phoneNumber = phone,
                    expectedChatTitle = expectedTitle,
                    messageText = text,
                    scheduledAtMillis = scheduledAt.timeInMillis,
                    createdAtMillis = now
                )
                dialog.dismiss()
                lifecycleScope.launch {
                    val scheduled = withContext(Dispatchers.IO) {
                        WhatsAppScheduledMessageScheduler.schedule(applicationContext, record)
                    }
                    if (scheduled) {
                        com.example.marionettassistant.data.local.DiarioStore.agregar(
                            this@ChatActivity, "whatsapp", "Programó un mensaje de WhatsApp"
                        )
                        Toast.makeText(this@ChatActivity, R.string.whatsapp_schedule_created, Toast.LENGTH_LONG).show()
                        AlarmaExacta.avisarSiNoPuede(this@ChatActivity)
                    } else {
                        val activeCount = WhatsAppScheduledMessagePrefs.getAll(this@ChatActivity)
                            .count { it.status in setOf(
                                WhatsAppScheduledMessagePrefs.STATUS_PENDING,
                                WhatsAppScheduledMessagePrefs.STATUS_DUE,
                                WhatsAppScheduledMessagePrefs.STATUS_SENDING,
                                WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
                            ) }
                        val error = if (activeCount >= WhatsAppScheduledMessagePrefs.MAX_ACTIVE_SCHEDULES) {
                            R.string.whatsapp_schedule_limit
                        } else R.string.whatsapp_schedule_error
                        Toast.makeText(this@ChatActivity, error, Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
        dialog.show()
    }

    private fun mostrarMensajesProgramados() {
        val allMessages = WhatsAppScheduledMessagePrefs.getAll(this)
            .filter { it.status != WhatsAppScheduledMessagePrefs.STATUS_CANCELLED }
        val activeStatuses = setOf(
            WhatsAppScheduledMessagePrefs.STATUS_PENDING,
            WhatsAppScheduledMessagePrefs.STATUS_DUE,
            WhatsAppScheduledMessagePrefs.STATUS_SENDING,
            WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
        )
        val messages = allMessages.filter { it.status in activeStatuses }
            .sortedBy { it.scheduledAtMillis }
            .take(20) + allMessages.filterNot { it.status in activeStatuses }
            .sortedByDescending { it.scheduledAtMillis }
            .take((20 - allMessages.count { it.status in activeStatuses }).coerceAtLeast(0))
        if (messages.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.whatsapp_schedule_menu_title)
                .setMessage(R.string.whatsapp_schedule_empty)
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }
        // Lista con tarjetas: título + hora dorada arriba, vista previa y estado
        // de color con el número al lado (antes: filas de texto plano sin jerarquía).
        val density = resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val lista = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(4), dp(20), dp(4))
        }
        val ripple = obtainStyledAttributes(intArrayOf(android.R.attr.selectableItemBackground))
            .getResourceId(0, 0)
        messages.forEachIndexed { index, message ->
            val (estadoTexto, estadoColor) = estadoYColor(message.status)
            val fila = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, dp(10), 0, dp(10))
                setBackgroundResource(ripple)
                isClickable = true
                isFocusable = true
                setOnClickListener { mostrarDetalleMensajeProgramado(message) }
            }
            val cabecera = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val titulo = TextView(this).apply {
                text = message.expectedChatTitle
                textSize = 15f
                setTextColor(getColor(R.color.marionett_text))
                typeface = android.graphics.Typeface.DEFAULT_BOLD
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            val hora = TextView(this).apply {
                text = formatScheduledDate(message.scheduledAtMillis)
                textSize = 12f
                setTextColor(getColor(R.color.marionett_gold))
                setPadding(dp(8), 0, 0, 0)
            }
            cabecera.addView(titulo, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
            ))
            cabecera.addView(hora, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            val vistaPrevia = TextView(this).apply {
                text = message.messageText
                textSize = 13f
                setTextColor(getColor(R.color.marionett_muted))
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            val pie = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val estado = TextView(this).apply {
                text = estadoTexto
                textSize = 12f
                setTextColor(getColor(estadoColor))
                typeface = android.graphics.Typeface.DEFAULT_BOLD
            }
            val numero = TextView(this).apply {
                text = message.phoneNumber
                textSize = 12f
                setTextColor(getColor(R.color.marionett_muted))
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            pie.addView(estado, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
            ))
            pie.addView(numero, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.6f
            ).apply { gravity = Gravity.END })
            val contenido = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                addView(cabecera, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ))
                addView(vistaPrevia, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(2) })
                addView(pie, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(4) })
            }
            fila.addView(contenido, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            lista.addView(fila, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            if (index < messages.lastIndex) {
                lista.addView(View(this).apply {
                    setBackgroundColor(getColor(R.color.marionett_border))
                }, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(1)
                ))
            }
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.whatsapp_schedule_menu_title)
            .setView(lista)
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Texto y color del estado; lo comparten la lista y el detalle. */
    private fun estadoYColor(status: String): Pair<String, Int> = when (status) {
        WhatsAppScheduledMessagePrefs.STATUS_PENDING ->
            getString(R.string.whatsapp_schedule_status_pending) to R.color.marionett_muted
        WhatsAppScheduledMessagePrefs.STATUS_DUE ->
            getString(R.string.whatsapp_schedule_status_due) to R.color.marionett_gold
        WhatsAppScheduledMessagePrefs.STATUS_SENDING ->
            getString(R.string.whatsapp_schedule_status_sending) to R.color.marionett_gold
        WhatsAppScheduledMessagePrefs.STATUS_SENT ->
            getString(R.string.whatsapp_schedule_status_sent) to R.color.marionett_success
        WhatsAppScheduledMessagePrefs.STATUS_CANCELLED ->
            getString(R.string.whatsapp_schedule_status_cancelled) to R.color.marionett_muted
        else ->
            getString(R.string.whatsapp_schedule_status_attention) to R.color.marionett_error
    }

    private fun mostrarDetalleMensajeProgramado(message: ScheduledWhatsAppMessage) {
        val status = estadoYColor(message.status).first
        val diagnostico = descripcionEtapa(message.stage)
        val details = buildString {
            append(formatScheduledDate(message.scheduledAtMillis))
            append("\n+").append(message.phoneNumber)
            append("\n").append(message.expectedChatTitle)
            append("\n\n").append(message.messageText)
            append("\n\n").append(status)
            if (diagnostico != null) {
                append("\n").append(getString(R.string.whatsapp_schedule_diagnostic))
                append(" ").append(diagnostico)
            }
        }
        val canCancel = message.status in setOf(
            WhatsAppScheduledMessagePrefs.STATUS_PENDING,
            WhatsAppScheduledMessagePrefs.STATUS_DUE,
            WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
        )
        val builder = MaterialAlertDialogBuilder(this)
            .setTitle(message.expectedChatTitle)
            .setMessage(details)
            .setNegativeButton(android.R.string.cancel, null)
        if (canCancel) {
            builder.setPositiveButton(R.string.whatsapp_schedule_cancel_confirm) { _, _ ->
                val cancelled = WhatsAppScheduledMessageScheduler.cancel(this, message.id)
                Toast.makeText(
                    this,
                    if (cancelled) R.string.whatsapp_schedule_cancelled else R.string.whatsapp_schedule_cancel_failed,
                    Toast.LENGTH_LONG
                ).show()
            }
        } else {
            builder.setPositiveButton(android.R.string.ok, null)
        }
        builder.show()
    }

    /** Traduce el código de etapa guardado a una explicación breve, sin datos privados. */
    private fun descripcionEtapa(stage: String?): String? = when (stage) {
        WhatsAppSendDiagnostics.WORKER_STARTED -> getString(R.string.whatsapp_stage_worker_started)
        WhatsAppSendDiagnostics.WA_OPEN_REQUESTED -> getString(R.string.whatsapp_stage_wa_open_requested)
        WhatsAppSendDiagnostics.SERVICE_CLAIMED -> getString(R.string.whatsapp_stage_service_claimed)
        WhatsAppSendDiagnostics.ROOT_FOUND -> getString(R.string.whatsapp_stage_root_found)
        WhatsAppSendDiagnostics.TITLE_OK -> getString(R.string.whatsapp_stage_title_ok)
        WhatsAppSendDiagnostics.TEXT_OK -> getString(R.string.whatsapp_stage_text_ok)
        WhatsAppSendDiagnostics.SEND_FOUND -> getString(R.string.whatsapp_stage_send_found)
        WhatsAppSendDiagnostics.CLICK_OK -> getString(R.string.whatsapp_stage_click_ok)
        WhatsAppSendDiagnostics.SCREEN_OFF -> getString(R.string.whatsapp_stage_screen_off)
        WhatsAppSendDiagnostics.KEYGUARD_LOCKED -> getString(R.string.whatsapp_stage_keyguard_locked)
        WhatsAppSendDiagnostics.ACCESSIBILITY_OFF -> getString(R.string.whatsapp_stage_accessibility_off)
        WhatsAppSendDiagnostics.WHATSAPP_MISSING -> getString(R.string.whatsapp_stage_whatsapp_missing)
        WhatsAppSendDiagnostics.SERVICE_TIMEOUT -> getString(R.string.whatsapp_stage_service_timeout)
        WhatsAppSendDiagnostics.TITLE_MISMATCH -> getString(R.string.whatsapp_stage_title_mismatch)
        WhatsAppSendDiagnostics.TEXT_MISMATCH -> getString(R.string.whatsapp_stage_text_mismatch)
        WhatsAppSendDiagnostics.SEND_NOT_FOUND -> getString(R.string.whatsapp_stage_send_not_found)
        WhatsAppSendDiagnostics.CLICK_FAILED -> getString(R.string.whatsapp_stage_click_failed)
        WhatsAppSendDiagnostics.WA_OPEN_FAILED -> getString(R.string.whatsapp_stage_wa_open_failed)
        WhatsAppSendDiagnostics.CANCELLED -> getString(R.string.whatsapp_stage_cancelled)
        else -> null
    }

    private fun formatScheduledDate(timestamp: Long): String =
        SimpleDateFormat("EEE d MMM yyyy · HH:mm", Locale.getDefault()).format(Date(timestamp))

    private fun abrirAjustesAccesibilidad() {
        try {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.whatsapp_enable_accessibility, Toast.LENGTH_LONG).show()
        }
    }

    private fun mostrarAccionesDocumentos() {
        // Mismo estilo que Herramientas: barrita dorada, nombre y flecha (antes
        // era una lista de texto plano).
        val acciones: List<Pair<String, () -> Unit>> = listOf(
            getString(R.string.document_action_ask_local) to { mostrarAvisoPrivacidadDocumentoLocal() },
            getString(R.string.document_action_import_txt) to { mostrarAvisoPrivacidadImportacion() },
            getString(R.string.memory_center_open) to { mostrarAccionesMemoria() },
            getString(R.string.local_action_center_title) to { mostrarCentroAcciones() }
        )
        val density = resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val lista = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(8))
        }
        val ripple = obtainStyledAttributes(intArrayOf(android.R.attr.selectableItemBackground))
            .getResourceId(0, 0)
        var dialogo: AlertDialog? = null
        for ((texto, accion) in acciones) {
            val fila = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundResource(ripple)
                setPadding(0, dp(11), dp(4), dp(11))
                setOnClickListener {
                    dialogo?.dismiss()
                    accion()
                }
            }
            fila.addView(View(this).apply {
                setBackgroundColor(getColor(R.color.marionett_gold))
            }, LinearLayout.LayoutParams(dp(2), ViewGroup.LayoutParams.MATCH_PARENT)
                .apply { rightMargin = dp(10) })
            fila.addView(TextView(this).apply {
                text = texto
                setTextColor(getColor(R.color.marionett_text))
                textSize = 15f
            }, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
            ))
            fila.addView(TextView(this).apply {
                text = "›"
                textSize = 16f
                setTextColor(getColor(R.color.marionett_muted))
                setPadding(dp(6), 0, 0, 0)
            }, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            lista.addView(fila, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
        }
        dialogo = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.document_actions_title)
            .setView(lista)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialogo?.show()
    }

    private fun mostrarAvisoPrivacidadDocumentoLocal() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.document_action_ask_local)
            .setMessage(R.string.document_local_disclosure)
            .setPositiveButton(R.string.choose_txt) { _, _ ->
                seleccionarDocumentoLocalLauncher.launch(arrayOf("*/*"))
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarAvisoPrivacidadImportacion() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.document_action_import_txt)
            .setMessage(R.string.import_txt_disclosure)
            .setPositiveButton(R.string.choose_txt) { _, _ ->
                seleccionarTxtMemoriaLauncher.launch(
                    arrayOf("text/plain", "application/octet-stream")
                )
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarCentroAcciones() {
        val tasks = LocalActionPrefs.tasks(this)
            .sortedWith(compareBy<LocalActionTask> { it.status == LocalActionPrefs.TASK_DONE || it.status == LocalActionPrefs.TASK_CANCELLED }
                .thenBy { it.dueAtMillis })
            .take(15)
        val routines = LocalActionPrefs.routines(this).filter { it.enabled }.sortedBy { it.nextAtMillis }
        val entries = mutableListOf<String>()
        entries += getString(R.string.local_action_new_task)
        entries += getString(R.string.local_action_new_routine)
        tasks.forEach { task ->
            val status = when (task.status) {
                LocalActionPrefs.TASK_PENDING -> getString(R.string.local_action_task_pending)
                LocalActionPrefs.TASK_NOTIFIED -> getString(R.string.local_action_task_notified)
                LocalActionPrefs.TASK_DONE -> getString(R.string.local_action_task_done)
                else -> getString(R.string.local_action_task_cancelled)
            }
            entries += "[$status] ${formatScheduledDate(task.dueAtMillis)}\n${task.title}"
        }
        routines.forEach { routine ->
            entries += "[${getString(R.string.local_action_routine_label)}] ${formatScheduledDate(routine.nextAtMillis)}\n${routine.title}"
        }
        if (tasks.isEmpty() && routines.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.local_action_center_title)
                .setMessage(R.string.local_action_center_empty)
                .setItems(entries.take(2).toTypedArray()) { _, index ->
                    if (index == 0) mostrarFormularioTarea() else mostrarFormularioRutina()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.local_action_center_title)
            .setItems(entries.toTypedArray()) { _, index ->
                when {
                    index == 0 -> mostrarFormularioTarea()
                    index == 1 -> mostrarFormularioRutina()
                    index < 2 + tasks.size -> mostrarDetalleTarea(tasks[index - 2])
                    else -> mostrarDetalleRutina(routines[index - 2 - tasks.size])
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun asegurarNotificacionesAcciones(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            Toast.makeText(this, R.string.local_action_notifications_required, Toast.LENGTH_LONG).show()
            solicitarPermisoNotificaciones()
            return false
        }
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) {
            Toast.makeText(this, R.string.local_action_notifications_disabled, Toast.LENGTH_LONG).show()
            runCatching {
                startActivity(
                    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                )
            }
            return false
        }
        return true
    }

    private fun mostrarFormularioTarea(
        tituloInicial: String = "", 
        origen: String = "Creado desde el centro de tareas"
    ) {
        if (!asegurarNotificacionesAcciones()) return
        val titleInput = EditText(this).apply {
            hint = getString(R.string.local_action_task_title_hint)
            setText(tituloInicial.take(160))
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            filters = arrayOf(InputFilter.LengthFilter(160))
        }
        val due = Calendar.getInstance().apply {
            add(Calendar.HOUR_OF_DAY, 1)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val sourceInput = EditText(this).apply {
            hint = getString(R.string.local_action_task_source_hint)
            setText(origen.take(240))
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            filters = arrayOf(InputFilter.LengthFilter(240))
        }
        val sourceNote = TextView(this).apply {
            text = getString(R.string.local_action_task_source_disclaimer)
            textSize = 12f
        }
        val dueLabel = TextView(this).apply { textSize = 14f }
        val dateButton = Button(this).apply { setText(R.string.local_action_task_due_date) }
        val timeButton = Button(this).apply { setText(R.string.local_action_task_due_time) }
        fun updateDueLabel() {
            dueLabel.text = SimpleDateFormat("EEE d MMM yyyy · HH:mm", Locale.getDefault())
                .format(Date(due.timeInMillis))
        }
        updateDueLabel()
        dateButton.setOnClickListener {
            DatePickerDialog(
                this,
                { _, year, month, day ->
                    due.set(Calendar.YEAR, year)
                    due.set(Calendar.MONTH, month)
                    due.set(Calendar.DAY_OF_MONTH, day)
                    updateDueLabel()
                },
                due.get(Calendar.YEAR), due.get(Calendar.MONTH), due.get(Calendar.DAY_OF_MONTH)
            ).apply {
                datePicker.minDate = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }.timeInMillis
            }.show()
        }
        timeButton.setOnClickListener {
            TimePickerDialog(
                this,
                { _, hour, minute ->
                    due.set(Calendar.HOUR_OF_DAY, hour)
                    due.set(Calendar.MINUTE, minute)
                    due.set(Calendar.SECOND, 0)
                    due.set(Calendar.MILLISECOND, 0)
                    updateDueLabel()
                },
                due.get(Calendar.HOUR_OF_DAY), due.get(Calendar.MINUTE), DateFormat.is24HourFormat(this)
            ).show()
        }
        val density = resources.displayMetrics.density
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val padding = (20 * density).toInt()
            setPadding(padding, 0, padding, 0)
            addView(titleInput)
            addView(sourceInput)
            addView(sourceNote)
            addView(dueLabel)
            addView(LinearLayout(this@ChatActivity).apply {
                orientation = LinearLayout.HORIZONTAL
                addView(dateButton, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                addView(timeButton, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            })
        }
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.local_action_new_task)
            .setMessage(R.string.local_action_task_timing_notice)
            .setView(form)
            .setPositiveButton(R.string.local_action_task_schedule, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val title = titleInput.text?.toString()?.trim().orEmpty()
                val now = System.currentTimeMillis()
                if (title.isBlank() || due.timeInMillis < now + LocalActionTime.MIN_LEAD_TIME_MS) {
                    titleInput.error = if (title.isBlank()) getString(R.string.local_action_task_title_hint) else null
                    Toast.makeText(this, R.string.local_action_task_invalid, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                if (!LocalActionPrefs.hasTaskCapacity(this)) {
                    Toast.makeText(this, R.string.local_action_limit, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                val task = LocalActionTask(
                    id = UUID.randomUUID().toString(),
                    title = title.take(160),
                    dueAtMillis = due.timeInMillis,
                    source = sourceInput.text?.toString()?.trim()?.take(240).orEmpty(),
                    createdAtMillis = now
                )
                dialog.dismiss()
                val scheduled = runCatching { LocalActionScheduler.scheduleTask(this, task) }.getOrDefault(false)
                Toast.makeText(
                    this,
                    if (scheduled) R.string.local_action_task_created else R.string.local_action_schedule_error,
                    Toast.LENGTH_LONG
                ).show()
                if (scheduled) AlarmaExacta.avisarSiNoPuede(this)
            }
        }
        dialog.show()
    }

    private fun mostrarFormularioRutina() {
        if (!asegurarNotificacionesAcciones()) return
        val nameInput = EditText(this).apply {
            hint = getString(R.string.local_action_routine_title_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            filters = arrayOf(InputFilter.LengthFilter(160))
        }
        val routineTime = Calendar.getInstance().apply {
            add(Calendar.MINUTE, 5)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val selectedDays = BooleanArray(7) { true }
        val dayValues = intArrayOf(
            Calendar.MONDAY, Calendar.TUESDAY, Calendar.WEDNESDAY, Calendar.THURSDAY,
            Calendar.FRIDAY, Calendar.SATURDAY, Calendar.SUNDAY
        )
        val dayLabels = arrayOf(
            getString(R.string.local_action_day_monday),
            getString(R.string.local_action_day_tuesday),
            getString(R.string.local_action_day_wednesday),
            getString(R.string.local_action_day_thursday),
            getString(R.string.local_action_day_friday),
            getString(R.string.local_action_day_saturday),
            getString(R.string.local_action_day_sunday)
        )
        val timeButton = Button(this).apply { setText(R.string.local_action_routine_time) }
        val daysButton = Button(this)
        timeButton.text = String.format(Locale.ROOT, "%02d:%02d", routineTime.get(Calendar.HOUR_OF_DAY), routineTime.get(Calendar.MINUTE))
        fun selectedMask(): Int {
            var mask = 0
            selectedDays.forEachIndexed { index, enabled ->
                if (enabled) mask = mask or (1 shl (dayValues[index] - 1))
            }
            return mask
        }
        fun updateDaysLabel() {
            val days = selectedDays.indices.filter { selectedDays[it] }.joinToString(", ") { dayLabels[it] }
            daysButton.text = getString(R.string.local_action_routine_days_summary, days.ifBlank { "—" })
        }
        daysButton.setOnClickListener {
            val draftDays = selectedDays.copyOf()
            MaterialAlertDialogBuilder(this)
                .setTitle(R.string.local_action_routine_days)
                .setMultiChoiceItems(dayLabels, draftDays) { _, which, checked -> draftDays[which] = checked }
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    draftDays.copyInto(selectedDays)
                    updateDaysLabel()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }
        timeButton.setOnClickListener {
            TimePickerDialog(
                this,
                { _, hour, minute ->
                    routineTime.set(Calendar.HOUR_OF_DAY, hour)
                    routineTime.set(Calendar.MINUTE, minute)
                    routineTime.set(Calendar.SECOND, 0)
                    routineTime.set(Calendar.MILLISECOND, 0)
                    timeButton.text = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(routineTime.timeInMillis))
                },
                routineTime.get(Calendar.HOUR_OF_DAY), routineTime.get(Calendar.MINUTE), DateFormat.is24HourFormat(this)
            ).show()
        }
        updateDaysLabel()
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val padding = (20 * resources.displayMetrics.density).toInt()
            setPadding(padding, 0, padding, 0)
            addView(nameInput)
            addView(timeButton)
            addView(daysButton)
        }
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.local_action_new_routine)
            .setMessage(R.string.local_action_task_timing_notice)
            .setView(form)
            .setPositiveButton(R.string.local_action_routine_schedule, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val title = nameInput.text?.toString()?.trim().orEmpty()
                val mask = selectedMask()
                if (title.isBlank() || mask == 0) {
                    nameInput.error = if (title.isBlank()) getString(R.string.local_action_routine_title_hint) else null
                    Toast.makeText(this, R.string.local_action_routine_invalid, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                val hour = routineTime.get(Calendar.HOUR_OF_DAY)
                val minute = routineTime.get(Calendar.MINUTE)
                val createdAt = System.currentTimeMillis()
                val nextAt = LocalActionTime.nextRoutineOccurrence(createdAt, hour, minute, mask)
                if (nextAt == null) {
                    Toast.makeText(this, R.string.local_action_schedule_error, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                if (!LocalActionPrefs.hasRoutineCapacity(this)) {
                    Toast.makeText(this, R.string.local_action_limit, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                val routine = LocalActionRoutine(
                    id = UUID.randomUUID().toString(),
                    title = title.take(160),
                    hourOfDay = hour,
                    minute = minute,
                    daysMask = mask,
                    nextAtMillis = nextAt,
                    createdAtMillis = createdAt
                )
                dialog.dismiss()
                val scheduled = runCatching { LocalActionScheduler.scheduleRoutine(this, routine) }.getOrDefault(false)
                Toast.makeText(
                    this,
                    if (scheduled) R.string.local_action_routine_created else R.string.local_action_schedule_error,
                    Toast.LENGTH_LONG
                ).show()
                if (scheduled) AlarmaExacta.avisarSiNoPuede(this)
            }
        }
        dialog.show()
    }

    private fun mostrarDetalleTarea(task: LocalActionTask) {
        val status = when (task.status) {
            LocalActionPrefs.TASK_PENDING -> getString(R.string.local_action_task_pending)
            LocalActionPrefs.TASK_NOTIFIED -> getString(R.string.local_action_task_notified)
            LocalActionPrefs.TASK_DONE -> getString(R.string.local_action_task_done)
            else -> getString(R.string.local_action_task_cancelled)
        }
        val message = "${formatScheduledDate(task.dueAtMillis)}\n$status\n\n${task.title}\n\n${getString(R.string.local_action_task_source, task.source)}"
        val active = task.status == LocalActionPrefs.TASK_PENDING || task.status == LocalActionPrefs.TASK_NOTIFIED
        val builder = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.local_action_center_title)
            .setMessage(message)
            .setNegativeButton(android.R.string.cancel, null)
        if (active) {
            builder.setPositiveButton(R.string.local_action_task_complete) { _, _ ->
                val done = LocalActionScheduler.completeTask(this, task.id)
                Toast.makeText(this, if (done) R.string.local_action_task_completed_toast else R.string.local_action_schedule_error, Toast.LENGTH_LONG).show()
            }
            builder.setNeutralButton(R.string.local_action_task_cancel) { _, _ ->
                val cancelled = LocalActionScheduler.cancelTask(this, task.id)
                Toast.makeText(this, if (cancelled) R.string.local_action_task_cancelled_toast else R.string.local_action_schedule_error, Toast.LENGTH_LONG).show()
            }
        } else {
            builder.setPositiveButton(android.R.string.ok, null)
        }
        builder.show()
    }

    private fun mostrarDetalleRutina(routine: LocalActionRoutine) {
        val time = String.format(Locale.ROOT, "%02d:%02d", routine.hourOfDay, routine.minute)
        val message = "${getString(R.string.local_action_routine_days_summary, formatRoutineDays(routine.daysMask))}\n$time\n${getString(R.string.local_action_routine_next, formatScheduledDate(routine.nextAtMillis))}"
        MaterialAlertDialogBuilder(this)
            .setTitle(routine.title)
            .setMessage(message)
            .setPositiveButton(R.string.local_action_routine_disable) { _, _ ->
                val disabled = LocalActionScheduler.disableRoutine(this, routine.id)
                Toast.makeText(this, if (disabled) R.string.local_action_routine_disabled_toast else R.string.local_action_schedule_error, Toast.LENGTH_LONG).show()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun formatRoutineDays(mask: Int): String {
        val calendarDays = intArrayOf(
            Calendar.MONDAY, Calendar.TUESDAY, Calendar.WEDNESDAY, Calendar.THURSDAY,
            Calendar.FRIDAY, Calendar.SATURDAY, Calendar.SUNDAY
        )
        val labels = arrayOf(
            getString(R.string.local_action_day_monday),
            getString(R.string.local_action_day_tuesday),
            getString(R.string.local_action_day_wednesday),
            getString(R.string.local_action_day_thursday),
            getString(R.string.local_action_day_friday),
            getString(R.string.local_action_day_saturday),
            getString(R.string.local_action_day_sunday)
        )
        if (mask == LocalActionTime.daysMaskForAllDays()) return getString(R.string.local_action_repeat_days)
        return calendarDays.indices.filter { (mask and (1 shl (calendarDays[it] - 1))) != 0 }
            .joinToString(", ") { labels[it] }
    }

    private fun mostrarAccionesMemoria() {
        val actions = arrayOf(
            getString(R.string.memory_center_open),
            getString(R.string.memory_diary_view),
            getString(R.string.memory_export),
            getString(R.string.memory_center_clear_all)
        )
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_center_title)
            .setItems(actions) { _, index ->
                when (index) {
                    0 -> mostrarCentroMemoria()
                    1 -> mostrarDiarioDeVida()
                    2 -> confirmarExportacionMemoria()
                    3 -> confirmarBorrarMemoriaCompleta()
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /**
     * v1.64.19 — Conciencia: el diario de vida (los mismos hechos que van al
     * prompt de ella) se puede LEER aquí, con fecha y tipo.
     */
    private fun mostrarDiarioDeVida() {
        lifecycleScope.launch {
            val entradas = withContext(kotlinx.coroutines.Dispatchers.IO) {
                com.example.marionettassistant.data.local.DiarioStore.entradas(this@ChatActivity, 40)
            }
            if (entradas.isEmpty()) {
                MaterialAlertDialogBuilder(this@ChatActivity)
                    .setTitle(R.string.memory_diary_view)
                    .setMessage(R.string.memory_diary_empty)
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
                return@launch
            }
            val fmt = java.text.SimpleDateFormat("dd/MM HH:mm", java.util.Locale.getDefault())
            val texto = entradas.asReversed().joinToString("\n") { e ->
                "${fmt.format(java.util.Date(e.fecha))} · ${e.tipo}: ${e.texto}"
            }
            MaterialAlertDialogBuilder(this@ChatActivity)
                .setTitle(R.string.memory_diary_view)
                .setMessage(texto)
                .setPositiveButton(android.R.string.ok, null)
                .show()
        }
    }

    private fun mostrarCentroMemoria() {
        lifecycleScope.launch {
            val all = try {
                viewModel.obtenerMemoriasGestion()
            } catch (_: Exception) {
                Toast.makeText(this@ChatActivity, R.string.memory_center_error, Toast.LENGTH_LONG).show()
                return@launch
            }
            val filtered = mutableListOf<com.example.marionettassistant.MemoriaIA>()
            val search = EditText(this@ChatActivity).apply {
                hint = getString(R.string.memory_center_search_hint)
                inputType = android.text.InputType.TYPE_CLASS_TEXT
                filters = arrayOf(InputFilter.LengthFilter(120))
            }
            val count = TextView(this@ChatActivity).apply {
                setPadding(8, 4, 8, 8)
                textSize = 12f
            }
            val list = ListView(this@ChatActivity)
            val adapter = object : ArrayAdapter<com.example.marionettassistant.MemoriaIA>(
                this@ChatActivity,
                android.R.layout.simple_list_item_2,
                filtered
            ) {
                override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
                    val row = convertView ?: layoutInflater.inflate(
                        android.R.layout.simple_list_item_2,
                        parent,
                        false
                    )
                    val item = getItem(position) ?: return row
                    row.findViewById<TextView>(android.R.id.text1).text = item.fraseUsuario.take(120)
                    row.findViewById<TextView>(android.R.id.text2).text = item.etiqueta.take(160)
                    return row
                }
            }
            list.adapter = adapter
            val padding = (16 * resources.displayMetrics.density).toInt()
            val panel = LinearLayout(this@ChatActivity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(padding, 0, padding, 0)
                addView(search, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ))
                addView(count, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ))
                addView(list, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    (360 * resources.displayMetrics.density).toInt()
                ))
            }
            val dialog = MaterialAlertDialogBuilder(this@ChatActivity)
                .setTitle(R.string.memory_center_title)
                .setView(panel)
                .setNeutralButton(R.string.memory_export, null)
                .setNegativeButton(android.R.string.cancel, null)
                .create()

            fun render(query: String) {
                val normalized = query.trim().lowercase(Locale.ROOT)
                val results = all.filter { item ->
                    normalized.isBlank() ||
                        item.fraseUsuario.lowercase(Locale.ROOT).contains(normalized) ||
                        item.etiqueta.lowercase(Locale.ROOT).contains(normalized)
                }
                filtered.clear()
                filtered.addAll(results)
                adapter.notifyDataSetChanged()
                count.text = if (all.isEmpty()) {
                    getString(R.string.memory_center_empty)
                } else {
                    getString(R.string.memory_center_count, results.size, all.size)
                }
            }
            list.setOnItemClickListener { _, _, position, _ ->
                val selected = filtered.getOrNull(position) ?: return@setOnItemClickListener
                dialog.dismiss()
                mostrarDetalleRecuerdo(selected)
            }
            search.addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                    render(s?.toString().orEmpty())
                }
                override fun afterTextChanged(s: Editable?) = Unit
            })
            render("")
            dialog.setOnShowListener {
                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                    dialog.dismiss()
                    confirmarExportacionMemoria()
                }
            }
            dialog.show()
        }
    }

    private fun mostrarDetalleRecuerdo(item: com.example.marionettassistant.MemoriaIA) {
        val origin = getString(
            if (item.etiqueta == "nota_usuario") R.string.memory_source_note
            else R.string.memory_source_conversation
        )
        val detail = "ID local: ${item.id}\nOrigen: $origin\n\nFrase / contenido:\n${item.fraseUsuario}\n\nEtiqueta / respuesta:\n${item.etiqueta}"
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_center_item_title)
            .setMessage(detail)
            .setPositiveButton(R.string.memory_center_edit) { _, _ -> mostrarEdicionRecuerdo(item) }
            .setNeutralButton(R.string.memory_center_delete) { _, _ -> confirmarBorrarRecuerdo(item) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun mostrarEdicionRecuerdo(item: com.example.marionettassistant.MemoriaIA) {
        val phrase = EditText(this).apply {
            hint = getString(R.string.memory_edit_phrase_hint)
            setText(item.fraseUsuario)
            minLines = 2
            maxLines = 5
            filters = arrayOf(InputFilter.LengthFilter(1_000))
        }
        val label = EditText(this).apply {
            hint = getString(R.string.memory_edit_label_hint)
            setText(item.etiqueta)
            minLines = 2
            maxLines = 5
            filters = arrayOf(InputFilter.LengthFilter(1_000))
        }
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val padding = (20 * resources.displayMetrics.density).toInt()
            setPadding(padding, 0, padding, 0)
            addView(phrase)
            addView(label)
        }
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_center_edit_title)
            .setView(form)
            .setPositiveButton(R.string.memory_center_edit, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                if (phrase.text.isNullOrBlank()) {
                    phrase.error = getString(R.string.memory_edit_phrase_hint)
                    return@setOnClickListener
                }
                if (label.text.isNullOrBlank()) {
                    label.error = getString(R.string.memory_edit_label_hint)
                    return@setOnClickListener
                }
                dialog.dismiss()
                lifecycleScope.launch {
                    val updated = runCatching {
                        viewModel.actualizarMemoria(item.id, phrase.text.toString(), label.text.toString())
                    }.getOrDefault(false)
                    Toast.makeText(
                        this@ChatActivity,
                        if (updated) R.string.memory_center_updated else R.string.memory_center_error,
                        Toast.LENGTH_LONG
                    ).show()
                    if (updated) mostrarCentroMemoria()
                }
            }
        }
        dialog.show()
    }

    private fun confirmarBorrarRecuerdo(item: com.example.marionettassistant.MemoriaIA) {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_center_delete_title)
            .setMessage(R.string.memory_center_delete_confirm)
            .setPositiveButton(R.string.memory_confirm_delete) { _, _ ->
                lifecycleScope.launch {
                    val deleted = runCatching { viewModel.borrarMemoria(item.id) }.getOrDefault(false)
                    Toast.makeText(
                        this@ChatActivity,
                        if (deleted) R.string.memory_center_deleted else R.string.memory_center_error,
                        Toast.LENGTH_LONG
                    ).show()
                    if (deleted) mostrarCentroMemoria()
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun confirmarBorrarMemoriaCompleta() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_center_clear_title)
            .setMessage(R.string.memory_center_clear_confirm)
            .setPositiveButton(R.string.memory_confirm_clear) { _, _ ->
                lifecycleScope.launch {
                    val cleared = runCatching { viewModel.limpiarMemoriaGestion() }.getOrDefault(false)
                    Toast.makeText(
                        this@ChatActivity,
                        if (cleared) R.string.memory_center_cleared else R.string.memory_center_error,
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun confirmarExportacionMemoria() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.memory_export)
            .setMessage(R.string.memory_export_disclosure)
            .setPositiveButton(R.string.memory_export) { _, _ ->
                lifecycleScope.launch {
                    val csv = runCatching { viewModel.exportarMemoriaCsv() }.getOrNull()
                    if (csv == null) {
                        Toast.makeText(this@ChatActivity, R.string.memory_export_failed, Toast.LENGTH_LONG).show()
                    } else {
                        pendingMemoryExportText = csv
                        exportarMemoriaLauncher.launch(getString(R.string.memory_export_name))
                    }
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun procesarDocumentoLocal(uri: Uri) {
        if (uri.scheme != "content") {
            Toast.makeText(this, R.string.import_failed, Toast.LENGTH_LONG).show()
            return
        }
        val progress = MaterialAlertDialogBuilder(this)
            .setMessage(R.string.document_analyzing)
            .setCancelable(false)
            .create()
        progress.show()
        lifecycleScope.launch {
            try {
                val document = withContext(Dispatchers.IO) {
                    LocalDocumentReader(contentResolver).read(uri)
                }
                progress.dismiss()
                when (document) {
                    is LocalDocumentPayload.Unsupported -> mostrarAbrirDocumentoExterno(uri, document.displayName)
                    else -> mostrarPreguntaDocumento(document, uri)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (progress.isShowing) progress.dismiss()
                MaterialAlertDialogBuilder(this@ChatActivity)
                    .setTitle(R.string.document_unsupported)
                    .setMessage(e.message ?: getString(R.string.document_unsupported))
                    .setPositiveButton(R.string.document_open_external) { _, _ ->
                        abrirDocumentoExterno(uri)
                    }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            } finally {
                if (progress.isShowing) progress.dismiss()
            }
        }
    }

    private fun mostrarPreguntaDocumento(document: LocalDocumentPayload, uri: Uri) {
        val prompt = EditText(this).apply {
            hint = getString(R.string.document_question_hint)
            setText(
                if (document is LocalDocumentPayload.Images && document.pages.size == 1) {
                    "Describe la imagen y responde mi pregunta."
                } else {
                    getString(R.string.document_question_default)
                }
            )
            setSelection(text.length)
            maxLines = 4
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        }
        val note = buildString {
            append("Gemma local analizará este archivo en el teléfono; no se guarda ni se envía a la nube.")
            if (document.truncated) append(" Solo se procesará una parte del documento.")
            if (document is LocalDocumentPayload.Images && document.pages.size > 1) {
                append(" Se analizarán ${document.pages.size} páginas como máximo.")
            }
        }
        var transferringToAnalysis = false
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(getString(R.string.document_question_title, document.displayName))
            .setMessage(note)
            .setView(prompt)
            .setPositiveButton(R.string.document_action_ask_local, null)
            .setNeutralButton(R.string.document_open_external) { _, _ ->
                if (document is LocalDocumentPayload.Images) document.clear()
                abrirDocumentoExterno(uri)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnDismissListener {
            if (!transferringToAnalysis && document is LocalDocumentPayload.Images) document.clear()
        }
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val question = prompt.text?.toString()?.trim().orEmpty()
                if (question.isBlank()) {
                    prompt.error = getString(R.string.document_question_hint)
                    return@setOnClickListener
                }
                transferringToAnalysis = true
                dialog.dismiss()
                analizarDocumentoConGemma(document, question)
            }
        }
        dialog.show()
    }

    private fun analizarDocumentoConGemma(document: LocalDocumentPayload, question: String) {
        val progress = MaterialAlertDialogBuilder(this)
            .setMessage(R.string.document_analyzing)
            .setCancelable(false)
            .create()
        progress.show()
        lifecycleScope.launch {
            try {
                val answer = viewModel.analizarDocumentoLocal(document, question)
                if (progress.isShowing) progress.dismiss()
                MaterialAlertDialogBuilder(this@ChatActivity)
                    .setTitle(getString(R.string.document_result_title, document.displayName))
                    .setMessage(answer.ifBlank { "Gemma no devolvió texto para este documento." })
                    .setNeutralButton(R.string.local_action_task_from_document) { _, _ ->
                        mostrarFormularioTarea(
                            tituloInicial = getString(R.string.local_action_from_document_title, document.displayName),
                            origen = "Documento: ${document.displayName}"
                        )
                    }
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
            } catch (e: CancellationException) {
                throw e
            } catch (e: LocalModelUnavailableException) {
                MaterialAlertDialogBuilder(this@ChatActivity)
                    .setTitle(R.string.offline_model_button)
                    .setMessage(e.message ?: getString(R.string.document_no_model))
                    .setPositiveButton(R.string.offline_model_button) { _, _ -> abrirControlModeloLocal() }
                    .setNegativeButton(android.R.string.cancel, null)
                    .show()
            } catch (e: Exception) {
                Toast.makeText(
                    this@ChatActivity,
                    e.message ?: getString(R.string.import_failed),
                    Toast.LENGTH_LONG
                ).show()
            } finally {
                if (progress.isShowing) progress.dismiss()
                if (document is LocalDocumentPayload.Images) document.clear()
            }
        }
    }

    private fun mostrarAbrirDocumentoExterno(uri: Uri, displayName: String) {
        MaterialAlertDialogBuilder(this)
            .setTitle(displayName)
            .setMessage(R.string.document_unsupported)
            .setPositiveButton(R.string.document_open_external) { _, _ ->
                abrirDocumentoExterno(uri)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun abrirDocumentoExterno(uri: Uri) {
        val mimeType = runCatching { contentResolver.getType(uri) }.getOrNull() ?: "*/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            clipData = ClipData.newUri(contentResolver, "Documento", uri)
        }
        try {
            startActivity(Intent.createChooser(intent, getString(R.string.document_open_external)))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.document_open_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun encolarImportacionDocumento(uri: Uri) {
        if (uri.scheme != "content") {
            Toast.makeText(this, R.string.import_failed, Toast.LENGTH_LONG).show()
            return
        }

        val permisos = Intent.FLAG_GRANT_READ_URI_PERMISSION
        try {
            contentResolver.takePersistableUriPermission(uri, permisos)
        } catch (e: SecurityException) {
            Toast.makeText(
                this,
                R.string.import_permission_failed,
                Toast.LENGTH_LONG
            ).show()
            return
        }

        val request = OneTimeWorkRequestBuilder<AprendizajeWorker>()
            .setInputData(AprendizajeWorker.inputData(uri))
            .build()
        val workManager = WorkManager.getInstance(applicationContext)
        try {
            workManager.enqueue(request)
        } catch (e: Exception) {
            runCatching {
                contentResolver.releasePersistableUriPermission(uri, permisos)
            }
            Toast.makeText(this, R.string.import_failed, Toast.LENGTH_LONG).show()
            return
        }

        Toast.makeText(this, R.string.import_started, Toast.LENGTH_SHORT).show()
        val workInfo = workManager.getWorkInfoByIdLiveData(request.id)
        workInfo.observe(this) { info ->
            val completedInfo = info ?: return@observe
            if (!completedInfo.state.isFinished) return@observe
            workInfo.removeObservers(this)
            runCatching {
                contentResolver.releasePersistableUriPermission(uri, permisos)
            }
            val message = if (completedInfo.state == androidx.work.WorkInfo.State.SUCCEEDED) {
                R.string.import_succeeded
            } else {
                R.string.import_failed
            }
            Toast.makeText(this, message, Toast.LENGTH_LONG).show()
        }
    }

    // ─── Observar ViewModel ───────────────────────────────────────────

    private fun observarViewModel() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {

                // ── Mensajes desde Room ───────────────────────────────
                launch {
                    viewModel.mensajes.collect { mensajes ->
                        chatAdapter.submitList(mensajes.toList()) {
                            actualizarPanelInicio()
                            scrollAlFinal()
                        }
                        val ultimo = mensajes.lastOrNull()
                        if (ultimo != null &&
                            !liveShareRunning && !liveShareStarting &&
                            !ultimo.isLoading &&
                            ultimo.sender == ChatMessage.Sender.MARIONETT &&
                            ultimo.id != ultimoIdLeido
                        ) {
                            ultimoIdLeido = ultimo.id
                            hablar(ultimo.content, ultimo.id)
                            animarExplicacion(ultimo.content)
                        }
                    }
                }

                // ── Estado ────────────────────────────────────────────
                launch {
                    viewModel.estado.collect { estado ->
                        actualizarPanelInicio()
                        when (estado) {
                            is ConversationState.Loading -> {
                                actualizarDisponibilidadChat()
                                val screen = LiveShareSessionState.state.value
                                loadingIndicator.visibility = if (screen.isRunning && screen.localMode) {
                                    View.GONE
                                } else {
                                    View.VISIBLE
                                }
                            }
                            is ConversationState.Idle,
                            is ConversationState.Speaking -> {
                                actualizarDisponibilidadChat()
                                loadingIndicator.visibility = View.GONE
                            }
                            is ConversationState.Error -> {
                                actualizarDisponibilidadChat()
                                loadingIndicator.visibility = View.GONE
                                if (estado.showToast) {
                                    Toast.makeText(
                                        this@ChatActivity,
                                        estado.message,
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                            }
                        }
                    }
                }

                // ── Emoción → Avatar + UI ─────────────────────────────
                launch {
                    viewModel.emocionActual.collect { emocion ->
                        avatarController.setEmotion(emocion)
                        aplicarEmocionUI(emocion)
                    }
                }

                // ── Comandos one-shot ─────────────────────────────────
                launch {
                    viewModel.comandoUi.collect { comando ->
                        comando?.let {
                            ejecutarComandoUi(it)
                            viewModel.comandoUiConsumido()
                        }
                    }
                }

                // ── Texto reconocido por STT ──────────────────────────
                launch {
                    VoiceRecognitionService.textoReconocido.collect { texto ->
                        texto?.let {
                            VoiceRecognitionService.consumirTexto()
                            val screenState = LiveShareSessionState.state.value
                            if (screenState.isRunning && screenState.localMode &&
                                screenState.phase == LiveSharePhase.ACTIVE
                            ) {
                                if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) &&
                                    !screenState.isAnalyzing
                                ) preguntarSobrePantallaLocal(it)
                            } else if (!liveShareRunning && !liveShareStarting && !ttsHablando &&
                                lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) &&
                                viewModel.estado.value !is ConversationState.Loading
                            ) {
                                viewModel.enviarMensaje(it)
                            }
                        }
                    }
                }

                // ── Icono micrófono ───────────────────────────────────
                launch {
                    VoiceRecognitionService.escuchando.collect { escuchando ->
                        avatarController.setListening(escuchando)
                        actualizarIconoMicrofono()
                        // Un solo micrófono: mientras se dicta, no se mide el pulso.
                        actualizarDetectorDePulso(forzarApagado = escuchando)
                    }
                }

                launch {
                    LiveShareSessionState.state.collect(::actualizarEstadoCompartirUI)
                }

                launch {
                    viewModel.offlineModelStatus.collect(::actualizarEstadoModeloUI)
                }

                launch {
                    viewModel.chatEnginePreference.collect(::actualizarModoChatUI)
                }

                launch {
                    viewModel.agentSelfState.collect(::actualizarEstadoDispositivoUI)
                }
            }
        }
    }

    private fun actualizarEstadoCompartirUI(estado: LiveShareUiState) {
        val estabaActivo = liveShareRunning
        liveShareRunning = estado.isRunning

        if (liveShareRunning) {
            liveShareStarting = false
            if (!estabaActivo) prepararVozNormalParaPantalla()
            if (estado.phase == LiveSharePhase.ACTIVE && estado.localMode) {
                sincronizarMicrofonoPantallaLocal()
            }
        } else {
            if (estado.phase == LiveSharePhase.ERROR) liveShareStarting = false
            if (estabaActivo || estado.phase == LiveSharePhase.ERROR) {
                if (voiceServiceStarted && voiceServiceLocalOnly) detenerVoiceService()
                reanudarMicrofonoNormalSiCorresponde()
            }
        }

        shareScreenButton.contentDescription = getString(
            if (estado.isRunning) R.string.live_share_button_stop_description
            else R.string.live_share_button_description
        )
        shareScreenButton.setColorFilter(
            ContextCompat.getColor(
                this,
                if (estado.isRunning) R.color.marionett_gold else R.color.marionett_rose
            )
        )
        liveShareStatusText.visibility = if (
            estado.phase == LiveSharePhase.IDLE && !liveShareStarting
        ) View.GONE else View.VISIBLE
        liveShareStatusText.text = when {
            estado.isAnalyzing -> "Gemma analiza localmente: ${estado.lastQuestion.take(150)}…"
            estado.lastAnswer.isNotBlank() ->
                "Tú: ${estado.lastQuestion}\nGemma local: ${estado.lastAnswer}"
            estado.detail.isNotBlank() -> estado.detail
            estado.phase == LiveSharePhase.IDLE && liveShareStarting -> "Preparando la pantalla local…"
            else -> "Pantalla solo en este teléfono."
        }.let { status ->
            if (estado.isRunning && estado.localMode) "$status\n${estadoMicPantallaLocal(estado)}" else status
        }
        actualizarPanelInicio()
        actualizarDisponibilidadChat()
        actualizarIconoMicrofono()
    }

    private fun estadoMicPantallaLocal(estado: LiveShareUiState): String = when {
        !microfonoHabilitadoPorUsuario -> "Voz local apagada"
        estado.microphoneEnabled -> "Reconocimiento de voz on-device activo"
        ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED -> "Voz opcional: concede permiso o escribe"
        !VoiceRecognitionService.isOnDeviceRecognitionAvailable(this) ->
            "Voz on-device no disponible; escribe tu pregunta"
        else -> "Voz local pausada; puedes escribir"
    }

    private fun preguntarSobrePantallaLocal(pregunta: String): Boolean {
        val state = LiveShareSessionState.state.value
        if (!state.isRunning || !state.localMode || state.phase != LiveSharePhase.ACTIVE) return false
        if (state.isAnalyzing || viewModel.estado.value is ConversationState.Loading) return false
        val frame = LocalScreenFrameStore.snapshot()
        if (frame == null) {
            Toast.makeText(this, "Aún no hay una captura local disponible. Espera un instante.", Toast.LENGTH_SHORT).show()
            return false
        }
        viewModel.analizarPantallaLocal(pregunta, frame)
        return true
    }

    // ─── Imagen adjunta ───────────────────────────────────────────────

    private fun elegirImagen() {
        if (liveShareRunning || liveShareStarting || cargandoImagen) return
        if (viewModel.estado.value is ConversationState.Loading) return
        runCatching {
            elegirImagenLauncher.launch(
                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
            )
        }.onFailure {
            Toast.makeText(this, R.string.image_load_failed, Toast.LENGTH_LONG).show()
        }
    }

    /**
     * Reduce la imagen y la deja lista para enviar. No se copia el archivo: se lee del URI,
     * se comprime en memoria y el original queda intacto en la galería de la persona.
     */
    private fun procesarImagenElegida(uri: Uri) {
        cargandoImagen = true
        val aviso = Toast.makeText(this, R.string.image_loading, Toast.LENGTH_SHORT)
        aviso.show()
        lifecycleScope.launch {
            try {
                val imagen = pickedImageLoader.load(uri)
                if (imagen == null) {
                    Toast.makeText(
                        this@ChatActivity,
                        R.string.image_unsupported,
                        Toast.LENGTH_LONG
                    ).show()
                    return@launch
                }
                limpiarImagenPendiente()
                pendingImage = imagen
                actualizarAdjuntoUI()
                userInput.requestFocus()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Toast.makeText(
                    this@ChatActivity,
                    R.string.image_load_failed,
                    Toast.LENGTH_LONG
                ).show()
            } finally {
                cargandoImagen = false
                aviso.cancel()
            }
        }
    }

    /** Libera la imagen pendiente: el arreglo de bytes se borra y la miniatura se recicla. */
    private fun limpiarImagenPendiente() {
        pendingImage?.let { imagen ->
            imagen.bytes.fill(0)
            if (!imagen.thumbnail.isRecycled) imagen.thumbnail.recycle()
        }
        pendingImage = null
        actualizarAdjuntoUI()
    }

    private fun actualizarAdjuntoUI() {
        if (!::attachmentPreview.isInitialized) return
        val imagen = pendingImage
        attachmentPreview.visibility = if (imagen != null) View.VISIBLE else View.GONE
        if (imagen != null) {
            attachmentThumbnail.setImageBitmap(imagen.thumbnail)
            attachmentName.text = getString(
                R.string.image_attachment_detail,
                imagen.displayName,
                imagen.width,
                imagen.height
            )
            if (userInput.text.isNullOrBlank()) {
                userInput.hint = getString(R.string.image_ready_hint)
            }
        } else {
            attachmentThumbnail.setImageDrawable(null)
            userInput.hint = getString(
                if (LiveShareSessionState.state.value.isRunning) R.string.chat_input_hint_screen
                else R.string.chat_input_hint_normal
            )
        }
    }

    // ─── Enviar mensaje ───────────────────────────────────────────────

    private fun enviarMensaje() {
        if (liveShareStarting || cargandoImagen) return
        val texto = userInput.text.toString().trim()
        val imagen = pendingImage
        if (texto.isEmpty() && imagen == null) return
        val screenState = LiveShareSessionState.state.value
        if (screenState.isRunning) {
            // Con la pantalla compartida, la imagen adjunta no aplica: solo se pregunta por la pantalla.
            if (texto.isNotEmpty() && preguntarSobrePantallaLocal(texto)) {
                userInput.text.clear()
                ocultarTeclado()
            }
            return
        }
        if (imagen != null) {
            userInput.text.clear()
            ocultarTeclado()
            pendingImage = null
            actualizarAdjuntoUI()
            avatarController.interrumpirReposo()
            if (texto.isNotEmpty()) {
                registrarAnimoDelMensaje(texto)
                animarSegunMensaje(texto)
            }
            viewModel.enviarMensajeConImagen(texto, imagen.bytes)
            if (!imagen.thumbnail.isRecycled) imagen.thumbnail.recycle()
            return
        }
        userInput.text.clear()
        ocultarTeclado()
        avatarController.interrumpirReposo()
        registrarAnimoDelMensaje(texto)
        animarSegunMensaje(texto)
        if (intentarLlamadaPorTexto(texto)) return
        viewModel.enviarMensaje(prepararCreacionDeCodigo(texto))
    }

    /** M4: si pide crear una habilidad en código, el modelo responde con el bloque. */
    private fun prepararCreacionDeCodigo(texto: String): String {
        val orden = com.example.marionettassistant.domain.habilidades
            .OrdenDeHabilidades.interpretar(texto) ?: return texto
        if (orden.accion != com.example.marionettassistant.domain.habilidades
                .OrdenDeHabilidades.Accion.CREAR_CODIGO
        ) return texto
        return texto + "\n" + com.example.marionettassistant.domain.habilidades
            .OrdenDeHabilidades.sufijoParaCodigo(orden.nombre)
    }

    // ─── TTS ──────────────────────────────────────────────────────────

    private fun inicializarTTS() {
        motorVoz = TextToSpeech(this, this)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            ttsListo = true
            configurarVozEspanol()

            // ── Sincronizar TTS con Avatar y STT ─────────────────────
            motorVoz?.setOnUtteranceProgressListener(
                object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        runOnUiThread {
                            if (liveShareRunning || liveShareStarting) {
                                motorVoz?.stop()
                                return@runOnUiThread
                            }
                            ttsHablando = true
                            avatarController.onTtsStart()
                            if (voiceServiceStarted) pausarVoiceService()
                        }
                    }
                    override fun onDone(utteranceId: String?) {
                        textoTtsEnCurso = null
                        runOnUiThread {
                            ttsHablando = false
                            avatarController.onTtsStop()
                            reanudarMicrofonoNormalSiCorresponde()
                        }
                    }

                    /**
                     * Cuando la frase se interrumpe (un `stop()` o un QUEUE_FLUSH
                     * porque llegó otra respuesta), Android avisa por AQUÍ, no por
                     * `onDone`. Sin esto, `setSpeaking(false)` no llegaba nunca al
                     * avatar y la boca seguía moviéndose sola para siempre.
                     */
                    override fun onStop(utteranceId: String?, interrupted: Boolean) {
                        textoTtsEnCurso = null
                        runOnUiThread {
                            ttsHablando = false
                            avatarController.onTtsStop()
                            reanudarMicrofonoNormalSiCorresponde()
                        }
                    }

                    /**
                     * M6: el TTS avisa qué tramo del texto está pronunciando y los
                     * labios lo siguen palabra a palabra. Si el motor de voz del
                     * teléfono no llama nunca aquí, no pasa nada: el avatar
                     * conserva el movimiento genérico de boca de siempre.
                     */
                    override fun onRangeStart(
                        utteranceId: String?, start: Int, end: Int, frame: Int
                    ) {
                        val texto = textoTtsEnCurso ?: return
                        if (start < 0 || end <= start || end > texto.length) return
                        val json = Visemas.jsonDePalabra(texto.substring(start, end))
                        if (json == "[]") return
                        runOnUiThread { avatarController.hablarVisemas(json) }
                    }
                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        textoTtsEnCurso = null
                        runOnUiThread {
                            ttsHablando = false
                            avatarController.onTtsStop()
                            reanudarMicrofonoNormalSiCorresponde()
                        }
                    }
                }
            )
            mensajeTtsPendiente?.let { (id, texto) ->
                mensajeTtsPendiente = null
                hablar(texto, id)
            }
        }
    }

    private fun configurarVozEspanol() {
        val engine = motorVoz ?: return
        val vocesEspanol = runCatching {
            engine.voices.orEmpty().filter { it.locale?.language.equals("es", ignoreCase = true) }
        }.getOrDefault(emptyList())
        val vozElegida = vocesEspanol.sortedWith(
            compareBy<android.speech.tts.Voice> { if (it.isNetworkConnectionRequired) 1 else 0 }
                .thenBy {
                    val name = it.name.lowercase(Locale.ROOT)
                    if (name.contains("female") || name.contains("fem") || name.contains("sfb")) 0 else 1
                }
                .thenBy {
                    when (it.locale.country.uppercase(Locale.ROOT)) {
                        "PE" -> 0
                        "MX", "419", "US" -> 1
                        "ES" -> 2
                        else -> 3
                    }
                }
                .thenBy { it.name.lowercase(Locale.ROOT) }
        ).firstOrNull()
        if (vozElegida != null) {
            runCatching { engine.voice = vozElegida }
        } else {
            val resultado = engine.setLanguage(Locale("es", "PE"))
            if (resultado == TextToSpeech.LANG_MISSING_DATA ||
                resultado == TextToSpeech.LANG_NOT_SUPPORTED
            ) {
                engine.language = Locale("es", "ES")
            }
        }
        engine.setSpeechRate(1.0f)
        engine.setPitch(1.0f)
    }

    private fun hablar(texto: String, mensajeId: Long) {
        if (liveShareRunning || liveShareStarting) return
        if (!ttsListo) {
            mensajeTtsPendiente = mensajeId to texto
            return
        }

        ultimoIdLeido = mensajeId
        getSharedPreferences(PREF_TTS, MODE_PRIVATE)
            .edit()
            .putLong(KEY_ULTIMO_ID_TTS, mensajeId)
            .apply()

        val textoHablado = SpeechTextSanitizer.paraVoz(texto)
        if (textoHablado.isBlank()) return
        // v1.31 — Daniela primero (la misma voz Piper de la PC, local).
        // Si no está instalada/activa o está ocupada, cae a la del sistema.
        // v1.31.2 — Y si arranca pero NO suena (alFallar), TAMBIÉN cae al
        // sistema: la app jamás se queda muda.
        val hablarConSistema: () -> Unit = {
            textoTtsEnCurso = textoHablado   // M6: onRangeStart indexa sobre este texto
            motorVoz?.speak(
                textoHablado,
                TextToSpeech.QUEUE_FLUSH,
                null,
                "msg_${mensajeId}_${System.currentTimeMillis()}"
            )
        }
        // v1.31.4 — Si Daniela aún está con la frase anterior, se calla:
        // mismo QUEUE_FLUSH que el sistema (si no, la nueva respuesta
        // sonaría con la voz del sistema ENCIMA de la suya).
        if (VozDaniela.hablando()) VozDaniela.detener()
        cancelarVisemasDaniela()
        // v1.31.4 — Daniela hace el MISMO ritual que el TTS del sistema:
        // boca animada (onTtsStart arranca el movimiento genérico — los
        // visemas palabra a palabra solo existen con onRangeStart del
        // sistema), bandera ttsHablando y micrófono pausado/reanudado.
        // Sin esto los labios quedaban quietos y el micrófono abierto
        // escuchándola hablar (campo v1.31.3).
        if (VozDaniela.hablar(
                this, textoHablado,
                alEmpezar = {
                    runOnUiThread {
                        ttsHablando = true
                        avatarController.onTtsStart()
                        if (voiceServiceStarted) pausarVoiceService()
                    }
                },
                alTerminar = {
                    runOnUiThread {
                        cancelarVisemasDaniela()
                        ttsHablando = false
                        avatarController.onTtsStop()
                        reanudarMicrofonoNormalSiCorresponde()
                    }
                },
                alFallar = {
                    runOnUiThread {
                        cancelarVisemasDaniela()
                        ttsHablando = false
                        avatarController.onTtsStop()
                        hablarConSistema()
                    }
                },
                alFrase = { frase, duracionMs, retrasoMs ->
                    runOnUiThread { programarVisemasDaniela(frase, duracionMs, retrasoMs) }
                }
            )
        ) return
        hablarConSistema()
    }

    // ─── Comandos de UI ───────────────────────────────────────────────

    private fun ejecutarComandoUi(comando: ComandoUi) {
        when (comando) {
            // A14.6 — «atrás»/toque se inyectan DETRÁS de Marionett.
            is ComandoUi.PonerSegundoPlano -> moveTaskToBack(true)
            is ComandoUi.AbrirCalendario -> {
                try {
                    startActivity(
                        Intent(Intent.ACTION_INSERT)
                            .setData(CalendarContract.Events.CONTENT_URI)
                            .putExtra(CalendarContract.Events.TITLE,
                                "Recordatorio de Marionett")
                            .putExtra(CalendarContract.Events.DESCRIPTION,
                                comando.descripcion)
                    )
                } catch (e: Exception) {
                    Toast.makeText(this, "No se pudo abrir el calendario",
                        Toast.LENGTH_SHORT).show()
                }
            }
            is ComandoUi.AbrirApp -> {
                try {
                    packageManager
                        .getLaunchIntentForPackage(comando.packageName)
                        ?.let { startActivity(it) }
                        ?: Toast.makeText(this, "App no encontrada",
                            Toast.LENGTH_SHORT).show()
                } catch (e: Exception) {
                    Toast.makeText(this, "No se pudo abrir la app",
                        Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    // ─── Ordenador de archivos (1.29) ─────────────────────────────────

    /** Si falta el permiso de archivos, lo explica y lleva a Ajustes. @return true si ya lo hay. */
    private fun asegurarPermisoDeArchivos(): Boolean {
        if (com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos.tienePermiso()) return true
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.orden_permiso_titulo)
            .setMessage(R.string.orden_permiso_texto)
            .setPositiveButton(R.string.orden_permiso_ir) { _, _ ->
                runCatching {
                    startActivity(
                        android.content.Intent(
                            android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            android.net.Uri.parse("package:$packageName")
                        )
                    )
                }.onFailure {
                    runCatching {
                        startActivity(android.content.Intent(
                            android.provider.Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                    }
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
        return false
    }

    private fun ordenarArchivosAhora() {
        if (!asegurarPermisoDeArchivos()) return
        val ordenador = com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos(applicationContext)
        val progreso = MaterialAlertDialogBuilder(this)
            .setMessage(R.string.orden_trabajando)
            .setCancelable(false)
            .show()
        lifecycleScope.launch {
            val informe = runCatching { ordenador.ordenarAhora() }.getOrNull()
            progreso.dismiss()
            val texto = informe?.let { ordenador.resumenLegible(it) }
                ?: "No pude completar el orden; inténtalo de nuevo."
            MaterialAlertDialogBuilder(this@ChatActivity)
                .setTitle(R.string.orden_titulo_resultado)
                .setMessage(texto)
                .setPositiveButton(android.R.string.ok, null)
                .show()
        }
    }

    private fun alternarOrdenAutomatico() {
        if (!asegurarPermisoDeArchivos()) return
        val ordenador = com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos(applicationContext)
        val activar = !ordenador.ordenAutomatico
        ordenador.ordenAutomatico = activar
        if (activar) {
            com.example.marionettassistant.worker.OrdenAutomaticoWorker.programar(applicationContext)
            Toast.makeText(this, R.string.orden_auto_activado, Toast.LENGTH_LONG).show()
        } else {
            com.example.marionettassistant.worker.OrdenAutomaticoWorker.cancelar(applicationContext)
            Toast.makeText(this, R.string.orden_auto_desactivado, Toast.LENGTH_LONG).show()
        }
    }

    private fun mostrarPapeleraDeOrden() {
        val ordenador = com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos(applicationContext)
        val mb = ordenador.pesoPapeleraMb()
        if (mb == 0L) {
            Toast.makeText(this, R.string.orden_papelera_vacia, Toast.LENGTH_SHORT).show()
            return
        }
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.orden_papelera_titulo)
            .setMessage(getString(R.string.orden_papelera_texto, mb))
            .setPositiveButton(R.string.orden_papelera_vaciar) { _, _ ->
                lifecycleScope.launch(kotlinx.coroutines.Dispatchers.IO) {
                    val borrados = ordenador.vaciarPapelera()
                    withContext(kotlinx.coroutines.Dispatchers.Main) {
                        Toast.makeText(this@ChatActivity,
                            "Papelera vaciada: $borrados archivos.", Toast.LENGTH_LONG).show()
                    }
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun deshacerUltimoOrden() {
        val ordenador = com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos(applicationContext)
        lifecycleScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            val devueltos = ordenador.deshacerUltimaSesion()
            withContext(kotlinx.coroutines.Dispatchers.Main) {
                val texto = if (devueltos > 0)
                    getString(R.string.orden_deshacer_hecho, devueltos)
                else getString(R.string.orden_deshacer_nada)
                Toast.makeText(this@ChatActivity, texto, Toast.LENGTH_LONG).show()
            }
        }
    }

    // ─── Emoción → UI ─────────────────────────────────────────────────

    private fun aplicarEmocionUI(emocion: Emotion) {
        val colorAcento = when (emocion) {
            Emotion.ANGRY -> 0x80572C42.toInt()
            Emotion.EMBARRASSED -> 0x80533A4B.toInt()
            Emotion.HAPPY -> 0x70406452.toInt()
            Emotion.WORRIED -> 0x70413F70.toInt()
            Emotion.TSUNDERE -> 0x805B2948.toInt()
            Emotion.SARCASTIC -> 0x70413A47.toInt()
            Emotion.IMPATIENT -> 0x805B3C2E.toInt()
            Emotion.SURPRISED -> 0x805B4C34.toInt()
            Emotion.SHY -> 0x80533A4B.toInt()
            Emotion.CONFUSED -> 0x70413F70.toInt()
            Emotion.THINKING -> 0x70413A47.toInt()
            Emotion.SLEEPY -> 0x70413A47.toInt()
            Emotion.EXCITED -> 0x70406452.toInt()
            else -> 0x805B2948.toInt()
        }
        // 1.28: alineado con el mock aprobado — el tinte emocional vive solo
        // arriba, el CENTRO queda libre (ahí está el avatar) y abajo cae un
        // velo del color de fondo para que la barra de entrada se lea.
        val oscuro = Color.argb(200, 13, 10, 17)
        val overlay = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(colorAcento, 0x00000000, oscuro)
        )
        findViewById<View>(R.id.chatGradient).background = overlay
    }

    // ─── Utilidades ───────────────────────────────────────────────────

    private fun scrollAlFinal() {
        if (chatAdapter.itemCount > 0)
            recyclerView.scrollToPosition(chatAdapter.itemCount - 1)
    }

    private fun ocultarTeclado() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE)
                as InputMethodManager
        imm.hideSoftInputFromWindow(userInput.windowToken, 0)
    }

    // ─── Lifecycle ────────────────────────────────────────────────────

    override fun onStart() {
        super.onStart()
        viewModel.cancelarMensajesProactivos()
    }

    override fun onResume() {
        super.onResume()
        // Al volver de Ajustes puede haber cambiado el permiso de notificaciones.
        // Además se pide al sistema que reconecte el servicio si se cayó: en
        // HyperOS no vuelve solo y la música se quedaba muerta hasta reiniciar.
        NowPlayingWatcher.pedirReconexion(this)
        musicReactionController.refresh()
        actualizarEstadoWhatsApp()
        val screenState = LiveShareSessionState.state.value
        if (shimejiActivationPending) {
            actualizarShimejiVoiceButton()
            return
        }
        if (ShimejiAssistantService.isWakeEnabled(this)) {
            if (screenState.isRunning && screenState.localMode) {
                desactivarShimejiVoice(reanudarMicrofono = false)
                if (!voiceServiceStarted || !voiceServiceLocalOnly) {
                    if (voiceServiceStarted) detenerVoiceService()
                    sincronizarMicrofonoPantallaLocal()
                } else {
                    pausarMicrofonoPantallaLocal(paused = false)
                }
            } else {
                asegurarShimejiActivoAlVolver()
            }
            actualizarShimejiVoiceButton()
            return
        }
        if (screenState.isRunning && screenState.localMode) {
            if (!voiceServiceStarted || !voiceServiceLocalOnly) {
                if (voiceServiceStarted) detenerVoiceService()
                sincronizarMicrofonoPantallaLocal()
            } else {
                pausarMicrofonoPantallaLocal(paused = false)
            }
        } else {
            reanudarMicrofonoNormalSiCorresponde()
        }
        actualizarShimejiVoiceButton()
    }

    override fun onPause() {
        val screenState = LiveShareSessionState.state.value
        if (screenState.isRunning && screenState.localMode) {
            pausarMicrofonoPantallaLocal(paused = true)
        } else if (voiceServiceStarted) {
            pausarVoiceService()
        }
        super.onPause()
    }

    override fun onStop() {
        viewModel.programarMensajesProactivos()
        super.onStop()
    }

    override fun onDestroy() {
        // La imagen pendiente vive solo en memoria: al salir se borra y se recicla.
        limpiarImagenPendiente()
        // El baile y la fiesta son estado efímero: al salir se apagan.
        avatarController.detenerBaile()
        // La descarga sigue en DownloadManager; solo se detiene el sondeo de la UI.
        visionDownloadJob?.cancel()
        visionDownloadJob = null
        visionDialog?.dismiss()
        visionDialog = null
        VozDaniela.detener()   // v1.31.4: que no siga hablando con la pantalla muerta
        cancelarVisemasDaniela()
        motorVoz?.stop()
        motorVoz?.shutdown()
        motorVoz = null
        if (voiceServiceStarted) detenerVoiceService()
        // El micrófono del detector no sobrevive a la pantalla.
        detectorDePulso?.detener()
        detectorDePulso = null
        if (::avatarView.isInitialized) avatarView.release()
        super.onDestroy()
    }
}