package com.example.marionettassistant.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.wifi.WifiManager
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import rikka.shizuku.Shizuku
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "Recuperador"

/**
 * Recuperador de Shizuku (A14.8): servicio de accesibilidad que rehace SOLO la cadena
 * wifi → depuración inalámbrica → botón «Iniciar» cuando el proceso de Shizuku murió
 * (típico: apagaron el wifi). Identificadores verificados contra RikkaApps/Shizuku 13.5.4:
 *
 *  1. Encender wifi: panel `Settings.Panel.ACTION_WIFI` → interruptor; si no, notificaciones
 *     (HyperOS fusiona QS y notificaciones) → tile «Wi-Fi» corto.
 *  2. Depuración inalámbrica: si `Settings.Global.adb_wifi_enabled` sigue en 0, abrir
 *     Opciones de desarrollador → fila «Depuración inalámbrica» → switch maestro.
 *  3. Shizuku: lanzar la app oficial → pulsar «Start»/«Iniciar» (texto, NUNCA solo el id
 *     `android:id/button1`, que también usan los diálogos) → esperar `pingBinder()`.
 *
 * Se activa UNA VEZ en Ajustes → Accesibilidad → Marionett · Recuperador de Shizuku.
 * Si queda una petición de [solicitar] pendiente, se ejecuta apenas se conecte el servicio.
 * Nunca toca WhatsApp ni la base: solo repara Shizuku y avisa con un Toast.
 */
class RecuperadorShizukuService : AccessibilityService() {

    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    /** Último paso que se quedó colgado; alimenta el aviso de fallo honesto. */
    private var ultimoFallo: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        instancia = this
        if (peticionPendiente) alcance.launch { procesar() }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        instancia = null
        alcance.cancel()
        super.onDestroy()
    }

    // ------------------------------------------------------------------ flujo

    private suspend fun procesar() {
        if (!corriendo.compareAndSet(false, true)) return
        peticionPendiente = false
        ultimoFallo = null
        try {
            if (Shizuku.pingBinder()) return
            Log.i(TAG, "arranque: wifi=${wifiEncendido()} adb_wifi=${leerAdbWifi()}")
            avisar("Recuperador: Shizuku está caído. Lo reanudo solo…")
            Log.i(TAG, "fase 1: wifi")
            faseWifi()
            if (!Shizuku.pingBinder()) {
                Log.i(TAG, "fase 2: depuración inalámbrica")
                faseDepuracionInalambrica()
            }
            if (!Shizuku.pingBinder()) {
                Log.i(TAG, "fase 3: iniciar Shizuku")
                faseIniciar()
            }
            Log.i(TAG, "espera final; vivo=${Shizuku.pingBinder()}")
            if (esperarShizuku(14_000)) {
                avisar("Recuperador: Shizuku vivo ✓ ya vuelve a funcionar el panel. Vuelve a pedirme la mano.")
                volverAMarionett()
            } else {
                avisar(mensajeDeFallo())
            }
        } catch (c: CancellationException) {
            throw c
        } catch (t: Throwable) {
            avisar("Recuperador: no pude terminar (${t.javaClass.simpleName}). Hazlo a mano y avísame.")
        } finally {
            corriendo.set(false)
        }
    }

    /** Fase 1: encender el wifi (panel rápido primero; tile de notificaciones como respaldo). */
    private suspend fun faseWifi() {
        if (wifiEncendido()) return
        asegurarChatVisible()
        try {
            val panel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                Intent(Settings.Panel.ACTION_WIFI)
            } else {
                Intent(Settings.ACTION_WIFI_SETTINGS)
            }
            panel.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(panel)
        } catch (t: Throwable) {
            ultimoFallo = "wifi"
        }
        delay(900)
        val interruptor = buscar(umbralMs = 3500) { n ->
            n.isCheckable && !n.isChecked && RecuperadorNodos.esWifi(textoDe(n))
        }
        if (interruptor != null) {
            clic(interruptor)
            if (esperarWifi(6_000)) {
                retroceder()
                return
            }
        }
        retroceder() // cerrar el panel si quedó abierto
        // Respaldo: HyperOS muestra los tiles al abrir notificaciones.
        try {
            performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS)
        } catch (t: Throwable) {
        }
        delay(1_200)
        val tile = buscar(umbralMs = 3_500) { n ->
            RecuperadorNodos.esWifiTile(textoDe(n)) && clickeable(n)
        }
        if (tile != null) {
            clic(tile)
            if (esperarWifi(6_000)) {
                retroceder()
                return
            }
        }
        retroceder()
        if (!wifiEncendido()) ultimoFallo = "wifi"
    }

    /** Fase 2: si `adb_wifi_enabled` sigue en 0, encenderlo desde Opciones de desarrollador. */
    private suspend fun faseDepuracionInalambrica() {
        val estado = leerAdbWifi()
        if (estado == 1) return
        if (estado < 0) {
            // No se pudo leer la clave: mejor no navegar a ciegas.
            ultimoFallo = "depuracion"
            return
        }
        asegurarChatVisible()
        try {
            val dev = Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(dev)
        } catch (t: Throwable) {
            ultimoFallo = "depuracion"
            return
        }
        delay(1_000)
        // Fila «Depuración inalámbrica» (con scroll si hace falta).
        var fila: AccessibilityNodeInfo? = null
        var intentos = 0
        while (fila == null && intentos < 5) {
            fila = buscar(umbralMs = 1_500) { RecuperadorNodos.esDepuracionInalambrica(textoDe(it)) }
            if (fila == null) {
                desplazarListas()
                intentos++
                delay(300)
            }
        }
        if (fila == null) {
            ultimoFallo = "depuracion"
            retroceder()
            return
        }
        val objetivo = fila!!
        if (objetivo.isCheckable) {
            // Algunos fabricantes ponen el interruptor directo en la fila.
            if (!objetivo.isChecked) clic(objetivo)
        } else {
            clic(objetivo)
            delay(800)
            val master = buscar(umbralMs = 3_000) { it.isCheckable && !it.isChecked }
            if (master != null) clic(master)
        }
        if (!esperarAdbWifi(6_000)) ultimoFallo = "depuracion"
        retroceder()
    }

    /** Fase 3: lanzar Shizuku oficial y pulsar «Start»/«Iniciar». */
    /**
     * Fase 3: lanzar Shizuku oficial y pulsar «Start»/«Iniciar». En Android 11+ ese botón
     * NO arranca el servidor: abre `AdbDialogFragment` («Buscando el servicio de depuración
     * inalámbrica») que espera por mDNS y lanza `StarterActivity` solo; si el diálogo
     * muestra el botón con el puerto, se pulsa para arrancar sin esperar al descubrimiento.
     */
    private suspend fun faseIniciar() {
        if (!prepararYLanzarShizuku()) {
            ultimoFallo = "iniciar"
            Log.i(TAG, "Shizuku no abrió en 2 intentos. Ventanas: ${nombresVentanas()}")
            return
        }
        repeat(4) {
            if (Shizuku.pingBinder()) return
            delay(1_200)
            // Por si apareció el diálogo "la depuración no está activa" (solo Aceptar).
            val ok = buscar(umbralMs = 600) { n ->
                RecuperadorNodos.esAceptar(textoDe(n)) && n.isClickable && esVentanaShizuku(n)
            }
            if (ok != null) {
                Log.i(TAG, "diálogo con Aceptar → clic")
                clic(ok)
            }
            val boton = buscarBotonInicio()
            if (boton != null) {
                Log.i(TAG, "botón de inicio detectado → clic")
                clic(boton)
                // Tras el clic corre el descubrimiento mDNS (o aparece el botón-puerto).
                if (esperarArranque(9_000)) return
            } else {
                Log.i(TAG, "botón de inicio NO visible. Textos de Shizuku: ${textosDeShizuku()}")
                if (esperarArranque(3_000)) return
            }
        }
        if (!Shizuku.pingBinder()) {
            Log.i(TAG, "fase iniciar agotada. Ventanas: ${nombresVentanas()}")
            ultimoFallo = ultimoFallo ?: "iniciar"
        }
    }

    /** Lanza la app Shizuku (con respaldo MAIN/LAUNCHER si el atajo normal falla). */
    private fun lanzarShizuku(): Boolean {
        val intent = packageManager.getLaunchIntentForPackage(SHIZUKU_PKG)
            ?: Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(SHIZUKU_PKG)
        return try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
            Log.i(TAG, "Shizuku lanzado")
            true
        } catch (t: Throwable) {
            Log.i(TAG, "no pude lanzar Shizuku: $t")
            false
        }
    }

    /**
     * Cierra Ajustes/Sistema si quedaron encima y pone el chat de Marionett al frente.
     * Sin el chat visible (Ajustes es opaco), Android/HyperOS bloquea EN SILENCIO los
     * arranques de actividades desde segundo plano (BAL): `startActivity` no lanza error
     * pero la ventana nunca aparece — exactamente el síntoma del log («Shizuku lanzado»
     * + «sin ventana»).
     */
    private suspend fun asegurarChatVisible() {
        var cierres = 0
        while (hayAjustesOSistema() && cierres < 5) {
            retroceder()
            delay(300)
            cierres++
        }
        volverAMarionett() // REORDER_TO_FRONT del chat (si Android lo permite)
        delay(450)
        Log.i(TAG, "chat al frente; ventanas: ${nombresVentanas()}")
    }

    /** Lanza Shizuku con el chat visible; reintenta una vez si la ventana no aparece. */
    private suspend fun prepararYLanzarShizuku(): Boolean {
        for (intento in 0 until 2) {
            asegurarChatVisible()
            if (lanzarShizuku()) {
                val fin = SystemClock.uptimeMillis() + 4_000
                while (SystemClock.uptimeMillis() < fin) {
                    if (ventanaShizukuRoot() != null || Shizuku.pingBinder()) return true
                    delay(300)
                }
                Log.i(TAG, "intento ${intento + 1}: Shizuku no abrió. Ventanas: ${nombresVentanas()}")
            }
        }
        return ventanaShizukuRoot() != null || Shizuku.pingBinder()
    }

    /** Busca «Start»/«Iniciar»; si no está a la vista, hace scroll en el home de Shizuku. */
    private suspend fun buscarBotonInicio(): AccessibilityNodeInfo? {
        var encontrado: AccessibilityNodeInfo? = null
        for (intento in 0 until 4) {
            encontrado = buscar(umbralMs = 1_800) { n ->
                RecuperadorNodos.esBotonInicio(textoDe(n)) && clickeable(n) && esVentanaShizuku(n)
            } ?: buscar(umbralMs = 500) { n ->
                RecuperadorNodos.esBotonInicio(textoDe(n)) && clickeable(n)
            }
            if (encontrado != null && encontrado.isVisibleToUser) return encontrado
            scrollearEnShizuku()
            delay(350)
        }
        return encontrado
    }

    /**
     * Espera a que Shizuku arranque (mDNS → `StarterActivity`, automático) y, si aparece,
     * toca el botón-puerto del diálogo de descubrimiento para no esperar.
     */
    private suspend fun esperarArranque(ms: Long): Boolean {
        val fin = SystemClock.uptimeMillis() + ms
        while (SystemClock.uptimeMillis() < fin) {
            if (Shizuku.pingBinder()) return true
            val puerto = buscar(umbralMs = 350) { n ->
                RecuperadorNodos.esPuerto(textoDe(n)) && n.isClickable && esVentanaShizuku(n)
            }
            if (puerto != null) {
                Log.i(TAG, "botón-puerto del diálogo de descubrimiento → clic")
                clic(puerto)
            }
            delay(400)
        }
        return Shizuku.pingBinder()
    }

    private fun scrollearEnShizuku(): Boolean {
        val raiz = ventanaShizukuRoot() ?: return false
        val scroll = recorrer(raiz, { it.isScrollable }, 0) ?: return false
        return try {
            scroll.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
        } catch (t: Throwable) {
            false
        }
    }

    @Suppress("DEPRECATION")
    private fun ventanaShizukuRoot(): AccessibilityNodeInfo? = try {
        val ventanas = windows ?: emptyList()
        ventanas.firstNotNullOfOrNull { v ->
            val r = try {
                v.root
            } catch (t: Throwable) {
                null
            }
            r?.takeIf { it.packageName?.toString() == SHIZUKU_PKG }
        }
    } catch (t: Throwable) {
        null
    }

    /** Textos visibles de la ventana de Shizuku, para el log cuando algo falla. */
    private fun textosDeShizuku(): String {
        val raiz = ventanaShizukuRoot() ?: return "(sin ventana) ventanas: ${nombresVentanas()}"
        val textos = ArrayList<String>()
        val cola = ArrayDeque<AccessibilityNodeInfo>()
        cola.addLast(raiz)
        var visitados = 0
        while (cola.isNotEmpty() && visitados < 220 && textos.size < 40) {
            val n = cola.removeFirst()
            visitados++
            val t = textoDe(n)
            if (!t.isNullOrBlank()) textos.add(t.replace('\n', ' ').take(48))
            for (i in 0 until n.childCount) {
                try {
                    n.getChild(i)?.let { cola.addLast(it) }
                } catch (t: Throwable) {
                }
            }
        }
        return textos.joinToString(" | ")
    }

    private fun nombresVentanas(): String = try {
        val ventanas = windows ?: emptyList()
        ventanas.joinToString(", ") { v ->
            val pkg = try {
                v.root?.packageName?.toString()
            } catch (t: Throwable) {
                null
            } ?: "?"
            "$pkg(${v.type})"
        }
    } catch (t: Throwable) {
        "?"
    }

    // ------------------------------------------------------------------ estado

    @Suppress("DEPRECATION")
    private fun wifiEncendido(): Boolean = try {
        val wm = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        wm.wifiState == WifiManager.WIFI_STATE_ENABLED
    } catch (t: Throwable) {
        false
    }

    private fun leerAdbWifi(): Int = try {
        Settings.Global.getInt(contentResolver, "adb_wifi_enabled", -1)
    } catch (t: Throwable) {
        -1
    }

    private suspend fun esperarWifi(ms: Long): Boolean = esperar(ms) { wifiEncendido() }

    private suspend fun esperarAdbWifi(ms: Long): Boolean = esperar(ms) { leerAdbWifi() == 1 }

    private suspend fun esperarShizuku(ms: Long): Boolean = esperar(ms) { Shizuku.pingBinder() }

    private suspend fun esperar(ms: Long, condicion: () -> Boolean): Boolean {
        val fin = SystemClock.uptimeMillis() + ms
        while (SystemClock.uptimeMillis() < fin) {
            if (condicion()) return true
            delay(250)
        }
        return condicion()
    }

    private fun mensajeDeFallo(): String = when (ultimoFallo) {
        "wifi" -> "Recuperador: no pude encender el wifi (abre el panel y dale tú). Con wifi activo yo solo sigo."
        "depuracion" -> "Recuperador: el wifi ya está, pero la depuración inalámbrica sigue apagada. Ábrela tú en Opciones de desarrollador y dime «¿está Shizuku?»."
        else -> "Recuperador: no arrancó Shizuku. Ábrelo y pulsa «Iniciar»; si el diálogo de depuración aparece, actívala primero."
    }

    // ------------------------------------------------------------------ árbol / clics

    /** Busca en TODAS las ventanas (el panel rápido y los diálogos viven fuera de la ventana activa). */
    private suspend fun buscar(
        umbralMs: Long,
        predicado: (AccessibilityNodeInfo) -> Boolean
    ): AccessibilityNodeInfo? {
        val fin = SystemClock.uptimeMillis() + umbralMs
        while (SystemClock.uptimeMillis() < fin) {
            val ventanas = try {
                windows ?: emptyList()
            } catch (t: Throwable) {
                emptyList()
            }
            for (ventana in ventanas) {
                val raiz = try {
                    @Suppress("DEPRECATION")
                    ventana.root
                } catch (t: Throwable) {
                    null
                } ?: continue
                val hit = recorrer(raiz, predicado, 0)
                if (hit != null) return hit
            }
            delay(300)
        }
        return null
    }

    private fun recorrer(
        nodo: AccessibilityNodeInfo,
        predicado: (AccessibilityNodeInfo) -> Boolean,
        nivel: Int
    ): AccessibilityNodeInfo? {
        if (nivel > 24) return null
        return try {
            if (predicado(nodo)) nodo
            else {
                var i = 0
                while (i < nodo.childCount) {
                    val hijo = try {
                        nodo.getChild(i)
                    } catch (t: Throwable) {
                        null
                    }
                    if (hijo != null) {
                        recorrer(hijo, predicado, nivel + 1)?.let { return it }
                    }
                    i++
                }
                null
            }
        } catch (t: Throwable) {
            null
        }
    }

    private fun textoDe(n: AccessibilityNodeInfo): String? =
        n.text?.toString() ?: n.contentDescription?.toString()

    private fun clickeable(n: AccessibilityNodeInfo): Boolean {
        if (n.isClickable) return true
        var p = n.parent
        var nivel = 0
        while (p != null && nivel < 6) {
            if (p.isClickable) return true
            p = p.parent
            nivel++
        }
        return false
    }

    private fun clic(n: AccessibilityNodeInfo) {
        var objetivo = n
        var nivel = 0
        while (!objetivo.isClickable && nivel < 6) {
            val p = objetivo.parent ?: break
            objetivo = p
            nivel++
        }
        try {
            objetivo.performAction(AccessibilityNodeInfo.ACTION_CLICK)
        } catch (t: Throwable) {
        }
    }

    @Suppress("DEPRECATION")
    /**
     * true si el nodo vive en una ventana de Shizuku. Ojo: `AccessibilityNodeInfo` NO
     * tiene `root` (ese método es de `AccessibilityWindowInfo`); se sube por los parents
     * hasta la raíz de la ventana y se compara su paquete.
     */
    private fun esVentanaShizuku(n: AccessibilityNodeInfo): Boolean {
        var actual: AccessibilityNodeInfo? = n
        var raiz: AccessibilityNodeInfo = n
        var nivel = 0
        while (actual != null && nivel < 60) {
            raiz = actual
            actual = try {
                actual.parent
            } catch (t: Throwable) {
                null
            }
            nivel++
        }
        return raiz.packageName?.toString() == SHIZUKU_PKG
    }

    private fun desplazarListas() {
        val raiz = try {
            @Suppress("DEPRECATION")
            rootInActiveWindow
        } catch (t: Throwable) {
            null
        } ?: return
        val scrollable = recorrer(raiz, { it.isScrollable }, 0) ?: return
        try {
            scrollable.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
        } catch (t: Throwable) {
        }
    }

    /**
     * BACK solo si hay una ventana de Ajustes/Sistema encima. Si no, BACK cerraría el chat
     * donde el usuario acaba de escribir la orden.
     */
    private fun retroceder() {
        if (!hayAjustesOSistema()) return
        try {
            performGlobalAction(GLOBAL_ACTION_BACK)
        } catch (t: Throwable) {
        }
    }

    private fun hayAjustesOSistema(): Boolean = try {
        val ventanas = windows ?: emptyList()
        ventanas.any { v ->
            val pkg = try {
                @Suppress("DEPRECATION")
                v.root?.packageName?.toString()
            } catch (t: Throwable) {
                null
            }
            // "android" fuera: los toasts (pkg android) no deben disparar BACK.
            pkg == "com.android.settings" || pkg == "com.android.systemui"
        }
    } catch (t: Throwable) {
        false
    }

    // ------------------------------------------------------------------ avisos

    private fun avisar(texto: String) {
        try {
            Toast.makeText(applicationContext, texto, Toast.LENGTH_LONG).show()
        } catch (t: Throwable) {
        }
    }

    private fun volverAMarionett() {
        try {
            val i = packageManager.getLaunchIntentForPackage(packageName) ?: return
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            startActivity(i)
        } catch (t: Throwable) {
            // En segundo plano Android puede bloquear el arranque: el Toast ya informó.
        }
    }

    companion object {
        private const val SHIZUKU_PKG = "moe.shizuku.privileged.api"

        @Volatile
        private var instancia: RecuperadorShizukuService? = null

        @Volatile
        private var peticionPendiente = false

        private val corriendo = AtomicBoolean(false)

        /** true si el usuario ya activó el servicio en Accesibilidad. */
        fun conectado(): Boolean = instancia != null

        /**
         * Pide recuperar Shizuku. Si el servicio está activo arranca ya (en su hilo principal);
         * si no, queda pendiente y se ejecuta apenas el usuario lo habilite.
         */
        fun solicitar() {
            peticionPendiente = true
            val svc = instancia ?: return
            svc.alcance.launch { svc.procesar() }
        }
    }
}
