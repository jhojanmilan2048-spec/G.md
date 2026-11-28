package com.example.marionettassistant

import com.example.marionettassistant.study.StudyMode
import com.example.marionettassistant.study.StudyPrompts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudyPromptsTest {
    @Test
    fun examenesTienenCuestionarioCompletoYSolucionarioSeparado() {
        assertTrue(StudyMode.EXAM.requiresAnswerKey)
        assertTrue(StudyMode.MOCK_EXAM.requiresAnswerKey)
        assertEquals(10, StudyMode.EXAM.questionCount)
        assertEquals(12, StudyMode.MOCK_EXAM.questionCount)
        assertFalse(StudyMode.NOTES.requiresAnswerKey)

        val result = StudyPrompts.combineQuestionnaire(
            StudyMode.MOCK_EXAM,
            "1. Pregunta de prueba",
            "Preguntas 1–5: respuesta razonada"
        )
        assertTrue(result.indexOf("CUESTIONARIO") < result.indexOf("SOLUCIONARIO"))
        assertTrue(result.contains("1. Pregunta de prueba"))
        assertTrue(result.contains("Preguntas 1–5: respuesta razonada"))
    }

    @Test
    fun solucionarioRecibeUnRangoAcotadoYNoInteractivo() {
        val instruction = StudyMode.EXAM.answerKeyInstructions(6, 10)
        assertTrue(instruction.contains("6 a 10"))
        assertTrue(instruction.contains("No repitas las preguntas"))
        assertTrue(instruction.contains("en vez de inventar"))
    }
}
