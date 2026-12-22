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
     * Altura VERDADERA (pedido en M39): el VRM ya está en metros
     * (~1.6 m) — escala1.0 = ella de verdad, tal cual en su cuarto.
     * La etiqueta va sobre la cabeza (~1.63 m + margen).
     */
    const val ESCALA_AR = 1.0f

    /** Punto donde flota la etiqueta (tarjeta) sobre su cabeza. */
    const val Y_ETIQUETA = 1.75f

    /**
     * Ruta fija de paseo (metros, local al ancla): un circuito de
     *6 paradas alrededor de donde la colocaste. Sin azar: misma
     * ruta siempre, en el mismo orden.
     */
    val RUTA = listOf(
        floatArrayOf(0.6f, 0f),
        floatArrayOf(0.6f, -0.6f),
        floatArrayOf(0f, -0.6f),
        floatArrayOf(-0.6f, -0.6f),
        floatArrayOf(-0.6f, 0f),
        floatArrayOf(0f, 0f)
    )

    /** A0.5 m/s: cada tramo dura lo que su distancia (determinista). */
    fun duracionPaseo(metros: Float): Long =
        (metros / 0.5f * 1000f).toLong().coerceAtLeast(900L)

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
