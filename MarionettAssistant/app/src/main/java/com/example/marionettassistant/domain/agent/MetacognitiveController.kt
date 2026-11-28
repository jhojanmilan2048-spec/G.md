package com.example.marionettassistant.domain.agent

/** Motor que realmente produjo —o puede producir— el siguiente borrador. */
enum class EngineType {
    GROQ_API,
    LITERT_LM_LOCAL,
    NONE
}

/** Motor elegido para el chat habitual; AUTOMATIC conserva el enrutado previo. */
enum class ChatEnginePreference {
    AUTOMATIC,
    GROQ,
    GEMMA
}

/** Snapshot tomado antes de decidir la ruta. Los valores de batería pueden ser desconocidos. */
data class AgentSelfState(
    val isOnline: Boolean,
    val batteryLevel: Int?,
    val availableRamMb: Long,
    val totalRamMb: Long,
    val memoryClassMb: Int,
    val isLowMemory: Boolean,
    val isPowerSaveMode: Boolean,
    val isCharging: Boolean,
    val localModelInstalled: Boolean,
    val activeEngine: EngineType = EngineType.NONE
)

enum class RouteReason {
    WEB_REQUIRES_NETWORK,
    EXPLICIT_LOCAL_REQUEST,
    OFFLINE,
    ONLINE_DEFAULT,
    LOCAL_MODEL_MISSING,
    INSUFFICIENT_MEMORY,
    WEB_UNAVAILABLE,
    GROQ_REQUIRES_NETWORK,
    LOCAL_ONLY_WEB_BLOCKED
}

data class RouteDecision(
    val engine: EngineType,
    val reason: RouteReason,
    val userMessage: String? = null
)

/**
 * Selección determinista de ruta. La batería se monitorea, pero una batería baja no
 * fuerza el modelo local: la inferencia local puede consumir más CPU/GPU que una
 * solicitud remota breve.
 */
class MetacognitiveController(
    private val minAvailableRamForE2bMb: Long = MIN_AVAILABLE_RAM_FOR_E2B_MB
) {
    /** Compatibilidad para llamadas antiguas: false conserva el enrutado automático. */
    fun selectChatStrategy(
        userQuery: String,
        state: AgentSelfState,
        soloGemma: Boolean
    ): RouteDecision = selectChatStrategy(
        userQuery = userQuery,
        state = state,
        preference = if (soloGemma) ChatEnginePreference.GEMMA else ChatEnginePreference.AUTOMATIC
    )

    /** Enrutamiento seleccionable para el chat habitual, sin alterar pantalla ni WhatsApp. */
    fun selectChatStrategy(
        userQuery: String,
        state: AgentSelfState,
        preference: ChatEnginePreference
    ): RouteDecision = when (preference) {
        ChatEnginePreference.AUTOMATIC -> selectBestStrategy(userQuery, state)
        ChatEnginePreference.GROQ -> {
            val needsWeb = AgentIntentPolicy.esSolicitudBusquedaWeb(userQuery)
            if (!state.isOnline) {
                RouteDecision(
                    EngineType.NONE,
                    RouteReason.GROQ_REQUIRES_NETWORK,
                    if (needsWeb) {
                        "La búsqueda web requiere conexión. No sustituiré fuentes actuales por una respuesta local sin verificar."
                    } else {
                        "El modo Groq requiere conexión a internet. Cambia a Gemma local para conversar sin conexión."
                    }
                )
            } else {
                val reason = if (needsWeb) RouteReason.WEB_REQUIRES_NETWORK else RouteReason.ONLINE_DEFAULT
                RouteDecision(EngineType.GROQ_API, reason)
            }
        }
        ChatEnginePreference.GEMMA -> {
            if (AgentIntentPolicy.esSolicitudBusquedaWeb(userQuery)) {
                RouteDecision(
                    EngineType.NONE,
                    RouteReason.LOCAL_ONLY_WEB_BLOCKED,
                    "Gemma local no consulta la web ni envía mensajes a Groq. Cambia a Groq o al modo automático para buscar información actual."
                )
            } else {
                selectBestStrategy(userQuery, state.copy(isOnline = false))
            }
        }
    }

    fun selectBestStrategy(userQuery: String, state: AgentSelfState): RouteDecision {
        val needsWeb = AgentIntentPolicy.esSolicitudBusquedaWeb(userQuery)
        val explicitlyLocal = AgentIntentPolicy.esSolicitudSoloLocal(userQuery)

        if (needsWeb) {
            return if (state.isOnline) {
                RouteDecision(EngineType.GROQ_API, RouteReason.WEB_REQUIRES_NETWORK)
            } else {
                RouteDecision(
                    EngineType.NONE,
                    RouteReason.WEB_UNAVAILABLE,
                    "No puedo consultar la web sin conexión; no voy a inventar datos actuales."
                )
            }
        }

        if (!explicitlyLocal && state.isOnline) {
            return RouteDecision(EngineType.GROQ_API, RouteReason.ONLINE_DEFAULT)
        }

        val reason = if (explicitlyLocal) RouteReason.EXPLICIT_LOCAL_REQUEST else RouteReason.OFFLINE
        if (!state.localModelInstalled) {
            return RouteDecision(
                EngineType.NONE,
                RouteReason.LOCAL_MODEL_MISSING,
                "El modelo offline Gemma 4 E2B no está instalado. Descárgalo desde el botón de IA local cuando tengas conexión; ocupa aproximadamente 2,58 GB."
            )
        }

        if (state.isLowMemory || state.availableRamMb < minAvailableRamForE2bMb) {
            return RouteDecision(
                EngineType.NONE,
                RouteReason.INSUFFICIENT_MEMORY,
                "Ahora mismo no hay suficiente RAM libre para cargar el modelo local con seguridad."
            )
        }

        return RouteDecision(EngineType.LITERT_LM_LOCAL, reason)
    }

    /** Ruta de contingencia solo para fallos de red/configuración; nunca para una búsqueda web. */
    fun selectLocalFallback(userQuery: String, state: AgentSelfState): RouteDecision {
        if (AgentIntentPolicy.esSolicitudBusquedaWeb(userQuery)) {
            return RouteDecision(
                EngineType.NONE,
                RouteReason.WEB_UNAVAILABLE,
                "La búsqueda web no terminó; no sustituiré fuentes actuales por una respuesta local sin verificar."
            )
        }
        return selectBestStrategy(userQuery, state.copy(isOnline = false))
    }

    companion object {
        /** Umbral conservador para Gemma 4 E2B más la app, avatar y contexto de Android. */
        const val MIN_AVAILABLE_RAM_FOR_E2B_MB = 2_500L
    }
}

enum class ContradictionCheck {
    /** Un revisor encontró un posible conflicto y citó literalmente ambos lados. */
    DETECTED,
    /** El revisor no reportó conflicto verificable; no es una probabilidad calibrada. */
    NOT_DETECTED,
    /** No había evidencia o el revisor no pudo justificarlo con citas exactas. */
    NOT_ASSESSED
}

data class CriticFinding(
    val reportsContradiction: Boolean?,
    val evidenceQuote: String = "",
    val draftQuote: String = ""
)

/**
 * Evaluación conservadora de borradores. No falsifica un porcentaje de confianza:
 * Groq y la ruta LiteRT-LM usada aquí no entregan probabilidades calibradas para el
 * texto final. La detección de contradicción solo se registra si hay citas literales
 * comprobables contra evidencia local.
 */
data class MetacognitiveEvaluation(
    val draftResponse: String,
    val confidenceScore: Float? = null,
    val containsContradiction: Boolean? = null,
    val missingInformation: List<String> = emptyList(),
    val contradictionCheck: ContradictionCheck = ContradictionCheck.NOT_ASSESSED,
    val accepted: Boolean
)

object MetacognitiveEvaluator {
    fun evaluateDraft(
        draft: String,
        requiresLocalEvidence: Boolean,
        evidence: String,
        criticFinding: CriticFinding? = null
    ): MetacognitiveEvaluation {
        val exactConflict = criticFinding?.reportsContradiction == true &&
            quoteIsPresent(evidence, criticFinding.evidenceQuote) &&
            quoteIsPresent(draft, criticFinding.draftQuote)
        val contradictionReportedWithoutVerifiedQuotes =
            criticFinding?.reportsContradiction == true && !exactConflict
        val missing = buildList {
            if (draft.isBlank()) add("El modelo no produjo una respuesta utilizable.")
            if (requiresLocalEvidence && evidence.isBlank()) {
                add("No se encontró evidencia coincidente en los recuerdos o mensajes locales.")
            }
            if (contradictionReportedWithoutVerifiedQuotes) {
                add("El revisor informó una posible contradicción, pero las citas no pudieron verificarse literalmente.")
            }
        }

        val contradictionCheck = when {
            exactConflict -> ContradictionCheck.DETECTED
            criticFinding?.reportsContradiction == false && evidence.isNotBlank() ->
                ContradictionCheck.NOT_DETECTED
            else -> ContradictionCheck.NOT_ASSESSED
        }
        val containsContradiction = when (contradictionCheck) {
            ContradictionCheck.DETECTED -> true
            ContradictionCheck.NOT_DETECTED -> false
            ContradictionCheck.NOT_ASSESSED -> null
        }
        val accepted = draft.isNotBlank() && missing.isEmpty() && !exactConflict

        return MetacognitiveEvaluation(
            draftResponse = draft,
            confidenceScore = null,
            containsContradiction = containsContradiction,
            missingInformation = missing,
            contradictionCheck = contradictionCheck,
            accepted = accepted
        )
    }

    private fun quoteIsPresent(source: String, quote: String): Boolean {
        val normalizedSource = normalizeForQuote(source)
        val normalizedQuote = normalizeForQuote(quote)
        return normalizedQuote.length >= MIN_VERIFIABLE_QUOTE_LENGTH &&
            normalizedSource.contains(normalizedQuote)
    }

    private fun normalizeForQuote(value: String): String = value
        .lowercase(java.util.Locale.ROOT)
        .replace(Regex("\\s+"), " ")
        .trim()

    private const val MIN_VERIFIABLE_QUOTE_LENGTH = 5
}
