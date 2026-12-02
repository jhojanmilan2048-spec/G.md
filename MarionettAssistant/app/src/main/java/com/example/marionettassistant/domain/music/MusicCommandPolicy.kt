package com.example.marionettassistant.domain.music

/**
 * MusicCommandPolicy.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Convierte lo que escribe o dice la persona en una orden de reproducción.
 *
 * Reglas de diseño, todas deliberadas:
 *
 *  - **Conservador.** Es peor robarle un mensaje al chat que no entender una
 *    orden de música. Ante la duda, devuelve `null` y el mensaje sigue su curso
 *    normal hacia el modelo.
 *  - **Una pregunta no es una orden.** Si el texto lleva «¿?», no se interpreta.
 *    «¿Qué es una pausa?» tiene que contestarlo el chat, no pausar Spotify.
 *  - **Frases cortas.** Más de [MAXIMO_PALABRAS] palabras ya no es una orden
 *    suelta: es una frase, y se deja pasar.
 *  - **Las órdenes ambiguas necesitan contexto.** «Siguiente» a secas solo se
 *    acepta si hay música sonando o si se nombra la música/canción. «Sube el
 *    volumen» no necesita contexto: no significa otra cosa.
 *  - **Sin dependencias de Android.** Se prueba en JVM, sin dispositivo.
 */
object MusicCommandPolicy {

    enum class Accion {
        REPRODUCIR,
        PAUSAR,
        SIGUIENTE,
        ANTERIOR,
        SUBIR_VOLUMEN,
        BAJAR_VOLUMEN,
        SILENCIAR
    }

    /** Más allá de esto, es una frase y no una orden. */
    const val MAXIMO_PALABRAS = 6

    /**
     * Palabras que no cambian el sentido de la orden: cortesías, muletillas y
     * el nombre de la app donde suena. Se quitan antes de comparar.
     */
    private val RELLENO = setOf(
        "por", "favor", "oye", "marionett", "me", "puedes", "podrias", "quiero",
        "que", "un", "poco", "ya", "ahora", "porfa", "please", "la", "el", "los",
        "las", "de", "del", "spotify", "pulsar", "youtube", "deezer", "app"
    )

    /** Órdenes que solo valen si se habla de música o si ya está sonando. */
    private val AMBIGUAS = setOf(
        "pausa", "play", "stop", "siguiente", "anterior", "next", "previous",
        "silencio", "mute", "continua", "reanuda", "alto"
    )

    /**
     * Frases en lenguaje natural. Se normalizan con [palabrasClave] al construir
     * el objeto, para que la comparación sea siempre manzana con manzana: si se
     * quita relleno de un lado, hay que quitarlo del otro.
     */
    private val FRASES_CRUDAS: Map<Accion, Set<String>> = mapOf(
        Accion.REPRODUCIR to setOf(
            "pon musica", "reproduce", "reproduce musica", "dale play",
            "play", "pon algo", "pon una cancion", "pon tema",
            "continua la musica", "sigue la musica", "reanuda",
            "reanuda la musica", "vuelve a darle play"
        ),
        Accion.PAUSAR to setOf(
            "pausa", "pausa la musica", "para la musica", "deten la musica",
            "detiene la musica", "stop", "alto la musica", "corta la musica"
        ),
        Accion.SIGUIENTE to setOf(
            "siguiente", "siguiente cancion", "siguiente tema", "otra cancion",
            "cambia de cancion", "cambia la cancion", "pasa la cancion",
            "next", "otro tema", "salta esta"
        ),
        Accion.ANTERIOR to setOf(
            "anterior", "cancion anterior", "tema anterior",
            "vuelve a la anterior", "previous", "la de antes"
        ),
        Accion.SUBIR_VOLUMEN to setOf(
            "sube el volumen", "mas volumen", "sube la musica", "sube el sonido",
            "volumen arriba", "sube volumen"
        ),
        Accion.BAJAR_VOLUMEN to setOf(
            "baja el volumen", "menos volumen", "baja la musica", "baja el sonido",
            "volumen abajo", "baja volumen"
        ),
        Accion.SILENCIAR to setOf(
            "silencio", "silencia", "silencia la musica", "mute", "sin sonido",
            "quita el sonido", "quita la musica"
        )
    )

    private val FRASES: Map<Accion, Set<String>> = FRASES_CRUDAS.mapValues { (_, frases) ->
        frases.map { frase -> palabrasClave(frase).joinToString(" ") }.toSet()
    }

    /** Palabras que, si aparecen, indican que la orden habla de música. */
    private val SENAL_MUSICA = setOf(
        "musica", "cancion", "tema", "sonido", "volumen", "audio", "playlist"
    )

    /**
     * Quita acentos y signos, pasa a minúsculas y colapsa espacios.
     * Mismo criterio que [com.example.marionettassistant.domain.agent.AgentIntentPolicy.normalizar].
     */
    fun normalizar(texto: String): String {
        val sinAcentos = java.text.Normalizer
            .normalize(texto, java.text.Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
        return sinAcentos
            .lowercase(java.util.Locale.ROOT)
            .replace(Regex("[^a-z0-9 ]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    private fun palabrasClave(texto: String): List<String> =
        normalizar(texto).split(' ').filter { it.isNotBlank() && it !in RELLENO }

    /**
     * @param texto lo que escribió o dijo la persona.
     * @param hayMusicaSonando si ahora mismo hay una sesión de música reproduciendo.
     * @return la acción a ejecutar, o `null` si el mensaje no es una orden de música.
     */
    fun interpretar(texto: String, hayMusicaSonando: Boolean): Accion? {
        val original = texto.trim()
        if (original.isEmpty()) return null

        // Una pregunta se responde, no se obedece.
        if (original.contains('?') || original.contains('¿')) return null

        val normalizado = normalizar(original)
        if (normalizado.isEmpty()) return null
        if (normalizado.split(' ').size > MAXIMO_PALABRAS) return null

        val clave = palabrasClave(original)
        if (clave.isEmpty()) return null

        val frase = clave.joinToString(" ")
        val accion = FRASES.entries.firstOrNull { (_, lista) -> frase in lista }?.key
            ?: return null

        // «Siguiente», «pausa» o «silencio» a secas necesitan saber de qué hablamos.
        val ambigua = clave.size == 1 && clave.first() in AMBIGUAS
        val hablaDeMusica = clave.any { it in SENAL_MUSICA }
        if (ambigua && !hablaDeMusica && !hayMusicaSonando) return null

        return accion
    }

    // ─── M7.12: «reproduce X» → consulta para el reproductor en línea ───

    /** Orden de música: la acción y, si la hay, la canción concreta a buscar. */
    data class Orden(val accion: Accion, val consulta: String?)

    /** Más allá de esto, la consulta es una frase y se deja para el chat. */
    const val MAXIMO_CONSULTA = 10

    /**
     * Verbos que, **anclados al inicio** (tras las cortesías), significan
     * «esto es una canción que quiero oír». El más largo se compara primero
     * («busca y reproduce» antes que «reproduce», «ponme» antes que «pon»).
     */
    private val VERBOS_CONSULTA = listOf(
        "busca y reproduce", "busca y pon", "da play a",
        "reproduce", "ponme", "pon"
    )

    /** Palabras que no forman parte del título pedido («pon música», «una canción»…). */
    private val NO_CANCION = setOf(
        "musica", "cancion", "canciones", "cancioncita", "tema", "temas",
        "algo", "algun", "alguna", "alguno", "uno", "una", "unos", "unas"
    )

    /**
     * Como [interpretar], pero devuelve además la canción concreta de
     * «reproduce/pon X» para que el **reproductor en línea** (M7.12,
     * conexión con Mochy-Music) la busque: así «cualquier música» se oye,
     * no solo la biblioteca local.
     *
     * Conservador como siempre: pregunta → `null`; el verbo tiene que
     * empezar la frase (tras cortesías) — «explícame cómo poner música»
     * sigue siendo para el chat; y si no hay canción concreta se delega en
     * [interpretar] («pon música» sigue siendo REPRODUCIR sin consulta).
     */
    fun interpretarOrden(texto: String, hayMusicaSonando: Boolean): Orden? {
        val original = texto.trim()
        if (original.isEmpty()) return null
        if (original.contains('?') || original.contains('¿')) return null

        extraerConsulta(original)?.let { consulta ->
            return Orden(Accion.REPRODUCIR, consulta)
        }
        val accion = interpretar(original, hayMusicaSonando) ?: return null
        return Orden(accion, null)
    }

    /**
     * «reproduce bohemian rhapsody de queen» → «bohemian rhapsody queen»
     * (se quitan cortesías y palabras que no son del título).
     */
    private fun extraerConsulta(texto: String): String? {
        val normalizado = normalizar(texto)
        if (normalizado.isEmpty()) return null
        val palabras = normalizado.split(' ').filter { it.isNotBlank() }

        var i = 0
        while (i < palabras.size && palabras[i] in RELLENO) i++
        if (i >= palabras.size) return null

        val verbo = VERBOS_CONSULTA.firstOrNull { v ->
            val partes = v.split(' ')
            palabras.size >= i + partes.size &&
                palabras.subList(i, i + partes.size) == partes
        } ?: return null
        i += verbo.split(' ').size

        val resto = palabras.drop(i).filter { it !in RELLENO && it !in NO_CANCION }
        if (resto.isEmpty() || resto.size > MAXIMO_CONSULTA) return null
        return resto.joinToString(" ")
    }

    /** Texto de confirmación. Se devuelve junto con la acción para la respuesta del chat. */
    fun confirmacion(accion: Accion, cancion: String?): String = when (accion) {
        Accion.REPRODUCIR -> if (cancion != null) "Reproduciendo: $cancion." else "Dale, que suene."
        Accion.PAUSAR -> "Pausado."
        Accion.SIGUIENTE -> "Siguiente."
        Accion.ANTERIOR -> "A la anterior."
        Accion.SUBIR_VOLUMEN -> "Subiendo el volumen."
        Accion.BAJAR_VOLUMEN -> "Bajando el volumen."
        Accion.SILENCIAR -> "Silencio."
    }
}
