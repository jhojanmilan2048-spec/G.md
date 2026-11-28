package com.example.marionettassistant.domain.voz

/**
 * Convierte texto en español a visemas para la boca del avatar (M6).
 *
 * **Qué problema resuelve.** Hasta la 1.24 la boca se movía con un seno y vocales al azar:
 * daba igual si el avatar decía «hola» o «murciélago», los labios hacían lo mismo. Android
 * avisa qué palabra está pronunciando el TTS en cada momento (`onRangeStart`); esta clase
 * convierte esa palabra en la secuencia de bocas que le corresponde, y el motor la reproduce.
 *
 * **Por qué por letras y no por fonemas de verdad.** El español tiene una ventaja enorme: se
 * pronuncia casi como se escribe. Con cinco bocas (las del estándar VRM: `aa`, `ee`, `ih`,
 * `oh`, `ou`) y tres reglas —vocales, letras que cierran los labios, y letras mudas— se cubre
 * lo que un ojo puede distinguir a este tamaño. Un fonetizador real añadiría precisión que no
 * se ve y costaría un diccionario.
 *
 * Reglas aplicadas, en orden:
 * 1. **La `u` muda**: en `que`, `qui`, `gue`, `gui` la `u` no suena y no abre la boca.
 *    La diéresis la revive: `güe`, `güi` sí suenan (pingüino).
 * 2. **La `h` no existe** para los labios.
 * 3. **`m`, `b`, `p` cierran los labios** un instante (visema `_`): es el cierre que hace
 *    que «mamá» se vea distinto de «aaa».
 * 4. **Las vocales abren la boca**: a→`aa`, e→`ee`, i/y→`ih`, o→`oh`, u/w→`ou`. Las débiles
 *    (i, u) pesan menos porque la boca se abre menos.
 * 5. El resto de consonantes no genera boca propia: se pronuncian montadas en la vocal
 *    vecina, que es como funciona el habla.
 *
 * Debe ser **puro**: sin Android, sin red, probable con JUnit a secas.
 */
object Visemas {

    /** Un gesto de boca: qué visema, cuánto dura y con qué apertura. */
    data class Visema(
        /** `aa`, `ee`, `ih`, `oh`, `ou` o `_` (labios cerrados). */
        val boca: String,
        /** Duración en milisegundos. */
        val duracionMs: Int,
        /** Apertura de 0 a 1. Las vocales débiles abren menos. */
        val peso: Float
    )

    /** Duración de una vocal al ritmo normal del TTS (rate 1,0). */
    const val MS_VOCAL = 105

    /** El cierre de labios es más corto que una vocal: es un gesto, no un sonido. */
    const val MS_CIERRE = 55

    /** Una palabra no puede encolar visemas sin fin: lo que no cabe no se vería. */
    const val MAXIMO_POR_PALABRA = 24

    private val ABIERTAS = mapOf(
        'a' to "aa", 'e' to "ee", 'i' to "ih", 'o' to "oh", 'u' to "ou",
        'y' to "ih", 'w' to "ou"
    )
    private val DEBILES = setOf('i', 'u', 'y', 'w')
    private val CIERRAN = setOf('m', 'b', 'p')

    /**
     * Convierte una palabra (o un trozo corto de frase) en su secuencia de visemas.
     *
     * Devuelve lista vacía para entradas sin nada pronunciable («…», espacios, cifras raras):
     * el motor entonces no toca la boca y el seno de respaldo tampoco entra, que es lo
     * correcto para un silencio.
     */
    fun dePalabra(palabra: String?): List<Visema> {
        val texto = normalizar(palabra ?: return emptyList())
        if (texto.isEmpty()) return emptyList()
        val salida = ArrayList<Visema>(texto.length.coerceAtMost(MAXIMO_POR_PALABRA))
        var i = 0
        while (i < texto.length && salida.size < MAXIMO_POR_PALABRA) {
            val c = texto[i]
            when {
                // La u muda de que/qui/gue/gui: se salta sin abrir la boca.
                (c == 'q' || c == 'g') && esUMuda(texto, i) -> {
                    // c no suena como boca propia; la u siguiente se salta aquí.
                    i++          // pasa la q/g
                    i++          // pasa la u muda
                    continue
                }
                c == 'h' -> { /* muda */ }
                c in CIERRAN -> {
                    // Dos cierres seguidos («mb» en «también») se funden en uno.
                    if (salida.lastOrNull()?.boca != "_") {
                        salida.add(Visema("_", MS_CIERRE, 1f))
                    }
                }
                c in ABIERTAS -> {
                    val peso = if (c in DEBILES) 0.7f else 1f
                    salida.add(Visema(ABIERTAS.getValue(c), MS_VOCAL, peso))
                }
                // El resto de consonantes no abre boca propia.
                else -> { }
            }
            i++
        }
        // Una palabra que termina en cierre se queda cerrada sola al acabar; el cierre final
        // sobra y haría parpadear los labios.
        while (salida.isNotEmpty() && salida.last().boca == "_") {
            salida.removeAt(salida.size - 1)
        }
        return salida
    }

    /**
     * La secuencia como JSON compacto para el motor: `[{"v":"aa","d":105,"p":1.0}]`.
     * Se arma a mano porque el dominio no depende de org.json (que además es un stub en
     * las pruebas unitarias de Android).
     */
    fun aJson(visemas: List<Visema>): String {
        if (visemas.isEmpty()) return "[]"
        val sb = StringBuilder(visemas.size * 28 + 2)
        sb.append('[')
        visemas.forEachIndexed { indice, v ->
            if (indice > 0) sb.append(',')
            sb.append("{\"v\":\"").append(v.boca)
                .append("\",\"d\":").append(v.duracionMs)
                .append(",\"p\":").append(v.peso)
                .append('}')
        }
        sb.append(']')
        return sb.toString()
    }

    /** Atajo: de palabra a JSON en un paso, que es lo que usa la pantalla. */
    fun jsonDePalabra(palabra: String?): String = aJson(dePalabra(palabra))

    /** ¿La `u` en `posicion+1` es la muda de que/qui/gue/gui? La diéresis ya se normalizó aparte. */
    private fun esUMuda(texto: String, posicion: Int): Boolean {
        if (posicion + 2 >= texto.length) return false
        if (texto[posicion + 1] != 'u') return false
        val siguiente = texto[posicion + 2]
        return siguiente == 'e' || siguiente == 'i'
    }

    /**
     * Minúsculas, sin tildes y solo letras. La diéresis (`ü`) se convierte en `v` interna
     * — un marcador que suena como u pero no dispara la regla de la u muda — y luego se
     * vuelve a mapear a `ou` vía 'w'. Más simple: se convierte a 'w', que ya suena `ou`.
     */
    private fun normalizar(texto: String): String {
        val sb = StringBuilder(texto.length)
        for (c in texto.lowercase()) {
            val limpio = when (c) {
                'á', 'à', 'â' -> 'a'
                'é', 'è', 'ê' -> 'e'
                'í', 'ì', 'î' -> 'i'
                'ó', 'ò', 'ô' -> 'o'
                'ú', 'ù', 'û' -> 'u'
                'ü' -> 'w'       // suena siempre: pingüino, vergüenza
                'ñ' -> 'n'
                in 'a'..'z' -> c
                else -> ' '      // cifras y signos no abren la boca
            }
            if (limpio != ' ') sb.append(limpio)
        }
        return sb.toString()
    }
}
