package com.example.marionettassistant.data.local

import android.content.Context
import com.example.marionettassistant.domain.vida.ContenidoProactivo
import java.time.LocalDate

/**
 * M20 — PROACTIVIDAD CALIBRADA: presupuesto de los avisos sociales.
 *
 * - `activo` — voz: «silencia tus avisos» / «reactiva tus avisos».
 * - `tope` diario — voz: «máximo N avisos»; default
 *   [ContenidoProactivo.MAX_AVISOS_DIA].
 * - contador del día, que se reinicia solo al cambiar de fecha.
 *
 * La iniciativa vital (batería, manos) NO pasa por aquí: eso es
 * seguridad, no charla — esas alertas nunca se silencian desde aquí.
 */
object AvisosStore {
    private const val PREFS = "avisos_prefs"
    private const val K_ACTIVO = "activo"
    private const val K_TOPE = "tope"
    private const val K_HOY = "avisos_hoy"
    private const val K_DIA = "dia_epoch"
    // M22 — aviso glanceable del widget (texto + día; solo se pinta si es de hoy).
    private const val K_AVISO = "aviso_widget"
    private const val K_AVISO_DIA = "aviso_widget_dia"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun estaActivo(context: Context): Boolean =
        prefs(context).getBoolean(K_ACTIVO, true)

    fun setActivo(context: Context, activo: Boolean) {
        prefs(context).edit().putBoolean(K_ACTIVO, activo).apply()
    }

    /** Tope diario (0..5); el default es el de la política pura. */
    fun tope(context: Context): Int =
        prefs(context).getInt(K_TOPE, ContenidoProactivo.MAX_AVISOS_DIA)

    fun setTope(context: Context, n: Int) {
        prefs(context).edit().putInt(K_TOPE, n.coerceIn(0, 5)).apply()
    }

    private fun diaHoy(): Int = LocalDate.now().toEpochDay().toInt()

    /** ¿Puede hablar en este ciclo? (activo y sin llegar al tope del día). */
    fun puedeAvisar(context: Context): Boolean {
        if (!estaActivo(context)) return false
        val p = prefs(context)
        val hoy = if (p.getInt(K_DIA, -1) == diaHoy()) p.getInt(K_HOY, 0) else 0
        return hoy < tope(context)
    }

    /** Cuenta un aviso social enviado (reinicia al cambiar de día). */
    fun registrarAviso(context: Context) {
        val p = prefs(context)
        val dia = diaHoy()
        val actual = if (p.getInt(K_DIA, -1) == dia) p.getInt(K_HOY, 0) else 0
        p.edit().putInt(K_DIA, dia).putInt(K_HOY, actual + 1).apply()
    }

    /** Frase para la voz: «¿cuántos avisos me queda hoy?». */
    /** M22 — guarda el último aviso para el widget (se pinta solo si es de hoy). */
    fun guardarAvisoWidget(context: Context, texto: String) {
        prefs(context).edit()
            .putString(K_AVISO, texto)
            .putInt(K_AVISO_DIA, diaHoy())
            .apply()
    }

    /** M22 — último aviso proactivo de HOY para el widget; null si no hay. */
    fun avisoWidgetHoy(context: Context): String? {
        val p = prefs(context)
        if (p.getInt(K_AVISO_DIA, -1) != diaHoy()) return null
        return p.getString(K_AVISO, null)?.takeIf { it.isNotBlank() }
    }

    fun estado(context: Context): String {
        val p = prefs(context)
        val dia = diaHoy()
        val hoy = if (p.getInt(K_DIA, -1) == dia) p.getInt(K_HOY, 0) else 0
        val tope = tope(context)
        return if (!estaActivo(context)) {
            "Avisos apagados. Hoy ibas $hoy de $tope — di «reactiva tus avisos» cuando quieras."
        } else {
            "Hoy: $hoy de $tope avisos usados." +
                if (hoy >= tope) " Ya no queda presupuesto hasta mañana." else ""
        }
    }
}
