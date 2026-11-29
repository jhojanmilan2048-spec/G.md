package com.example.marionettassistant.domain.habilidades

/**
 * M4 — el catálogo de HABILIDADES de Marionett: todo lo que puede entrenar
 * en su mundo, no solo el cuerpo. Cada habilidad es REAL (existe en el
 * código) y su XP sale de la misma fórmula honesta de siempre.
 *
 * Reglas:
 *  - Nada de capacidades fantasma: solo las de este catálogo (y las creadas
 *    por ella a partir de primitivas reales, ver [CompositorDeHabilidades]).
 *  - XP por unidad: `XP_POR_UNIDAD` es espejo de `Entrenador` (test de paridad).
 *  - Fases: cuerpo (medible ya) + memoria/identidad (medibles ya);
 *    voz/visión/manos quedan como siguientes pasos (documentados).
 */
data class Habilidad(
    val id: String,
    val nombre: String,
    val categoria: String, // cuerpo | mente | identidad
    val unidad: String     // reps | seg | recuerdo | verdad
)

object CatalogoDeHabilidades {

    val BASE: List<Habilidad> = listOf(
        Habilidad("saltos", "Saltos", "cuerpo", "reps"),
        Habilidad("sentadillas", "Sentadillas", "cuerpo", "reps"),
        Habilidad("correr", "Correr", "cuerpo", "seg"),
        Habilidad("memoria", "Memoria", "mente", "recuerdo"),
        Habilidad("identidad", "Identidad", "identidad", "verdad")
    )

    /** XP por UNIDAD — claves idénticas a `Entrenador` (paridad testificada). */
    val XP_POR_UNIDAD: Map<String, Int> = mapOf(
        "saltos" to 2,
        "sentadillas" to 2,
        "correr" to 1,
        "memoria" to 4,
        "identidad" to 6
    )

    /** Categorías que se entrenan FUERA del motor 3D (drills en el chat). */
    val DRILLS: Set<String> = setOf("memoria", "identidad")

    fun porId(id: String): Habilidad? = BASE.firstOrNull { it.id == id }

    fun esDrill(id: String): Boolean = id in DRILLS

    /**
     * M4/autonomía — elige la habilidad MENOS entrenada de las contadas;
     * empates → rotación del día para no repetir siempre la primera.
     * `conteo` trae los conteos por id (los faltantes = 0) y `creadas` son
     * ids de habilidades creadas por ella (candidatas con conteo 0).
     */
    fun elegirMenosEntrenada(conteo: Map<String, Int>, dia: Int, creadas: List<String> = emptyList()): String {
        val candidatos = (BASE.map { it.id } + creadas).distinct()
        if (candidatos.isEmpty()) return "saltos"
        val minimo = candidatos.minOf { conteo[it] ?: 0 }
        val empatan = candidatos.filter { (conteo[it] ?: 0) == minimo }
        return empatan[Math.floorMod(dia, empatan.size)]
    }
}
