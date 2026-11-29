package com.example.marionettassistant.domain.cuerpo

/**
 * M5 — «Mi primera misión es mi cuerpo».
 * Conocerlo, usarlo, aprender a caminar y, por último, inventar movimientos
 * propios. Puro (sin Android), con progresión REAL: el nivel sale SOLO de
 * práctica medida (segundos de caminata de verdad), nunca de azar ni de
 * autoinforme.
 */
object Cuerpo {

    /** Las cuatro etapas, en orden. */
    enum class Etapa(val id: String, val titulo: String) {
        CONOCER("conocer", "conocer mi cuerpo"),
        USAR("usar", "usar mi cuerpo"),
        CAMINAR("caminar", "aprender a caminar"),
        INVENTAR("inventar", "inventar mis propios movimientos")
    }

    /** La etapa i (fuera de rango → primera). */
    fun etapa(i: Int): Etapa = Etapa.entries.getOrElse(i.coerceIn(0, 3)) { Etapa.CONOCER }

    fun nombreDe(i: Int): String = etapa(i).titulo

    /** Segundos de caminata REAL por nivel. 60 s sube un nivel; tope 10. */
    const val SEGUNDOS_POR_NIVEL = 60
    const val NIVEL_MAXIMO = 10

    /** Nivel de habilidad corporal 1..10 (solo de práctica medida). */
    fun nivel(practicaCaminarSeg: Int): Int =
        (1 + practicaCaminarSeg.coerceAtLeast(0) / SEGUNDOS_POR_NIVEL)
            .coerceAtMost(NIVEL_MAXIMO)

    /**
     * Suavidad 0..1 de la caminada (0 = torpe, 1 = aprendida).
     * El motor la usa para bajar el rebote hasta caminar llano.
     */
    fun suavidad(nivel: Int): Float =
        (nivel.coerceIn(1, NIVEL_MAXIMO) - 1) / (NIVEL_MAXIMO - 1).toFloat()

    /** Factor de velocidad de la caminata (0.8 torpe → 1.3 suelta). */
    fun velocidad(nivel: Int): Float = 0.8f + suavidad(nivel) * 0.5f

    /** Etapa CAMINAR: segundos continuos que exige una misión. */
    const val CAMINAR_SEGUNDOS_MISION = 30

    /** Etapa USAR: objetos distintos que debe usar en una misión. */
    const val USAR_OBJETOS_MISION = 3

    /** Etapa CONOCER: poses del reconocimiento (raíz, sin huesos). */
    val POSES_CONOCER = listOf("estirarse", "agacharse", "girar", "sentarse", "rebotar")

    /** Vocabulario con el que compone SUS movimientos (raíz + gestos). */
    val VOCABULARIO_MOVIMIENTOS = listOf(
        "sentarse", "estirarse", "agacharse", "girar", "rebotar",
        "asentir", "negar", "reir", "confundida"
    )

    /**
     * Compone un movimiento nuevo SUYO. Determinista por contador (sin azar:
     * ella decide con lo que ya sabe; cada «inventa» sale distinto).
     * 3..5 pasos, siempre dentro del vocabulario.
     */
    fun componerMovimiento(indice: Int): List<String> {
        val n = VOCABULARIO_MOVIMIENTOS.size
        val base = ((indice % n) + n) % n
        val largo = 3 + (indice % 3)
        return (0 until largo).map { k -> VOCABULARIO_MOVIMIENTOS[(base + k * 2) % n] }
    }
}
