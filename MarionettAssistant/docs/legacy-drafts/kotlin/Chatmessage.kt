package com.example.marionettassistant.domain.model

/**
 * ChatMessage.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Modelo de un mensaje individual en la conversación.
 * Usado por ChatAdapter (RecyclerView) y ChatViewModel.
 */
data class ChatMessage(
    val id: Long = System.currentTimeMillis(),
    val content: String,
    val sender: Sender,
    val timestamp: Long = System.currentTimeMillis(),
    val emotion: Emotion = Emotion.NEUTRAL,   // Fase 4: emoción detectada/expresada
    val isLoading: Boolean = false             // true → burbuja de "escribiendo..."
) {
    enum class Sender {
        USER,       // Jhojan
        MARIONETT,  // Asistente
        SYSTEM      // Mensajes de sistema (ej: "Memoria limpiada")
    }
}

/**
 * Emotion.kt — emociones que Marionett puede expresar / detectar en el usuario.
 * En Fase 3 cada emoción disparará animaciones en el avatar VRM.
 * En Fase 4 se usará para detectar el estado emocional de Jhojan.
 */
enum class Emotion {
    NEUTRAL,        // Estado base
    HAPPY,          // Alegre / satisfecha
    TSUNDERE,       // Negación exagerada (clásico tsundere)
    ANGRY,          // Enojada de verdad (cuando la ignoran mucho)
    EMBARRASSED,    // Avergonzada (cuando la elogian)
    WORRIED,        // Preocupada (cuando Jhojan está mal)
    SARCASTIC,      // Modo sarcástico frío
    IMPATIENT,      // Impaciente / agitada
    SURPRISED       // Sorprendida
}

/**
 * ConversationState.kt — estado global de la conversación para el ViewModel.
 */
sealed class ConversationState {
    object Idle      : ConversationState()   // Esperando input
    object Loading   : ConversationState()   // Procesando respuesta de Groq
    object Speaking  : ConversationState()   // TTS activo
    data class Error(val message: String) : ConversationState()
}