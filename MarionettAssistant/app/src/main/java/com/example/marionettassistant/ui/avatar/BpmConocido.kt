package com.example.marionettassistant.ui.avatar

/**
 * Ritmo medido de los bailes del pack oficial, en cuadros por minuto.
 *
 * Los valores salen del análisis del pack (reproducción cuadro a cuadro con
 * métricas de la onda vertical de la cadera,2026-12-05): es el respaldo cuando
 * la galería todavía no ha medido un clip con el WebView. Sin BPM no hay
 * selección por ritmo (M10) ni información de tempo en la galería.
 *
 * Solo bailes del pack: los gestos y los clips de la persona no entran aquí.
 * Si un clip se mide después en la galería, manda lo medido (ver
 * `MetadatosClips.bpmDe`).
 */
object BpmConocido {

    /** nombre del archivo sin extensión, en minúsculas → BPM medido. */
    private val POR_NOMBRE = mapOf(
        "dance10-rickroll" to 65,
        "dance13-boogie" to 22,
        "dance2-poke" to 104,
        "dance20-swim" to 39,
        "dance26-jiggle" to 107,
        "dance36-tetowiggle" to 111,
        "dance38-caramelldansen" to 122,
        "dance39-macarena" to 117,
        "dance43-boom-boom-bass" to 44,
        "dance44-luxe-fit" to 57,
        "dance46-lets-groove" to 125,
        "dance47-lets-groove-2" to 125,
        "dance48-honeypie-up" to 115,
        "dance49-girls-secret-room" to 115,
        "dance5-popular" to 124,
        "dance50-boombastic" to 44,
        "raredance12-dai-dai" to 111,
        "raredance3-california" to 111
    )

    /**
     * BPM del clip si es uno de los conocidos;0 en caso contrario.
     * Acepta la ruta completa (`anim/Dance39-macarena.vrma`) o el nombre solo.
     */
    fun porRuta(ruta: String): Int {
        val nombre = ruta.substringAfterLast('/')
            .substringBeforeLast('.')
            .trim()
            .lowercase()
        if (nombre.isEmpty()) return 0
        return POR_NOMBRE[nombre] ?: 0
    }
}
