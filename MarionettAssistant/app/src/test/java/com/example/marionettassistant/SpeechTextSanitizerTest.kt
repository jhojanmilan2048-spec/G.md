package com.example.marionettassistant

import com.example.marionettassistant.ui.chat.SpeechTextSanitizer
import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechTextSanitizerTest {

    @Test
    fun eliminaLaSeccionDeFuentesYNoLeeSusUrls() {
        val texto = "Respuesta útil【1】.\n\n" +
            "Fuentes consultadas:\n• Fuente oficial — https://example.org/guia"

        assertEquals(
            "Respuesta útil. Las fuentes están en el chat.",
            SpeechTextSanitizer.paraVoz(texto)
        )
    }

    @Test
    fun conservaElTituloDeUnEnlaceMarkdownPeroNoSuUrl() {
        assertEquals(
            "Consulta el manual. Las fuentes están en el chat.",
            SpeechTextSanitizer.paraVoz("Consulta [el manual](https://example.org/manual).")
        )
    }

    @Test
    fun eliminaUrlsEnLineaSinCambiarLaProsaRestante() {
        assertEquals(
            "Visita para leer más. Las fuentes están en el chat.",
            SpeechTextSanitizer.paraVoz("Visita https://example.org para leer más.")
        )
    }

    @Test
    fun anunciaFuentesSiNoHayTextoNarrable() {
        assertEquals(
            "Las fuentes están en el chat.",
            SpeechTextSanitizer.paraVoz("Fuentes consultadas:\n• Fuente — https://example.org")
        )
    }

    @Test
    fun dejaIgualUnaRespuestaSinEnlacesNiFuentes() {
        assertEquals(
            "Hola, ¿cómo estás?",
            SpeechTextSanitizer.paraVoz("Hola, ¿cómo estás?")
        )
    }
}
