package com.example.marionettassistant

import com.example.marionettassistant.domain.agent.Apps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A14.6 — «abre X» resuelve por etiqueta contra cualquier app instalada. */
class AppsTest {

    private val instalados = listOf(
        Apps.Instalado("Configuración", "com.android.settings"),
        Apps.Instalado("WhatsApp", "com.whatsapp"),
        Apps.Instalado("Mercado Libre", "com.mercadolibre"),
        Apps.Instalado("Google Drive", "com.google.android.apps.docs"),
    )

    @Test
    fun exactoConYSinAcentos() {
        assertEquals("com.whatsapp", Apps.resolver("whatsapp", instalados)?.paquete)
        assertEquals("com.android.settings", Apps.resolver("Configuración", instalados)?.paquete)
        assertEquals("com.android.settings", Apps.resolver("configuracion", instalados)?.paquete)
    }

    @Test
    fun porPrefijoYContenido() {
        assertEquals("com.mercadolibre", Apps.resolver("mercado", instalados)?.paquete)
        assertEquals("com.google.android.apps.docs", Apps.resolver("drive", instalados)?.paquete)
        assertEquals("com.android.settings", Apps.resolver("la app de ajustes", instalados)?.paquete)
    }

    @Test
    fun excluyeLoDeOtrosDetectores() {
        assertNull(Apps.resolver("el calendario", instalados))
        assertNull(Apps.resolver("tu mundo", instalados))
        assertNull(Apps.resolver("alarma", instalados))
        assertNull(Apps.resolver("", instalados))
        assertNull(Apps.resolver("app que no existe", instalados))
    }

    @Test
    fun candidatoDeFrase() {
        assertEquals("spotify", Apps.candidato("abre spotify"))
        assertEquals("spotify", Apps.candidato("abreme spotify por favor"))
        assertEquals("configuración", Apps.candidato("abre la configuración"))
        assertEquals("netflix", Apps.candidato("open netflix"))
        assertNull(Apps.candidato("apaga el wifi"))
        assertNull(Apps.candidato("¿qué es una app?"))
    }
}
