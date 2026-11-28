package com.example.marionettassistant

import com.example.marionettassistant.service.WhatsAppSendDiagnostics
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * El diagnóstico distingue «nadie atendió el mensaje» de «se intentó y falló una
 * comprobación». Esa diferencia es la que permite saber si el problema está en el
 * servicio de Accesibilidad del fabricante o en la interfaz de WhatsApp.
 */
class WhatsAppSendDiagnosticsTest {

    @Test
    fun `una etapa sin servicio indica que nadie atendio el mensaje`() {
        assertTrue(WhatsAppSendDiagnostics.stalledBeforeService(WhatsAppSendDiagnostics.WORKER_STARTED))
        assertTrue(WhatsAppSendDiagnostics.stalledBeforeService(WhatsAppSendDiagnostics.SERVICE_TIMEOUT))
        assertTrue(WhatsAppSendDiagnostics.stalledBeforeService(WhatsAppSendDiagnostics.WA_OPEN_REQUESTED))
        assertFalse(WhatsAppSendDiagnostics.reachedService(WhatsAppSendDiagnostics.WORKER_STARTED))
    }

    @Test
    fun `una etapa del servicio demuestra que si reacciono`() {
        assertTrue(WhatsAppSendDiagnostics.reachedService(WhatsAppSendDiagnostics.SERVICE_CLAIMED))
        assertTrue(WhatsAppSendDiagnostics.reachedService(WhatsAppSendDiagnostics.TITLE_OK))
        assertTrue(WhatsAppSendDiagnostics.reachedService(WhatsAppSendDiagnostics.CLICK_OK))
        assertFalse(WhatsAppSendDiagnostics.stalledBeforeService(WhatsAppSendDiagnostics.SERVICE_CLAIMED))
    }

    @Test
    fun `un fallo de validacion cuenta como intento del servicio`() {
        assertTrue(WhatsAppSendDiagnostics.reachedService(WhatsAppSendDiagnostics.TITLE_MISMATCH))
        assertFalse(WhatsAppSendDiagnostics.stalledBeforeService(WhatsAppSendDiagnostics.TITLE_MISMATCH))
        assertFalse(WhatsAppSendDiagnostics.isResolved(WhatsAppSendDiagnostics.TITLE_MISMATCH))
    }

    @Test
    fun `clic correcto y cancelacion se consideran resueltos`() {
        assertTrue(WhatsAppSendDiagnostics.isResolved(WhatsAppSendDiagnostics.CLICK_OK))
        assertTrue(WhatsAppSendDiagnostics.isResolved(WhatsAppSendDiagnostics.CANCELLED))
        assertFalse(WhatsAppSendDiagnostics.isResolved(WhatsAppSendDiagnostics.SEND_NOT_FOUND))
    }

    @Test
    fun `sin etapa no se afirma nada`() {
        assertFalse(WhatsAppSendDiagnostics.reachedService(null))
        assertFalse(WhatsAppSendDiagnostics.stalledBeforeService(null))
        assertFalse(WhatsAppSendDiagnostics.isResolved(null))
    }
}
