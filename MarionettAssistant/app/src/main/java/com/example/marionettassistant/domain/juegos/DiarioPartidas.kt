package com.example.marionettassistant.domain.juegos

/**
 * M8.4 — DIARIO DE PARTIDAS: lo puro del registro de sesiones.
 *
 * Ella recuerda qué jugaste (con fecha y duración) y deja una frase
 * **preguntándote** cómo fue — determinista, sin azar: misma partida,
 * misma pregunta. `suavidad` es el nombre de [RendimientoJuegos.Suavidad]
 * (FLUIDO/REGULAR/TIRONES) o vacío si no hubo Shizuku para medir.
 */
data class Partida(
    val paquete: String,
    val nombre: String,
    val inicio: Long,
    val fin: Long,
    /** Nombre de `Suavidad` o "" sin datos */
    val suavidad: String
)

object DiarioPartidas {

    /** 45 min · 1 h · 2 h 5 min */
    fun duracionMs(ms: Long): String {
        val min = (ms / 60_000L).coerceAtLeast(0)
        return when {
            min < 60 -> "$min min"
            min % 60 == 0L -> "${min / 60} h"
            else -> "${min / 60} h ${min % 60} min"
        }
    }

    fun duracion(p: Partida): String = duracionMs(p.fin - p.inicio)

    /** ahora mismo · hace 15 min · hace 2 h · hace 3 días */
    fun hace(ahora: Long, entonces: Long): String {
        val min = ((ahora - entonces) / 60_000L).coerceAtLeast(0)
        return when {
            min < 1 -> "ahora mismo"
            min < 60 -> "hace $min min"
            min < 60 * 24 -> "hace ${min / 60} h"
            else -> "hace ${min / (60 * 24)} días"
        }
    }

    /** Frase de ella: recuerda la sesión y TE PREGUNTA cómo fue. */
    fun frasePara(p: Partida): String {
        val d = duracion(p)
        val base = "Jugaste ${p.nombre} $d"
        return when (p.suavidad) {
            "FLUIDO" -> "$base y salió fluido. ¿Bien o mejor de lo que esperabas?"
            "REGULAR" -> "$base. ¿Se notó o se jugó igual?"
            "TIRONES" -> "$base con tirones. ¿Era el servidor o el móvil?"
            else -> "$base. ¿Qué tal estuvo?"
        }
    }

    /** "3 partidas · 1 h 40 min" de una lista (vacío → ""). */
    fun resumen(partidas: List<Partida>): String {
        if (partidas.isEmpty()) return ""
        val total = partidas.sumOf { it.fin - it.inicio }
        val n = partidas.size
        return "$n partida${if (n == 1) "" else "s"} · ${duracionMs(total)}"
    }

    /** Las de los últimos 7 días (incluye el resto de hoy). */
    fun deLaSemana(partidas: List<Partida>, ahora: Long): List<Partida> {
        val corte = ahora - 7L * 24 * 60 * 60 * 1000
        return partidas.filter { it.inicio >= corte }
    }
}
