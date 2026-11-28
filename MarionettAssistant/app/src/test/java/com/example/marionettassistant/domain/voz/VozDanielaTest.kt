package com.example.marionettassistant.domain.voz

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * v1.31 — La voz de Daniela: guardianes de la parte pura.
 *  - URL y SHA-256 PINEADOS (release oficial tts-models de k2-fsa);
 *  - el desempacado no se deja colar rutas malignas (ni «..», ni /);
 *  - las órdenes de chat no chocan con las del micrófono/escucha;
 *  - lo hablado se limpia (gestos, URLs, markdown).
 */
class VozDanielaTest {

    // ─── URLs pineadas ────────────────────────────────────────────────

    @Test
    fun `el modelo viene del release oficial de k2-fsa y esta pineado`() {
        assertTrue(VozDanielaModelo.URL_MODELO.startsWith(
            "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/"))
        assertTrue(VozDanielaModelo.URL_MODELO.endsWith("vits-piper-es_AR-daniela-high.tar.bz2"))
        // SHA calculado por nosotros sobre el archivo OFICIAL descargado
        // (115 562 134 bytes). El primer pineado venía de un espejo y estaba
        // mal: rechazó dos descargas perfectas en el teléfono del usuario.
        assertEquals(
            "71cbf6b7f646ab74f3c51336151abef41e6c54467ac929ffdb19ed706a07dd7b",
            VozDanielaModelo.SHA256_MODELO,
        )
    }

    @Test
    fun `los archivos obligatorios cubren onnx tokens y espeak`() {
        val obligatorios = VozDanielaModelo.ARCHIVOS_OBLIGATORIOS.joinToString()
        assertTrue(obligatorios.contains(".onnx"))
        assertTrue(obligatorios.contains("tokens.txt"))
        assertTrue(obligatorios.contains("espeak-ng-data"))
    }

    // ─── Seguridad del tar ────────────────────────────────────────────

    @Test
    fun `entradas legitimas del paquete pasan`() {
        assertTrue(VozDanielaModelo.esEntradaSegura(
            "vits-piper-es_AR-daniela-high/es_AR-daniela-high.onnx"))
        assertTrue(VozDanielaModelo.esEntradaSegura(
            "vits-piper-es_AR-daniela-high/espeak-ng-data/phontab"))
        assertTrue(VozDanielaModelo.esEntradaSegura("vits-piper-es_AR-daniela-high"))
        assertTrue(VozDanielaModelo.esEntradaSegura(
            "./vits-piper-es_AR-daniela-high/tokens.txt"))
    }

    @Test
    fun `entradas malignas NO pasan jamas`() {
        assertFalse(VozDanielaModelo.esEntradaSegura("../../../data/app/pwned.so"))
        assertFalse(VozDanielaModelo.esEntradaSegura("/etc/passwd"))
        assertFalse(VozDanielaModelo.esEntradaSegura(
            "vits-piper-es_AR-daniela-high/../otra/cosa"))
        assertFalse(VozDanielaModelo.esEntradaSegura("otro-paquete/archivo.onnx"))
        assertFalse(VozDanielaModelo.esEntradaSegura(""))
    }

    // ─── Órdenes ──────────────────────────────────────────────────────

    @Test
    fun `ordenes de la voz en todas sus formas`() {
        assertEquals(VozDanielaComandos.Orden.INSTALAR,
            VozDanielaComandos.interpretar("instala tu voz"))
        assertEquals(VozDanielaComandos.Orden.INSTALAR,
            VozDanielaComandos.interpretar("Instálame tu voz nueva"))
        assertEquals(VozDanielaComandos.Orden.INSTALAR,
            VozDanielaComandos.interpretar("descarga tu voz de daniela"))
        assertEquals(VozDanielaComandos.Orden.USAR_DANIELA,
            VozDanielaComandos.interpretar("usa tu voz nueva"))
        assertEquals(VozDanielaComandos.Orden.USAR_DANIELA,
            VozDanielaComandos.interpretar("habla como daniela"))
        assertEquals(VozDanielaComandos.Orden.USAR_SISTEMA,
            VozDanielaComandos.interpretar("usa la voz del sistema"))
        assertEquals(VozDanielaComandos.Orden.USAR_SISTEMA,
            VozDanielaComandos.interpretar("usa tu voz de siempre"))
        assertEquals(VozDanielaComandos.Orden.PROBAR,
            VozDanielaComandos.interpretar("prueba tu voz"))
        assertEquals(VozDanielaComandos.Orden.ESTADO,
            VozDanielaComandos.interpretar("¿qué voz usas?"))
    }

    @Test
    fun `lo ajeno sigue de largo hacia el modelo`() {
        assertNull(VozDanielaComandos.interpretar("ponme una alarma a las 8"))
        assertNull(VozDanielaComandos.interpretar("hablame de tu dia"))
        assertNull(VozDanielaComandos.interpretar("sube el volumen"))
        assertNull(VozDanielaComandos.interpretar("usa tu memoria"))
        assertNull(VozDanielaComandos.interpretar("instala whatsapp"))
    }

    // ─── Limpieza de lo hablado ───────────────────────────────────────

    @Test
    fun `los gestos se actuan no se recitan`() {
        val t = VozDanielaModelo.limpiarParaDaniela(
            "N-no lo hice por ti. *se cruza de brazos* ¿Ya?")
        assertFalse(t.contains("*"))
        assertFalse(t.contains("se cruza de brazos"))
        assertTrue(t.contains("N-no lo hice por ti"))
    }

    @Test
    fun `las URLs no se deletrean`() {
        val t = VozDanielaModelo.limpiarParaDaniela("Mira https://github.com/k2-fsa/sherpa-onnx ya")
        assertFalse(t.contains("http"))
        assertTrue(t.contains("el enlace que te escribí"))
    }

    @Test
    fun `markdown fuera y espacios compactados`() {
        val t = VozDanielaModelo.limpiarParaDaniela("**Hola**   `código`   # título")
        assertFalse(t.contains("*"))
        assertFalse(t.contains("`"))
        assertFalse(t.contains("#"))
    }

    // ------------------------------------------------------------------
    // v1.31.2 — conversión a PCM 16 bits (lección de campo: FLOAT mudo)
    // ------------------------------------------------------------------

    @Test
    fun `aPcm16 convierte el rango normal con la escala correcta`() {
        val pcm = VozDanielaModelo.aPcm16(floatArrayOf(0f, 0.5f, -0.5f, 1f, -1f))
        assertEquals(0, pcm[0].toInt())
        assertEquals(16383, pcm[1].toInt())
        assertEquals(-16383, pcm[2].toInt())
        assertEquals(32767, pcm[3].toInt())
        assertEquals(-32767, pcm[4].toInt())
    }

    @Test
    fun `aPcm16 recorta los picos fuera de rango sin desbordar`() {
        val pcm = VozDanielaModelo.aPcm16(floatArrayOf(1.7f, -2.3f, 100f, -100f))
        assertEquals(Short.MAX_VALUE, pcm[0])
        assertEquals(Short.MIN_VALUE, pcm[1])
        assertEquals(Short.MAX_VALUE, pcm[2])
        assertEquals(Short.MIN_VALUE, pcm[3])
    }

    @Test
    fun `aPcm16 con entrada vacia devuelve vacio`() {
        assertEquals(0, VozDanielaModelo.aPcm16(floatArrayOf()).size)
    }

    // ------------------------------------------------------------------
    // v1.31.4 — drenaje (lección de campo: «solo habla la mitad»)
    // ------------------------------------------------------------------

    @Test
    fun `topeDrenajeMs cubre la duracion real mas la gracia`() {
        // 22050 frames a 22050 Hz = 1 s de audio → 1000 + 3000 de gracia.
        assertEquals(4000L, VozDanielaModelo.topeDrenajeMs(22050L, 22050))
        // 10 s de audio.
        assertEquals(13000L, VozDanielaModelo.topeDrenajeMs(220500L, 22050))
    }

    @Test
    fun `topeDrenajeMs no se rompe con entradas absurdas`() {
        assertEquals(3000L, VozDanielaModelo.topeDrenajeMs(0L, 22050))
        assertEquals(3000L, VozDanielaModelo.topeDrenajeMs(1000L, 0))
        assertEquals(3000L, VozDanielaModelo.topeDrenajeMs(-5L, 22050))
    }

    // ------------------------------------------------------------------
    // v1.31.5 — tubería por frases (lección de campo: latencia y huecos)
    // ------------------------------------------------------------------

    @Test
    fun `partirEnFrases separa por puntuacion fuerte`() {
        val frases = VozDanielaModelo.partirEnFrases(
            "Probando, probando. Soy Marionett con mi voz de verdad. ¿Qué tal suena?"
        )
        assertEquals(3, frases.size)
        assertEquals("Probando, probando.", frases[0])
        assertEquals("Soy Marionett con mi voz de verdad.", frases[1])
        assertEquals("¿Qué tal suena?", frases[2])
    }

    @Test
    fun `partirEnFrases trocea frases kilometricas sin pasarse del tope`() {
        val larga = (1..40).joinToString(", ") { "palabra$it" } + "."
        val frases = VozDanielaModelo.partirEnFrases(larga, tope = 100)
        assertTrue(frases.size > 1)
        assertTrue(frases.all { it.length <= 100 })
        // No se pierde ni una palabra.
        val reunido = frases.joinToString(" ")
        for (i in 1..40) assertTrue("falta palabra$i", reunido.contains("palabra$i"))
    }

    @Test
    fun `partirEnFrases pega las migajas a la frase anterior`() {
        val frases = VozDanielaModelo.partirEnFrases("Claro que puedo. Sí.")
        // «Sí.» tiene 3 letras, va sola; una migaja de 2 o menos se pega.
        val conMigaja = VozDanielaModelo.partirEnFrases("Vale. ¡!")
        assertEquals(1, conMigaja.size)
        assertEquals(2, frases.size)
    }

    @Test
    fun `partirEnFrases con texto vacio devuelve lista vacia`() {
        assertTrue(VozDanielaModelo.partirEnFrases("").isEmpty())
        assertTrue(VozDanielaModelo.partirEnFrases("   ").isEmpty())
    }
}
