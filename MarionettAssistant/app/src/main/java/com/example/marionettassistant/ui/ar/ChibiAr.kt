package com.example.marionettassistant.ui.ar

/**
 * M38 — LA FIGURA DE LA AR: especificación PURA de lo que se coloca
 * sobre el plano. M37 puso una figurita de esferas y Jhojan la rechazó
 * («es horrible, cambia al chibi por el VRM») → M38 coloca **ELLA**:
 * el VRM tal cual, en una copia posada (`Marionett_ar.glb`, brazos a
 * ~45° en vez del T-pose de exportación). El `.vrm` del cuarto NO se
 * toca: es un archivo aparte.
 *
 * Sin azar (regla del proyecto): reacción y frase salen de contadores
 * pares/impares; la escala y la altura de la etiqueta son constantes.
 */
object ChibiAr {

    enum class Reaccion { SALTO, INCLINAR }

    /**
     * Escala de la AR: ella mide ~1.6 m — a0.28 queda una figurita
     * de ~45 cm sobre la mesa (y la escala con dos dedos si quieres).
     */
    const val ESCALA_AR = 0.28f

    /** Punto donde flota la etiqueta (tarjeta) sobre su cabeza. */
    const val Y_ETIQUETA = 0.50f

    /** Impar = salto, par = inclinación: mismo toque, misma reacción. */
    fun reaccionPara(toques: Int): Reaccion =
        if (toques % 2 == 1) Reaccion.SALTO else Reaccion.INCLINAR

    private val FRASES = listOf(
        "¡Hola!",
        "¿Otra vez?",
        "Bueno… ya sé que existo."
    )

    /** Frase cíclica por toque (la primera es la de siempre: ¡Hola!). */
    fun frasePara(toques: Int): String {
        val i = if (toques <= 0) 0 else (toques - 1) % FRASES.size
        return FRASES[i]
    }
}
