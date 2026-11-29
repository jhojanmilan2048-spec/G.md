package com.example.marionettassistant

import com.example.marionettassistant.domain.cuerpo.OrdenDeCuerpo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M5 — la primera misión (el cuerpo) se pide en palabras normales. */
class OrdenDeCuerpoTest {

    @Test
    fun etapasDeLaMision() {
        assertEquals(OrdenDeCuerpo.Tipo.CONOCER, OrdenDeCuerpo.interpretar("conoce tu cuerpo")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.ACTUAL, OrdenDeCuerpo.interpretar("empieza tu primera misión")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.USAR, OrdenDeCuerpo.interpretar("usa tu cuerpo")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.CAMINAR, OrdenDeCuerpo.interpretar("aprende a caminar")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.CAMINAR, OrdenDeCuerpo.interpretar("practica caminar")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.INVENTAR, OrdenDeCuerpo.interpretar("inventa un movimiento nuevo")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.INVENTAR, OrdenDeCuerpo.interpretar("haz movimientos por tu cuenta")?.tipo)
    }

    @Test
    fun consultasDeterministas() {
        assertEquals(OrdenDeCuerpo.Tipo.CONSULTAR, OrdenDeCuerpo.interpretar("¿qué nivel tienes?")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.CONSULTAR, OrdenDeCuerpo.interpretar("¿en qué etapa estás?")?.tipo)
        assertEquals(OrdenDeCuerpo.Tipo.CONSULTAR, OrdenDeCuerpo.interpretar("¿cómo va tu cuerpo?")?.tipo)
    }

    @Test
    fun noSecuestraElGimnasioNiLasHabilidades() {
        assertNull(OrdenDeCuerpo.interpretar("entrena saltos 15"))
        assertNull(OrdenDeCuerpo.interpretar("ve al gimnasio"))
        assertNull(OrdenDeCuerpo.interpretar("entrena memoria"))
        assertNull(OrdenDeCuerpo.interpretar("lista tus habilidades"))
        assertNull(OrdenDeCuerpo.interpretar("hola"))
    }

    @Test
    fun motorDeEtapaMapeaAlMotorDelMundo() {
        assertEquals("conocer", OrdenDeCuerpo.motorDe(0))
        assertEquals("usar", OrdenDeCuerpo.motorDe(1))
        assertEquals("caminar", OrdenDeCuerpo.motorDe(2))
        assertEquals("inventar", OrdenDeCuerpo.motorDe(3))
        assertTrue(OrdenDeCuerpo.motorDe(99) == "inventar")
    }
}
