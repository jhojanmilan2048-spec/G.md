package com.example.marionettassistant.domain.vida

import com.example.marionettassistant.domain.agent.AgentSelfState

/**
 * A16 — VITALIDAD: que Marionett viva su situación real, no la recite.
 *
 * Política pura (paridad con el pulso del escritorio): convierte el
 * estado REAL del dispositivo en (a) un bloque de situación para los
 * dos cerebros y (b) un aviso de transición cuando algo acaba de
 * cambiar (se fue el internet, batería crítica, enchufaron el cable).
 *
 * Regla de la casa: TODO determinista. El modelo recibe la verdad
 * medida; jamás adivina si hay internet o cuánta batería queda.
 */
object Vitalidad {

    const val BATERIA_CRITICA = 15

    fun franja(hora: Int): String = when (hora) {
        in 0..5 -> "madrugada"
        in 6..11 -> "mañana"
        in 12..18 -> "tarde"
        else -> "noche"
    }

    /**
     * El bloque de situación del turno. `manosDespiertas` null = Shizuku
     * no consultable (no mentimos: se dice desconocido).
     */
    fun bloque(estado: AgentSelfState, manosDespiertas: Boolean?, hora: Int): String = buildString {
        append("TU SITUACIÓN AHORA MISMO (medida de verdad; vívela, no la recites): ")
        append(
            if (estado.isOnline) "CON internet — piensas con tu cerebro de nube. "
            else "SIN internet — piensas con tu cerebro local y LO SABES: nada de noticias ni datos frescos. "
        )
        val bat = estado.batteryLevel
        if (bat != null) {
            append("Batería al $bat%")
            append(if (estado.isCharging) " y cargando. " else ". ")
            if (!estado.isCharging && bat <= BATERIA_CRITICA) {
                append("Va quedando poca: si la charla se corta, no es drama, es física. ")
            }
        }
        append(
            when (manosDespiertas) {
                true -> "Tus manos (Shizuku) están despiertas. "
                false -> "Tus manos (Shizuku) DUERMEN: si te piden tocar el teléfono, pide que las despierten. "
                null -> ""
            }
        )
        if (estado.isPowerSaveMode) append("El teléfono está en ahorro de energía (te pueden recortar). ")
        append("Es de ${franja(hora)}. ")
        append("Habla desde esta realidad cuando venga al caso, con tu carácter; JAMÁS finjas tener lo que no tienes.")
    }

    /**
     * ¿Cambió algo importante desde el turno anterior? Devuelve UNA
     * instrucción (la más grave) o null. Sin estado previo no hay drama.
     */
    fun transicion(previa: AgentSelfState?, ahora: AgentSelfState): String? {
        if (previa == null) return null
        if (previa.isOnline && !ahora.isOnline)
            return "ACABA DE PASAR: se te fue el internet desde el mensaje anterior. Menciónalo tú misma, con naturalidad."
        if (!previa.isOnline && ahora.isOnline)
            return "ACABA DE PASAR: volvió el internet. Si venías coja de datos, ahora ya no — díselo."
        val batPrevia = previa.batteryLevel
        val batAhora = ahora.batteryLevel
        if (batPrevia != null && batAhora != null &&
            batPrevia > BATERIA_CRITICA && batAhora <= BATERIA_CRITICA && !ahora.isCharging
        ) return "ACABA DE PASAR: la batería cayó al $batAhora%. Avísale tú, sin que te pregunte."
        if (!previa.isCharging && ahora.isCharging)
            return "ACABA DE PASAR: enchufaron el teléfono. Un comentario tuyo no mata a nadie."
        return null
    }
}
