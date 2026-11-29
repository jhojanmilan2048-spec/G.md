package com.example.marionettassistant

import com.example.marionettassistant.domain.cuerpo.Cuerpo
import org.junit.Assert.assertEquals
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
        assertEquals(Cuerpo.Etapa.CONOCER, Cuerpo.etapa(0))
        assertEquals(Cuerpo.Etapa.USAR, Cuerpo.etapa(1))
        assertEquals(Cuerpo.Etapa.CAMINAR, Cuerpo.etapa(2))
        assertEquals(Cuerpo.Etapa.INVENTAR, Cuerpo.etapa(3))
        assertEquals(Cuerpo.Etapa.CONOCER, Cuerpo.etapa(-1))
        assertEquals(Cuerpo.Etapa.CONOCER, Cuerpo.etapa(42))
        assertTrue(Cuerpo.nombreDe(0).contains("conocer"))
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
    fun posesDeReconocimientoYSaboresDeMision() {
        assertEquals(5, Cuerpo.POSES_CONOCER.size)
        assertTrue(Cuerpo.CAMINAR_SEGUNDOS_MISION in 5..300)
        assertTrue(Cuerpo.USAR_OBJETOS_MISION in 1..10)
        assertTrue(Cuerpo.SEGUNDOS_POR_NIVEL >= 10)
    }
}
