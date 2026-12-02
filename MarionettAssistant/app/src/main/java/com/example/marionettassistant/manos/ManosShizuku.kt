package com.example.marionettassistant.manos

import android.content.ComponentName
import android.content.Context
import android.content.Intent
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
import com.example.marionettassistant.service.RecuperadorShizukuService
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

    // A14.3 — puente: el proceso «manos» entrega su binder a través de la app
    // Shizuku (su proveedor «sendUserService», issue #475). Este broadcast
    // dirigido a su receptor exportado arranca ese proceso sin abrir interfaz.
    private const val PAQUETE_SHIZUKU = "moe.shizuku.privileged.api"
    private const val ACCION_PEDIR_BINDER = "rikka.shizuku.intent.action.REQUEST_BINDER"
    private const val RECEPTOR_BINDER = "moe.shizuku.manager.receiver.ShizukuReceiver"

    private var shell: IShizukuShell? = null
    private val candado = Mutex()

    // A14.6 — Marionett se aparta ANTES de inyectar «atrás»/toque: si no,
    // la inyección cae sobre el propio chat (la app se cierra y parece
    // que crashea). Lo instala el ChatViewModel; null = sin UI (voz/servicio).
    @Volatile
    var antesDeInyectar: (suspend () -> Unit)? = null

    private const val GUIA_APAGADO =
        "Mis manos (Shizuku) están dormidas. Despiértalas: abre la app Shizuku → «Iniciar» " +
            "(vía depuración inalámbrica). Ojo: tras cada reinicio del teléfono hay que " +
            "volver a iniciarla, un toque. ¿No tienes Shizuku? Está gratis en Play Store."

    // A14.7 — la depuración inalámbrica (y con ella Shizuku) vive del wifi:
    // Android la apaga solo al perder la red y el servidor muere con ella.
    private const val AVISO_WIFI_MATA_SHIZUKU =
        " Ojo: sin wifi muere la depuración inalámbrica y con ella Shizuku " +
            "(se duerme solo). Para reactivarlo: sube el wifi desde el panel " +
            "rápido, abre la app Shizuku → «Iniciar» y repíteme."

    private const val GUIA_DORMIDO_POR_WIFI =
        "Mis manos están dormidas y lo más seguro es el wifi: sin él muere " +
            "la depuración inalámbrica y con ella Shizuku (también pasa tras " +
            "reiniciar el teléfono). Recupéralo: si el wifi está apagado, " +
            "súbelo desde el panel rápido; después abre Shizuku → «Iniciar», " +
            "vuelve aquí y repíteme la orden."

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
            Estado.APAGADO -> {
                // A14.8: si el usuario activó el Recuperador de Accesibilidad, lo arrancamos
                // (queda pendiente si aún no está habilitado: correrá apenas lo habilite).
                RecuperadorShizukuService.solicitar()
                val base = if (
                    orden.accion == ManosPolicy.Accion.WIFI_ON ||
                    orden.accion == ManosPolicy.Accion.AVION_ON
                ) GUIA_DORMIDO_POR_WIFI else GUIA_APAGADO
                return if (RecuperadorShizukuService.conectado()) {
                    base + " El Recuperador está activo: lo reanudo solo en ~15 s; vuelve a pedírmelo."
                } else {
                    base + " Para automatizar esta reparación: activa «Recuperador de Shizuku» en Ajustes → Accesibilidad → Marionett."
                }
            }
            Estado.SIN_PERMISO -> {
                pedirPermiso()
                return "Shizuku está vivo pero aún no me deja usarlo: te acabo de pedir el " +
                    "permiso en pantalla. Acéptalo y repíteme la orden."
            }
            Estado.LISTO -> Unit
        }
        val ruta = rutaPantallazo(orden)
        val comando = try {
            ManosPolicy.comandoShell(orden, ruta)
        } catch (e: IllegalArgumentException) {
            return "Esa orden no pasó mi lista blanca (${e.message}). No ejecuto nada fuera de ella."
        }
        // A14.6 — «atrás» y toque apuntan a lo que haya DETRÁS de Marionett:
        // primero nos vamos a segundo plano y dejamos que la UI lo haga.
        if (orden.accion == ManosPolicy.Accion.ATRAS || orden.accion == ManosPolicy.Accion.TOCAR) {
            try {
                antesDeInyectar?.invoke()
            } catch (e: Throwable) {
                Log.w(TAG, "No pude pasar a segundo plano: ${e.message}")
            }
            kotlinx.coroutines.delay(500)
        }
        val respuesta = when (val resultado = ejecutarComando(comando, context)) {
            is ResultadoShell.Fallo -> {
                // A14.7 — apagar el wifi mata la depuración inalámbrica y, con
                // ella, al servidor Shizuku: si el proceso murió en mitad del
                // comando, es el escenario esperado, no un enlace roto.
                if (orden.accion == ManosPolicy.Accion.WIFI_OFF &&
                    resultado.causa.startsWith("el proceso murió")
                ) {
                    return "El comando salió y Shizuku murió con el wifi " +
                        "(esperado: la depuración inalámbrica vive del wifi). " +
                        "Míralo en el panel rápido: si el wifi está apagado, " +
                        "para seguir súbelo, abre Shizuku → «Iniciar» y " +
                        "repíteme para confirmar."
                }
                return avisoFalloEnlace(resultado.causa)
            }
            is ResultadoShell.Ok -> resultado.salida
        }
        if (!respuesta.startsWith("OK:")) {
            return "El teléfono rechazó la orden (${respuesta.take(160)}). " +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI.trim() else "Dime qué estabas intentando y lo vemos."
        }
        // A14.1 — El «OK:» solo acredita que el proceso terminó; ahora se
        // LEE el estado real y se responde con honestidad lo que se vio.
        val veredicto = verificarEfecto(orden, ruta, context)
        // A14.7 — avisar de que estas dos órdenes apagan también a Shizuku.
        return if (
            orden.accion == ManosPolicy.Accion.WIFI_OFF ||
            orden.accion == ManosPolicy.Accion.AVION_ON
        ) veredicto + AVISO_WIFI_MATA_SHIZUKU else veredicto
    }

    /**
     * A14.1 — Comprueba que el efecto LLEGÓ al sistema. Hasta 4 lecturas
     * con 500 ms de margen (wifi/bluetooth tardan en reflejarse); se
     * corta en cuanto la lectura confirma. Sin lectura posible
     * (atrás/inicio/toque) se mantiene la confirmación de siempre —
     * no se adivina, no se inventa.
     */
    private suspend fun verificarEfecto(
        orden: ManosPolicy.Orden,
        ruta: String,
        context: Context,
    ): String {
        val lectura = ManosPolicy.comandoVerificacion(orden, ruta)
            ?: return ManosPolicy.confirmacion(orden) +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI else ""
        var veredicto = ManosPolicy.Veredicto.SIN_DATO
        var valor = ""
        for (intento in 0 until 4) {
            val salida = (ejecutarComando(lectura, context) as? ResultadoShell.Ok)?.salida ?: break
            veredicto = ManosPolicy.evaluarVerificacion(orden, salida)
            valor = salida.removePrefix("OK:").trim()
            if (veredicto == ManosPolicy.Veredicto.CONFIRMADO) break
            if (intento < 3) kotlinx.coroutines.delay(500)
        }
        return when (veredicto) {
            ManosPolicy.Veredicto.CONFIRMADO -> ManosPolicy.confirmacion(orden) +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI else ""
            ManosPolicy.Veredicto.SIN_CAMBIO -> ManosPolicy.mensajeSinCambio(orden, valor) +
                if (ManosPolicy.usaInput(orden.accion)) GUIA_CANDADO_XIAOMI else ""
            ManosPolicy.Veredicto.SIN_DATO -> ManosPolicy.confirmacion(orden) +
                " (no pude comprobar el cambio desde el sistema; si no lo ves, repítela y dime qué pasa.)"
        }
    }

    // ── Estado ─────────────────────────────────────────────────────────

    enum class Estado { APAGADO, SIN_PERMISO, LISTO }

    /**
     * M8.1 — comando de shell para el **panel de juegos** (boost y fps).
     * Devuelve la salida cruda, o `null` si Shizuku no está listo o el
     * comando falla: nunca lanza, el panel degrada en silencio.
     */
    suspend fun comandoPanel(context: Context, comando: String): String? {
        if (estado() != Estado.LISTO) return null
        return when (val r = ejecutarComando(comando, context)) {
            is ResultadoShell.Ok -> r.salida
            is ResultadoShell.Fallo -> null
        }
    }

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

    /** Resultado de un intento: o hay salida del shell, o la causa exacta del fallo. */
    private sealed interface ResultadoShell {
        data class Ok(val salida: String) : ResultadoShell
        data class Fallo(val causa: String) : ResultadoShell
    }

    /**
     * A14.5 — Aviso de fallo de enlace con los pasos concretos.
     *
     * «sin conexión» → el servidor y el permiso responden, pero el proceso
     * «manos» no arrancó. Pasos: (1)(2) reiniciar Shizuku CON LA APP ABIERTA
     * (el puente necesita el binder que el servidor le pasa al arrancar;
     * issue #475); (3) leer el Registro: «NullPointerException …
     * makeApplicationInner» = bug confirmado de la Shizuku **13.6.0** en ROMs
     * MediaTek/Xiaomi (Shizuku-API PR #80 lo introdujo; issues #2629/#1198/
     * #1171; el fix PR #610 se cerró sin merge y no hay release corregida)
     * → instalar la **13.5.4**; cualquier otra línea → pedirla tal cual.
     * «el proceso murió al ejecutar» → no se repite nada: solo reiniciar
     * Shizuku.
     */
    private fun avisoFalloEnlace(causa: String): String =
        if (causa.startsWith("sin conexión")) {
            "No pude engancharme al proceso de Shizuku: $causa. El servidor responde " +
                "y el permiso está bien, pero el proceso «manos» no llegó a arrancar. " +
                "Hazlo en este orden: (1) abre la app Shizuku y déjala en pantalla; " +
                "(2) con ella ABIERTA, toca Detener → Iniciar y, sin cerrarla, repite " +
                "la orden; (3) si vuelve a fallar, en Shizuku: menú ⋮ → Registro → " +
                "busca «ShizukuServiceStarter»: si dice «NullPointerException … " +
                "makeApplicationInner» es un bug conocido de la Shizuku 13.6.0 en ROMs " +
                "MediaTek/Xiaomi y hay que instalar la 13.5.4 (guía de prueba, paso " +
                "10); si dice otra cosa, pásame la línea exacta."
        } else {
            "Se perdió el enlace en medio del comando: $causa. No lo repetí para no " +
                "pulsar dos veces. Reinicia Shizuku (Detener → Iniciar) y repíteme la " +
                "orden."
        }

    private suspend fun ejecutarComando(comando: String, context: Context): ResultadoShell = candado.withLock {
        // A14.2 — El enlace puede fallar la primera vez: justo tras instalar la
        // app o reiniciar Shizuku, Shizuku está (re)montando su proceso de
        // usuario. Se reintenta UNA vez —releyendo antes por si la conexión
        // tardía ya llegó—; la ejecución jamás se repite: si el servicio murió
        // en medio, no se vuelve a pulsar nada.
        var servicio = shell?.takeIf { it.asBinder().isBinderAlive }
        if (servicio == null) {
            // A14.4 — un intento que murió en silencio deja el registro del
            // servidor «starting=true» hasta 30 s y todos los enlaces de ese
            // lapso solo esperan, sin relanzar nada. Se limpia ANTES de cada
            // intento para que siempre se cree un registro nuevo y el proceso
            // se relance de verdad.
            limpiarEnlace()
            // A14.3 — el enlace pasa por la app Shizuku (su proveedor
            // «sendUserService», issue #475): si HyperOS la mató en segundo
            // plano, bindUserService no conecta aunque el servidor responda.
            // Se despierta antes de intentar; el broadcast no abre interfaz.
            despertarAppShizuku(context)
            servicio = enlazar()
            if (servicio == null) {
                kotlinx.coroutines.delay(400)
                servicio = shell?.takeIf { it.asBinder().isBinderAlive }
                if (servicio == null) {
                    limpiarEnlace()
                    servicio = enlazar(5_000L)
                }
            }
        }
        val brazo = servicio ?: return ResultadoShell.Fallo("sin conexión (2 intentos)")
        try {
            ResultadoShell.Ok(brazo.ejecutar(comando))
        } catch (e: Exception) {
            Log.w(TAG, "Fallo al ejecutar vía Shizuku: ${e.message}")
            shell = null
            ResultadoShell.Fallo("el proceso murió al ejecutar (${e.javaClass.simpleName})")
        }
    }

    /** Argumentos del enlace —misma clave en el servidor: componente + tag—. */
    private fun argsEnlace(): Shizuku.UserServiceArgs =
        Shizuku.UserServiceArgs(
            ComponentName(BuildConfig.APPLICATION_ID, ShizukuShellService::class.java.name)
        )
            .daemon(false)
            .processNameSuffix("manos")
            .debuggable(false)
            .version(BuildConfig.VERSION_CODE)

    /**
     * A14.4 — Limpia el registro del servidor antes de (re)intentar.
     *
     * Al fallar un arranque, `UserServiceManager` conserva el registro con
     * `starting=true` durante **30 s** (timeout del propio servidor) y
     * mientras exista, cada `bindUserService` solo registra el callback y
     * espera: nadie relanza el proceso. `unbindUserService(remove=true)`
     * borra ese registro para que el intento siguiente cree uno nuevo y
     * relance el proceso de verdad. Si no había registro, el servidor
     * responde «ya no está» y no pasa nada.
     */
    private fun limpiarEnlace() {
        try {
            Shizuku.unbindUserService(argsEnlace(), null, true)
        } catch (e: Throwable) {
            Log.w(TAG, "No se pudo limpiar el enlace previo: ${e.message}")
        }
    }

    /**
     * A14.3 — Despierta el proceso de la app Shizuku antes de enlazar.
     *
     * El proceso «manos» entrega su binder a través de la app Shizuku (su
     * proveedor `sendUserService`; issue RikkaApps/Shizuku#475, confirmado por
     * el autor: «Shizuku app helps UserService to send its binder to Shizuku
     * server»). Si HyperOS la mató en segundo plano, `bindUserService` no
     * conecta aunque el servidor responda y el permiso esté bien. Un broadcast
     * dirigido a su receptor exportado fuerza el arranque de ese proceso sin
     * abrir interfaz. La bandera `FLAG_INCLUDE_STOPPED_PACKAGES` hace que
     * el broadcast llegue también si la app está «detenida» a mano
     * (force-stop); sin ella el sistema lo descartaría y el proveedor
     * seguiría inaccesible (el «provider is null» del issue #475). Si aun
     * así no despierta (una ROM muy agresiva), solo sirve abrirla a mano
     * —lo pide el aviso de fallo—.
     */
    private fun despertarAppShizuku(context: Context) {
        try {
            val intent = Intent(ACCION_PEDIR_BINDER)
                .setComponent(ComponentName(PAQUETE_SHIZUKU, RECEPTOR_BINDER))
                // Incluye paquetes «detenidos» (force-stop): sin esta bandera el
                // sistema descarta el broadcast y el proveedor seguiría inaccesible
                // (el «provider is null» del issue #475).
                .addFlags(Intent.FLAG_INCLUDE_STOPPED_PACKAGES)
            context.sendBroadcast(intent)
        } catch (e: Throwable) {
            Log.w(TAG, "No se pudo despertar la app Shizuku: ${e.message}")
        }
    }

    private suspend fun enlazar(topeMs: Long = 8_000L): IShizukuShell? {
        val args = argsEnlace()

        return withTimeoutOrNull(topeMs) {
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
