package com.example.marionettassistant.domain.habilidades

/**
 * M4 — DIARIO DE IDENTIDAD (puro): quién es Marionett HOY, escrito SOLO
 * con hechos reales y medidos (entrenamientos completados, habilidades
 * creadas, verdades verificadas). Anti-fabulación: sin hecho, sin entrada.
 */
data class IdentidadEntrada(
    val fecha: String,
    val tipo: String,  // entrenamiento | habilidad | descubrimiento
    val texto: String
)

object DiarioDeIdentidad {

    val TIPOS: Set<String> = setOf("entrenamiento", "habilidad", "descubrimiento")

    /** @returns la entrada saneada o null si no hay hecho real que contar. */
    fun nueva(fecha: String, tipo: String, texto: String): IdentidadEntrada? {
        if (tipo !in TIPOS) return null
        if (fecha.length !in 6..12) return null
        val limpio = texto
            .replace(Regex("[\\r\\n]+"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
            .take(160)
        if (limpio.length < 8) return null
        return IdentidadEntrada(fecha, tipo, limpio)
    }

    /**
     * Síntesis determinista (sin modelo) para «¿quién eres hoy?»:
     * últimas entradas + XP con sello de verificación.
     */
    fun resumen(
        entradas: List<IdentidadEntrada>,
        xpTotal: Int,
        verificado: Boolean,
        fechaHoy: String
    ): String {
        val sello = if (verificado) "y mi XP está verificado"
                    else "ojo, mi XP no cuadra"
        if (entradas.isEmpty()) {
            return "Hoy aún no tengo historia que contar: todavía no he " +
                "entrenado ni creado nada. Cuando lo haga, quedará aquí " +
                "por escrito. Llevo $xpTotal XP, $sello."
        }
        val ultimas = entradas.takeLast(3).joinToString("; ") { "- ${it.texto}" }
        val cuantas = entradas.size
        return "Hoy llevo $cuantas hecho(s) en mi diario de identidad: $ultimas. " +
            "XP total: $xpTotal, $sello. Eso soy yo hoy, $fechaHoy."
    }
}
