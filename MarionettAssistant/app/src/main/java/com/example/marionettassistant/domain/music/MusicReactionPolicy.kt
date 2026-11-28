package com.example.marionettassistant.domain.music

/**
 * Lo que el teléfono está reproduciendo ahora mismo.
 *
 * Es un tipo plano a propósito: así la política de reacción se puede probar en JVM sin
 * arrastrar Android ni el servicio de notificaciones.
 */
data class NowPlaying(
    val packageName: String,
    val title: String?,
    val artist: String?,
    val isPlaying: Boolean
) {
    /** Etiqueta corta para mostrar en la interfaz, sin nombres de paquete crudos. */
    fun describe(): String {
        val cancion = title?.takeIf { it.isNotBlank() } ?: return sourceLabel()
        val autor = artist?.takeIf { it.isNotBlank() }
        return if (autor != null) "$cancion — $autor" else cancion
    }

    /** Nombre legible de la app que suena. */
    fun sourceLabel(): String = when {
        packageName.contains("spotify", ignoreCase = true) -> "Spotify"
        // YouTube Music debe ir antes que YouTube: su paquete real es
        // com.google.android.apps.youtube.music y también contiene "youtube".
        packageName.contains("youtube.music", ignoreCase = true) ||
            packageName.contains("youtubemusic", ignoreCase = true) ||
            packageName.contains("music.youtube", ignoreCase = true) -> "YouTube Music"
        packageName.contains("youtube", ignoreCase = true) -> "YouTube"
        packageName.contains("deezer", ignoreCase = true) -> "Deezer"
        packageName.contains("amazon", ignoreCase = true) -> "Amazon Music"
        packageName.contains("soundcloud", ignoreCase = true) -> "SoundCloud"
        packageName.contains("vlc", ignoreCase = true) -> "VLC"
        else -> "otra app"
    }
}

/**
 * Decide si el avatar debe bailar con lo que suena.
 *
 * **Importante y honesto:** el ritmo es una *estimación* estable por canción, no una
 * detección del pulso real del audio. Analizar el audio exigiría el permiso de grabación
 * (`RECORD_AUDIO`) y la API `Visualizer`, que es intrusiva y está deprecada; a cambio de
 * eso, aquí se deriva un BPM plausible del título y del artista, de modo que cada canción
 * se mueve siempre igual y a un ritmo creíble.
 */
object MusicReactionPolicy {

    /** Rango de ritmos que el motor del avatar acepta. */
    const val MIN_BPM = 72
    const val MAX_BPM = 148

    /** Estilos disponibles en el motor del avatar. */
    val STYLES = listOf("groove", "rebote", "balanceo", "giro", "fiesta")

    data class Decision(
        val dance: Boolean,
        val style: String,
        val bpm: Int,
        val party: Boolean,
        val reason: String
    )

    /**
     * @param nowPlaying estado actual del reproductor, o `null` si no hay nada.
     * @param permissionGranted si la persona habilitó el acceso a las notificaciones.
     * @param danceWithMusic preferencia de la persona.
     * @param partyWithMusic si además quiere luces y partículas.
     * @param manualDance si se pidió bailar a mano (manda sobre todo lo demás).
     * @param bpmOverride ritmo medido por la persona con el marcador de pulso;
     *   manda sobre la estimación por hash cuando existe.
     */
    fun decide(
        nowPlaying: NowPlaying?,
        permissionGranted: Boolean,
        danceWithMusic: Boolean,
        partyWithMusic: Boolean,
        manualDance: Boolean = false,
        bpmOverride: Int? = null
    ): Decision {
        if (manualDance) {
            return Decision(
                dance = true,
                style = "groove",
                bpm = 104,
                party = partyWithMusic,
                reason = "baile pedido a mano"
            )
        }
        if (!permissionGranted) {
            return Decision(false, "groove", 104, false, "sin permiso de notificaciones")
        }
        if (!danceWithMusic) {
            return Decision(false, "groove", 104, false, "la persona desactivó bailar con música")
        }
        if (nowPlaying == null || !nowPlaying.isPlaying) {
            return Decision(false, "groove", 104, false, "no hay reproducción activa")
        }
        val bpm = bpmOverride?.takeIf { it in MIN_BPM..MAX_BPM }
            ?: bpmFor(nowPlaying.title, nowPlaying.artist)
        return Decision(
            dance = true,
            style = styleFor(bpm),
            bpm = bpm,
            party = partyWithMusic,
            reason = "suena ${nowPlaying.sourceLabel()}"
        )
    }

    /**
     * Ritmo estable derivado del texto de la canción. La misma canción da siempre el mismo
     * valor; canciones distintas se reparten por todo el rango.
     */
    fun bpmFor(title: String?, artist: String?): Int {
        val base = "${title.orEmpty().trim().lowercase()}|${artist.orEmpty().trim().lowercase()}"
        if (base.isBlank() || base == "|") return 104
        var hash = FNV_OFFSET
        for (char in base) {
            hash = hash xor char.code.toLong()
            hash *= FNV_PRIME
        }
        val span = (MAX_BPM - MIN_BPM).toLong()
        // `ushr` deja el valor sin signo, así que el resto ya es válido como Int.
        val normalizado = ((hash ushr 1) % span).toInt()
        // Se redondea a 4 para que el compás no quede en valores absurdos.
        return MIN_BPM + (normalizado / 4) * 4
    }

    /**
     * Huella opaca de una canción para guardar su ritmo.
     *
     * Se guarda un hash, no el título: así el nombre de lo que escucha la
     * persona **nunca** queda escrito en disco ni viaja en el respaldo. La
     * huella es estable entre arranques porque `String.hashCode` está
     * especificado por el lenguaje.
     */
    fun huellaTema(title: String?, artist: String?): String? =
        claveTema(title, artist)?.let { "t" + Integer.toHexString(it.hashCode()) }

    /**
     * Clave estable de una canción para guardar su ritmo medido a mano.
     * Sin título ni artista devuelve `null`: no tiene sentido calibrar «nada».
     */
    fun claveTema(title: String?, artist: String?): String? {
        val t = title?.trim()?.lowercase().orEmpty()
        if (t.isBlank()) return null
        val a = artist?.trim()?.lowercase().orEmpty()
        return "$t|$a"
    }

    /** Elige un estilo coherente con el ritmo. */
    fun styleFor(bpm: Int): String = when {
        bpm >= 132 -> "fiesta"
        bpm >= 116 -> "giro"
        bpm >= 100 -> "groove"
        bpm >= 88 -> "balanceo"
        else -> "rebote"
    }

    // 0xCBF29CE484222325 y 0x100000001B3 expresados como Long con signo:
    // un `const val` no admite llamadas como .toLong(), así que van literales.
    private const val FNV_OFFSET = -3750763034362895579L
    private const val FNV_PRIME = 1099511628211L
}
