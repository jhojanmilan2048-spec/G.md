package com.example.marionettassistant.domain.orden

import com.example.marionettassistant.domain.orden.OrdenCommandPolicy.Orden
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class OrdenCommandPolicyTest {

    @Test
    fun `ordenes directas de ordenar`() {
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("ordena mis archivos"))
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("Marionett, organiza las descargas por favor"))
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("limpia mi almacenamiento"))
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("¡acomodá mis carpetas!"))
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("ordena el teléfono"))
    }

    @Test
    fun `hablar de archivos sin imperativo no dispara nada`() {
        assertNull(OrdenCommandPolicy.interpretar("mis archivos están ordenados"))
        assertNull(OrdenCommandPolicy.interpretar("¿dónde quedó el archivo que descargué?"))
        assertNull(OrdenCommandPolicy.interpretar("tengo muchas descargas"))
    }

    @Test
    fun `ordenar sin objeto de archivos tampoco`() {
        // «ordena» a secas puede ser cualquier cosa (una lista, ideas…).
        assertNull(OrdenCommandPolicy.interpretar("ordena mis ideas"))
        assertNull(OrdenCommandPolicy.interpretar("limpia el historial"))
    }

    @Test
    fun `deshacer y papelera`() {
        assertEquals(Orden.DESHACER, OrdenCommandPolicy.interpretar("deshaz el orden de archivos"))
        assertEquals(Orden.DESHACER, OrdenCommandPolicy.interpretar("deshacer el último ordenado"))
        assertEquals(Orden.DESHACER, OrdenCommandPolicy.interpretar("restaura mis archivos"))
        assertEquals(Orden.VACIAR_PAPELERA, OrdenCommandPolicy.interpretar("vacía la papelera"))
        assertEquals(Orden.ESTADO, OrdenCommandPolicy.interpretar("¿qué hay en la papelera?"))
    }

    @Test
    fun `mayusculas tildes y signos no cambian el resultado`() {
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("¡¡ORDENA MIS ARCHIVOS!!"))
        assertEquals(Orden.ORDENAR, OrdenCommandPolicy.interpretar("Ordená mis descargas."))
    }

    // ── «¿Dónde pusiste X?» (1.30) ───────────────────────────────────────

    @Test
    fun `consultaUbicacion detecta sus formas y conserva los puntos`() {
        assertEquals("recibo.pdf", OrdenCommandPolicy.consultaUbicacion("¿Dónde pusiste recibo.pdf?"))
        assertEquals("recibo.pdf", OrdenCommandPolicy.consultaUbicacion("dónde está el recibo.pdf"))
        assertEquals("cancion de thalia", OrdenCommandPolicy.consultaUbicacion("donde quedó la canción de Thalía"))
        assertEquals("boleta de luz", OrdenCommandPolicy.consultaUbicacion("¿dónde guardaste mi boleta de luz?"))
        assertEquals("captura.png", OrdenCommandPolicy.consultaUbicacion("búscame el archivo captura.png"))
        assertEquals("contrato", OrdenCommandPolicy.consultaUbicacion("ubica el documento llamado contrato"))
    }

    @Test
    fun `consultaUbicacion no confunde otras frases`() {
        assertNull(OrdenCommandPolicy.consultaUbicacion("ordena mis archivos"))
        assertNull(OrdenCommandPolicy.consultaUbicacion("¿dónde está?"))
        assertNull(OrdenCommandPolicy.consultaUbicacion("¿dónde estás tú?"))
        assertNull(OrdenCommandPolicy.consultaUbicacion("hola, ¿cómo estás?"))
    }
}
