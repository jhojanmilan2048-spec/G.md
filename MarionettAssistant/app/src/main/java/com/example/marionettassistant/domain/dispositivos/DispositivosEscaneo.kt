package com.example.marionettassistant.domain.dispositivos

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.SocketTimeoutException
import java.util.Collections

/**
 * M28 — ESCÁNER REAL de la red local. Petición de Jhojan: «la función
 * de dispositivos es más falso — primero debe escanear todo hasta
 * encontrar dispositivos compatibles».
 *
 * Dos brazos en paralelo, ventana FIJA de [VENTANA_MS] ms (sin azar):
 *  1. mDNS/DNS-SD (NsdManager): Home Assistant, Chromecast, MQTT.
 *  2. SSDP/UPnP (multicast UDP239.255.255.250:1900): todo lo UPnP.
 *
 * Al cerrar la ventana se devuelve UNA sola lista deduplicada en
 * JSON: `{nombre, motor, host, puerto, detalle, compatible}`.
 * «compatible» solo para lo que nuestros motores (MQTT / Home
 * Assistant) pueden usar de verdad — honestidad (regla anti-paradoja):
 * el resto se lista como «detectado», nunca como controlable.
 */
object DispositivosEscaneo {

    /** Ventana fija de escaneo (ms). Determinista: misma entrada, misma espera. */
    const val VENTANA_MS = 6000L
    private const val SSDP_ADDR = "239.255.255.250"
    private const val SSDP_PUERTO = 1900
    private const val SSDP_ESPERA_MS = 4500L

    /** tipo mDNS → (motor que lo puede usar, "" si ninguno). */
    private val TIPOS = linkedMapOf(
        "_homeassistant._tcp." to "ha",
        "_mqtts._tcp." to "mqtt",
        "_mqtt._tcp." to "mqtt",
        "_googlecast._tcp." to ""
    )

    @Volatile
    private var enCurso = false

    /**
     * Lanza el escaneo. Devuelve `false` si ya hay uno en curso (no se
     * apilan ventanas). [alTerminar] recibe el JSON de la lista.
     */
    fun escanear(context: Context, alTerminar: (String) -> Unit): Boolean {
        if (enCurso) return false
        enCurso = true
        val encontrados: MutableMap<String, JSONObject> =
            Collections.synchronizedMap(LinkedHashMap())
        val handler = Handler(Looper.getMainLooper())
        val nsd = context.applicationContext
            .getSystemService(Context.NSD_SERVICE) as? NsdManager
        val descubrimientos = mutableListOf<NsdManager.DiscoveryListener>()

        fun agregar(clave: String, dato: JSONObject) {
            if (!encontrados.containsKey(clave)) encontrados[clave] = dato
        }

        // ── Brazo1: mDNS ────────────────────────────────────────────
        if (nsd != null) {
            TIPOS.keys.forEach { tipo ->
                val motor = TIPOS[tipo] ?: ""
                val listener = object : NsdManager.DiscoveryListener {
                    override fun onServiceFound(found: NsdServiceInfo) {
                        if (found.serviceType != tipo) return
                        try {
                            nsd.resolveService(found, object : NsdManager.ResolveListener {
                                override fun onServiceResolved(info: NsdServiceInfo) {
                                    val host = info.host?.hostAddress ?: return
                                    val comp = motor == "ha" || motor == "mqtt"
                                    val nombre = info.serviceName
                                        .ifBlank { tipo.trimEnd('.') }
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

                                override fun onResolveFailed(p0: NsdServiceInfo?, p1: Int) {}
                            })
                        } catch (_: Exception) {
                            // Un servicio que no resuelve no rompe el escaneo.
                        }
                    }

                    override fun onServiceLost(found: NsdServiceInfo) {}
                    override fun onDiscoveryStarted(p0: String) {}
                    override fun onDiscoveryStopped(p0: String) {}
                    override fun onStartDiscoveryFailed(p0: String, p1: Int) {}
                    override fun onStopDiscoveryFailed(p0: String, p1: Int) {}
                }
                try {
                    nsd.discoverServices(tipo, NsdManager.PROTOCOL_DNS_SD, listener)
                    descubrimientos.add(listener)
                } catch (_: Exception) {
                    // El tipo puede no existir en esta versión del sistema.
                }
            }
        }

        // ── Brazo2: SSDP / UPnP ─────────────────────────────────────
        Thread {
            var socket: DatagramSocket? = null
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
                        val st = Regex("ST:\\s*(.+)", RegexOption.IGNORE_CASE)
                            .find(texto)?.groupValues?.get(1)?.trim() ?: continue
                        if (st.equals("ssdp:all", true)) continue
                        val server = Regex("SERVER:\\s*(.+)", RegexOption.IGNORE_CASE)
                            .find(texto)?.groupValues?.get(1)?.trim() ?: "UPnP"
                        val nombre = st.substringAfterLast(':')
                            .ifBlank { server.take(40) }
                        agregar(
                            "ssdp|$st|$nombre",
                            JSONObject()
                                .put("nombre", nombre)
                                .put("motor", "")
                                .put("host", JSONObject.NULL)
                                .put("puerto", 0)
                                .put("detalle", "UPnP · $st")
                                .put("compatible", false)
                        )
                    } catch (_: SocketTimeoutException) {
                        // Sigue escuchando hasta cerrar la ventana.
                    }
                }
            } catch (_: Exception) {
                // Sin permiso de red no hay SSDP: queda lo de mDNS.
            } finally {
                try { socket?.close() } catch (_: Exception) {}
            }
        }.start()

        // ── Cierre de la ventana FIJA (determinista) ────────────────
        handler.postDelayed({
            if (nsd != null) {
                descubrimientos.forEach { l ->
                    try { nsd.stopServiceDiscovery(l) } catch (_: Exception) {}
                }
            }
            val lista = JSONArray()
            synchronized(encontrados) {
                encontrados.values.forEach { lista.put(it) }
            }
            enCurso = false
            alTerminar(lista.toString())
        }, VENTANA_MS)
        return true
    }
}
