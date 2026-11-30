package com.example.marionettassistant

import com.example.marionettassistant.domain.cuerpo.Cuerpo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M5 — la progresión del cuerpo es real: sale de práctica medida, nunca de azar. */
class CuerpoTest {

    @Test
    fun nivelSaleDePracticaMedidaConTope() {
        assertEquals(1, Cuerpo.nivel(0))
        assertEquals(1, Cuerpo.nivel(59))
        assertEquals(2, Cuerpo.nivel(60))
        assertEquals(5, Cuerpo.nivel(240))
        assertEquals(10, Cuerpo.nivel(600))
        assertEquals(10, Cuerpo.nivel(100_000))
        assertEquals(1, Cuerpo.nivel(-3)) // basura → primera
    }

    @Test
    fun suavidadYVelocidadMejoranConElNivel() {
        val s1 = Cuerpo.suavidad(1)
        val s10 = Cuerpo.suavidad(10)
        assertEquals(0f, s1, 0.001f)
        assertEquals(1f, s10, 0.001f)
        assertTrue(Cuerpo.velocidad(1) < Cuerpo.velocidad(10))
        assertTrue(Cuerpo.velocidad(1) >= 0.8f && Cuerpo.velocidad(10) <= 1.3f)
        // fuera de rango no revienta
        assertTrue(Cuerpo.suavidad(0) == 0f && Cuerpo.suavidad(99) == 1f)
    }

    @Test
    fun etapasEnOrdenYFueraDeRangoCaeALaPrimera() {
        // M6.3: LO PRIMERO ES CAMINAR; conocer/usar/inventar después.
        assertEquals(Cuerpo.Etapa.CAMINAR, Cuerpo.etapa(0))
        assertEquals(Cuerpo.Etapa.CONOCER, Cuerpo.etapa(1))
        assertEquals(Cuerpo.Etapa.USAR, Cuerpo.etapa(2))
        assertEquals(Cuerpo.Etapa.INVENTAR, Cuerpo.etapa(3))
        assertEquals(Cuerpo.Etapa.CAMINAR, Cuerpo.etapa(-1))
        assertEquals(Cuerpo.Etapa.CAMINAR, Cuerpo.etapa(42))
        assertTrue(Cuerpo.nombreDe(0).contains("caminar"))
    }

    @Test
    fun componerMovimientoEsDeterministaYPuro() {
        val a = Cuerpo.componerMovimiento(0)
        val otra = Cuerpo.componerMovimiento(0)
        assertEquals(a, otra)                        // misma entrada → mismo movimiento
        assertTrue(a != Cuerpo.componerMovimiento(1)) // cada «inventa» sale distinto
        assertTrue(a.size in 3..5)
        assertTrue(a.all { it in Cuerpo.VOCABULARIO_MOVIMIENTOS })
        assertTrue(Cuerpo.componerMovimiento(-1).all { it in Cuerpo.VOCABULARIO_MOVIMIENTOS })
    }

    @Test
    fun etapaCorporalCreceSoloConPracticaReal() {
        assertEquals(0, Cuerpo.etapaCorporal(0))
        assertEquals(0, Cuerpo.etapaCorporal(59))
        assertEquals(1, Cuerpo.etapaCorporal(60))
        assertEquals(2, Cuerpo.etapaCorporal(180))
        assertEquals(3, Cuerpo.etapaCorporal(360))
        assertEquals(5, Cuerpo.etapaCorporal(900))
        assertEquals(5, Cuerpo.etapaCorporal(99999))
        assertEquals(0, Cuerpo.etapaCorporal(-7)) // basura → bebé
    }

    @Test
    fun dolorCuandoDeformaMasDeLoSeguro() {
        // Bebé: agacharse/sentarse lo deforman → dolor y la pose se rechaza.
        assertTrue(Cuerpo.deformaria("agacharse", 0))
        assertTrue(Cuerpo.deformaria("sentarse", 0))
        assertFalse(Cuerpo.deformaria("estirarse", 0))
        assertFalse(Cuerpo.deformaria("girar", 0))
        // Creciendo desbloquea las poses (la envolvente crece).
        assertFalse(Cuerpo.deformaria("agacharse", 2))
        assertTrue(Cuerpo.deformaria("sentarse", 2))
        assertFalse(Cuerpo.deformaria("sentarse", 3))
    }

    @Test
    fun alcanceYCaidasPorEtapa() {
        assertTrue(Cuerpo.noLlega("reloj", 0))
        assertTrue(Cuerpo.noLlega("lampara", 3))
        assertTrue(Cuerpo.noLlega("librero", 2))
        assertFalse(Cuerpo.noLlega("reloj", 4))
        assertFalse(Cuerpo.noLlega("puerta", 2))
        assertFalse(Cuerpo.noLlega("alfombra", 0))
        assertEquals(12, Cuerpo.intervaloCaida(2))
        assertEquals(25, Cuerpo.intervaloCaida(3))
        assertNull(Cuerpo.intervaloCaida(4))
        assertNull(Cuerpo.intervaloCaida(0))
        assertNull(Cuerpo.intervaloCaida(5))
    }

    @Test
    fun posturaHumanaSiempreYVelocidadProgresiva() {
        // M6.3: NUNCA se achata ni se inclina — la progresión es la velocidad.
        assertEquals(1f, Cuerpo.escalaEtapa(0), 0.001f)
        assertEquals(1f, Cuerpo.escalaEtapa(3), 0.001f)
        assertEquals(1f, Cuerpo.escalaEtapa(5), 0.001f)
        assertEquals(0f, Cuerpo.inclinacionEtapa(0), 0.001f)
        assertEquals(0f, Cuerpo.inclinacionEtapa(5), 0.001f)
        // Caminata humana desde el etapa 0 (no arrastre) → corre al final.
        assertTrue(Cuerpo.velocidadEtapa(0) >= 0.7f)
        assertTrue(Cuerpo.velocidadEtapa(0) < Cuerpo.velocidadEtapa(5))
        assertTrue(Cuerpo.velocidadEtapa(5) <= 2f)
        // Etapa corporal 0 se llama «caminar», no «arrastrarse».
        assertTrue(Cuerpo.nombreEtapaCorporal(0).contains("caminar"))
        assertFalse(Cuerpo.nombreEtapaCorporal(0).contains("arrastr"))
    }

    @Test
    fun posesDeReconocimientoYSaboresDeMision() {
        assertEquals(5, Cuerpo.POSES_CONOCER.size)
        assertTrue(Cuerpo.CAMINAR_SEGUNDOS_MISION in 5..300)
        assertTrue(Cuerpo.USAR_OBJETOS_MISION in 1..10)
        assertTrue(Cuerpo.SEGUNDOS_POR_NIVEL >= 10)
    }
}
