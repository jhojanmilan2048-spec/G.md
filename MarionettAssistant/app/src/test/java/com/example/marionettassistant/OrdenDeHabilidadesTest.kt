package com.example.marionettassistant

import com.example.marionettassistant.domain.habilidades.OrdenDeHabilidades
import com.example.marionettassistant.domain.habilidades.OrdenDeHabilidades.Accion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M4 — intérprete de habilidades: ancho pero conservador, sin robos. */
class OrdenDeHabilidadesTest {

    @Test
    fun entrenarDrills() {
        val m = OrdenDeHabilidades.interpretar("entrena memoria")
        assertEquals(Accion.ENTRENAR, m?.accion)
        assertEquals("memoria", m?.habilidad)

        val i = OrdenDeHabilidades.interpretar("practica tu identidad")
        assertEquals(Accion.ENTRENAR, i?.accion)
        assertEquals("identidad", i?.habilidad)
    }

    @Test
    fun noReclamaElCuerpo() {
        // Eso ya lo maneja OrdenDeEntrenamiento (gimnasio): aquí no.
        assertNull(OrdenDeHabilidades.interpretar("entrena saltos"))
        assertNull(OrdenDeHabilidades.interpretar("entrena sentadillas 15"))
        assertNull(OrdenDeHabilidades.interpretar("entrena correr 30 segundos"))
        assertNull(OrdenDeHabilidades.interpretar("entrena en el gimnasio"))
    }

    @Test
    fun crearCompuestaDesdePrimitivas() {
        val o = OrdenDeHabilidades.interpretar("crea una habilidad de memoria e identidad")
        assertEquals(Accion.CREAR_COMPUESTA, o?.accion)
        assertTrue(o!!.primitivas.contains("memoria"))
        assertTrue(o.primitivas.contains("identidad"))
    }

    @Test
    fun crearCodigoCuandoPideProgramar() {
        val o = OrdenDeHabilidades.interpretar("crea una habilidad en código para dibujar un patrón")
        assertEquals(Accion.CREAR_CODIGO, o?.accion)

        val o2 = OrdenDeHabilidades.interpretar("inventa una habilidad que me salude por las mañanas")
        assertEquals(Accion.CREAR_CODIGO, o2?.accion)
        assertTrue(o2?.nombre == null || o2.nombre!!.length >= 3)
    }

    @Test
    fun consultas() {
        assertEquals(Accion.LISTAR, OrdenDeHabilidades.interpretar("lista tus habilidades")?.accion)
        assertEquals(Accion.LISTAR, OrdenDeHabilidades.interpretar("¿cuáles son tus habilidades?")?.accion)
        assertEquals(Accion.APRENDIZAJE, OrdenDeHabilidades.interpretar("¿qué has aprendido?")?.accion)
        assertEquals(Accion.APRENDIZAJE, OrdenDeHabilidades.interpretar("¿quién eres hoy?")?.accion)
        assertEquals(Accion.APRENDIZAJE, OrdenDeHabilidades.interpretar("cuéntame tu identidad")?.accion)
    }

    @Test
    fun conservadorNoRobaMensajes() {
        assertNull(OrdenDeHabilidades.interpretar("hola"))
        assertNull(OrdenDeHabilidades.interpretar("¿qué hora es en París?"))
        assertNull(OrdenDeHabilidades.interpretar("el gimnasio de mi pueblo abre a las ocho y media")) // >12 palabras
        assertNull(OrdenDeHabilidades.interpretar("me gusta la memoria de mi teléfono nuevo"))
        assertNull(OrdenDeHabilidades.interpretar("aprende algo nuevo de la vida"))
    }

    @Test
    fun sufijoDeCodigoEsInstruccionDeSistema() {
        val s = OrdenDeHabilidades.sufijoParaCodigo("Dibujar")
        assertTrue(s.contains("```marionett-habilidad"))
        assertTrue(s.contains("Dibujar"))
        assertTrue(s.contains("no lo repitas"))
    }
}
