package com.example.marionettassistant.domain.juegos

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager

/**
 * Auditoría Ponytail (v1.58.1): el catálogo de juegos estaba escrito
 * DOS veces (panel y home) y el lanzamiento también — una sola
 * implementación para los dos.
 */
object CatalogoJuegos {

    /** Juegos instalados con lanzador: (nombre, paquete), ordenados. */
    fun desde(pm: PackageManager): List<Pair<String, String>> {
        val intencion = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(intencion, 0)
            .mapNotNull { r ->
                val ai = r.activityInfo?.applicationInfo ?: return@mapNotNull null
                if (ai.category != ApplicationInfo.CATEGORY_GAME) return@mapNotNull null
                r.loadLabel(pm).toString() to ai.packageName
            }
            .distinctBy { it.second }
            .sortedBy { it.first.lowercase() }
    }

    /** Lanza el juego; false si no tiene lanzador. */
    fun lanzar(context: Context, paquete: String): Boolean {
        val i = context.packageManager.getLaunchIntentForPackage(paquete) ?: return false
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(i)
        return true
    }
}
