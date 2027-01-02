package com.example.marionettassistant

import com.example.marionettassistant.domain.vida.SegundoPlano
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** M45-r18 — el texto del MODO SEGUNDO PLANO es puro y honesto. */
class SegundoPlanoLogicaTest {

    @Test
    fun `la notificacion del bloque dice minutos meta y examen (r18)`() {
        // M45-r19: ahora con bloque N de 6 y estado de la meta.
        val t = SegundoPlano.texto(25, 100, 300, 9, 6)
        assertTrue("minutos del bloque", t.contains("25 min"))
        assertTrue("bloque N de la jornada", t.contains("bloque 3 de 6"))
        assertTrue("meta con faltante", t.contains("faltan 200 min"))
        assertTrue("cuenta del examen", t.contains("examen en 9 día"))
        assertTrue("título claro", SegundoPlano.titulo().contains("bloque"))
    }

    @Test
    fun `la barra sabe cuando la meta esta cumplida y es extra (r19)`() {
        val extra = SegundoPlano.texto(30, 350, 300, 9, 6)
        assertTrue(extra.contains("META CUMPLIDA"))
        assertTrue(extra.contains("esto es extra"))
        // 350 min = 7 bloques de 50 → el último de la jornada es el 6.
        assertTrue(extra.contains("bloque 6 de 6"))
    }

    @Test
    fun `el descanso se anuncia sin celular y con el arranque (r19)`() {
        val d = SegundoPlano.textoDescanso()
        assertTrue(d.contains("Descanso de 10 min"))
        assertTrue(d.contains("SIN celular"))
        assertTrue(d.contains("empecé a estudiar"))
        assertTrue(SegundoPlano.tituloDescanso().contains("descanso"))
    }

    @Test
    fun `bloqueActual deduce el numero honestamente (r19)`() {
        assertEquals(1, SegundoPlano.bloqueActual(0, 6))
        assertEquals(1, SegundoPlano.bloqueActual(49, 6))
        assertEquals(2, SegundoPlano.bloqueActual(50, 6))
        assertEquals(3, SegundoPlano.bloqueActual(100, 6))
        assertEquals(6, SegundoPlano.bloqueActual(350, 6))
    }

    @Test
    fun `el cierre desde la notificacion refleja la meta (r18)`() {
        val conMeta = SegundoPlano.textoCierre(50, 300, 300, 3)
        assertTrue(conMeta.contains("META DEL DÍA CUMPLIDA"))
        assertTrue(conMeta.contains("3 día"))
        assertTrue(conMeta.contains("Bloque cerrado: 50 min"))
        val sinMeta = SegundoPlano.textoCierre(50, 100, 300, 1)
        assertTrue(sinMeta.contains("faltan 200 min"))
        assertTrue(sinMeta.contains("Racha: 1 día"))
    }

    @Test
    fun `ids de notificacion sin colision con el worker (r18)`() {
        // El worker proactivo usa 1001 (r17): el bloque NO debe chocar.
        assertNotEquals(1001, SegundoPlano.NOTIFICACION_ID)
        assertTrue(SegundoPlano.ACCION_TERMINAR.isNotBlank())
        assertEquals("marionett_estudio_bg", SegundoPlano.CANAL_ID)
        assertTrue(SegundoPlano.NOTIFICACION_ID > 0)
    }
}
