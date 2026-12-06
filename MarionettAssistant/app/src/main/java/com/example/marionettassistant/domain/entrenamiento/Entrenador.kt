package com.example.marionettassistant.domain.entrenamiento

/** Una sesión del diario. `xp` SIEMPRE = xpDe(tipo, medida): no hay otra vía. */
data class EntrenaRegistro(
    val fecha: String,
    val tipo: String,
    val medida: Int,
    val xp: Int,
    /** Solo habilidades CREADAS: XP por unidad guardada (tope 6, verificado). */
    val ppu: Int? = null
)

/**
 * M2/M3 — el libro del gimnasio (puro, sin Android: se prueba en JVM).
 *
 * XP HONESTO: `xpDe()` es la única fórmula; `registrar()` solo acepta lo
 * que la fórmula respalda; `verificar()` vuelve a comprobar cada entrada
 * contra la fórmula — el sello que se muestra en el chat. M3: `elegirTipo`
 * es la libertad (la que menos entrena HOY; empates: rotación del día).
 */
class Entrenador {

    private val entradas = mutableListOf<EntrenaRegistro>()

    /** @returns la entrada registrada o null si el tipo/medida no corresponde. */
    fun registrar(fecha: String, tipo: String, medida: Int, ppu: Int? = null): EntrenaRegistro? {
        val xp = xpDe(tipo, medida, ppu)
        if (xp <= 0) return null
        val r = EntrenaRegistro(fecha, tipo, medida, xp, ppu)
        entradas.add(r)
        return r
    }

    /** Solo para pruebas: inyectar una entrada cruda y ver fallar verificar(). */
    fun agregarCrudoParaPrueba(r: EntrenaRegistro) {
        entradas.add(r)
    }

    fun entradas(): List<EntrenaRegistro> = entradas.toList()

    fun entradasDe(fecha: String): List<EntrenaRegistro> =
        entradas.filter { it.fecha == fecha }

    fun xpTotal(): Int = entradas.sumOf { it.xp }

    fun ultima(): EntrenaRegistro? = entradas.lastOrNull()

    data class Verificacion(val ok: Boolean, val motivo: String)

    /** Sello de honestidad: cada XP debe reconstruirse con la fórmula. */
    fun verificar(): Verificacion {
        if (entradas.isEmpty()) return Verificacion(true, "aún sin sesiones")
        entradas.forEach { r ->
            if (r.medida <= 0) return Verificacion(false, "medida inválida en ${r.fecha}")
            if (xpDe(r.tipo, r.medida, r.ppu) != r.xp) {
                return Verificacion(false, "XP fuera de fórmula en ${r.fecha} (${r.tipo})")
            }
        }
        val esperado = entradas.sumOf { xpDe(it.tipo, it.medida, it.ppu) }
        if (esperado != xpTotal()) return Verificacion(false, "la suma no cuadra")
        return Verificacion(true, "la suma cuadra con cada sesión")
    }

    /**
     * M3 — libertad: la que menos entrena HOY; si empata, rotación del día
     * (día del mes % candidatos) para que no repita siempre la primera.
     */
    fun elegirTipo(fecha: String): String {
        val hoy = entradasDe(fecha)
        val conteo = ordenTipos.associateWith { t -> hoy.count { it.tipo == t } }
        val minimo = conteo.values.min()
        val candidatos = ordenTipos.filter { conteo[it] == minimo }
        val dia = fecha.takeLast(2).toIntOrNull() ?: 0
        return candidatos[Math.floorMod(dia, candidatos.size)]
    }

    /**
     * G8 — días CONSECUTIVOS con al menos un registro (hoy o desde ayer;
     * si hoy aún no entrenaste, la racha de ayer sigue viva).
     */
    fun racha(): Int {
        val dias = entradas.map { it.fecha }.distinct().toSet()
        if (dias.isEmpty()) return 0
        val hoy = java.time.LocalDate.now()
        val ancla = when {
            dias.contains(hoy.toString()) -> hoy
            dias.contains(hoy.minusDays(1).toString()) -> hoy.minusDays(1)
            else -> return 0
        }
        var racha = 0
        var dia = ancla
        while (dias.contains(dia.toString())) {
            racha++
            dia = dia.minusDays(1)
        }
        return racha
    }

    fun resumenHoy(fecha: String): String {
        val hoy = entradasDe(fecha)
        if (hoy.isEmpty()) {
            return "Hoy todavía no he entrenado. Di «entrena saltos» y voy al gimnasio."
        }
        val detalle = hoy.joinToString(", ") { r ->
            "${r.tipo} ${r.medida} ${unidad(r)} (+${r.xp} XP)"
        }
        val v = verificar()
        val sello = if (v.ok) "Mi diario cuadra: suma verificada."
        else "OJO: mi diario NO cuadra (${v.motivo})."
        return "Hoy entrené: $detalle. Total acumulado: ${xpTotal()} XP. $sello"
    }

    fun resumenXP(): String {
        if (entradas.isEmpty()) {
            return "Todavía no tengo XP: no he entrenado nada todavía."
        }
        val u = ultima()!!
        val v = verificar()
        val sello = if (v.ok) "Verificado: la suma de sesiones cuadra."
        else "OJO: no cuadra (${v.motivo})."
        return "Llevo ${xpTotal()} XP en ${entradas.size} sesión(es). " +
            "Último: ${u.tipo} ${u.medida} ${unidad(u)} (+${u.xp} XP). $sello"
    }

    private fun unidad(r: EntrenaRegistro): String = when (r.tipo) {
        "correr" -> "s"
        "memoria" -> "recuerdo(s)"
        "identidad" -> "verdad(es)"
        "cuerpo_conocer" -> "pose(s)"
        "cuerpo_usar" -> "objeto(s)"
        "cuerpo_caminar" -> "s"
        "cuerpo_inventar" -> "movimiento(s)"
        else -> if (r.tipo.startsWith("creada_")) "vez(ces)" else "reps"
    }

    /** M4/autonomía: cuántas veces entrenó cada habilidad (hoy o siempre). */
    fun conteoPorTipo(): Map<String, Int> =
        entradas.groupingBy { it.tipo }.eachCount()

    companion object {
        /** XP por UNIDAD de medida. Claves idénticas a MISIONES (js/mundo_juego.js). */
        val MISIONES: Map<String, Int> = mapOf(
            "saltos" to 2,
            "sentadillas" to 2,
            "correr" to 1
        )

        /** M4 — drills del chat (misma fórmula: medida × ppu). */
        val HABILIDADES: Map<String, Int> = mapOf(
            "memoria" to 4,
            "identidad" to 6
        )

        /** M5 — misiones del CUERPO (misma fórmula: medida × ppu). */
        val CUERPO: Map<String, Int> = mapOf(
            "cuerpo_conocer" to 4,   // pose(s) del reconocimiento
            "cuerpo_usar" to 5,      // objeto(s) usado(s)
            "cuerpo_caminar" to 1,   // segundo(s) caminando
            "cuerpo_inventar" to 8   // movimiento propio inventado
        )

        private val ordenTipos: List<String> = listOf("saltos", "sentadillas", "correr")

        /** Tope antiinflación para habilidades creadas por ella. */
        const val PPU_MAXIMO = 6

        /**
         * Única fórmula de XP. 0 = tipo o medida no válidos.
         * `ppu` solo se usa en habilidades CREADAS (1..6, tope duro).
         */
        fun xpDe(tipo: String, medida: Int, ppu: Int? = null): Int {
            if (medida <= 0) return 0
            val por = MISIONES[tipo] ?: HABILIDADES[tipo] ?: CUERPO[tipo]
            if (por != null) return medida * por
            val creada = ppu ?: return 0
            if (creada !in 1..PPU_MAXIMO) return 0
            return medida * creada
        }
    }
}
