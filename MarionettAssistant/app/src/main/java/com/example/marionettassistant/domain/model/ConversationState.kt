package com.example.marionettassistant.domain.model

/**
 * ConversationState.kt
 * Estado global de la conversación.
 * Observado por ChatActivity para controlar la UI.
 */
sealed class ConversationState {
    object Idle     : ConversationState()  // Esperando input
    object Loading  : ConversationState()  // Procesando respuesta
    object Speaking : ConversationState()  // TTS activo
    data class Error(
        val message: String,
        val showToast: Boolean = true
    ) : ConversationState()
}