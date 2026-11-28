package com.example.marionettassistant

import com.example.marionettassistant.domain.agent.AgentIntentPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AgentIntentPolicyTest {

    @Test
    fun reconoceSoloLasPeticionesLocalesExplicitas() {
        assertTrue(AgentIntentPolicy.esSolicitudSoloLocal("Responde offline, sin conexión"))
        assertTrue(AgentIntentPolicy.esSolicitudSoloLocal("Hazlo en modo local"))
        assertTrue(AgentIntentPolicy.esSolicitudSoloLocal("Without Groq, locally"))
        assertTrue(AgentIntentPolicy.esSolicitudSoloLocal("Usa el modelo local"))
        assertFalse(AgentIntentPolicy.esSolicitudSoloLocal("¿Qué es un modelo local?"))
        assertFalse(AgentIntentPolicy.esSolicitudSoloLocal("¿Puedes buscar en internet?"))
    }

    @Test
    fun permiteLaBusquedaCuandoElUsuarioPideUnRecuerdo() {
        assertTrue(AgentIntentPolicy.permiteBuscarMemoria("¿Qué te dije sobre mi proyecto?"))
        assertTrue(AgentIntentPolicy.permiteBuscarMemoria("Busca en el TXT que importé"))
        assertTrue(AgentIntentPolicy.permiteBuscarMemoria("¿Qué dice mi documento?"))
        assertTrue(AgentIntentPolicy.permiteBuscarMemoria("Busca el archivo que importé"))
        assertTrue(AgentIntentPolicy.permiteBuscarMemoria("What did you say about my project?"))
        assertFalse(AgentIntentPolicy.permiteBuscarMemoria("¿Qué es un documento?"))
        assertFalse(AgentIntentPolicy.permiteBuscarMemoria("Tell me a joke"))
        assertFalse(AgentIntentPolicy.permiteBuscarMemoria("Say something funny"))
        assertFalse(AgentIntentPolicy.permiteBuscarMemoria("¿Cuál es la capital de Chile?"))
        assertFalse(AgentIntentPolicy.permiteBuscarMemoria("Busca una receta de quinua"))
    }

    @Test
    fun autorizaBusquedaWebSoloAntePeticionOInformacionActual() {
        assertTrue(AgentIntentPolicy.esSolicitudBusquedaWeb("Busca en internet qué novedades hay de Android"))
        assertTrue(AgentIntentPolicy.esSolicitudBusquedaWeb("Busca una receta de quinua"))
        assertTrue(AgentIntentPolicy.esSolicitudBusquedaWeb("¿Qué tiempo hace hoy en Juliaca?"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("No busques en la web"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("Busca esto sin usar la web"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("Don't search the web for current weather"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("No uses la web; dime qué tiempo hace"))
        assertTrue(AgentIntentPolicy.esSolicitudBusquedaWeb("Busca juegos para jugar sin internet"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("Busca en el historial mis notas"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("¿Qué es la web?"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("¿Qué hora es hoy?"))
        assertFalse(AgentIntentPolicy.esSolicitudBusquedaWeb("¿Cuál es la capital de Chile?"))
    }

    @Test
    fun diferenciaLaBusquedaDeNotasDeUnaOrdenParaGuardarlas() {
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("Guárdame que debo llamar a mamá"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("Quiero que guardes esta idea"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("Quiero que me guardes esta idea"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("Anota que no debo guardar esta idea"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("NOTA: comprar pan"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Qué dice la nota sobre la cita?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Qué guardé la semana pasada?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Qué significa guardar una nota?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("No quiero guardar esto"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("Guarda esto, pero no lo guardes"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Debería guardar esta nota?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Cuándo guardar una nota?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Quieres guardar esta nota?"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNota("¿Quiere guardar esta nota?"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("¿Puedes guardar esto?"))
    }

    @Test
    fun extraeElContenidoDeLaNotaSinEliminarTextoInterno() {
        assertEquals("debo llamar a mamá", AgentIntentPolicy.extraerContenidoNota("Anota que debo llamar a mamá"))
        assertEquals("esta idea", AgentIntentPolicy.extraerContenidoNota("Quiero que guardes esta idea"))
        assertEquals("esta idea", AgentIntentPolicy.extraerContenidoNota("Quiero que me guardes esta idea"))
        assertEquals("comprar pan", AgentIntentPolicy.extraerContenidoNota("Guarda esto: comprar pan"))
        assertEquals("", AgentIntentPolicy.extraerContenidoNota("¿Puedes guardar esto?"))
        assertEquals("no debo guardar esta idea", AgentIntentPolicy.extraerContenidoNota("Anota que no debo guardar esta idea"))
    }

    @Test
    fun reconoceAperturaDeAplicacionesSoloConIntencionAfirmativa() {
        assertTrue(AgentIntentPolicy.esOrdenAbrirApp("Abre YouTube", "youtube"))
        assertTrue(AgentIntentPolicy.esOrdenAbrirApp("¿Puedes abrir Google Drive?", "drive"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("¿Qué es YouTube?", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("No abras YouTube", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("¿Cómo abrir YouTube?", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("Abre una app cualquiera", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("¿Qué significa la frase 'abre YouTube'?", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("What if I say open YouTube?", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("Should I open YouTube?", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirApp("Can I open YouTube?", "youtube"))
        assertTrue(AgentIntentPolicy.esOrdenAbrirApp("Could you open YouTube?", "youtube"))
        assertTrue(AgentIntentPolicy.esOrdenAbrirApp("Abre YouTube y dime la hora", "youtube"))
    }

    @Test
    fun derivaPeticionesCompuestasAlAgente() {
        assertTrue(AgentIntentPolicy.esOrdenAbrirAppSimple("Abre YouTube por favor", "youtube"))
        assertFalse(AgentIntentPolicy.esOrdenAbrirAppSimple("Abre YouTube y dime la hora", "youtube"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNotaSimple("Anota que debo llamar a mamá"))
        assertTrue(AgentIntentPolicy.esOrdenGuardarNota("Resume el TXT y guarda el resumen"))
        assertFalse(AgentIntentPolicy.esOrdenGuardarNotaSimple("Resume el TXT y guarda el resumen"))
    }

    @Test
    fun comandosDeAlarmaYCalendarioRequierenAccionExplícita() {
        assertTrue(AgentIntentPolicy.esOrdenAlarmaSimple("Pon una alarma a las 08:30"))
        assertTrue(AgentIntentPolicy.esOrdenAlarmaSimple("Despiértame a las 07:00"))
        assertFalse(AgentIntentPolicy.esOrdenAlarmaSimple("¿Qué hace una alarma?"))
        assertFalse(AgentIntentPolicy.esOrdenAlarmaSimple("¿Debería poner una alarma?"))
        assertFalse(AgentIntentPolicy.esOrdenAlarmaSimple("Can I set an alarm?"))
        assertFalse(AgentIntentPolicy.esOrdenAlarmaSimple("Busca en el historial cuándo hablamos de la alarma"))
        assertFalse(AgentIntentPolicy.esOrdenAlarmaSimple("No pongas una alarma"))

        assertTrue(AgentIntentPolicy.esOrdenCalendarioSimple("Programa una cita con el doctor mañana"))
        assertTrue(AgentIntentPolicy.esOrdenCalendarioSimple("Programa una reunión el viernes"))
        assertTrue(AgentIntentPolicy.esOrdenCalendarioSimple("Abre el calendario"))
        assertFalse(AgentIntentPolicy.esOrdenCalendarioSimple("¿Qué dice mi calendario?"))
        assertFalse(AgentIntentPolicy.esOrdenCalendarioSimple("¿Debería abrir el calendario?"))
        assertFalse(AgentIntentPolicy.esOrdenCalendarioSimple("Can I open the calendar?"))
        assertFalse(AgentIntentPolicy.esOrdenCalendarioSimple("Abre YouTube y crea un evento"))
        assertFalse(AgentIntentPolicy.esOrdenCalendarioSimple("Open the calendar and tell me the time"))
    }

    @Test
    fun normalizaAcentosYEliminaPalabrasComunes() {
        assertEquals(listOf("contrato"), AgentIntentPolicy.terminosBusqueda("¿Qué dice mi contrato?"))
    }

    @Test
    fun puntuaYLimitaElFragmento() {
        val terminos = listOf("reunion", "martes")
        val texto = "Notas antiguas. La reunión importante quedó para el martes a las diez. " +
            "Este texto adicional sirve para comprobar que el fragmento tenga un límite."

        assertEquals(2, AgentIntentPolicy.puntuarCoincidencias(terminos, texto))
        assertTrue(AgentIntentPolicy.fragmento(texto, terminos, 36).length <= 38)
    }
}
