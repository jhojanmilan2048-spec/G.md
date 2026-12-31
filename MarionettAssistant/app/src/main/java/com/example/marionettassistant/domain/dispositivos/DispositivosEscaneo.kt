package com.example.marionettassistant.domain.dispositivos

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.HandlerThread
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.SocketTimeoutException
import java.net.URI
import java.net.URL
import java.util.Collections
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * M28 — ESCÁNER REAL de la red local. Petición de Jhojan: «la función
 * de dispositivos es más falso — primero debe escanear todo hasta
 * encontrar dispositivos compatibles». M45-r10 lo hace FUNCIONAL
 * (el usuario: «el escáner de dispositivos inteligentes no funciona»):
 *
 * Diagnóstico en fuente del «no funciona», todo corregido aquí:
 *  1. Las llamadas a NsdManager se hacían DESDE EL HILO PRINCIPAL —
 *     Android 12+ las rechaza con excepción, y los catch vacíos la
 *     tragaban: mDNS moría en silencio en teléfonos recientes.
 *     Ahora TODO el ciclo NSD (descubrir/resolver/parar) corre en un
 *     HandlerThread propio.
 *  2. Se lanzaban resoluciones EN PARALELO — NsdManager solo permite
 *     una a la vez antes de Android 13 (FAILURE_MAX_RESOLVE) y casi
 *     nada resolvía. Ahora una cola FIFO resuelve de a una.
 *  3. SSDP devolvía filas sin IP (host NULL) y con nombres basura
 *     (el «1» de urn:...:device:MediaRenderer:1), duplicando el mismo
 *     equipo por cada ST, y sin MulticastLock se perdían las respuestas
 *     por multicast (el permiso estaba declarado y sin usar).
 *     Ahora: LOCATION con IP real, descripción UPnP con friendlyName,
 *     un equipo = una fila, multicast lock durante la ventana.
 *  4. Todos los fallos se tragaban: «sin dispositivos compatibles»
 *     aunque el escaneo muriera al arrancar. Ahora el resultado lleva
 *     `{lista, avisos}` y el panel muestra el porqué honesto.
 *
 * Dos brazos en paralelo, ventana FIJA de [VENTANA_MS] ms (sin azar):
 *  1. mDNS/DNS-SD (NsdManager): Home Assistant, MQTT, Chromecast, Hue,
 *     AirPlay, Spotify Connect.
 *  2. SSDP/UPnP (multicast UDP239.255.255.250:1900): todo lo UPnP.
 *
 * «compatible» solo para lo que nuestros motores (MQTT / Home
 * Assistant, ya reales en el HTML) pueden usar de verdad — honestidad
 * (regla anti-paradoja): el resto se lista como «detectado», nunca
 * como controlable.
 */
object DispositivosEscaneo {

    /** Ventana fija de escaneo (ms). Determinista: misma entrada, misma espera. */
    const val VENTANA_MS = 6000L
    private const val SSDP_ADDR = "239.255.255.250"
    private const val SSDP_PUERTO = 1900
    private const val SSDP_ESPERA_MS = 4500L
    private const val SSDP_DESCRIPCION_MS = 1200
    private const val MAX_DESCRIPCIONES = 6

    /** tipo mDNS → (motor que lo puede usar, "" si ninguno). */
    private val TIPOS = linkedMapOf(
        "_homeassistant._tcp." to "ha",
        "_mqtts._tcp." to "mqtt",
        "_mqtt._tcp." to "mqtt",
        "_googlecast._tcp." to "",
        "_hue._tcp." to "",
        "_airplay._tcp." to "",
        "_raop._tcp." to "",
        "_spotify-connect._tcp." to ""
    )

    @Volatile
    private var enCurso = false

    /**
     * M45-r10 — las REGLAS PURAS del escaneo (parseo SSDP, nombres
     * legibles, dedupe por equipo), separadas de la red para probarlas
     * en JVM sin Android.
     */
    object Logica {

        /** Lo que importa de UNA respuesta SSDP. */
        data class RespuestaSsdp(
            val st: String,
            val server: String,
            val locationHost: String,
            val locationPuerto: Int,
            val locationUrl: String
        )

        /** Parsea una respuesta M-SEARCH; `null` si no trae ST o es el eco ssdp:all. */
        fun parseRespuesta(texto: String): RespuestaSsdp? {
            val st = Regex("ST:[ \\t]*([^\\r\\n]+)", RegexOption.IGNORE_CASE)
                .find(texto)?.groupValues?.get(1)?.trim() ?: return null
            if (st.equals("ssdp:all", true)) return null
            val server = Regex("SERVER:[ \\t]*([^\\r\\n]+)", RegexOption.IGNORE_CASE)
                .find(texto)?.groupValues?.get(1)?.trim() ?: "UPnP"
            val loc = Regex("LOCATION:[ \\t]*([^\\r\\n]+)", RegexOption.IGNORE_CASE)
                .find(texto)?.groupValues?.get(1)?.trim().orEmpty()
            var host = ""
            var puerto = 0
            if (loc.isNotBlank()) {
                try {
                    val u = URI(loc)
                    host = u.host ?: ""
                    puerto = if (u.port > 0) u.port else 80
                } catch (_: Exception) {
                    // LOCATION rota: la fila queda sin host, no revienta.
                }
            }
            return RespuestaSsdp(st, server, host, puerto, loc)
        }

        /** Nombre LEGIBLE: «MediaRenderer» de urn:...:device:MediaRenderer:1. */
        fun nombreDe(r: RespuestaSsdp): String {
            val m = Regex("(?:device|service):([^:]+):?", RegexOption.IGNORE_CASE).find(r.st)
            if (m != null) return m.groupValues[1].take(40)
            val cola = r.st.substringAfterLast(':')
            return if (cola.isBlank() || !cola.any { it.isLetter() }) r.server.take(40)
            else cola.take(40)
        }

        /** Un EQUIPO (host:puerto) es una fila: la misma lámpara responde a varios ST. */
        fun claveSsdp(r: RespuestaSsdp): String =
            if (r.locationHost.isBlank()) "ssdp|" + r.st + "|" + r.server.take(24)
            else "ssdp|" + r.locationHost + ":" + r.locationPuerto
    }

    /**
     * Lanza el escaneo. Devuelve `false` si ya hay uno en curso (no se
     * apilan ventanas). [alTerminar] recibe el JSON `{lista, avisos}`.
     */
    fun escanear(context: Context, alTerminar: (String) -> Unit): Boolean {
        if (enCurso) return false
        enCurso = true
        val ctx = context.applicationContext
        val encontrados: MutableMap<String, JSONObject> =
            Collections.synchronizedMap(LinkedHashMap())
        val avisos: MutableList<String> = Collections.synchronizedList(ArrayList())

        fun agregar(clave: String, dato: JSONObject) {
            if (!encontrados.containsKey(clave)) encontrados[clave] = dato
        }

        fun entregar() {
            val lista = JSONArray()
            synchronized(encontrados) {
                encontrados.values.forEach { lista.put(it) }
            }
            val av = JSONArray()
            avisos.forEach { av.put(it) }
            enCurso = false
            alTerminar(JSONObject().put("lista", lista).put("avisos", av).toString())
        }

        // Honestidad: en datos móviles NO existe la red local — no
        // escanear en vano; avisarlo con claridad.
        if (!redLocal(ctx)) {
            avisos.add(
                "Sin Wi-Fi no hay red local que escanear — conéctate a la " +
                    "red de tu casa y vuelve a intentar."
            )
            entregar()
            return true
        }

        // MulticastLock: sin esta llave, las respuestas SSDP que llegan
        // por MULTICAST (dispositivos no conformes, comunes) se pierden.
        // El permiso CHANGE_WIFI_MULTICAST_STATE estaba declarado y SIN USAR.
        val lock = try {
            (ctx.getSystemService(Context.WIFI_SERVICE) as? WifiManager)
                ?.createMulticastLock("marionett-escaneo")
                ?.apply {
                    setReferenceCounted(false)
                    acquire()
                }
        } catch (_: Exception) {
            null
        }

        // HILO PROPIO para TODO el ciclo NsdManager — Android 12+ rechaza
        // descubrir/resolver/parar desde el hilo principal (excepción
        // tragada = mDNS muerto en silencio: LA causa del «no funciona»).
        val hilo = HandlerThread("marionett-nsd")
        hilo.start()
        val handler = Handler(hilo.looper)
        val nsd = ctx.getSystemService(Context.NSD_SERVICE) as? NsdManager
        val descubrimientos = mutableListOf<NsdManager.DiscoveryListener>()

        // Una resolución a la vez (límite de NsdManager antes de Android 13:
        // en paralelo solo la primera resolvía — FAILURE_MAX_RESOLVE).
        val cola = ConcurrentLinkedQueue<NsdServiceInfo>()
        val resolviendo = AtomicBoolean(false)

        fun resolvido(info: NsdServiceInfo) {
            val host = info.host?.hostAddress ?: return
            val tipo = info.serviceType.orEmpty()
            val motor = TIPOS.entries.firstOrNull {
                tipo.equals(it.key, true) || tipo.equals(it.key.trimEnd('.'), true)
            }?.value.orEmpty()
            val comp = motor == "ha" || motor == "mqtt"
            val nombre = info.serviceName.ifBlank { tipo.trimEnd('.') }
            agregar(
                "mdns|$nombre|$host:${info.port}",
                JSONObject()
                    .put("nombre", nombre)
                    .put("motor", motor)
                    .put("host", host)
                    .put("puerto", info.port)
                    .put(
                        "detalle",
                        if (comp) "mDNS · listo para conectar"
                        else "mDNS · detectado (sin motor aún)"
                    )
                    .put("compatible", comp)
            )
        }

        fun resolverSiguiente() {
            if (nsd == null) return
            if (!resolviendo.compareAndSet(false, true)) return
            val siguiente = cola.poll() ?: run {
                resolviendo.set(false)
                return
            }
            try {
                nsd.resolveService(siguiente, object : NsdManager.ResolveListener {
                    override fun onServiceResolved(info: NsdServiceInfo) {
                        resolvido(info)
                        resolviendo.set(false)
                        resolverSiguiente()
                    }

                    override fun onResolveFailed(p0: NsdServiceInfo?, p1: Int) {
                        resolviendo.set(false)
                        resolverSiguiente()
                    }
                })
            } catch (_: Exception) {
                resolviendo.set(false)
                // una resolución que no arranca no rompe el escaneo
            }
        }

        // ── Brazo1: mDNS (en el hilo propio) ─────────────────────────
        if (nsd != null) {
            handler.post {
                TIPOS.forEach { (tipo, _) ->
                    val listener = object : NsdManager.DiscoveryListener {
                        override fun onServiceFound(found: NsdServiceInfo) {
                            if (found.serviceType != tipo) return
                            cola.add(found)
                            resolverSiguiente()
                        }

                        override fun onServiceLost(found: NsdServiceInfo) {}
                        override fun onDiscoveryStarted(p0: String) {}
                        override fun onDiscoveryStopped(p0: String) {}
                        override fun onStartDiscoveryFailed(p0: String, p1: Int) {
                            avisos.add("mDNS no pudo buscar «$p0» (código $p1).")
                        }

                        override fun onStopDiscoveryFailed(p0: String, p1: Int) {}
                    }
                    try {
                        nsd.discoverServices(tipo, NsdManager.PROTOCOL_DNS_SD, listener)
                        descubrimientos.add(listener)
                    } catch (e: Exception) {
                        avisos.add(
                            "El sistema no dejó buscar «$tipo»: ${e.message ?: "error"}"
                        )
                    }
                }
            }
        } else {
            avisos.add("Este teléfono no expone mDNS: solo se busca por UPnP.")
        }

        // ── Brazo2: SSDP / UPnP (hilo propio, LOCATION con IP real) ──
        Thread {
            var socket: DatagramSocket? = null
            val descritas = HashSet<String>()
            val descritasConteo = AtomicInteger(0)
            try {
                socket = DatagramSocket()
                socket.soTimeout = 1200
                val msg = (
                    "M-SEARCH * HTTP/1.1\r\n" +
                        "HOST: $SSDP_ADDR:$SSDP_PUERTO\r\n" +
                        "MAN: \"ssdp:discover\"\r\n" +
                        "MX: 2\r\n" +
                        "ST: ssdp:all\r\n\r\n"
                    ).toByteArray()
                val dest = InetSocketAddress(
                    InetAddress.getByName(SSDP_ADDR), SSDP_PUERTO
                )
                repeat(3) { socket.send(DatagramPacket(msg, msg.size, dest)) }
                val buf = ByteArray(2048)
                val limite = System.currentTimeMillis() + SSDP_ESPERA_MS
                while (System.currentTimeMillis() < limite) {
                    try {
                        val pkt = DatagramPacket(buf, buf.size)
                        socket.receive(pkt)
                        val texto = String(buf, 0, pkt.length, Charsets.UTF_8)
                        val r = Logica.parseRespuesta(texto) ?: continue
                        val clave = Logica.claveSsdp(r)
                        if (encontrados.containsKey(clave)) continue
                        val humana = if (
                            r.locationUrl.isNotBlank() && r.locationHost.isNotBlank() &&
                            descritasConteo.get() < MAX_DESCRIPCIONES &&
                            descritas.add(r.locationHost + ":" + r.locationPuerto)
                        ) {
                            descritasConteo.incrementAndGet()
                            friendlyName(r.locationUrl)
                        } else null
                        agregar(
                            clave,
                            JSONObject()
                                .put("nombre", humana ?: Logica.nombreDe(r))
                                .put("motor", "")
                                .put(
                                    "host",
                                    if (r.locationHost.isBlank()) JSONObject.NULL
                                    else r.locationHost
                                )
                                .put("puerto", r.locationPuerto)
                                .put("detalle", "UPnP · " + r.st.take(48))
                                .put("compatible", false)
                        )
                    } catch (_: SocketTimeoutException) {
                        // Sigue escuchando hasta cerrar la ventana.
                    }
                }
            } catch (_: Exception) {
                // Sin UDP no hay SSDP: queda lo de mDNS.
            } finally {
                try { socket?.close() } catch (_: Exception) {}
            }
        }.start()

        // ── Cierre de la ventana FIJA (determinista, en el hilo NSD) ──
        handler.postDelayed({
            if (nsd != null) {
                // stopServiceDiscovery TAMBIÉN exige hilo no principal (12+).
                descubrimientos.forEach { l ->
                    try { nsd.stopServiceDiscovery(l) } catch (_: Exception) {}
                }
            }
            try { if (lock != null && lock.isHeld) lock.release() } catch (_: Exception) {}
            entregar()
            hilo.quitSafely()
        }, VENTANA_MS)
        return true
    }

    /** ¿Hay red LOCAL (Wi-Fi o ethernet)? En datos móviles no hay nada que escanear. */
    private fun redLocal(context: Context): Boolean = try {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val caps = cm?.getNetworkCapabilities(cm.activeNetwork)
        caps == null || caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
    } catch (_: Exception) {
        true
    }

    /** Descripción UPnP → <friendlyName> (el nombre humano del equipo). */
    private fun friendlyName(url: String): String? = try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = SSDP_DESCRIPCION_MS
        c.readTimeout = SSDP_DESCRIPCION_MS
        c.requestMethod = "GET"
        if (c.responseCode != 200) null
        else {
            val xml = c.inputStream.use { flujo ->
                flujo.readBytes().decodeToString().take(8000)
            }
            Regex("<friendlyName>\\s*([^<]+?)\\s*<").find(xml)
                ?.groupValues?.get(1)?.take(48)
        }
    } catch (_: Exception) {
        null
    }
}
