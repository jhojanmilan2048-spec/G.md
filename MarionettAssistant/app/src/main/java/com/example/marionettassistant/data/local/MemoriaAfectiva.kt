package com.example.marionettassistant.data.local

import android.content.Context
import com.example.marionettassistant.domain.afecto.Animo
import com.example.marionettassistant.domain.afecto.AnalisisAfectivo

/**
 * Guarda el ánimo del avatar entre conversaciones y entre arranques (M3).
 *
 * Es una preferencia con dos números —ánimo y última vez que se tocó— y una regla: al leer, se
 * enfría según las horas que hayan pasado. Así una racha de ayer no amanece intacta, y no hace
 * falta un servicio que «duerma» al avatar.
 *
 * **Lo que NO se guarda:** ni una palabra de lo que escribe la persona. Solo el número y la marca
 * de tiempo. El mensaje se analiza en memoria y se descarta.
 */
class MemoriaAfectiva(context: Context) {

    private val prefs = context.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    /** Si la persona desactivó el ánimo, todo vuelve a neutro y el motor no modula nada. */
    var activa: Boolean
        get() = prefs.getBoolean(KEY_ACTIVA, true)
        set(valor) {
            prefs.edit().putBoolean(KEY_ACTIVA, valor).apply()
            if (!valor) reiniciar()
        }

    /** Ánimo actual, ya enfriado por el tiempo transcurrido. */
    fun leer(): Float {
        if (!activa) return Animo.NEUTRO
        val guardado = prefs.getFloat(KEY_ANIMO, Animo.NEUTRO)
        return Animo.acotar(Animo.enfriar(guardado, horasDesde(ultimaVez())))
    }

    /**
     * Aplica un mensaje de la persona y devuelve el ánimo resultante.
     *
     * @return el ánimo después del mensaje, o `null` si el ánimo está desactivado.
     */
    fun registrarMensaje(texto: String?): Float? {
        if (!activa) return null
        val lectura = AnalisisAfectivo.leer(texto)
        if (lectura.senal == Animo.Senal.NEUTRA) {
            // Un mensaje neutro no mueve la aguja, pero sí cuenta como actividad: la marca de
            // tiempo se actualiza para que el enfriamiento no se acumule por hablar mucho.
            guardar(leer())
            return leer()
        }
        val resultado = Animo.aplicar(leer(), lectura.senal).despues
        guardar(resultado)
        return resultado
    }

    /** Vuelve al neutro y borra la marca de tiempo. */
    fun reiniciar() {
        prefs.edit().putFloat(KEY_ANIMO, Animo.NEUTRO).putLong(KEY_ULTIMA, ahora()).apply()
    }

    /** Para la interfaz: qué hay guardado y desde cuándo. */
    fun resumen(): Resumen {
        val animo = leer()
        return Resumen(
            animo = animo,
            activa = activa,
            descripcion = Animo.describir(animo),
            horasDesdeUltima = horasDesde(ultimaVez())
        )
    }

    data class Resumen(
        val animo: Float,
        val activa: Boolean,
        val descripcion: String,
        val horasDesdeUltima: Double
    )

    private fun guardar(valor: Float) {
        prefs.edit()
            .putFloat(KEY_ANIMO, Animo.acotar(valor))
            .putLong(KEY_ULTIMA, ahora())
            .apply()
    }

    private fun ultimaVez(): Long = prefs.getLong(KEY_ULTIMA, ahora())

    private fun horasDesde(marca: Long): Double {
        val ms = ahora() - marca
        // Reloj cambiado o marca en el futuro: no se enfría nada en vez de saltar al neutro.
        if (ms <= 0L) return 0.0
        return ms / 3_600_000.0
    }

    /** Se puede sustituir en pruebas para no depender del reloj de verdad. */
    var reloj: () -> Long = { System.currentTimeMillis() }

    private fun ahora(): Long = reloj()

    private companion object {
        const val PREF = "MarionettAnimo"
        const val KEY_ANIMO = "animo"
        const val KEY_ULTIMA = "ultima_vez"
        const val KEY_ACTIVA = "activo"
    }
}
