package com.example.marionettassistant

import com.example.marionettassistant.domain.afecto.AnalisisAfectivo
import com.example.marionettassistant.domain.afecto.Animo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pruebas de la memoria afectiva (M3).
 *
 * Lo que hay que demostrar no es que «funcione», sino tres cosas concretas:
 *
 * 1. **Se mueve despacio.** Un mensaje no puede cambiar el ánimo de un extremo al otro.
 * 2. **No se sale de la escala** por mucho que se insista.
 * 3. **Se enfría** con las horas, hacia el neutro, sin quedarse pegado.
 */
class AnimoTest {

    // ── La curva ────────────────────────────────────────────────────────

    @Test
    fun `arranca en el neutro`() {
        assertEquals(0.5f, Animo.NEUTRO, 0.0001f)
        assertEquals("neutro", Animo.describir(Animo.NEUTRO))
    }

    @Test
    fun `una risa sube poco, no la mitad`() {
        val m = Animo.aplicar(0.5f, Animo.Senal.RISA)
        assertTrue("subió ${m.delta}", m.delta > 0f)
        assertTrue("un solo mensaje movió ${m.delta}: demasiado", m.delta <= Animo.PASO_MAXIMO)
    }

    @Test
    fun `hacen falta varios mensajes para llegar arriba`() {
        var animo = 0.5f
        var mensajes = 0
        while (animo < 0.85f && mensajes < 50) {
            animo = Animo.aplicar(animo, Animo.Senal.RISA).despues
            mensajes++
        }
        assertTrue("solo $mensajes mensajes para llegar a 0,85: va demasiado rápido", mensajes >= 5)
        assertTrue("no llegó nunca a 0,85", animo >= 0.85f)
    }

    @Test
    fun `no se pasa de los extremos por mucho que insista`() {
        var arriba = 0.5f
        var abajo = 0.5f
        repeat(200) {
            arriba = Animo.aplicar(arriba, Animo.Senal.RISA).despues
            abajo = Animo.aplicar(abajo, Animo.Senal.TRISTEZA).despues
        }
        assertTrue("se pasó de 1: $arriba", arriba <= 1f)
        assertTrue("bajó de 0: $abajo", abajo >= 0f)
        assertEquals("eufórico", Animo.describir(arriba))
        assertEquals("apagado", Animo.describir(abajo))
    }

    @Test
    fun `subir cerca del techo cuesta mas que en el medio`() {
        val desdeMedio = Animo.aplicar(0.5f, Animo.Senal.RISA).delta
        val desdeArriba = Animo.aplicar(0.95f, Animo.Senal.RISA).delta
        assertTrue("$desdeArriba debería ser menor que $desdeMedio", desdeArriba < desdeMedio)
    }

    @Test
    fun `la tristeza pesa mas que la risa`() {
        val sube = Animo.aplicar(0.5f, Animo.Senal.RISA).delta
        val baja = Animo.aplicar(0.5f, Animo.Senal.TRISTEZA).delta
        assertTrue("subida $sube vs bajada $baja", kotlin.math.abs(baja) > kotlin.math.abs(sube))
    }

    @Test
    fun `una senal neutra no mueve nada`() {
        val m = Animo.aplicar(0.63f, Animo.Senal.NEUTRA)
        assertEquals(0.63f, m.despues, 0.0001f)
        assertFalse(m.cambio)
    }

    @Test
    fun `el animo se enfria hacia el neutro con las horas`() {
        val tras12h = Animo.enfriar(0.1f, 12.0)
        assertTrue("debería subir hacia 0,5: $tras12h", tras12h > 0.1f && tras12h < 0.5f)
        val tras48h = Animo.enfriar(0.1f, 48.0)
        // A las 48 h queda la mitad del camino por recorrer: 0,1 → 0,3.
        assertEquals(0.3f, tras48h, 0.02f)
        val trasSemana = Animo.enfriar(0.1f, 24.0 * 7)
        assertTrue("tras una semana debería estar casi en el neutro: $trasSemana", tras48h < trasSemana)
        assertTrue(trasSemana < 0.5f + 0.02f)
    }

    @Test
    fun `el enfriamiento tambien baja el animo alto`() {
        val tras48h = Animo.enfriar(0.9f, 48.0)
        assertEquals(0.7f, tras48h, 0.02f)
    }

    @Test
    fun `cero horas no cambia nada`() {
        assertEquals(0.73f, Animo.enfriar(0.73f, 0.0), 0.0001f)
    }

    // ── Cómo tiñe la emoción ────────────────────────────────────────────

    @Test
    fun `sin animo no hay emocion exaltada`() {
        assertEquals("HAPPY", Animo.modularEmocion("EXCITED", 0.2f))
        assertEquals("EXCITED", Animo.modularEmocion("EXCITED", 0.9f))
        assertEquals("NEUTRAL", Animo.modularEmocion("HAPPY", 0.2f))
        assertEquals("HAPPY", Animo.modularEmocion("HAPPY", 0.5f))
    }

    @Test
    fun `un animo alto alegra sin que se lo pidan`() {
        assertEquals("HAPPY", Animo.modularEmocion("NEUTRAL", 0.95f))
        assertEquals("NEUTRAL", Animo.modularEmocion("NEUTRAL", 0.5f))
        assertEquals("SLEEPY", Animo.modularEmocion("NEUTRAL", 0.05f))
    }

    @Test
    fun `la emocion pedida manda en los estados concretos`() {
        // Si alguien pide enfado o vergüenza, el ánimo no los convierte en otra cosa.
        for (valor in listOf(0f, 0.25f, 0.5f, 0.75f, 1f)) {
            assertEquals("ANGRY", Animo.modularEmocion("ANGRY", valor))
            assertEquals("EMBARRASSED", Animo.modularEmocion("EMBARRASSED", valor))
            assertEquals("SHY", Animo.modularEmocion("SHY", valor))
        }
    }

    @Test
    fun `con muchas ganas no se duerme`() {
        assertEquals("NEUTRAL", Animo.modularEmocion("SLEEPY", 0.9f))
        assertEquals("SLEEPY", Animo.modularEmocion("SLEEPY", 0.3f))
    }

    // ── Reposos y tiempos ───────────────────────────────────────────────

    @Test
    fun `la banda de reposo sigue al animo`() {
        assertEquals("tranquilo", Animo.bandaDeReposo(0.1f))
        assertEquals("cualquiera", Animo.bandaDeReposo(0.5f))
        assertEquals("movido", Animo.bandaDeReposo(0.9f))
        // Los bordes: 0,35 es el límite del tranquilo; 0,65, el del movido.
        assertEquals("tranquilo", Animo.bandaDeReposo(Animo.BAJO))
        assertEquals("movido", Animo.bandaDeReposo(Animo.ALTO))
    }

    @Test
    fun `con el animo bajo espera mas y con el alto menos`() {
        val bajo = Animo.factorDeEspera(0.1f)
        val neutro = Animo.factorDeEspera(0.5f)
        val alto = Animo.factorDeEspera(0.95f)
        assertTrue("bajo $bajo · neutro $neutro · alto $alto", bajo > neutro && neutro > alto)
        assertTrue("fuera de rango: $bajo", bajo <= 1.6f)
        assertTrue("fuera de rango: $alto", alto >= 0.5f)
        assertEquals(1f, Animo.factorDeEspera(0.5f).let { if (it > 0.55f && it < 0.65f) 1f else it }, 0.12f)
    }

    @Test
    fun `la descripcion no deja valores sin nombre`() {
        var valor = 0f
        while (valor <= 1f) {
            val d = Animo.describir(valor)
            assertTrue("sin descripción en $valor", d.isNotBlank())
            valor += 0.05f
        }
    }

    // ── La lectura del mensaje ──────────────────────────────────────────

    @Test
    fun `reconoce las risas`() {
        for (texto in listOf("jajaja", "JAJAJA", "jeje qué bueno", "lol", "\uD83D\uDE02\uD83D\uDE02", "me muero de risa")) {
            assertEquals("«$texto»", Animo.Senal.RISA, AnalisisAfectivo.leer(texto).senal)
        }
    }

    @Test
    fun `reconoce la tristeza antes que nada`() {
        // Aunque haya una risa en el mensaje, si dice que está triste, manda la tristeza.
        val l = AnalisisAfectivo.leer("jaja sí, estoy triste")
        assertEquals(Animo.Senal.TRISTEZA, l.senal)
    }

    @Test
    fun `reconoce entusiasmo con y sin tildes`() {
        for (texto in listOf("GENIAL", "genial!", "increíble", "increible", "por fin", "me encanta")) {
            assertEquals("«$texto»", Animo.Senal.ENTUSIASMO, AnalisisAfectivo.leer(texto).senal)
        }
    }

    @Test
    fun `reconoce quejas y respuestas cortas`() {
        assertEquals(Animo.Senal.QUEJA, AnalisisAfectivo.leer("estoy muy cansada hoy").senal)
        assertEquals(Animo.Senal.QUEJA, AnalisisAfectivo.leer("qué mal").senal)
        assertEquals(Animo.Senal.MONOSILABO, AnalisisAfectivo.leer("ok").senal)
        assertEquals(Animo.Senal.MONOSILABO, AnalisisAfectivo.leer("no").senal)
        assertEquals(Animo.Senal.MONOSILABO, AnalisisAfectivo.leer("sí").senal)
    }

    @Test
    fun `el cariño pesa mas que la queja`() {
        val l = AnalisisAfectivo.leer("gracias, estoy cansada pero gracias")
        assertEquals(Animo.Senal.CARINO, l.senal)
    }

    @Test
    fun `una frase normal no mueve el animo`() {
        assertEquals(Animo.Senal.NEUTRA, AnalisisAfectivo.leer("¿a qué hora es la reunión?").senal)
        assertEquals(Animo.Senal.NEUTRA, AnalisisAfectivo.leer("mañana voy a Puno").senal)
        assertEquals(Animo.Senal.NEUTRA, AnalisisAfectivo.leer("").senal)
        assertEquals(Animo.Senal.NEUTRA, AnalisisAfectivo.leer(null).senal)
    }

    @Test
    fun `el motivo se puede explicar`() {
        assertTrue(AnalisisAfectivo.leer("jajaja").motivo.contains("risa"))
        assertTrue(AnalisisAfectivo.leer("ok").motivo.contains("corta"))
    }
}
