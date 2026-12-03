package com.example.marionettassistant.domain.juegos

/**
 * BoostJuegos.kt — M8.2
 * ─────────────────────
 * Parte pura del **boost real**: entiende la salida de
 * `ps -A -o RSS,NAME` y `pm list packages -3` (leídas con Shizuku) y
 * calcula los deltas de RAM/procesos que el panel enseña antes y después
 * del `am kill`. **Puro Kotlin**: se prueba en JVM.
 *
 * Reglas de seguridad, todas deliberadas:
 *  - solo apps de **terceros** (las del sistema no se tocan);
 *  - nunca nuestra app ni el juego que se va a lanzar;
 *  - de mayor a menor RSS y con tope: primero lo que más memoria come.
 */
object BoostJuegos {

    data class Proceso(val nombre: String, val rssKb: Long)

    /**
     * Líneas de `ps -A -o RSS,NAME` → procesos. Tolera el prefijo `OK:`
     * del servicio de shell y descarta la cabecera (la primera columna
     * tiene que ser un número).
     */
    fun procesos(salidaPs: String): List<Proceso> {
        val limpia = salidaPs.removePrefix("OK:").trim()
        if (limpia.isEmpty()) return emptyList()
        val out = ArrayList<Proceso>(64)
        for (linea in limpia.lines()) {
            val partes = linea.trim().split(Regex("\\s+"))
            if (partes.size < 2) continue
            val rss = partes[0].toLongOrNull() ?: continue   // cabecera u artefacto
            val nombre = partes[1]
            if (nombre.isEmpty()) continue
            out += Proceso(nombre, rss)
        }
        return out
    }

    /** Suma de RSS por paquete base (`com.foo:remote` → `com.foo`). */
    fun rssPorPaquete(procesos: List<Proceso>): Map<String, Long> {
        val out = HashMap<String, Long>(procesos.size)
        for (p in procesos) {
            val base = p.nombre.substringBefore(':')
            out[base] = (out[base] ?: 0L) + p.rssKb
        }
        return out
    }

    /** `pm list packages -3` → paquetes de terceros (sin «package:»). */
    fun paquetesDeTerceros(salidaPm: String): Set<String> {
        val limpia = salidaPm.removePrefix("OK:").trim()
        val out = HashSet<String>(64)
        for (linea in limpia.lines()) {
            val t = linea.trim()
            if (t.isEmpty()) continue
            val paq = t.substringAfter("package:", missingDelimiterValue = "").trim()
            if (paq.isNotEmpty()) out += paq
        }
        return out
    }

    /**
     * A quién se le pega `am kill`: solo terceros, fuera los excluidos
     * (nuestra app y el juego destino), de mayor a menor RSS, con tope.
     */
    fun candidatos(
        rss: Map<String, Long>,
        terceros: Set<String>,
        excluir: Set<String>,
        tope: Int = 25
    ): List<String> = rss.entries
        .filter { it.key in terceros && it.key !in excluir }
        .sortedByDescending { it.value }
        .take(tope)
        .map { it.key }

    /** «3.4 GB» — bytes a texto legible. */
    fun formatoGb(bytes: Long): String =
        String.format(java.util.Locale.US, "%.1f GB", bytes / (1024.0 * 1024.0 * 1024.0))

    /** Misma fórmula, pero la entrada viene en MB (estado.availableRamMb). */
    fun formatoGbMb(mb: Number): String =
        String.format(java.util.Locale.US, "%.1f GB", mb.toDouble() / 1_024.0)

    /** «+1.2 GB» / «-0.3 GB» / «sin cambio» — delta de RAM libre. */
    fun deltaRam(antes: Long, despues: Long): String {
        val diff = despues - antes
        if (Math.abs(diff) < 50L * 1024 * 1024) return "sin cambio"
        val signo = if (diff > 0) "+" else "-"
        return signo + formatoGb(Math.abs(diff))
    }
}
