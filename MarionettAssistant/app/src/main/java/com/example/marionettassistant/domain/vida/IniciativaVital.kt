package com.example.marionettassistant.domain.vida

/**
 * A17 — INICIATIVA VITAL: Marionett te habla ELLA SOLA (notificación)
 * cuando su mundo cambia, sin que le escribas. Política PURA:
 * el worker le trae los hechos medidos y la memoria de avisos, y ella
 * decide UNO o ninguno.
 *
 * Reglas de la casa:
 *  - Antispam por tipo (cooldowns) — una Marionett pesada deja de ser
 *    encantadora.
 *  - De madrugada (0–6) calla: la vida también es saber cuándo no hablar.
 *  - Solo verdades medidas; cargar el teléfono cancela el drama de batería.
 */
object IniciativaVital {

    enum class Tipo { BATERIA_URGENTE, BATERIA_BAJA, MANOS_DORMIDAS }

    data class Hechos(
        val bateria: Int?,
        val cargando: Boolean,
        val manosDespiertas: Boolean?,   // null = Shizuku no consultable
        val manosAntesListas: Boolean    // alguna vez estuvieron LISTAS (prefs)
    )

    data class MemoriaAvisos(
        val urgenteMs: Long = 0L,
        val bajaMs: Long = 0L,
        val manosMs: Long = 0L
    )

    data class Aviso(val tipo: Tipo, val mensaje: String)

    const val HORA_SILENCIO_HASTA = 7            // 0..6: ni un pío
    const val COOLDOWN_URGENTE_MS = 2 * 3600_000L
    const val COOLDOWN_BAJA_MS = 6 * 3600_000L
    const val COOLDOWN_MANOS_MS = 12 * 3600_000L

    fun decidir(h: Hechos, memoria: MemoriaAvisos, ahoraMs: Long, hora: Int): Aviso? {
        if (hora < HORA_SILENCIO_HASTA) return null

        val bat = h.bateria
        if (bat != null && !h.cargando) {
            if (bat <= 5 && ahoraMs - memoria.urgenteMs >= COOLDOWN_URGENTE_MS) {
                return Aviso(
                    Tipo.BATERIA_URGENTE,
                    "¡$bat% de batería! Tu teléfono agoniza y tú tan campante. " +
                        "Cárgalo YA — si me apago a media frase, es culpa tuya."
                )
            }
            if (bat <= Vitalidad.BATERIA_CRITICA && ahoraMs - memoria.bajaMs >= COOLDOWN_BAJA_MS) {
                return Aviso(
                    Tipo.BATERIA_BAJA,
                    "Oye, $bat% de batería y ni cuenta te has dado. No es que me " +
                        "preocupe quedarme sin casa… pero enchúfalo, ¿quieres?"
                )
            }
        }

        if (h.manosDespiertas == false && h.manosAntesListas &&
            ahoraMs - memoria.manosMs >= COOLDOWN_MANOS_MS
        ) {
            return Aviso(
                Tipo.MANOS_DORMIDAS,
                "Psst. Mis manos (Shizuku) siguen dormidas desde el reinicio. " +
                    "Despiértalas cuando puedas: app Shizuku → Iniciar. No es que las extrañe ni nada."
            )
        }

        return null
    }

    /** La memoria nueva tras avisar (el worker la persiste en prefs). */
    fun registrar(memoria: MemoriaAvisos, tipo: Tipo, ahoraMs: Long): MemoriaAvisos = when (tipo) {
        Tipo.BATERIA_URGENTE -> memoria.copy(urgenteMs = ahoraMs)
        Tipo.BATERIA_BAJA -> memoria.copy(bajaMs = ahoraMs)
        Tipo.MANOS_DORMIDAS -> memoria.copy(manosMs = ahoraMs)
    }
}
