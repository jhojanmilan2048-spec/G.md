package com.example.marionettassistant

import com.example.marionettassistant.service.AlarmaExacta
import com.example.marionettassistant.service.AlarmaExactaReprogramacion
import com.example.marionettassistant.service.LocalActionPrefs
import com.example.marionettassistant.service.LocalActionRoutine
import com.example.marionettassistant.service.LocalActionTask
import com.example.marionettassistant.service.ScheduledWhatsAppMessage
import com.example.marionettassistant.service.WhatsAppScheduledMessagePrefs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** M9.1: qué se re-arma tras un reinicio — reglas puras, sin Android. */
class AlarmaExactaReprogramacionTest {

    private val ahora = 1_700_000_000_000L

    @Test
    fun soloLoFuturoYActivo() {
        val tareas = listOf(
            LocalActionTask("t-futura", "regar", ahora + 60_000, "", ahora, LocalActionPrefs.TASK_PENDING),
            LocalActionTask("t-pasada", "regar ayer", ahora - 60_000, "", ahora, LocalActionPrefs.TASK_PENDING),
            LocalActionTask("t-hecha", "hecha", ahora + 60_000, "", ahora, LocalActionPrefs.TASK_DONE),
            LocalActionTask("t-cancelada", "cancelada", ahora + 60_000, "", ahora, LocalActionPrefs.TASK_CANCELLED)
        )
        val rutinas = listOf(
            LocalActionRoutine("r-on", "gimnasio", 8, 0, 0b11111, ahora + 3_600_000, ahora, enabled = true),
            LocalActionRoutine("r-off", "gimnasio", 8, 0, 0b11111, ahora + 3_600_000, ahora, enabled = false),
            LocalActionRoutine("r-vieja", "gimnasio", 8, 0, 0b11111, ahora - 1, ahora, enabled = true)
        )
        val mensajes = listOf(
            ScheduledWhatsAppMessage("m-on", "57300", "Ana", "hola", ahora + 120_000, ahora,
                WhatsAppScheduledMessagePrefs.STATUS_PENDING),
            ScheduledWhatsAppMessage("m-pasado", "57300", "Ana", "hola", ahora - 120_000, ahora,
                WhatsAppScheduledMessagePrefs.STATUS_PENDING),
            ScheduledWhatsAppMessage("m-enviado", "57300", "Ana", "hola", ahora + 120_000, ahora,
                WhatsAppScheduledMessagePrefs.STATUS_SENT)
        )
        val p = AlarmaExactaReprogramacion.pendientes(tareas, rutinas, mensajes, ahora)
        assertEquals(listOf("t-futura", "m-on", "r-on"), p.map { it.id })
        assertTrue(p.none { it.id in setOf("t-pasada", "t-hecha", "t-cancelada", "r-off", "r-vieja", "m-pasado", "m-enviado") })
    }

    @Test
    fun ordenCronologicoDeterminista() {
        val tareas = listOf(
            LocalActionTask("lejos", "", ahora + 90_000, "", ahora),
            LocalActionTask("cerca", "", ahora + 10_000, "", ahora)
        )
        val rutinas = listOf(
            LocalActionRoutine("medio", "", 8, 0, 1, ahora + 45_000, ahora)
        )
        val p = AlarmaExactaReprogramacion.pendientes(tareas, rutinas, emptyList(), ahora)
        assertEquals(listOf("cerca", "medio", "lejos"), p.map { it.id })
    }

    @Test
    fun tiposCorrectos() {
        val p = AlarmaExactaReprogramacion.pendientes(
            tareas = listOf(LocalActionTask("t", "", ahora + 1, "", ahora)),
            rutinas = listOf(LocalActionRoutine("r", "", 8, 0, 1, ahora + 2, ahora)),
            mensajes = listOf(
                ScheduledWhatsAppMessage("m", "57300", "Ana", "x", ahora + 3, ahora,
                    WhatsAppScheduledMessagePrefs.STATUS_PENDING)
            ),
            ahora = ahora
        )
        assertEquals(
            listOf("TASK", "ROUTINE", "WHATSAPP"),
            p.map { it.tipo }
        )
        assertEquals(AlarmaExacta.TIPO_WHATSAPP, p.last().tipo)
    }}
