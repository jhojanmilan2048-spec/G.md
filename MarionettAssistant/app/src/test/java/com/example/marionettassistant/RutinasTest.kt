package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.Rutinas
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Las rutinas de ejemplo tienen que poder leerse aunque el archivo venga mal: una
 * rutina rota no debe dejar la app sin avatar.
 */
class RutinasTest {

    private val jsonValido = """
        {
          "presentate": { "titulo": "Presentarse", "pasos": [
             { "accion": "emocion", "nombre": "HAPPY" },
             { "accion": "gesto", "nombre": "saludar" } ] },
          "celebracion": { "titulo": "Celebración", "pasos": [
             { "accion": "baile", "estilo": "fiesta" } ] }
        }
    """.trimIndent()

    @Test
    fun `lee las rutinas del archivo`() {
        val rutinas = Rutinas.leer(jsonValido)
        assertEquals(2, rutinas.size)
        val presentate = rutinas.first { it.clave == "presentate" }
        assertEquals("Presentarse", presentate.titulo)
        assertEquals(2, presentate.pasos.size)
    }

    @Test
    fun `los pasos quedan en el JSON que espera el motor`() {
        val rutina = Rutinas.leer(jsonValido).first { it.clave == "presentate" }
        val pasos = Rutinas.pasosComoJson(rutina)
        assertTrue(pasos.startsWith("["))
        assertTrue(pasos.contains("\"emocion\""))
        assertTrue(pasos.contains("\"saludar\""))
        // Tiene que ser JSON válido, no una concatenación a ojo.
        org.json.JSONArray(pasos)
    }

    @Test
    fun `un archivo roto no rompe la app`() {
        assertTrue(Rutinas.leer("{no es json").isEmpty())
        assertTrue(Rutinas.leer(null).isEmpty())
        assertTrue(Rutinas.leer("").isEmpty())
    }

    @Test
    fun `una rutina sin pasos se descarta`() {
        val sinPasos = """{"vacia":{"titulo":"Vacía","pasos":[]}}"""
        assertTrue(Rutinas.leer(sinPasos).isEmpty())
    }

    @Test
    fun `busca por clave o por titulo, sin acentos`() {
        val rutinas = Rutinas.leer(jsonValido)
        assertNotNull(Rutinas.buscar(rutinas, "presentate"))
        assertNotNull(Rutinas.buscar(rutinas, "Presentarse"))
        assertNotNull(Rutinas.buscar(rutinas, "celebracion"))
        assertNotNull(Rutinas.buscar(rutinas, "CELEBRACIÓN"))
        assertNull(Rutinas.buscar(rutinas, "hacer un sandwich"))
        assertNull(Rutinas.buscar(rutinas, ""))
    }
}
