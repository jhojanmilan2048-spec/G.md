package com.example.marionettassistant.domain.entrenamiento

/** Una sesión del diario. `xp` SIEMPRE = xpDe(tipo, medida): no hay otra vía. */
data class EntrenaRegistro(val fecha: String, val tipo: String, val medida: Int, val xp: Int)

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
    fun registrar(fecha: String, tipo: String, medida: Int): EntrenaRegistro? {
        val xp = xpDe(tipo, medida)
        if (xp <= 0) return null
        val r = EntrenaRegistro(fecha, tipo, medida, xp)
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
            if (xpDe(r.tipo, r.medida) != r.xp) {
                return Verificacion(false, "XP fuera de fórmula en ${r.fecha} (${r.tipo})")
            }
        }
        val esperado = entradas.sumOf { xpDe(it.tipo, it.medida) }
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

    private fun unidad(r: EntrenaRegistro): String =
        if (r.tipo == "correr") "s" else "reps"

    companion object {
        /** XP por UNIDAD de medida. Claves idénticas a MISIONES (js/mundo_juego.js). */
        val MISIONES: Map<String, Int> = mapOf(
            "saltos" to 2,
            "sentadillas" to 2,
            "correr" to 1
        )

        private val ordenTipos: List<String> = listOf("saltos", "sentadillas", "correr")

        /** Única fórmula de XP. 0 = tipo o medida no válidos. */
        fun xpDe(tipo: String, medida: Int): Int {
            val por = MISIONES[tipo] ?: return 0
            if (medida <= 0) return 0
            return medida * por
        }
    }
}
