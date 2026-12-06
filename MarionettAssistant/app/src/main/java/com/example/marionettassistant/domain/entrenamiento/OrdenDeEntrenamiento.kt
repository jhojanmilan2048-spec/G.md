package com.example.marionettassistant.domain.entrenamiento

import java.util.Locale

/**
 * M2/M3 — gimnasio: reconocimiento puro de las órdenes de entrenamiento.
 * Conservador como `OrdenDeMundo`: frase entera y corta; lo dudoso lo
 * contesta el modelo. Las consultas (diario/XP) se responden SIEMPRE
 * determinista desde `EntrenadorStore` — el modelo nunca inventa cifras.
 */
object OrdenDeEntrenamiento {

    enum class Accion { EMPEZAR, PARAR, DIARIO, XP, PROGRAMAR, SEMANA, CONTAR, CANCELAR_CONTAR }

    /**
     * tipo = null cuando ella elige (M3: libertad); meta = reps o segundos.
     * G8: `dia`/`ejercicio`/`series`/`reps` solo se usan en PROGRAMAR.
     */
    data class Orden(
        val accion: Accion,
        val tipo: String?,
        val meta: Int?,
        val dia: String? = null,
        val ejercicio: String? = null,
        val series: Int? = null,
        val reps: Int? = null
    )

    val TIPOS: Set<String> = setOf("saltos", "sentadillas", "correr")

    fun interpretar(texto: String): Orden? {
        val t = normalizar(texto)
        if (t.isEmpty() || t.split(" ").size > 8) return null
        if (RE_DIARIO.matches(t)) return Orden(Accion.DIARIO, null, null)
        if (RE_XP.matches(t)) return Orden(Accion.XP, null, null)
        if (RE_SEMANA.matches(t)) return Orden(Accion.SEMANA, null, null)
        if (RE_CONTAR.matches(t)) {
            val n = RE_CONTAR.find(t)!!.groupValues[1].toIntOrNull() ?: return null
            if (n !in 1..60) return null
            return Orden(Accion.CONTAR, null, n)
        }
        if (RE_CANCELAR.matches(t)) return Orden(Accion.CANCELAR_CONTAR, null, null)
        if (RE_PARAR.matches(t)) return Orden(Accion.PARAR, null, null)
        programa(t)?.let { return it }
        empezar(t)?.let { return it }
        return null
    }

    /** G8 — «gimnasio lunes: sentadillas3 por10» / «3 series de10» / «3x10». */
    private fun programa(t: String): Orden? {
        val base = Regex(
            "^(?:gimnasio|entrenamiento|programa) " +
            "(lunes|martes|miercoles|jueves|viernes|sabado|domingo)" +
            "(?: del gimnasio)? (.+)$"
        ).find(t) ?: return null
        val dia = base.groupValues[1]
        val resto = base.groupValues[2].trim()
        Regex("^(\\w+) (\\d+) por (\\d+)$").find(resto)?.let { m ->
            return Orden(Accion.PROGRAMAR, null, null, dia, m.groupValues[1],
                m.groupValues[2].toIntOrNull(), m.groupValues[3].toIntOrNull())
        }
        Regex("^(\\d+) series de (\\d+) (\\w+)$").find(resto)?.let { m ->
            return Orden(Accion.PROGRAMAR, null, null, dia, m.groupValues[3],
                m.groupValues[1].toIntOrNull(), m.groupValues[2].toIntOrNull())
        }
        Regex("^(\\w+) (\\d+)x(\\d+)$").find(resto)?.let { m ->
            return Orden(Accion.PROGRAMAR, null, null, dia, m.groupValues[1],
                m.groupValues[2].toIntOrNull(), m.groupValues[3].toIntOrNull())
        }
        return null
    }

    /** G8 — conteo en voz: números como Daniela los diría (1..60). */
    fun numeroALetra(n: Int): String {
        val unidades = arrayOf(
            "", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho",
            "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
            "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte"
        )
        val decenas = arrayOf("", "", "", "", "", "", "", "", "", "",
            "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta")
        if (n in 0..20) return unidades[n]
        if (n in 21..60) {
            val d = n / 10
            val u = n % 10
            val base = decenas[d]
            return if (u == 0) base else "$base y ${unidades[u]}"
        }
        return n.toString()
    }

    private fun empezar(t: String): Orden? {
        // «ve al gimnasio» — sin tipo: ella elige (M3).
        if (RE_GIMNASIO.matches(t)) return Orden(Accion.EMPEZAR, null, null)
        val m = RE_ENTRENA.find(t)
        if (m != null) {
            val tipo = m.groupValues[1].ifBlank { null }
            return Orden(Accion.EMPEZAR, tipo, m.groupValues[2].toIntOrNull())
        }
        val h = RE_HAZ.find(t)
        if (h != null) {
            return Orden(Accion.EMPEZAR, h.groupValues[1], h.groupValues[2].toIntOrNull())
        }
        val c = RE_CORRE.find(t)
        if (c != null) {
            return Orden(Accion.EMPEZAR, "correr", c.groupValues[1].toIntOrNull())
        }
        return null
    }

    private fun normalizar(texto: String): String =
        texto.lowercase(Locale.ROOT)
            .replace('á', 'a').replace('é', 'e').replace('í', 'i')
            .replace('ó', 'o').replace('ú', 'u').replace('ñ', 'n')
            .replace(Regex("[¡!¿?.,;:«»\"'()]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()

    // Gimnasio como lugar (el tipo lo elige ella).
    private val RE_GIMNASIO = Regex(
        "^(ve|vete|anda|pasa|voy|ir) (a|para) (el )?gimnasio$"
    )
    // «entrena», «entrena saltos», «entrenar sentadillas 15», «entrena correr 30».
    private val RE_ENTRENA = Regex(
        "^(?:entrena|entrenar)(?: (saltos|sentadillas|correr))?(?: (\\d+))?" +
            "(?: reps| repeticiones| segundos| seg)?$"
    )
    private val RE_HAZ = Regex(
        "^(?:haz|hacer) (saltos|sentadillas|correr)(?: (\\d+))?" +
            "(?: reps| repeticiones| segundos| seg)?$"
    )
    // «corre» solo con número: «corre rápido» es del modelo, no mía.
    private val RE_CORRE = Regex("^corre (\\d+) segundos?$")

    private val RE_PARAR = Regex(
        "^(?:para|detente|basta|descansa)(?: de)?(?: entrenar|entrenamiento)$|" +
            "^sal (?:del|de) (?:el )?gimnasio$|" +
            "^termina (?:el )?(?:entrenamiento|gimnasio)$"
    )

    private val RE_SEMANA = Regex(
        "^(?:como va mi semana|mi programa|que toca(?: hoy)?|" +
        "mi gimnasio semanal|programa del gimnasio|cual es mi programa)$"
    )

    private val RE_CONTAR = Regex(
        "^(?:cuenta|cuenta en voz alta|empieza la cuenta) (\\d{1,2})" +
        "(?: (saltos|sentadillas|correr))?(?: reps| repeticiones)?$"
    )

    private val RE_CANCELAR = Regex(
        "^(?:para|basta|cancela|detente|para la cuenta)$"
    )

    private val RE_DIARIO = Regex(
        "^(?:muestrame|ensename|dime|cuentame) (?:tu |el )?(?:diario|registro)" +
            "(?: de (?:entrenamiento|gimnasio))?$|" +
            "^que entrenaste(?: hoy)?$"
    )

    private val RE_XP = Regex(
        "^(?:cuantos|cuantas|cuanto) (?:xp|puntos|xps) (?:tienes|llevas|vas llevando|he)$|" +
            "^cuantos puntos llevas$|" +
            "^tu (?:xp|saldo)$"
    )
}
