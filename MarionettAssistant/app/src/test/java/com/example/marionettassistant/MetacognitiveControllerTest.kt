package com.example.marionettassistant

import com.example.marionettassistant.domain.agent.AgentSelfState
import com.example.marionettassistant.domain.agent.ContradictionCheck
import com.example.marionettassistant.domain.agent.CriticFinding
import com.example.marionettassistant.domain.agent.ChatEnginePreference
import com.example.marionettassistant.domain.agent.EngineType
import com.example.marionettassistant.domain.agent.MetacognitiveController
import com.example.marionettassistant.domain.agent.MetacognitiveEvaluator
import com.example.marionettassistant.domain.agent.RouteReason
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MetacognitiveControllerTest {
    private val controller = MetacognitiveController()

    @Test
    fun usaGroqComoPredeterminadoConConexionValidada() {
        val decision = controller.selectBestStrategy("Hola Marionett", state(isOnline = true))
        assertEquals(EngineType.GROQ_API, decision.engine)
    }

    @Test
    fun permiteElegirGroqOGemmaParaElChatHabitual() {
        val onlineState = state(isOnline = true, localModelInstalled = true, availableRamMb = 4_000)
        val selectedGroq = controller.selectChatStrategy(
            "Hola Marionett",
            onlineState,
            preference = ChatEnginePreference.GROQ
        )
        assertEquals(EngineType.GROQ_API, selectedGroq.engine)

        val selectedGemma = controller.selectChatStrategy(
            "Hola Marionett",
            onlineState,
            preference = ChatEnginePreference.GEMMA
        )
        assertEquals(EngineType.LITERT_LM_LOCAL, selectedGemma.engine)

        val unavailableGroq = controller.selectChatStrategy(
            "Hola Marionett",
            state(isOnline = false, localModelInstalled = true, availableRamMb = 4_000),
            preference = ChatEnginePreference.GROQ
        )
        assertEquals(EngineType.NONE, unavailableGroq.engine)
        assertEquals(RouteReason.GROQ_REQUIRES_NETWORK, unavailableGroq.reason)

        val webInGemmaMode = controller.selectChatStrategy(
            "Busca en internet noticias actuales de Android",
            onlineState,
            preference = ChatEnginePreference.GEMMA
        )
        assertEquals(EngineType.NONE, webInGemmaMode.engine)
        assertEquals(RouteReason.LOCAL_ONLY_WEB_BLOCKED, webInGemmaMode.reason)
    }

    @Test
    fun modoSoloGemmaNuncaUsaGroqNiPermiteBusquedaWeb() {
        val local = controller.selectChatStrategy(
            "Hola Marionett",
            state(isOnline = true, localModelInstalled = true, availableRamMb = 4_000),
            soloGemma = true
        )
        assertEquals(EngineType.LITERT_LM_LOCAL, local.engine)

        val blockedWeb = controller.selectChatStrategy(
            "Busca en internet noticias actuales de Android",
            state(isOnline = true, localModelInstalled = true, availableRamMb = 4_000),
            soloGemma = true
        )
        assertEquals(EngineType.NONE, blockedWeb.engine)
        assertEquals(RouteReason.LOCAL_ONLY_WEB_BLOCKED, blockedWeb.reason)
        val blockedWebMessage = blockedWeb.userMessage.orEmpty()
        assertTrue(blockedWebMessage.contains("no consulta la web"))
        assertTrue(blockedWebMessage.contains("envía mensajes a Groq"))

        val normal = controller.selectChatStrategy(
            "Hola Marionett",
            state(isOnline = true, localModelInstalled = true, availableRamMb = 4_000),
            soloGemma = false
        )
        assertEquals(EngineType.GROQ_API, normal.engine)
    }

    @Test
    fun exigeModeloYMemoriaLibreParaLaRutaLocal() {
        val ready = controller.selectBestStrategy(
            "Responde en modo local",
            state(isOnline = true, localModelInstalled = true, availableRamMb = 3_000)
        )
        assertEquals(EngineType.LITERT_LM_LOCAL, ready.engine)

        val missing = controller.selectBestStrategy(
            "Responde offline",
            state(isOnline = false, localModelInstalled = false, availableRamMb = 4_000)
        )
        assertEquals(EngineType.NONE, missing.engine)
        assertTrue(missing.userMessage.orEmpty().contains("Gemma 4 E2B"))

        val lowMemory = controller.selectBestStrategy(
            "Responde offline",
            state(isOnline = false, localModelInstalled = true, availableRamMb = 2_000)
        )
        assertEquals(EngineType.NONE, lowMemory.engine)
    }

    @Test
    fun nuncaSustituyeUnaBusquedaWebSinConexionPorUnaRespuestaLocal() {
        val decision = controller.selectBestStrategy(
            "Busca en internet noticias actuales de Android",
            state(isOnline = false, localModelInstalled = true, availableRamMb = 5_000)
        )
        assertEquals(EngineType.NONE, decision.engine)
        assertTrue(decision.userMessage.orEmpty().contains("sin conexión"))
    }

    @Test
    fun noFingeConfianzaCalibradaYSoloConfirmaContradiccionConCitasExactas() {
        val noRevisado = MetacognitiveEvaluator.evaluateDraft(
            draft = "La reunión era el martes.",
            requiresLocalEvidence = false,
            evidence = ""
        )
        assertNull(noRevisado.confidenceScore)
        assertEquals(ContradictionCheck.NOT_ASSESSED, noRevisado.contradictionCheck)
        assertTrue(noRevisado.accepted)

        val detectado = MetacognitiveEvaluator.evaluateDraft(
            draft = "Dijiste que vivo en Lima.",
            requiresLocalEvidence = true,
            evidence = "Recuerdo: vivo en Juliaca.",
            criticFinding = CriticFinding(
                reportsContradiction = true,
                evidenceQuote = "vivo en Juliaca",
                draftQuote = "vivo en Lima"
            )
        )
        assertEquals(ContradictionCheck.DETECTED, detectado.contradictionCheck)
        assertEquals(true, detectado.containsContradiction)
        assertFalse(detectado.accepted)
    }

    @Test
    fun noAceptaUnaContradiccionReportadaConCitasInventadas() {
        val result = MetacognitiveEvaluator.evaluateDraft(
            draft = "Tu cita fue el lunes.",
            requiresLocalEvidence = true,
            evidence = "El mensaje dice: tu cita fue el martes.",
            criticFinding = CriticFinding(
                reportsContradiction = true,
                evidenceQuote = "cita fue el viernes",
                draftQuote = "cita fue el lunes"
            )
        )
        assertEquals(ContradictionCheck.NOT_ASSESSED, result.contradictionCheck)
        assertNull(result.containsContradiction)
        assertFalse(result.accepted)
        assertTrue(result.missingInformation.isNotEmpty())
    }

    private fun state(
        isOnline: Boolean,
        localModelInstalled: Boolean = false,
        availableRamMb: Long = 4_000
    ) = AgentSelfState(
        isOnline = isOnline,
        batteryLevel = 80,
        availableRamMb = availableRamMb,
        totalRamMb = 8_000,
        memoryClassMb = 256,
        isLowMemory = false,
        isPowerSaveMode = false,
        isCharging = false,
        localModelInstalled = localModelInstalled
    )
}
