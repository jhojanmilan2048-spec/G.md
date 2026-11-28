package com.example.marionettassistant.domain.afecto

import kotlin.math.abs
import kotlin.math.exp

/**
 * El ánimo del avatar: un solo número que se mueve despacio (M3).
 *
 * **Qué problema resuelve.** Hasta la 1.23 la emoción era una orden —«ponte triste»— y volvía a
 * `NEUTRAL` sin dejar rastro. El avatar no tenía continuidad: daba igual lo que pasara ayer. Esto
 * le da una memoria afectiva: un valor que se mueve con la conversación, que no salta de golpe y
 * que se enfría hacia la calma con las horas.
 *
 * **Por qué un número y no un registro de emociones.** Guardar «ayer te reíste» no sirve para
 * nada si no cambia lo que pasa hoy. Lo que cambia el comportamiento es un estado de fondo; la
 * historia solo se usa para moverlo. Y como es un número, se puede probar sin teléfono.
 *
 * Escala:
 *
 * | Valor | Se lee como |
 * |---|---|
 * | 0,0 – 0,2 | apagado: cansado, serio, sin ganas |
 * | 0,2 – 0,4 | bajo |
 * | 0,4 – 0,6 | neutro (donde arranca y a donde vuelve) |
 * | 0,6 – 0,8 | animado |
 * | 0,8 – 1,0 | eufórico |
 *
 * Debe ser **puro**: ni Android ni preferencias. La persistencia vive en `MemoriaAfectiva`.
 */
object Animo {

    /** Punto de partida y de reposo: ni eufórico ni apagado. */
    const val NEUTRO = 0.5f

    const val MINIMO = 0f
    const val MAXIMO = 1f

    /**
     * Lo máximo que un solo mensaje puede mover el ánimo.
     *
     * Sin este tope, tres «jajaja» seguidos lo llevaban de 0 a 1 y el avatar se ponía eufórico en
     * medio minuto. Con él hacen falta varias conversaciones para cambiar de verdad, que es lo que
     * hace que se sienta como un ánimo y no como un interruptor.
     */
    const val PASO_MAXIMO = 0.09f

    /**
     * Cada cuántas horas el ánimo se acerca a la mitad hacia el neutro.
     *
     * 48 h: si un día sale mal, al siguiente ya está casi recuperado; si la semana va bien, no se
     * pierde por una tarde. Es el equivalente a «dormir» y empezar de nuevo, pero sin reiniciar.
     */
    const val HORAS_PARA_NEUTRO = 48.0

    /** Umbrales de banda, en el orden en que se consultan. */
    const val BAJO = 0.35f
    const val ALTO = 0.65f

    /** Hacia dónde empuja una señal de la conversación. */
    enum class Senal(val empuje: Float) {
        /** Risa o broma compartida: lo que más sube el ánimo. */
        RISA(1.0f),
        /** Entusiasmo («genial», «por fin», exclamaciones). */
        ENTUSIASMO(0.7f),
        /** Cariño o gratitud. */
        CARINO(0.6f),
        NEUTRA(0f),
        /** Respuesta corta y seca: no hay conversación que alimente nada. */
        MONOSILABO(-0.35f),
        /** Queja o malestar. */
        QUEJA(-0.7f),
        /** Tristeza explícita: lo que más lo baja. */
        TRISTEZA(-1.0f)
    }

    data class Movimiento(
        val antes: Float,
        val despues: Float,
        val delta: Float
    ) {
        val subio: Boolean get() = despues > antes
        val cambio: Boolean get() = abs(delta) >= 0.001f
    }

    /** Deja el valor dentro de la escala. */
    fun acotar(valor: Float): Float = valor.coerceIn(MINIMO, MAXIMO)

    /**
     * Cuánto más pesan las señales que bajan el ánimo frente a las que lo suben.
     *
     * Es deliberado y está a la vista: acompañar a alguien que lo pasa mal importa más que
     * celebrar un chiste. Una tristeza mueve un 25 % más que una risa de la misma fuerza, así
     * que el ánimo se inclina a escuchar antes que a festejar.
     */
    const val PESO_NEGATIVO = 1.25f

    /**
     * Mueve el ánimo con una señal, sin saltos.
     *
     * El paso es proporcional a la distancia al extremo: un ánimo ya alto sube más despacio con
     * otra risa (se nota menos), y uno bajo se hunde con más facilidad si sigue habiendo quejas.
     * Es lo que hace que la curva se «aplane» en los extremos en vez de quedarse pegada al techo.
     * Las señales negativas pesan [PESO_NEGATIVO] veces más que las positivas.
     */
    fun aplicar(animo: Float, senal: Senal): Movimiento {
        val antes = acotar(animo)
        if (senal == Senal.NEUTRA) return Movimiento(antes, antes, 0f)
        val fuerza = if (senal.empuje < 0) senal.empuje * PESO_NEGATIVO else senal.empuje
        // Cuánto margen hay en la dirección de la señal: subir cerca de 1 cuesta, bajar cerca de 0 cuesta.
        val margen = if (fuerza > 0) MAXIMO - antes else antes
        val paso = (PASO_MAXIMO * fuerza * (0.35f + 0.65f * margen / MAXIMO))
            .coerceIn(-PASO_MAXIMO, PASO_MAXIMO)   // el tope por mensaje vale también para bajar
        val despues = acotar(antes + paso)
        return Movimiento(antes, despues, despues - antes)
    }

    /**
     * Enfría el ánimo hacia el neutro con el paso del tiempo.
     *
     * No se reinicia: se acerca. Un ánimo de 0,1 vuelve a 0,5 en unos días; uno de 0,9 también.
     * Eso evita dos cosas raras: que el avatar quede deprimido para siempre por una mala tarde, y
     * que una racha eufórica amanezca intacta una semana después.
     *
     * @param horas tiempo transcurrido (puede ser fraccionario).
     */
    fun enfriar(animo: Float, horas: Double): Float {
        val actual = acotar(animo)
        if (horas <= 0.0) return actual
        // Decaimiento exponencial: tras HORAS_PARA_NEUTRO queda la mitad del camino por recorrer.
        val factor = exp(-0.693147 * (horas / HORAS_PARA_NEUTRO)).toFloat()
        return acotar(NEUTRO + (actual - NEUTRO) * factor)
    }

    /**
     * Cómo modula el ánimo a la emoción que se pide.
     *
     * La emoción explícita **manda**, pero el ánimo la tiñe: un `EXCITED` con el ánimo por los
     * suelos se queda en `HAPPY`, y un `NEUTRAL` con el ánimo alto se ve `HAPPY` sin que nadie lo
     * pida. Las emociones que expresan un estado concreto (dormida, avergonzada, enfadada) no se
     * tocan: si alguien pidió `ANGRY`, el ánimo no lo convierte en otra cosa.
     */
    fun modularEmocion(emocion: String, animo: Float): String {
        val a = acotar(animo)
        return when (emocion) {
            // Alegría alta: sin ánimo no se puede sostener.
            "EXCITED" -> if (a < 0.35f) "HAPPY" else emocion
            // Alegría normal: con el ánimo bajo apenas se nota.
            "HAPPY" -> if (a < 0.28f) "NEUTRAL" else emocion
            // Sin nada pedido, el ánimo decide si el reposo se ve alegre.
            "NEUTRAL" -> when {
                a >= 0.82f -> "HAPPY"
                a <= 0.18f -> "SLEEPY"
                else -> emocion
            }
            // Con muchas ganas no se está dormida.
            "SLEEPY" -> if (a >= 0.78f) "NEUTRAL" else emocion
            else -> emocion
        }
    }

    /**
     * Banda de energía que le corresponde a los reposos: `tranquilo`, `movido` o `cualquiera`.
     *
     * Un ánimo bajo elige posturas quietas (sentarse, recostarse) y uno alto, movidas (saltar,
     * estirarse). En medio, cualquiera: la variedad también es carácter.
     */
    fun bandaDeReposo(animo: Float): String = when {
        acotar(animo) <= BAJO -> "tranquilo"
        acotar(animo) >= ALTO -> "movido"
        else -> "cualquiera"
    }

    /**
     * Cuánto se estiran los tiempos de espera del avatar (gestos y reposos espontáneos).
     *
     * Con el ánimo bajo tarda más en hacer algo por su cuenta (>1); con el ánimo alto, menos (<1).
     * Nunca pasa de ×2 ni baja de ×0,5: fuera de ahí el avatar parecería dormido o nervioso.
     */
    fun factorDeEspera(animo: Float): Float {
        val a = acotar(animo)
        // 1,5 → ×1,5 (tranquilo) · 0,5 → ×0,6 (eufórico)
        return (1.5f - a * 1.8f).coerceIn(0.5f, 1.6f)
    }

    /** Etiqueta legible del ánimo, para la interfaz y los informes. */
    fun describir(animo: Float): String {
        val a = acotar(animo)
        return when {
            a < 0.2f -> "apagado"
            a < 0.4f -> "bajo"
            a < 0.6f -> "neutro"
            a < 0.8f -> "animado"
            else -> "eufórico"
        }
    }
}
