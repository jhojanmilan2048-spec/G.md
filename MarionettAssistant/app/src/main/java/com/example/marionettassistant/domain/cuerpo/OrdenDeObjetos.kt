package com.example.marionettassistant.domain.cuerpo

import com.example.marionettassistant.domain.habilidades.TextoPlano

/**
 * M5 — interacción con SU mundo por voz: «abre la puerta», «siéntate en la
 * cama», «mira la ventana»… Puro: devuelve la orden; quién la ejecuta es el
 * motor (`window.interactuar`). El toque en pantalla llega directo al motor
 * con el mismo id de objeto.
 *
 * IMPORTANTE de orden: «ve al gimnasio» lo resuelve ANTES el gimnasio
 * (OrdenDeEntrenamiento); este parser solo se consulta cuando los de
 * entrenamiento/habilidades no encontraron nada.
 */
object OrdenDeObjetos {

    data class Interaccion(val accion: String, val objeto: String)

    /** ids = nombres exactos que usa el motor del mundo. */
    val OBJETOS: Map<String, String> = mapOf(
        "puerta" to "puerta",
        "ventana" to "ventana",
        "calle" to "calle",
        "cama" to "cama",
        "escritorio" to "escritorio",
        "silla" to "silla",
        "librero" to "librero",
        "lampara" to "lampara",
        "espejo" to "espejo",
        "alfombra" to "alfombra",
        "reloj" to "reloj",
        "planta" to "planta",
        "gimnasio" to "gimnasio"
    )

    private val RE_OBJETO = Regex(
        """\b(puerta|ventana|calle|cama|escritorio|silla|librero|lampara|espejo|alfombra|reloj|planta|gimnasio)\b"""
    )

    private fun tiene(t: String, vararg palabras: String): Boolean =
        palabras.any { Regex("""\b$it\b""").containsMatchIn(t) }

    /**
     * `null` = este mensaje no es una interacción (sigue el resto de rutas).
     * Normaliza con el MISMO TextoPlano (sin tildes): «lámpara» → «lampara».
     */
    fun interpretar(texto: String): Interaccion? {
        val t = TextoPlano.normalizar(texto)
        val m = RE_OBJETO.find(t) ?: return null
        val obj = OBJETOS[m.value] ?: return null
        val accion = when {
            tiene(t, "abre", "abrir", "abrimos") -> "abrir"
            tiene(t, "cierra", "cerrar") -> "cerrar"
            tiene(t, "enciende", "encender", "prende") -> "encender"
            tiene(t, "apaga", "apagar", "apague") -> "apagar"
            tiene(t, "mira", "mirar", "mire", "observa") -> "mirar"
            tiene(t, "toca", "tocar", "toque") -> "tocar"
            tiene(t, "siéntate", "sientate", "sentarse", "si[sz]ente", "acuestate", "acostarse") -> "usar"
            tiene(t, "ve", "vete", "camina", "llega", "ir") -> "ir"
            else -> "usar"
        }
        return Interaccion(accion, obj)
    }
}
