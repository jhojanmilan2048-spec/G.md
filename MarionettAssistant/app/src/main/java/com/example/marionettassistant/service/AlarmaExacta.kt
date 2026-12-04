package com.example.marionettassistant.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.Toast
import com.example.marionettassistant.R

/**
 * M9.1 — Alarmas exactas (PENDIENTES §1.2).
 *
 * WorkManager es «mejor esfuerzo»: en un POCO con HyperOS y batería
 * restringida un recordatorio puede llegar minutos tarde. Esta capa
 * añade `setAlarmClock` **encima** de la obra de WorkManager
 * (que sigue siendo la red de seguridad y la que sobrevive a reinicios):
 *
 *  - `programar()` — alarma exacta con `clave` = nombre único de la obra.
 *  - `cancelar()` — alarma con la misma identidad (URI `marionett://alarma/…`).
 *  - Si Android13+ no otorga `SCHEDULE_EXACT_ALARM`, devuelve false y
 *    todo sigue como antes (WorkManager puro); `avisarSiNoPuede()` avisa
 *    UNA sola vez para activarla en Ajustes.
 *
 * La intención solo lleva `tipo/id/runAt` — nunca teléfono ni texto.
 */
object AlarmaExacta {
    const val EXTRA_TIPO = "alarma_tipo"
    const val EXTRA_ID = "alarma_id"
    const val EXTRA_RUN_AT = "alarma_run_at"
    const val TIPO_WHATSAPP = "WHATSAPP"

    private const val AVISO_PREFS = "alarma_exacta_prefs"
    private const val AVISO_CLAVE = "aviso_mostrado"

    /** ¿Se pueden programar alarmas exactas ahora mismo? (API <31: siempre.) */
    fun puedeProgramar(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
            context.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true

    /**
     * Programa la alarma exacta para [enMillis]. Devuelve false si no está
     * permitida o ya pasó el momento: en ese caso no hace falta nada más,
     * WorkManager ya tiene la obra con su retardo.
     */
    fun programar(context: Context, clave: String, tipo: String, id: String, enMillis: Long): Boolean {
        if (enMillis <= System.currentTimeMillis()) return false
        if (!puedeProgramar(context)) return false
        return try {
            val alarmas = context.getSystemService(AlarmManager::class.java) ?: return false
            val disparo = pending(context, clave, tipo, id, enMillis)
            // setAlarmClock es la alarma más privilegiada de Android: despierta
            // en Doze sin los aplazamientos del fabricante (el POCO retrasaba
            // setExactAndAllowWhileIdle5–10 minutos) y al disparar concede al
            // receptor la ventana para abrir actividades en segundo plano.
            try {
                alarmas.setAlarmClock(
                    AlarmManager.AlarmClockInfo(enMillis, verAlarma(context)),
                    disparo
                )
            } catch (_: SecurityException) {
                alarmas.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, enMillis, disparo)
            }
            true
        } catch (_: SecurityException) {
            false
        } catch (_: Exception) {
            false
        }
    }

    /** Aviso en la barra de estado: tocar el reloj abre la app. */
    private fun verAlarma(context: Context): PendingIntent {
        val lanzador = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?: Intent()
        return PendingIntent.getActivity(
            context,
            "alarma_ver".hashCode(),
            lanzador,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /** Cancela la alarma con esa [clave] (identidad = URI, no los extras). */
    fun cancelar(context: Context, clave: String) {
        try {
            val alarmas = context.getSystemService(AlarmManager::class.java) ?: return
            alarmas.cancel(pending(context, clave, "", "", 0L))
        } catch (_: Exception) {
            // sin alarma que cancelar
        }
    }

    /** Aviso único: «activa Alarmas exactas en Ajustes» (solo si no puede). */
    fun avisarSiNoPuede(context: Context) {
        if (puedeProgramar(context)) return
        val prefs = context.getSharedPreferences(AVISO_PREFS, Context.MODE_PRIVATE)
        if (prefs.getBoolean(AVISO_CLAVE, false)) return
        prefs.edit().putBoolean(AVISO_CLAVE, true).apply()
        Toast.makeText(context.applicationContext, R.string.alarma_exacta_aviso, Toast.LENGTH_LONG).show()
    }

    private fun pending(
        context: Context,
        clave: String,
        tipo: String,
        id: String,
        runAt: Long
    ): PendingIntent {
        val intent = Intent(context, AlarmaExactaReceiver::class.java).apply {
            data = Uri.parse("marionett://alarma/" + Uri.encode(clave))
            putExtra(EXTRA_TIPO, tipo)
            putExtra(EXTRA_ID, id)
            putExtra(EXTRA_RUN_AT, runAt)
        }
        return PendingIntent.getBroadcast(
            context,
            clave.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
