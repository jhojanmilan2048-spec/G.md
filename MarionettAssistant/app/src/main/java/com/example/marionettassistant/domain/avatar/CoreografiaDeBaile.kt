package com.example.marionettassistant.domain.avatar

/**
 * Arma una coreografía con los bailes que hay (M1).
 *
 * **El problema que resuelve.** En el pack del usuario, 9 clips de la carpeta de
 * baile duran menos de 1,5 s y 2 pasan de 35 s. El motor los descarta cuando
 * elige un baile al azar, porque un clip de 0,33 s es un salto y uno de 163 s no
 * termina nunca. Descartarlos es tirar el 14 % del pack de baile.
 *
 * **La idea.** Esos clips no son coreografías: son **piezas**. Una coreografía
 * es una base que se repite y remates cortos entre medias. Así el de 0,33 s hace
 * de remate (donde un salto queda bien) y el de 163 s no entra nunca como pieza
 * entera: se usa recortado por el número de vueltas.
 *
 * Lógica pura: se puede probar sin Android y sin el pack.
 */
object CoreografiaDeBaile {

    /** Una pieza de la coreografía, tal como la entiende el motor. */
    data class Pieza(
        val ruta: String,
        /** Cuántas veces se repite antes de pasar a la siguiente. */
        val vueltas: Int
    )

    /** Un clip candidato, con lo que se sabe de él. */
    data class Candidato(
        val ruta: String,
        /** Duración en segundos. `null` si todavía no se ha medido. */
        val duracion: Double? = null
    )

    /** Ventana de lo que sirve como **base** de una coreografía. */
    const val BASE_MINIMA = 1.5
    const val BASE_MAXIMA = 35.0
    /** Un remate es corto por definición: entra entre dos bases. */
    const val REMATE_MAXIMO = 3.0
    /** Cuántas vueltas se le pide a la base antes de meter un remate. */
    const val VUELTAS_BASE = 2

    /**
     * Separa los candidatos en bases y remates.
     *
     * Los de duración desconocida cuentan como base: es el caso de un pack sin
     * medir todavía, y una base larga se corrige sola con las vueltas.
     */
    fun clasificar(candidatos: List<Candidato>): Pair<List<Candidato>, List<Candidato>> {
        val bases = candidatos.filter { c ->
            val d = c.duracion
            d == null || d in BASE_MINIMA..BASE_MAXIMA
        }
        val remates = candidatos.filter { c ->
            val d = c.duracion
            d != null && d <= REMATE_MAXIMO
        }
        return bases to remates
    }

    /**
     * Construye el programa de la coreografía.
     *
     * Estructura: `base (× VUELTAS_BASE) → remate → base → remate …`
     *
     * @param candidatos bailes disponibles (ya sin vetados).
     * @param aleatorio valor en [0, 1) para elegir; se pasa desde fuera para
     *   poder probarlo.
     * @return lista de piezas, o vacía si no hay ninguna base utilizable.
     */
    fun programar(
        candidatos: List<Candidato>,
        aleatorio: Double = 0.5,
        /**
         * F9: la ruta del clip que la persona aprobó en el ensayo para esta canción.
         * Si está entre las bases, la coreografía arranca con él en vez del azar;
         * si no está (lo borró, lo vetó, no es base), se ignora sin ruido.
         */
        preferida: String? = null
    ): List<Pieza> {
        val (bases, remates) = clasificar(candidatos)
        if (bases.isEmpty()) return emptyList()

        val base = preferida?.let { ruta -> bases.firstOrNull { it.ruta == ruta } }
            ?: bases[(aleatorio.coerceIn(0.0, 0.999999) * bases.size).toInt()
                .coerceIn(0, bases.size - 1)]
        val programa = mutableListOf(Pieza(base.ruta, VUELTAS_BASE))

        // Sin remates, la coreografía es la base repitiéndose: sigue sirviendo,
        // porque el motor la encadena consigo misma y no vuelve a reposo.
        if (remates.isEmpty()) {
            programa.add(Pieza(base.ruta, VUELTAS_BASE))
            return programa
        }

        // Dos remates distintos si se puede; si solo hay uno, se alterna.
        val elegidos = if (remates.size == 1) {
            listOf(remates[0], remates[0])
        } else {
            val primero = remates[(aleatorio.coerceIn(0.0, 0.999999) * remates.size).toInt()
                .coerceIn(0, remates.size - 1)]
            val segundo = remates.first { it.ruta != primero.ruta }
            listOf(primero, segundo)
        }
        for (remate in elegidos) {
            programa.add(Pieza(base.ruta, VUELTAS_BASE))
            programa.add(Pieza(remate.ruta, 1))
        }
        return programa
    }

    /** El programa en el JSON que espera el motor. */
    fun comoJson(piezas: List<Pieza>): String =
        piezas.joinToString(prefix = "[", postfix = "]") { p ->
            "{\"ruta\":${comillas(p.ruta)},\"vueltas\":${p.vueltas}}"
        }

    private fun comillas(texto: String): String =
        "\"" + texto.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
}
