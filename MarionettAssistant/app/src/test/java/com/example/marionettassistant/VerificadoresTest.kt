package com.example.marionettassistant

import com.example.marionettassistant.domain.habilidades.VerificadorDeIdentidad
import com.example.marionettassistant.domain.habilidades.VerificadorDeRecuerdo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** M4 — honestidad del drill: sin hecho REAL en la respuesta, no hay XP. */
class VerificadoresTest {

    private val hechos = listOf(
        "Marionett nació en el laboratorio de Arena el día dos de noviembre", // ≥15
        "el usuario tiene un POCO X7 Pro",                                   // ≥15
        "corta"                                                              // demasiado corto: no cuenta
    )

    @Test
    fun encuentraElHechoReal() {
        val r = VerificadorDeRecuerdo.verificar(
            "Claro, recuerdo que el usuario tiene un POCO X7 Pro y lo probamos juntos.",
            hechos
        )
        assertEquals("el usuario tiene un POCO X7 Pro", r)
    }

    @Test
    fun sinHechoRealNoHayXp() {
        assertNull(VerificadorDeRecuerdo.verificar("Yo lo sé todo de memoria, créeme.", hechos))
        assertNull(VerificadorDeRecuerdo.verificar("sí", hechos))
        assertNull(VerificadorDeRecuerdo.verificar("", hechos))
        assertNull(VerificadorDeRecuerdo.verificar("algo totalmente inventado sin fuentes reales aquí", hechos))
    }

    @Test
    fun losHechosCortosNoCuentan() {
        assertNull(
            VerificadorDeRecuerdo.verificar(
                "la palabra corta aparece aquí en la frase",
                listOf("corta")
            )
        )
    }

    @Test
    fun tildesYPuntuacionNoImportan() {
        val r = VerificadorDeRecuerdo.verificar(
            "Mi función favorita es la vision, con acento y todo!",
            listOf("la visión con acento y todo")
        )
        assertEquals("la visión con acento y todo", r)
    }

    @Test
    fun verificadorDeIdentidadMismoCriterio() {
        val verdades = listOf("Completé 10 saltos y gané 20 XP de verdad")
        assertEquals(
            "Completé 10 saltos y gané 20 XP de verdad",
            VerificadorDeIdentidad.verificar("Hoy completé 10 saltos y gané 20 XP de verdad.", verdades)
        )
        assertNull(VerificadorDeIdentidad.verificar("Soy la mejor en todo el universo", verdades))
    }
}
