package com.example.marionettassistant.ui.chat

import android.app.Application
import android.content.Context
import android.content.Intent
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.room.Room
import com.example.marionettassistant.core.personality.TsunderePersonality
import com.example.marionettassistant.data.local.AppDatabase
import com.example.marionettassistant.data.local.MemoriaIA
import com.example.marionettassistant.data.remote.GroqRepository
import com.example.marionettassistant.domain.model.ChatMessage
import com.example.marionettassistant.domain.model.ConversationState
import com.example.marionettassistant.domain.model.Emotion
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.*

/**
 * ChatViewModel.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Toda la lógica de negocio del chat vive aquí.
 * La Activity solo observa StateFlows y llama funciones — sin lógica propia.
 *
 * Observar desde ChatActivity:
 *   - mensajes       → lista de mensajes para el RecyclerView
 *   - estado         → loading / idle / error → UI feedback
 *   - emocionActual  → Fase 3: controlar animaciones del avatar
 *   - comandoUi      → acciones que requieren Context (startActivity, etc.)
 */
class ChatViewModel(application: Application) : AndroidViewModel(application) {

    private val TAG = "ChatViewModel"

    // ─── Base de datos ────────────────────────────────────────────────────────
    private val db: AppDatabase by lazy {
        Room.databaseBuilder(application, AppDatabase::class.java, "marionett-db")
            .addMigrations(AppDatabase.MIGRATION_1_2)
            .fallbackToDestructiveMigration()
            .build()
    }

    // ─── Groq Repository ──────────────────────────────────────────────────────
    private val groqRepository: GroqRepository by lazy {
        val prefs = application.getSharedPreferences(
            "GroqHistorialPrefs", Context.MODE_PRIVATE
        )
        GroqRepository(db.memoriaDao(), prefs)
    }

    // ─── Clasificador (existente en el proyecto) ──────────────────────────────
    // Descomenta si tienes ClasificadorIA disponible:
    // private val clasificador: ClasificadorIA by lazy { ClasificadorIA(application) }

    // ─── StateFlows (observables desde la Activity) ───────────────────────────

    private val _mensajes = MutableStateFlow<List<ChatMessage>>(emptyList())
    val mensajes: StateFlow<List<ChatMessage>> = _mensajes.asStateFlow()

    private val _estado = MutableStateFlow<ConversationState>(ConversationState.Idle)
    val estado: StateFlow<ConversationState> = _estado.asStateFlow()

    private val _emocionActual = MutableStateFlow(Emotion.NEUTRAL)
    val emocionActual: StateFlow<Emotion> = _emocionActual.asStateFlow()

    // Comandos que necesitan un Context (startActivity) → Activity los ejecuta
    private val _comandoUi = MutableStateFlow<ComandoUi?>(null)
    val comandoUi: StateFlow<ComandoUi?> = _comandoUi.asStateFlow()

    // ─── Estado interno ───────────────────────────────────────────────────────
    private var paciencia = 10
    private var ultimaApertura = System.currentTimeMillis()

    // ─── Inicialización ───────────────────────────────────────────────────────
    init {
        val esRegreso = calcularEsRegreso()
        val saludo = TsunderePersonality.saludoApertura(esRegreso)
        agregarMensajeMarionett(saludo, Emotion.TSUNDERE)
    }

    // ─── API pública (llamada desde ChatActivity) ─────────────────────────────

    /**
     * Punto de entrada principal. Procesa el mensaje del usuario.
     */
    fun enviarMensaje(texto: String) {
        val textoLimpio = texto.trim()
        if (textoLimpio.isEmpty()) return

        val buscar = textoLimpio.lowercase()

        // Agregar burbuja del usuario
        agregarMensajeUsuario(textoLimpio)

        // Mostrar "Marionett está escribiendo..."
        val idLoading = agregarMensajeCargando()

        viewModelScope.launch {
            // 1. Intentar comandos rápidos (sin API)
            val respuestaRapida = procesarComandosRapidos(buscar, textoLimpio)

            val (respuestaFinal, emocion) = when {
                respuestaRapida != null -> Pair(respuestaRapida, Emotion.NEUTRAL)
                else -> {
                    _estado.value = ConversationState.Loading
                    val resultado = groqRepository.enviarMensaje(textoLimpio)
                    resultado.fold(
                        onSuccess = { respuesta ->
                            val em = detectarEmocionRespuesta(respuesta)
                            Pair(respuesta, em)
                        },
                        onFailure = { error ->
                            val msg = when (error) {
                                is GroqRepository.NoInternetException ->
                                    TsunderePersonality.ERROR_SIN_INTERNET
                                is GroqRepository.TimeoutException ->
                                    TsunderePersonality.ERROR_TIMEOUT
                                else ->
                                    TsunderePersonality.ERROR_API
                            }
                            Pair(msg, Emotion.IMPATIENT)
                        }
                    )
                }
            }

            // Guardar en Room para RAG
            if (respuestaFinal != COMANDO_BORRADO) {
                guardarEnRoom(textoLimpio, respuestaFinal)
            }

            // Remover burbuja de carga y mostrar respuesta
            removerMensajeCargando(idLoading)

            if (respuestaFinal == COMANDO_BORRADO) {
                limpiarHistorial()
            } else {
                agregarMensajeMarionett(respuestaFinal, emocion)
                _emocionActual.value = emocion
            }

            _estado.value = ConversationState.Idle
        }
    }

    /**
     * Llamado cuando la Activity quiere limpiar la memoria manualmente.
     */
    fun limpiarHistorial() {
        groqRepository.limpiarHistorial()
        _mensajes.value = emptyList()
        agregarMensajeMarionett("Memoria limpia. ¿Contento?", Emotion.SARCASTIC)
    }

    /**
     * Consumir el comando de UI (evitar re-ejecución).
     */
    fun comandoUiConsumido() {
        _comandoUi.value = null
    }

    // ─── Comandos rápidos (sin Groq) ──────────────────────────────────────────

    private suspend fun procesarComandosRapidos(buscar: String, original: String): String? {
        return when {
            // Limpiar memoria
            buscar.contains("limpiar") ||
                    buscar.contains("borrar memoria") ||
                    buscar.trim() == "borrado" -> COMANDO_BORRADO

            // Alarma
            buscar.contains("alarma") || buscar.contains("alarm") -> {
                val horaRegex = Regex("(\\d{1,2}):(\\d{2})|(\\d{1,2})\\s*(am|pm|AM|PM)")
                val match = horaRegex.find(original)
                if (match != null) {
                    val partes = match.value
                        .replace(Regex("[aApPmM\\s]"), "")
                        .split(":")
                    val hora = partes[0].toIntOrNull() ?: 0
                    val min  = if (partes.size > 1) partes[1].toIntOrNull() ?: 0 else 0

                    _comandoUi.value = ComandoUi.SetAlarma(hora, min)
                    "Alarma para las $hora:${min.toString().padStart(2, '0')}. No me agradezcas."
                } else {
                    "Di la hora exacta. No adivino."
                }
            }

            // Hora
            buscar.contains("hora") -> {
                paciencia--
                val hora = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
                when {
                    paciencia > 7 -> "Son las $hora."
                    paciencia > 3 -> "Son las $hora. Ya te lo dije antes."
                    else          -> "¡Son las $hora! ¿Cuántas veces más vas a preguntar?"
                }
            }

            // Recordatorio / Calendario
            buscar.contains("recordar") || buscar.contains("calendario") -> {
                _comandoUi.value = ComandoUi.AbrirCalendario(original)
                "Abriendo el calendario. No lo olvides luego."
            }

            // Notas / Guardar información
            buscar.contains("nota") || buscar.contains("guarda") || buscar.contains("anota") -> {
                val contenido = original
                    .replace(Regex("(?i)(nota|guarda|anota|que|esto|lo siguiente):?"), "")
                    .trim()
                if (contenido.isNotEmpty()) {
                    guardarNota(contenido)
                    "Guardado. Aunque no sé para qué, tú siempre olvidas todo."
                } else {
                    "¿Qué quieres que anote exactamente?"
                }
            }

            // Apps
            buscar.contains("youtube")   -> abrirApp("com.google.android.youtube",   "YouTube",  "Abriendo YouTube.", "No tienes YouTube instalado.")
            buscar.contains("minecraft") -> abrirApp("com.mojang.minecraftpe",        "Minecraft","Abriendo Minecraft. Cuidado con los Creepers.", "No encuentro Minecraft.")
            buscar.contains("albion")    -> abrirApp("com.albiononline",              "Albion",   "Abriendo Albion Online.", "No encuentro Albion.")
            buscar.contains("drive")     -> abrirApp("com.google.android.apps.docs",  "Drive",    "Abriendo Google Drive.", "No encuentro Drive.")

            else -> null // → pasar a Groq
        }
    }

    private fun abrirApp(packageName: String, nombre: String, msgOk: String, msgFail: String): String {
        val tiene = getApplication<Application>()
            .packageManager
            .getLaunchIntentForPackage(packageName) != null
        if (tiene) {
            _comandoUi.value = ComandoUi.AbrirApp(packageName)
        }
        return if (tiene) msgOk else msgFail
    }

    // ─── Detección de emoción en la respuesta de Marionett ───────────────────
    // Fase 4 amplía esto con análisis completo via Groq.

    private fun detectarEmocionRespuesta(respuesta: String): Emotion {
        val r = respuesta.lowercase()
        return when {
            r.contains("n-no") || r.contains("b-baka") || r.contains("tonterías") -> Emotion.EMBARRASSED
            r.contains("!") && (r.contains("ugh") || r.contains("increíble") || r.contains("ya")) -> Emotion.ANGRY
            r.contains("hmph") || r.contains("suspiro") || r.contains("qué débil") -> Emotion.TSUNDERE
            r.contains("cuidado") || r.contains("preocup") -> Emotion.WORRIED
            r.contains("gracioso") || r.contains("eso sí") -> Emotion.HAPPY
            r.contains("...") -> Emotion.SARCASTIC
            else -> Emotion.NEUTRAL
        }
    }

    // ─── Helpers para la lista de mensajes ───────────────────────────────────

    private fun agregarMensajeUsuario(texto: String) {
        val msg = ChatMessage(content = texto, sender = ChatMessage.Sender.USER)
        _mensajes.value = _mensajes.value + msg
    }

    private fun agregarMensajeMarionett(texto: String, emocion: Emotion = Emotion.NEUTRAL) {
        val msg = ChatMessage(
            content = texto,
            sender  = ChatMessage.Sender.MARIONETT,
            emotion = emocion
        )
        _mensajes.value = _mensajes.value + msg
    }

    private fun agregarMensajeCargando(): Long {
        val id  = System.currentTimeMillis()
        val msg = ChatMessage(
            id        = id,
            content   = "...",
            sender    = ChatMessage.Sender.MARIONETT,
            isLoading = true
        )
        _mensajes.value = _mensajes.value + msg
        return id
    }

    private fun removerMensajeCargando(id: Long) {
        _mensajes.value = _mensajes.value.filter { it.id != id }
    }

    // ─── Room helpers ─────────────────────────────────────────────────────────

    private fun guardarEnRoom(pregunta: String, respuesta: String) {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                // Etiqueta simple sin ClasificadorIA; reemplaza con clasificador.clasificar() si está disponible
                val etiqueta = "respuesta | $respuesta"
                db.memoriaDao().guardarAprendizaje(
                    MemoriaIA(fraseUsuario = pregunta, etiqueta = etiqueta)
                )
            } catch (e: Exception) {
                Log.e(TAG, "Error guardando en Room: ${e.message}")
            }
        }
    }

    private fun guardarNota(contenido: String) {
        viewModelScope.launch(Dispatchers.IO) {
            try {
                db.memoriaDao().guardarAprendizaje(
                    MemoriaIA(fraseUsuario = "NOTA: $contenido", etiqueta = "nota_usuario")
                )
            } catch (e: Exception) {
                Log.e(TAG, "Error guardando nota: ${e.message}")
            }
        }
    }

    // ─── Misc ─────────────────────────────────────────────────────────────────

    private fun calcularEsRegreso(): Boolean {
        val prefs = getApplication<Application>()
            .getSharedPreferences("MarionettSession", Context.MODE_PRIVATE)
        val ultima = prefs.getLong("ultima_apertura", 0L)
        val ahora  = System.currentTimeMillis()
        prefs.edit().putLong("ultima_apertura", ahora).apply()
        return ultima > 0 && (ahora - ultima) < 30 * 60 * 1000L // regreso en < 30 min
    }

    override fun onCleared() {
        super.onCleared()
        db.close()
    }

    companion object {
        private const val COMANDO_BORRADO = "BORRADO"
    }
}

// ─── Comandos de UI sellados ──────────────────────────────────────────────────
// La Activity observa este sealed class y ejecuta los Intents necesarios.
// Así el ViewModel nunca necesita Context directo.
sealed class ComandoUi {
    data class SetAlarma(val hora: Int, val minuto: Int) : ComandoUi()
    data class AbrirCalendario(val descripcion: String)  : ComandoUi()
    data class AbrirApp(val packageName: String)         : ComandoUi()
    // Fase 2: data class IniciarCompartirPantalla(...) : ComandoUi()
}