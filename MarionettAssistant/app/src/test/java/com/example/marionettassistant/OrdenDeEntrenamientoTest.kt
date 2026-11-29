package com.example.marionettassistant

import com.example.marionettassistant.domain.entrenamiento.OrdenDeEntrenamiento
import com.example.marionettassistant.domain.entrenamiento.OrdenDeEntrenamiento.Accion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** M2/M3 — gimnasio: reconocimiento ancho pero conservador, sin robos. */
class OrdenDeEntrenamientoTest {

    @Test
    fun empezarConTiposYNumeros() {
        val o1 = OrdenDeEntrenamiento.interpretar("entrena saltos")
        assertEquals(Accion.EMPEZAR, o1?.accion)
        assertEquals("saltos", o1?.tipo)
        assertNull(o1?.meta)

        val o2 = OrdenDeEntrenamiento.interpretar("entrena sentadillas 15")
        assertEquals("sentadillas", o2?.tipo)
        assertEquals(15, o2?.meta)

        val o3 = OrdenDeEntrenamiento.interpretar("entrena correr 30 segundos")
        assertEquals("correr", o3?.tipo)
        assertEquals(30, o3?.meta)

        val o4 = OrdenDeEntrenamiento.interpretar("corre 25 seg")
        assertEquals("correr", o4?.tipo)
        assertEquals(25, o4?.meta)
    }

    @Test
    fun empezarSinTipoEllaElige() {
        // M3 — libertad: «ve al gimnasio» llega sin tipo y la elige ella.
        for (f in listOf("ve al gimnasio", "vete al gimnasio", "anda al gimnasio", "ir al gimnasio")) {
            val o = OrdenDeEntrenamiento.interpretar(f)
            assertEquals(f, Accion.EMPEZAR, o?.accion)
            assertNull(f, o?.tipo)
        }
        val solo = OrdenDeEntrenamiento.interpretar("entrena")
        assertEquals(Accion.EMPEZAR, solo?.accion)
        assertNull(solo?.tipo)
    }

    @Test
    fun pararLaMision() {
        for (f in listOf(
            "para de entrenar", "para el entrenamiento", "detente de entrenar",
            "basta de entrenar", "descansa", "sal del gimnasio", "termina el entrenamiento"
        )) {
            val o = OrdenDeEntrenamiento.interpretar(f)
            assertEquals(f, Accion.PARAR, o?.accion)
        }
    }

    @Test
    fun consultasDeDiarioYXp() {
        for (f in listOf(
            "muéstrame tu diario", "enséñame tu diario", "dime tu diario",
            "cuéntame tu diario de entrenamiento", "qué entrenaste hoy"
        )) {
            assertEquals(f, Accion.DIARIO, OrdenDeEntrenamiento.interpretar(f)?.accion)
        }
        for (f in listOf(
            "¿cuánto XP tienes?", "cuantos puntos llevas", "cuántos puntos tienes",
            "cuanto xp llevas"
        )) {
            assertEquals(f, Accion.XP, OrdenDeEntrenamiento.interpretar(f)?.accion)
        }
    }

    @Test
    fun conservadorNoRobaMensajes() {
        assertNull(OrdenDeEntrenamiento.interpretar("corre rápido"))           // «corre» solo con número
        assertNull(OrdenDeEntrenamiento.interpretar("entrena tu mente"))       // tipo desconocido
        assertNull(OrdenDeEntrenamiento.interpretar("haz flexiones"))          // no soportado
        assertNull(OrdenDeEntrenamiento.interpretar("enseña tu diario de eso que me hablaste ayer"))
        assertNull(OrdenDeEntrenamiento.interpretar("el gimnasio de mi pueblo abre a las ocho")) // >8 palabras
        assertNull(OrdenDeEntrenamiento.interpretar("hola"))
        assertNull(OrdenDeEntrenamiento.interpretar("¿cuántos días faltan para el examen?"))
    }

    @Test
    fun losTiposCoincidenConElMotor() {
        // Claves idénticas a MISIONES de js/mundo_juego.js.
        assertEquals(setOf("saltos", "sentadillas", "correr"), OrdenDeEntrenamiento.TIPOS)
    }
}
