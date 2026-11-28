package com.example.marionettassistant.data.local

/**
 * Huella barata de una captura para no repetir trabajo.
 *
 * Se calcula muestreando una rejilla pequeña de píxeles (por defecto 16×16), no comparando
 * imágenes completas: cuesta microsegundos y basta para detectar que la pantalla no cambió.
 * Si la huella coincide con la anterior, la app reutiliza el análisis ya hecho en lugar de
 * volver a ejecutar OCR y perceptor.
 *
 * Objeto puro: recibe los píxeles ARGB ya leídos, sin depender de `android.graphics`.
 */
object ScreenFrameFingerprint {

    /** Rejilla por lado usada al muestrear. */
    const val GRID = 16

    /**
     * Calcula una huella de 64 bits a partir de una rejilla de luminancias.
     *
     * @param luminance luminancias (0–255) en orden de filas; debe tener [GRID] × [GRID] valores.
     * @return huella, o `null` si la rejilla no tiene el tamaño esperado.
     */
    fun fromLuminanceGrid(luminance: IntArray): Long? {
        if (luminance.size != GRID * GRID) return null
        var hash = -0x340d631b7bdddcdbL // FNV-1a 64 offset basis
        for (value in luminance) {
            hash = hash xor (value.toLong() and 0xFF)
            hash *= 0x100000001b3L
        }
        return hash
    }

    /**
     * Reduce una muestra ARGB tomando el canal verde (aproximación de luminancia suficiente
     * para detectar cambios de pantalla) en una rejilla de [GRID] × [GRID].
     *
     * @param argb píxeles en orden de filas, longitud `width * height`.
     */
    fun luminanceGridFromArgb(argb: IntArray, width: Int, height: Int): IntArray? {
        if (width < GRID || height < GRID || argb.size < width * height) return null
        val grid = IntArray(GRID * GRID)
        var index = 0
        for (row in 0 until GRID) {
            val y = (row * height + height / (GRID * 2)) / GRID
            for (col in 0 until GRID) {
                val x = (col * width + width / (GRID * 2)) / GRID
                val pixel = argb[(y * width + x).coerceIn(0, argb.lastIndex)]
                val green = (pixel shr 8) and 0xFF
                val red = (pixel shr 16) and 0xFF
                val blue = pixel and 0xFF
                // Luminancia entera aproximada (ITU-R BT.601).
                grid[index++] = (red * 77 + green * 150 + blue * 29) shr 8
            }
        }
        return grid
    }

    /**
     * `true` si dos huellas describen la misma pantalla dentro de la tolerancia.
     * Una tolerancia de 0 exige igualdad exacta.
     */
    fun sameFrame(previous: Long?, current: Long?, tolerance: Int = 0): Boolean {
        if (previous == null || current == null) return false
        if (tolerance <= 0) return previous == current
        // Comparación laxa: cuenta cuántos bits difieren.
        val diff = java.lang.Long.bitCount(previous xor current)
        return diff <= tolerance
    }
}
