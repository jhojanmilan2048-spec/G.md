package com.example.marionettassistant.data.local.orden

import android.content.Context
import android.os.Environment
import com.example.marionettassistant.data.local.LocalModelRepository
import com.example.marionettassistant.data.local.OfflineModelInstaller
import com.example.marionettassistant.data.local.ScreenOcrReader
import com.example.marionettassistant.domain.orden.ClasificadorArchivos
import com.example.marionettassistant.domain.orden.PlanDeOrden
import com.example.marionettassistant.domain.orden.PlanificadorDeOrden
import com.example.marionettassistant.domain.orden.TipoDeAccion
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Fachada del Ordenador de archivos (1.29): escáner → planificador puro →
 * ejecutor con diario y papelera → renombrado opcional con Gemma. La usan
 * por igual el chat («ordena mis archivos»), el menú de herramientas y el
 * worker diario; así los tres caminos se comportan exactamente igual.
 */
class OrdenadorDeArchivos(private val context: Context) {

    private val ejecutor = EjecutorDeOrden(context)
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    data class Informe(
        val resumenPlan: String,
        val hechas: Int,
        val fallidas: Int,
        val renombrados: Int,
        val purgadosDePapelera: Int,
        val truncado: Boolean
    )

    companion object {
        const val PREFS = "MarionettOrden"
        const val KEY_AUTO = "orden_automatico"
        const val KEY_RENOMBRAR = "renombrar_con_gemma"
        const val KEY_ULTIMO_RESUMEN = "ultimo_resumen"
        const val KEY_ULTIMA_VEZ = "ultima_vez_ms"
        /** Tope de renombrados por pasada: el OCR+Gemma cuestan batería. */
        const val TOPE_RENOMBRADOS = 8

        /**
         * «Acceso a todos los archivos» existe desde Android 11 (API 30).
         * En versiones anteriores el Ordenador queda desactivado: el teléfono
         * objetivo (Poco X7 Pro, Android 15) está muy por encima.
         */
        fun tienePermiso(): Boolean =
            android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R &&
                Environment.isExternalStorageManager()
    }

    var ordenAutomatico: Boolean
        get() = prefs.getBoolean(KEY_AUTO, false)
        set(v) { prefs.edit().putBoolean(KEY_AUTO, v).apply() }

    var renombrarConGemma: Boolean
        get() = prefs.getBoolean(KEY_RENOMBRAR, true)
        set(v) { prefs.edit().putBoolean(KEY_RENOMBRAR, v).apply() }

    val ultimoResumen: String? get() = prefs.getString(KEY_ULTIMO_RESUMEN, null)

    /** Solo mira, no toca: el plan como texto (para «qué harías»). */
    fun planear(): PlanDeOrden {
        val barrido = EscanerDeAlmacenamiento().escanear()
        val ahora = System.currentTimeMillis()
        return PlanificadorDeOrden.construir(
            archivos = barrido.archivos,
            carpetasRaiz = barrido.carpetasRaiz,
            paquetesInstalados = paquetesInstalados(),
            raizAlmacenamiento = Environment.getExternalStorageDirectory().absolutePath,
            papeleraDelDia = ejecutor.papeleraDelDia(ahora).absolutePath,
            ahoraMs = ahora,
            hasher = { ejecutor.hashDe(it.ruta) },
            lectorCabecera = { ejecutor.cabeceraDe(it.ruta) }
        )
    }

    /**
     * El ciclo completo, tal y como lo corre el worker o la orden del chat.
     * @param conGemma si además se intenta renombrar crípticos (pide modelo
     *   local instalado; si no lo está, se salta sin ruido).
     */
    suspend fun ordenarAhora(conGemma: Boolean = renombrarConGemma): Informe =
        withContext(Dispatchers.IO) {
            val barrido = EscanerDeAlmacenamiento().escanear()
            val ahora = System.currentTimeMillis()
            val plan = PlanificadorDeOrden.construir(
                archivos = barrido.archivos,
                carpetasRaiz = barrido.carpetasRaiz,
                paquetesInstalados = paquetesInstalados(),
                raizAlmacenamiento = Environment.getExternalStorageDirectory().absolutePath,
                papeleraDelDia = ejecutor.papeleraDelDia(ahora).absolutePath,
                ahoraMs = ahora,
                hasher = { ejecutor.hashDe(it.ruta) },
                lectorCabecera = { ejecutor.cabeceraDe(it.ruta) }
            )
            val resultado = ejecutor.ejecutar(plan)

            // Renombrado con Gemma: sobre los recién archivados con nombre críptico.
            var renombrados = 0
            if (conGemma && !plan.estaVacio()) {
                renombrados = renombrarCripticos(plan)
            }

            val purgados = ejecutor.purgarPapelera(ahora)
            val informe = Informe(
                resumenPlan = plan.resumen(),
                hechas = resultado.hechas,
                fallidas = resultado.fallidas,
                renombrados = renombrados,
                purgadosDePapelera = purgados,
                truncado = barrido.truncado
            )
            prefs.edit()
                .putString(KEY_ULTIMO_RESUMEN, resumenLegible(informe))
                .putLong(KEY_ULTIMA_VEZ, ahora)
                .apply()
            informe
        }

    /** «¿Dónde pusiste X?» (1.30): busca en el diario de movimientos. */
    fun buscarArchivo(consulta: String): List<DiarioDeOrden.Entrada> =
        ejecutor.buscarEnDiario(consulta)

    fun deshacerUltimaSesion(): Int = ejecutor.deshacerUltimaSesion()
    fun vaciarPapelera(): Int = ejecutor.vaciarPapelera()
    fun pesoPapeleraMb(): Long = ejecutor.pesoPapelera() / (1024 * 1024)

    fun resumenLegible(informe: Informe): String = buildString {
        if (informe.hechas == 0 && informe.renombrados == 0) {
            append("Todo estaba ya en orden; no moví nada.")
        } else {
            append("Ordené ${informe.hechas} elementos (${informe.resumenPlan}).")
            if (informe.renombrados > 0) append(" Renombré ${informe.renombrados} con nombre legible.")
        }
        if (informe.purgadosDePapelera > 0)
            append(" La papelera purgó ${informe.purgadosDePapelera} archivos con más de ${EjecutorDeOrden.DIAS_RETENCION} días.")
        if (informe.fallidas > 0) append(" ${informe.fallidas} no se pudieron mover.")
        if (informe.truncado) append(" El barrido fue parcial (hay muchísimos archivos); la próxima pasada sigue.")
    }

    private suspend fun renombrarCripticos(plan: PlanDeOrden): Int {
        val installer = OfflineModelInstaller(context)
        if (!installer.isInstalled()) return 0
        val modelo = LocalModelRepository(context, installer)
        val ocr = ScreenOcrReader()
        var renombrados = 0
        try {
            val nombrador = NombradorDeArchivos(modelo, ocr)
            val candidatos = plan.acciones
                .filter { it.tipo == TipoDeAccion.MOVER }
                .filter { ClasificadorArchivos.nombreEsCriptico(it.destino.substringAfterLast('/')) }
                .take(TOPE_RENOMBRADOS)
            for (accion in candidatos) {
                val nombreNuevo = nombrador.proponerNombre(accion.destino) ?: continue
                if (ejecutor.renombrar(accion.destino, nombreNuevo)) renombrados++
            }
        } finally {
            runCatching { ocr.close() }
            runCatching { modelo.close() }
        }
        return renombrados
    }

    private fun paquetesInstalados(): Set<String> = runCatching {
        context.packageManager.getInstalledPackages(0).map { it.packageName }.toSet()
    }.getOrDefault(emptySet())
}
