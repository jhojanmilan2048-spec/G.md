package com.example.marionettassistant.ui.ar

/**
 * M37 — EL CHIBI3D DE LA AR: especificación PURA de la figurita con que
 * la realidad aumentada reemplaza a la tarjeta plana. Ella sale como
 * MODELO (esferas con volumen, se puede caminar alrededor), nunca el
 * Avatar VRM: en la AR no se carga el VRM (17 MB) — solo este chibi.
 *
 * Sin azar (regla del proyecto): la geometría es una lista fija de
 * esferas en metros, y toques pares/impares deciden reacción y frase.
 * La paleta sale de tu arte real (res/drawable-nodpi/marionett_chibi.png,
 * muestreada píxel a píxel): piel crema, pelo vino oscuro, vestido casi
 * negro, ojos negros.
 */
object ChibiAr {

    enum class Reaccion { SALTO, INCLINAR }

    /** Una esfera del modelo: centro y radio en metros, color ARGB. */
    data class Parte(
        val nombre: String,
        val radio: Float,
        val x: Float,
        val y: Float,
        val z: Float,
        val colorArgb: Int
    )

    // Paleta (ARGB) tomada del arte — mismos colores en las pruebas.
    val COLOR_PIEL = 0xFFF0E0D0.toInt()
    val COLOR_PELO = 0xFF501030.toInt()
    val COLOR_VESTIDO = 0xFF33222A.toInt()
    val COLOR_OJOS = 0xFF101010.toInt()

    /** Altura total aproximada de la figurita, en metros. */
    const val ALTURA = 0.36f

    /** Punto donde flota la etiqueta (tarjeta) sobre su cabeza. */
    const val Y_ETIQUETA = 0.44f

    /**
     * El cuerpo completo, de abajo hacia arriba: el vestido toca el
     * piso (centro = radio) y la cabeza se encima sin cuello — estilo
     * chibi. El pelo es una esfera apenas mayor, retranqueada, para
     * que la cara asome por delante.
     */
    val PARTES: List<Parte> = listOf(
        Parte("vestido", 0.085f, 0f, 0.085f, 0f, COLOR_VESTIDO),
        Parte("cabeza", 0.105f, 0f, 0.24f, 0f, COLOR_PIEL),
        Parte("pelo", 0.112f, 0f, 0.252f, -0.018f, COLOR_PELO),
        Parte("ojoIzquierdo", 0.016f, -0.038f, 0.235f, 0.088f, COLOR_OJOS),
        Parte("ojoDerecho", 0.016f, 0.038f, 0.235f, 0.088f, COLOR_OJOS)
    )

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
