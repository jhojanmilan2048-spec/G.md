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
        val t = SegundoPlano.texto(25, 300, 9)
        assertTrue("minutos del bloque", t.contains("25 min"))
        assertTrue("meta del día", t.contains("Meta del día"))
        assertTrue("cuenta del examen", t.contains("examen en 9 día"))
        assertTrue("título claro", SegundoPlano.titulo().contains("bloque"))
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
