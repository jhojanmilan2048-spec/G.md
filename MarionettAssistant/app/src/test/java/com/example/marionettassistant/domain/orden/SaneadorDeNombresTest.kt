package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SaneadorDeNombresTest {

    @Test
    fun `una propuesta limpia pasa con su extension`() {
        assertEquals(
            "Recibo_Luz_Octubre_2026.pdf",
            SaneadorDeNombres.sanear("Recibo_Luz_Octubre_2026", "pdf")
        )
    }

    @Test
    fun `quita comillas espacios y la extension inventada`() {
        assertEquals(
            "Contrato_de_alquiler.pdf",
            SaneadorDeNombres.sanear("  \"Contrato de alquiler.docx\"  ", "pdf")
        )
    }

    @Test
    fun `solo primera linea y sin vinetas`() {
        // Las vocales acentuadas son válidas en nombres de archivo Android;
        // el saneador las conserva.
        assertEquals(
            "Apuntes_de_Cálculo.txt",
            SaneadorDeNombres.sanear("- Apuntes de Cálculo\n- otra cosa\n", "txt")
        )
    }

    @Test
    fun `los caracteres peligrosos no sobreviven`() {
        val saneado = SaneadorDeNombres.sanear("../../etc/passwd", "txt")
        // La ruta se desarma: ni barras ni puntos dobles.
        if (saneado != null) {
            assert(!saneado.contains('/'))
            assert(!saneado.contains(".."))
        }
    }

    @Test
    fun `los nombres genericos se rechazan`() {
        assertNull(SaneadorDeNombres.sanear("documento", "pdf"))
        assertNull(SaneadorDeNombres.sanear("  Imagen  ", "jpg"))
        assertNull(SaneadorDeNombres.sanear("untitled", "txt"))
    }

    @Test
    fun `un numero pelado o algo minusculo se rechaza`() {
        assertNull(SaneadorDeNombres.sanear("20261031", "pdf"))
        assertNull(SaneadorDeNombres.sanear("ab", "pdf"))
        assertNull(SaneadorDeNombres.sanear("", "pdf"))
    }

    @Test
    fun `se recorta a 60 y conserva la extension`() {
        val largo = "Informe_" + "muy_".repeat(30) + "largo"
        val saneado = SaneadorDeNombres.sanear(largo, "pdf")!!
        assert(saneado.length <= 64) // 60 de base + ".pdf"
        assert(saneado.endsWith(".pdf"))
    }
}
