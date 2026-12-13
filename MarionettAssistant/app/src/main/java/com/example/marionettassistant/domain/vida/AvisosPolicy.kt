package com.example.marionettassistant.domain.vida

import java.text.Normalizer

/**
 * M20 — ÓRDENES POR VOZ SOBRE LOS AVISOS (política pura, sin Android):
 * «silencia tus avisos» · «reactiva tus avisos» · «máximo N avisos» ·
 * «¿cuántos avisos me queda hoy?».
 *
 * Vocabulario propio y distinto de G4/G9/G13/G15 (lección anticolisión
 * de v1.31): nadie apaga lo que no pidió. Determinista, sin azar.
 */
object AvisosPolicy {

    enum class Orden { SILENCIAR, REACTIVAR, TOPE, ESTADO }
    data class Pedido(val orden: Orden, val n: Int = 0)

    private fun llano(texto: String): String =
        Normalizer.normalize(texto.lowercase().trim(), Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("[¿?¡!.,;:]+"), "")
            .replace(Regex("\\s+"), " ")
            .trim()

    private val NUMEROS = mapOf(
        "uno" to 1, "dos" to 2, "tres" to 3, "cuatro" to 4, "cinco" to 5
    )

    fun interpretar(texto: String): Pedido? {
        val t = llano(texto)
        if (!t.contains("avis")) return null

        // Tope con número: «máximo3 avisos», «solo2 avisos al día»,
        // «que sean3 avisos como mucho».
        val num = Regex("\\b(\\d{1,2})\\b").find(t)?.groupValues?.get(1)?.toIntOrNull()
            ?: NUMEROS.entries.firstOrNull { t.contains(it.key) }?.value
        val pideTope = num != null &&
            Regex("maximo|como mucho|solo|que sean|presupuesto").containsMatchIn(t)
        if (pideTope) return Pedido(Orden.TOPE, num!!)

        return when {
            // Reactivar antes que silenciar («vuelve a avisarme» no puede
            // caer en el «no… avis» de la rama de silencio).
            Regex("reactiva|activa|vuelve|enciende|otra vez|seguir avis")
                .containsMatchIn(t) -> Pedido(Orden.REACTIVAR)

            Regex("cuantos?|cuanto falta|como van|estado").containsMatchIn(t) ->
                Pedido(Orden.ESTADO)

            Regex("silencia|calla|apaga|deja de|ya no|nunca|para de|no me")
                .containsMatchIn(t) -> Pedido(Orden.SILENCIAR)

            else -> null
        }
    }
}
