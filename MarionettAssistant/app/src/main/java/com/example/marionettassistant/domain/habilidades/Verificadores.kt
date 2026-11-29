package com.example.marionettassistant.domain.habilidades

/**
 * M4 — verificadores HONESTOS: el XP de un drill solo existe si la
 * respuesta de ella contiene un hecho REAL traído de sus tiendas
 * (memoria de verdad / diario de identidad). Nada de autoafirmaciones.
 */
object TextoPlano {

    /** Minúsculas, sin tildes, sin puntuación, espacios colapsados. */
    fun normalizar(s: String): String =
        s.lowercase()
            .replace(Regex("[áàä]"), "a")
            .replace(Regex("[éèë]"), "e")
            .replace(Regex("[íìï]"), "i")
            .replace(Regex("[óòö]"), "o")
            .replace(Regex("[úùü]"), "u")
            .replace("ñ", "n")
            .replace(Regex("[^a-z0-9\\s]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
}

object VerificadorDeRecuerdo {

    /** Longitud mínima de un hecho para contar como recuerdo (evita trivialidades). */
    const val LONGITUD_MINIMA = 15

    /**
     * @returns el hecho REAL que aparece en la respuesta, o null si no hay.
     * Comparación en texto plano (tildes/puntuación no importan).
     */
    fun verificar(respuesta: String, hechos: List<String>): String? {
        val r = TextoPlano.normalizar(respuesta)
        if (r.length < LONGITUD_MINIMA) return null
        return hechos.firstOrNull { hecho ->
            val n = TextoPlano.normalizar(hecho)
            n.length >= LONGITUD_MINIMA && r.contains(n)
        }
    }
}

object VerificadorDeIdentidad {

    const val LONGITUD_MINIMA = 15

    /** Igual que recuerdos, pero contra verdades del diario/Consciencia/XP. */
    fun verificar(respuesta: String, verdades: List<String>): String? {
        val r = TextoPlano.normalizar(respuesta)
        if (r.length < LONGITUD_MINIMA) return null
        return verdades.firstOrNull { verdad ->
            val n = TextoPlano.normalizar(verdad)
            n.length >= LONGITUD_MINIMA && r.contains(n)
        }
    }
}
