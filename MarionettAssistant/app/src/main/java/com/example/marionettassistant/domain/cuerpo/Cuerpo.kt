package com.example.marionettassistant.domain.cuerpo

/**
 * M5 — «Mi primera misión es mi cuerpo».
 * Conocerlo, usarlo, aprender a caminar y, por último, inventar movimientos
 * propios. Puro (sin Android), con progresión REAL: el nivel sale SOLO de
 * práctica medida (segundos de caminata de verdad), nunca de azar ni de
 * autoinforme.
 */
object Cuerpo {

    // ── M6 — desarrollo corporal como un bebé humano ──────────────────

    /**
     * Etapas de desarrollo (se sube SOLO con práctica medida).
     * M7 (spec del usuario): no importa que PRIMERO se arrastre como un
     * bebé — lo importante es que LLEGUE a caminar como un humano común
     * y corriente (las etapas 3+ ya son postura y velocidad humanas).
     */
    enum class EtapaCorporal(val id: String, val titulo: String) {
        ARRASTRARSE("arrastrarse", "arrastrarme"),
        GATEAR("gatear", "gatear"),
        INCORPORARSE("incorporarse", "incorporarme"),
        CAMINAR("caminar", "caminar"),
        DE_PIE("de_pie", "estar de pie"),
        CORRER("correr", "correr")
    }

    /** Segundos acumulados de práctica REAL por etapa (cotas inferiores). */
    val UMBRALES_ETAPA_CORPORAL = intArrayOf(0, 60, 180, 360, 600, 900)

    /** Etapa corporal alcanzada con `practicaSeg` segundos acumulados. */
    fun etapaCorporal(practicaSeg: Int): Int {
        val seg = practicaSeg.coerceAtLeast(0)
        var etapa = 0
        for (i in UMBRALES_ETAPA_CORPORAL.indices) {
            if (seg >= UMBRALES_ETAPA_CORPORAL[i]) etapa = i
        }
        return etapa
    }

    fun nombreEtapaCorporal(i: Int): String =
        EtapaCorporal.entries.getOrElse(i.coerceIn(0, 5)) { EtapaCorporal.ARRASTRARSE }.titulo

    /**
     * Postura visible por etapa (raíz, sin huesos). M7: el arranque es de
     * bebé (baja e inclinada) pero las etapas 3+ son HUMANAS normales —
     * «debe llegar a caminar como un humano común y corriente».
     */
    fun escalaEtapa(i: Int): Float = when (i.coerceIn(0, 5)) {
        0 -> 0.55f  // arrastrándose
        1 -> 0.7f   // gateando
        2 -> 0.87f  // incorporándose
        else -> 1f  // caminar de pie / correr: proporciones humanas
    }

    /** Inclinación hacia adelante por etapa (rad); erguida al caminar. */
    fun inclinacionEtapa(i: Int): Float = when (i.coerceIn(0, 5)) {
        0 -> -0.3f
        1 -> -0.18f
        2 -> -0.07f
        else -> 0f
    }

    /** Velocidad: bebé lento → caminata humana → corre. */
    fun velocidadEtapa(i: Int): Float = when (i.coerceIn(0, 5)) {
        0 -> 0.4f
        1 -> 0.6f
        2 -> 0.75f
        3 -> 0.95f
        4 -> 1.1f
        else -> 1.5f
    }

    // ── M6 — dolor: límites reales del cuerpo ─────────────────────────

    /**
     * Desformación «cruda» de cada pose (cuánto estira/comprime la raíz).
     * Intentar una pose cuya desformación supera el seguro de su etapa
     * corporal = DEFORMAR el cuerpo → DOLOR (se rechaza).
     */
    val DEFORMACION_POSE: Map<String, Float> = mapOf(
        "estirarse" to 0.06f,
        "rebotar" to 0.05f,
        "girar" to 0f,          // girar no deforma
        "agacharse" to 0.14f,
        "sentarse" to 0.28f
    )

    /** Desformación SEGURA por etapa corporal (envolvente). */
    fun envolventeSegura(etapaCorporal: Int): Float = when (etapaCorporal.coerceIn(0, 5)) {
        0 -> 0.08f
        1 -> 0.12f
        2 -> 0.20f
        else -> 0.35f
    }

    /** true si hacer `pose` en esa etapa DEFORMARÍA su cuerpo (dolor). */
    fun deformaria(pose: String, etapaCorporal: Int): Boolean {
        val d = DEFORMACION_POSE[pose] ?: return false
        return d > envolventeSegura(etapaCorporal)
    }

    // ── M6 — alcance: hasta dónde llega cada etapa ────────────────────

    /** Etapa mínima para interactuar con cada objeto (los altos piden etapa). */
    val ALCANCE_OBJETO: Map<String, Int> = mapOf(
        "alfombra" to 0, "gimnasio" to 0, "planta" to 1, "cama" to 1, "silla" to 1,
        "puerta" to 2, "ventana" to 2, "calle" to 2, "escritorio" to 2, "espejo" to 2,
        "librero" to 3, "reloj" to 4, "lampara" to 4
    )

    /** true si en esa etapa NO llega al objeto (intenta → falla → lo anota). */
    fun noLlega(objeto: String, etapaCorporal: Int): Boolean =
        etapaCorporal < (ALCANCE_OBJETO[objeto] ?: 0)

    // ── M6 — equilibrio: cuándo se cae ────────────────────────────────

    /**
     * Intervalo de caída por etapa (s de caminata continua) o null si no
     * se cae. Determinista: sin dado.
     */
    fun intervaloCaida(etapaCorporal: Int): Int? = when (etapaCorporal.coerceIn(0, 5)) {
        2 -> 12   // incorporándose: aún se cae
        3 -> 25   // caminando: de vez en cuando
        else -> null
    }

    /** Las cuatro etapas, en orden (M5: conocer → usar → caminar → inventar). */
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
