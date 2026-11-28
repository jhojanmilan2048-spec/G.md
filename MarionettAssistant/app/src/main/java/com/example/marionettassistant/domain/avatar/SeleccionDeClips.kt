package com.example.marionettassistant.domain.avatar

import java.text.Normalizer
import java.util.Locale

/**
 * Elegir **qué** clip poner: por nombre, por categoría, con favoritos y vetos.
 *
 * Es lógica pura a propósito. El motor 3D no debe decidir esto, y así se puede
 * probar sin Android ni sin el pack de animaciones.
 *
 * Reglas de producto:
 *  - Lo vetado **no sale nunca**, ni al azar ni por nombre. Vetar es la única
 *    forma que tiene la persona de quitarse de encima un clip que no le gusta.
 *  - Los favoritos salen el doble. No se excluye nada por ser favorito de otro.
 *  - Si el texto no coincide con ningún clip, se devuelven los parecidos en vez
 *    de nada: un «no existe» a secas no ayuda a nadie.
 */
object SeleccionDeClips {

    /** Minúsculas y sin acentos: «Rápido» y «rapido» son lo mismo al buscar. */
    fun normalizar(texto: String): String {
        val limpio = Normalizer.normalize(texto, Normalizer.Form.NFD)
            .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
        return limpio.lowercase(Locale.ROOT).trim()
    }

    /** Cómo se arranca una orden: nombre del avatar, saludos, cortesías. */
    private val PRECEDENTES = setOf(
        "marionett", "marionet", "oye", "hola", "hey", "buenas", "vale", "ok", "okay",
        "por", "favor", "porfa", "porfavor", "ponte", "pon", "ponme", "a"
    )

    /** Verbos que convierten una frase en una orden de baile. */
    private val VERBOS = setOf("baila", "bailar", "bailes", "bailalo", "bailala", "dance")

    /** Palabras que se quitan del nombre pedido: no forman parte del archivo. */
    private val RESTOS = setOf(
        "el", "la", "los", "las", "un", "una", "de", "del", "al", "clip", "animacion",
        "video", "ahora", "ya", "please", "the", "a", "ese", "esa", "este", "esta"
    )

    /**
     * Saca el nombre del clip de una orden de chat o de voz.
     *
     * La regla es simple a propósito: se saltan los arranques conocidos
     * («Marionett,», «oye», «por favor») y lo siguiente tiene que ser un verbo de
     * baile. Así «baila boombastic» es una orden y «quiero bailar contigo» no.
     *
     * Devuelve `null` cuando no queda nombre (un «baila» a secas): en ese caso
     * el baile sigue siendo al azar, como hasta ahora.
     */
    fun pedidoDeBaile(texto: String): String? {
        // La puntuación se vuelve espacio antes de analizar: «Marionett, baila
        // toothless» tiene una coma que antes rompía el reconocimiento.
        val n = normalizar(texto).replace(Regex("[^a-z0-9@]+"), " ").trim()
        if (n.isEmpty()) return null
        val palabras = n.split(" ").filter { it.isNotBlank() }

        var i = 0
        while (i < palabras.size && palabras[i] in PRECEDENTES) i++
        if (i >= palabras.size || palabras[i] !in VERBOS) return null

        // Las palabras que quedan tras el verbo, sin las de relleno.
        val resto = palabras.drop(i + 1).filterNot { it in RESTOS || it in PRECEDENTES }
        return if (resto.isEmpty()) null else resto.joinToString(" ")
    }

    /**
     * Busca clips por nombre y los devuelve ordenados por parecido.
     *
     * @param nombres archivos o nombres ya legibles; da igual, se normaliza.
     * @return lista ordenada (mejor primero). Vacía si no hay nada parecido.
     */
    fun buscar(nombres: List<String>, consulta: String, maximo: Int = 8): List<String> {
        val q = normalizar(consulta)
        if (q.isBlank()) return emptyList()
        val palabras = q.split(Regex("\\s+")).filter { it.isNotBlank() }

        val puntuados = nombres.mapNotNull { nombre ->
            val n = normalizar(nombre)
            var puntos = 0
            // Coincidencia exacta del nombre completo: lo primero.
            if (n == q) puntos += 1000
            // El nombre contiene la consulta entera seguida.
            if (n.contains(q)) puntos += 400
            // Todas las palabras aparecen (en cualquier orden).
            val encontradas = palabras.count { n.contains(it) }
            if (encontradas == palabras.size) puntos += 200
            puntos += encontradas * 30
            // Bonus por coincidencia al principio o por palabra completa.
            if (palabras.any { Regex("(^|[^a-z0-9])${Regex.escape(it)}([^a-z0-9]|$)").containsMatchIn(n) }) {
                puntos += 60
            }
            // Tolerancia a erratas: «bombastic» debe encontrar «boombastic».
            // Solo si no hubo coincidencia exacta, para no ensuciar el orden.
            if (puntos == 0) {
                val palabrasNombre = n.split(Regex("[^a-z0-9@]+")).filter { it.isNotBlank() }
                for (q1 in palabras) {
                    val tope = maxOf(1, q1.length / 4)
                    val mejor = palabrasNombre.minOfOrNull { distanciaEdicion(it, q1) } ?: Int.MAX_VALUE
                    if (mejor <= tope) puntos += 120 - 25 * mejor
                }
            }
            // Castigo suave por nombre muy largo: «Dance46-lets-groove-2» no debe
            // ganar a «Dance46-lets-groove» cuando se pide «lets groove».
            puntos -= (n.length / 40)
            if (puntos <= 0) null else nombre to puntos
        }
        return puntuados
            .sortedByDescending { it.second }
            .take(maximo)
            .map { it.first }
    }

    /**
     * Elige uno al azar pero con peso.
     *
     * @param nombres candidatos (normalmente ya sin vetados).
     * @param favoritos los que pesan doble.
     * @param aleatorio valor en [0, 1) que se pasa desde fuera para poder probarlo.
     * @return el elegido, o `null` si no hay candidatos.
     */
    fun elegir(
        nombres: List<String>,
        favoritos: Set<String> = emptySet(),
        aleatorio: Double = 0.5
    ): String? {
        if (nombres.isEmpty()) return null
        if (nombres.size == 1) return nombres.first()

        val pesos = nombres.map { if (it in favoritos) 2.0 else 1.0 }
        val total = pesos.sum()
        var punto = (aleatorio.coerceIn(0.0, 0.999999)) * total
        for ((indice, nombre) in nombres.withIndex()) {
            punto -= pesos[indice]
            if (punto < 0) return nombre
        }
        return nombres.last()
    }

    /**
     * Distancia de edición (Levenshtein) entre dos palabras.
     *
     * Se usa solo para admitir una errata al pedir un clip por nombre. Corta en
     * cuanto se pasa de `tope`, que es lo único que la hace barata.
     */
    internal fun distanciaEdicion(a: String, b: String, tope: Int = 3): Int {
        if (a == b) return 0
        if (kotlin.math.abs(a.length - b.length) > tope) return tope + 1
        var anterior = IntArray(b.length + 1) { it }
        var actual = IntArray(b.length + 1)
        for (i in 1..a.length) {
            actual[0] = i
            var minimo = actual[0]
            for (j in 1..b.length) {
                val coste = if (a[i - 1] == b[j - 1]) 0 else 1
                actual[j] = minOf(anterior[j] + 1, actual[j - 1] + 1, anterior[j - 1] + coste)
                if (actual[j] < minimo) minimo = actual[j]
            }
            if (minimo > tope) return tope + 1
            val tmp = anterior; anterior = actual; actual = tmp
        }
        return anterior[b.length]
    }

    /** Deja fuera lo vetado. Si eso dejara la lista vacía, se respeta el veto igual. */
    fun sinVetados(nombres: List<String>, vetados: Set<String>): List<String> =
        nombres.filterNot { it in vetados }
}
