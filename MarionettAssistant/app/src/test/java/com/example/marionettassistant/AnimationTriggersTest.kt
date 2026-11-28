package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.AnimationTriggers
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Lanzar animaciones de más es peor que de menos: un avatar que saluda cuando
 * le pides la tarea se siente roto. Estas pruebas fijan la línea.
 */
class AnimationTriggersTest {

    // ── Saludos ───────────────────────────────────────────────────────

    @Test
    fun `un saludo corto cuenta`() {
        assertTrue(AnimationTriggers.esSaludo("hola"))
        assertTrue(AnimationTriggers.esSaludo("Hola!"))
        assertTrue(AnimationTriggers.esSaludo("¡Buenas tardes!"))
        assertTrue(AnimationTriggers.esSaludo("buenos dias"))
        assertTrue(AnimationTriggers.esSaludo("qué tal"))
    }

    @Test
    fun `una pregunta que empieza por hola no es un saludo`() {
        assertFalse(AnimationTriggers.esSaludo("hola, ¿me explicas la tarea?"))
        assertFalse(AnimationTriggers.esSaludo("hola, ¿cómo estás?"))
        assertFalse(AnimationTriggers.esSaludo("buenas, necesito ayuda con esto"))
    }

    @Test
    fun `un mensaje largo nunca es solo un saludo`() {
        assertFalse(
            AnimationTriggers.esSaludo(
                "hola, quería contarte que ayer estuve revisando el proyecto entero y encontré varias cosas"
            )
        )
    }

    @Test
    fun `una palabra que contiene hola no es un saludo`() {
        assertFalse(AnimationTriggers.esSaludo("hola123"))
        assertFalse(AnimationTriggers.esSaludo("deshola"))
    }

    @Test
    fun `textos vacios no disparan nada`() {
        assertFalse(AnimationTriggers.esSaludo(null))
        assertFalse(AnimationTriggers.esSaludo("   "))
        assertFalse(AnimationTriggers.esDespedida(null))
        assertFalse(AnimationTriggers.esExplicacion(null))
    }

    @Test
    fun `las despedidas se reconocen`() {
        assertTrue(AnimationTriggers.esDespedida("chau"))
        assertTrue(AnimationTriggers.esDespedida("hasta luego"))
        assertTrue(AnimationTriggers.esDespedida("adiós!"))
        assertFalse(AnimationTriggers.esDespedida("chau, ¿me pasas el archivo?"))
    }

    // ── Explicaciones ─────────────────────────────────────────────────

    @Test
    fun `una lista numerada de pasos es una explicacion`() {
        val respuesta = """
            Para configurarlo hacés así:
            1. Abrís Ajustes y buscás el apartado de red.
            2. Elegís la red nueva y ponés la contraseña.
            3. Guardás y esperás unos segundos a que conecte sola.
        """.trimIndent()
        assertTrue(AnimationTriggers.esExplicacion(respuesta))
    }

    @Test
    fun `una respuesta corta no dispara la explicacion`() {
        assertFalse(AnimationTriggers.esExplicacion("Sí, es correcto."))
    }

    @Test
    fun `una respuesta larga sin estructura tampoco`() {
        val relleno = "Estuve pensando en lo que me contaste y creo que tiene sentido. ".repeat(5)
        assertFalse(AnimationTriggers.esExplicacion(relleno))
    }

    @Test
    fun `los pasos explicados con palabras tambien cuentan`() {
        val respuesta = """
            El procedimiento tiene tres partes bien diferenciadas y conviene seguirlas en orden.
            Primero, revisá que el cable esté bien conectado en los dos extremos.
            Luego, probá encender el equipo y mirá si aparece la luz.
            Por último, contame qué ocurrió para saber si seguimos.
        """.trimIndent()
        assertTrue(AnimationTriggers.esExplicacion(respuesta))
    }
}
