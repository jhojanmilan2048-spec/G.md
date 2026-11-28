package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * El detector por contenido (1.30): el pedido textual del usuario fue
 * «quiero que analice el archivo: si es un audio, lo organice en esa
 * categoría, igual para todo». Estas pruebas son espejo de las del
 * escritorio (contenido.test.mjs).
 */
class DetectorDeContenidoTest {

    private fun b(vararg v: Int) = ByteArray(v.size) { v[it].toByte() } + ByteArray(8)
    private fun t(s: String) = s.toByteArray(Charsets.ISO_8859_1)

    @Test
    fun `firmas de imagen`() {
        assertEquals(CategoriaArchivo.IMAGEN, DetectorDeContenido.detectar(b(0xFF, 0xD8, 0xFF, 0xE0), "dat"))
        assertEquals(CategoriaArchivo.IMAGEN, DetectorDeContenido.detectar(b(0x89, 0x50, 0x4E, 0x47), ""))
        assertEquals(CategoriaArchivo.IMAGEN, DetectorDeContenido.detectar(t("GIF89a xxxxxx"), "bin"))
        assertEquals(CategoriaArchivo.IMAGEN, DetectorDeContenido.detectar(t("RIFF____WEBPVP8 "), ""))
    }

    @Test
    fun `audio disfrazado o sin extension va a AUDIO`() {
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(t("ID3\u0004\u0000 etiqueta"), "txt"))
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(b(0xFF, 0xFB, 0x90, 0x00), ""))
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(t("RIFF____WAVEfmt "), "dat"))
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(t("OggS\u0000\u0002____"), ""))
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(t("fLaC\u0000\u0000\u0000\""), ""))
        assertEquals(CategoriaArchivo.AUDIO, DetectorDeContenido.detectar(t("____ftypM4A \u0000"), ""))
    }

    @Test
    fun `familia ftyp y matroska`() {
        assertEquals(CategoriaArchivo.VIDEO, DetectorDeContenido.detectar(t("____ftypisom____"), ""))
        assertEquals(CategoriaArchivo.IMAGEN, DetectorDeContenido.detectar(t("____ftypheic____"), ""))
        assertEquals(CategoriaArchivo.VIDEO, DetectorDeContenido.detectar(b(0x1A, 0x45, 0xDF, 0xA3), ""))
    }

    @Test
    fun `zip y sus disfraces`() {
        assertEquals(CategoriaArchivo.DOCUMENTO,
            DetectorDeContenido.detectar(t("PK\u0003\u0004____word/document.xml"), "zip"))
        assertEquals(CategoriaArchivo.DOCUMENTO,
            DetectorDeContenido.detectar(t("PK\u0003\u0004____xl/workbook.xml"), ""))
        assertEquals(CategoriaArchivo.INSTALADOR,
            DetectorDeContenido.detectar(t("PK\u0003\u0004____AndroidManifest.xml"), "zip"))
        assertEquals(CategoriaArchivo.COMPRIMIDO,
            DetectorDeContenido.detectar(t("PK\u0003\u0004____carpeta/cosa.bin"), ""))
    }

    @Test
    fun `ejecutables cfbf pdf svg y texto`() {
        assertEquals(CategoriaArchivo.INSTALADOR, DetectorDeContenido.detectar(t("MZ\u0090\u0000____"), ""))
        assertEquals(CategoriaArchivo.INSTALADOR, DetectorDeContenido.detectar(b(0xD0, 0xCF, 0x11, 0xE0), "msi"))
        assertEquals(CategoriaArchivo.DOCUMENTO, DetectorDeContenido.detectar(b(0xD0, 0xCF, 0x11, 0xE0), "doc"))
        assertEquals(CategoriaArchivo.DOCUMENTO, DetectorDeContenido.detectar(t("%PDF-1.7 ____"), "bin"))
        assertEquals(CategoriaArchivo.IMAGEN,
            DetectorDeContenido.detectar(t("<svg xmlns=\"http://www.w3.org/2000/svg\">"), ""))
        assertEquals(CategoriaArchivo.DOCUMENTO,
            DetectorDeContenido.detectar(t("Apuntes de clase: hola con acentos áé"), ""))
        assertNull(DetectorDeContenido.detectar(byteArrayOf(0, 1, 2, 3, 4, 5), ""))
    }

    @Test
    fun `categoriaReal el contenido manda y la extension es plan B`() {
        val archivo = ArchivoEscaneado("/d/x.pdf", "x.pdf", "pdf", 9, 0, "Download")
        assertEquals(CategoriaArchivo.AUDIO,
            ClasificadorArchivos.categoriaReal(archivo, t("ID3\u0004 contenido-mp3")))
        assertEquals(CategoriaArchivo.DOCUMENTO, ClasificadorArchivos.categoriaReal(archivo, null))
        val anonimo = ArchivoEscaneado("/d/x", "x", "", 9, 0, "Download")
        assertEquals(CategoriaArchivo.OTRO, ClasificadorArchivos.categoriaReal(anonimo, null))
    }

    @Test
    fun `el planificador archiva por contenido y lo confiesa`() {
        val ahora = 1_760_000_000_000L
        val enganoso = ArchivoEscaneado(
            "/alm/Download/cancion.txt", "cancion.txt", "txt", 9, ahora - 86_400_000L, "Download"
        )
        val plan = PlanificadorDeOrden.construir(
            archivos = listOf(enganoso),
            carpetasRaiz = emptyList(),
            paquetesInstalados = emptySet(),
            raizAlmacenamiento = "/alm",
            papeleraDelDia = "/alm/pap",
            ahoraMs = ahora,
            hasher = { "h" },
            lectorCabecera = { t("ID3\u0004\u0000 mp3-real") }
        )
        assertEquals(1, plan.acciones.size)
        assert(plan.acciones[0].destino.contains("/Audio/"))
        assert(plan.acciones[0].motivo.contains("detectado por contenido"))
    }
}
