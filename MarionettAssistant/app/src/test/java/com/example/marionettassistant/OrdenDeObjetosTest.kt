package com.example.marionettassistant

import com.example.marionettassistant.domain.cuerpo.OrdenDeObjetos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M5 — la voz interactúa con SU cuarto (y no secuestra otros comandos). */
class OrdenDeObjetosTest {

    @Test
    fun ordenesDeVozComunes() {
        val puerta = OrdenDeObjetos.interpretar("abre la puerta")
        assertEquals("abrir", puerta?.accion)
        assertEquals("puerta", puerta?.objeto)

        val cama = OrdenDeObjetos.interpretar("siéntate en la cama")
        assertEquals("usar", cama?.accion)
        assertEquals("cama", cama?.objeto)

        val lamp = OrdenDeObjetos.interpretar("enciende la lámpara")
        assertEquals("encender", lamp?.accion)
        assertEquals("lampara", lamp?.objeto) // sin tildes tras normalizar

        val reloj = OrdenDeObjetos.interpretar("mira el reloj")
        assertEquals("mirar", reloj?.accion)
        assertEquals("reloj", reloj?.objeto)
    }

    @Test
    fun alcanceCuartoCompletoMasLaCalle() {
        val esperados = listOf(
            "puerta", "ventana", "calle", "cama", "escritorio", "silla",
            "librero", "lampara", "espejo", "alfombra", "reloj", "planta", "gimnasio"
        )
        for (obj in esperados) {
            val r = OrdenDeObjetos.interpretar("toca $obj")
            assertEquals("objeto sin cubrir: $obj", obj, r?.objeto)
        }
    }

    @Test
    fun noSecuestraOtrosComandos() {
        assertNull(OrdenDeObjetos.interpretar("¿qué has aprendido?"))
        assertNull(OrdenDeObjetos.interpretar("entrena memoria"))
        assertNull(OrdenDeObjetos.interpretar("¿cuánto XP tienes?"))
        assertNull(OrdenDeObjetos.interpretar("hola, ¿cómo estás?"))
    }

    @Test
    fun accionPorDefectoEsUsarElObjeto() {
        val solo = OrdenDeObjetos.interpretar("la espejo")
        assertTrue(solo != null)
        assertEquals("usar", solo?.accion)
        assertEquals("espejo", solo?.objeto)
    }
}
