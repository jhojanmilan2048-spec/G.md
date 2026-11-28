package com.example.marionettassistant.manos

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.IBinder
import android.util.Log
import com.example.marionettassistant.BuildConfig
import com.example.marionettassistant.domain.manos.ManosPolicy
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import rikka.shizuku.Shizuku
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.coroutines.resume

/**
 * A14 — Pegamento entre la política pura (ManosPolicy) y Shizuku.
 *
 * Responde SIEMPRE con un texto honesto para el chat: qué se hizo, o
 * exactamente qué falta (Shizuku apagado, permiso pendiente, el candado
 * Xiaomi del `input`). Guías pensadas para el teléfono real de la
 * persona usuaria (POCO X7 Pro, HyperOS).
 */
object ManosShizuku {

    private const val TAG = "ManosShizuku"
    private const val CODIGO_PERMISO = 1414

    private var shell: IShizukuShell? = null
    private val candado = Mutex()

    private const val GUIA_APAGADO =
        "Mis manos (Shizuku) están dormidas. Despiértalas: abre la app Shizuku → «Iniciar» " +
            "(vía depuración inalámbrica). Ojo: tras cada reinicio del teléfono hay que " +
            "volver a iniciarla, un toque. ¿No tienes Shizuku? Está gratis en Play Store."

    private const val GUIA_CANDADO_XIAOMI =
        " Si el toque no surtió efecto: tu Xiaomi exige «Depuración USB (ajustes de " +
            "seguridad)» encendida en Opciones de desarrollador (pide SIM y cuenta Mi, " +
            "se hace UNA vez)."

    /** Punto de entrada desde el chat. Devuelve null si la frase no es de manos. */
    suspend fun atender(context: Context, texto: String): String? {
        val orden = ManosPolicy.interpretar(texto) ?: return null
        return ejecutarOrden(context, orden)
    }

    private suspend fun ejecutarOrden(context: Context, orden: ManosPolicy.Orden): String {
        val estado = estado()
        if (orden.accion == ManosPolicy.Accion.ESTADO) return describir(estado)
        when (estado) {
            Estado.APAGADO -> return GUIA_APAGADO
            Estado.SIN_PERMISO -> {
                pedirPermiso()
                return "Shizuku está vivo pero aún no me deja usarlo: te acabo de pedir el " +
                    "permiso en pantalla. Acéptalo y repíteme la orden."
            }
            Estado.LISTO -> Unit
        }
        val comando = try {
            ManosPolicy.comandoShell(orden, rutaPantallazo(orden))
        } catch (e: IllegalArgumentException) {
            return "Esa orden no pasó mi lista blanca (${e.message}). No ejecuto nada fuera de ella."
        }
        val respuesta = ejecutarComando(comando)
            ?: return "No pude engancharme al proceso de Shizuku (¿lo reiniciaste hace nada?). Intenta de nuevo."
        return when {
            respuesta.startsWith("OK:") -> ManosPolicy.confirmacion(orden) +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI else ""
            else -> "El teléfono rechazó la orden (${respuesta.take(160)}). " +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI.trim() else "Dime qué estabas intentando y lo vemos."
        }
    }

    // ── Estado ─────────────────────────────────────────────────────────

    enum class Estado { APAGADO, SIN_PERMISO, LISTO }

    fun estado(): Estado = try {
        when {
            !Shizuku.pingBinder() -> Estado.APAGADO
            Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED -> Estado.SIN_PERMISO
            else -> Estado.LISTO
        }
    } catch (_: Throwable) {
        Estado.APAGADO
    }

    private fun describir(estado: Estado): String = when (estado) {
        Estado.APAGADO -> GUIA_APAGADO
        Estado.SIN_PERMISO -> "Shizuku corre, pero falta que me des el permiso. Pídeme algo " +
            "(«toma un pantallazo») y te saldrá el cartel para aceptarlo."
        Estado.LISTO -> "Manos listas: Shizuku activo y con permiso. Pídeme un pantallazo, " +
            "matar una app, wifi, bluetooth, no molestar, brillo o un toque en pantalla."
    }

    private fun pedirPermiso() {
        try {
            Shizuku.requestPermission(CODIGO_PERMISO)
        } catch (e: Throwable) {
            Log.w(TAG, "No se pudo pedir el permiso de Shizuku: ${e.message}")
        }
    }

    // ── Ejecución vía UserService ──────────────────────────────────────

    private fun rutaPantallazo(orden: ManosPolicy.Orden): String {
        if (orden.accion != ManosPolicy.Accion.PANTALLAZO) return ""
        val sello = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(Date())
        return "/sdcard/Pictures/Marionett/manos-$sello.png"
    }

    private suspend fun ejecutarComando(comando: String): String? = candado.withLock {
        val servicio = shell?.takeIf { it.asBinder().isBinderAlive } ?: enlazar() ?: return null
        try {
            servicio.ejecutar(comando)
        } catch (e: Exception) {
            Log.w(TAG, "Fallo al ejecutar vía Shizuku: ${e.message}")
            shell = null
            null
        }
    }

    private suspend fun enlazar(): IShizukuShell? {
        val args = Shizuku.UserServiceArgs(
            ComponentName(BuildConfig.APPLICATION_ID, ShizukuShellService::class.java.name)
        )
            .daemon(false)
            .processNameSuffix("manos")
            .debuggable(false)
            .version(BuildConfig.VERSION_CODE)

        return withTimeoutOrNull(8_000L) {
            suspendCancellableCoroutine { cont ->
                val conexion = object : ServiceConnection {
                    override fun onServiceConnected(nombre: ComponentName?, binder: IBinder?) {
                        val servicio = binder?.let { IShizukuShell.Stub.asInterface(it) }
                        shell = servicio
                        if (cont.isActive) cont.resume(servicio)
                    }

                    override fun onServiceDisconnected(nombre: ComponentName?) {
                        shell = null
                    }
                }
                try {
                    Shizuku.bindUserService(args, conexion)
                } catch (e: Throwable) {
                    Log.w(TAG, "bindUserService falló: ${e.message}")
                    if (cont.isActive) cont.resume(null)
                }
            }
        }
    }
}
