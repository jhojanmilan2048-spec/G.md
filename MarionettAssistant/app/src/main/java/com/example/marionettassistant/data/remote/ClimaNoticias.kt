package com.example.marionettassistant.data.remote

import android.content.Context
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Build
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.round

/**
 * CLIMA · NOTICIAS · UBICACIÓN (v1.64.23) — datos reales para Marionett.
 *
 * - **Clima**: Open-Meteo (gratuito, sin clave de API). Ciudad por geocodificación
 *   o ubicación del propio teléfono.
 * - **Noticias**: RSS en español (BBC Mundo, El País, DW) — sin clave.
 * - **Ubicación**: LocationManager del sistema (sin Google Play Services).
 */
object ClimaNoticias {

    data class Punto(val lat: Double, val lon: Double, val lugar: String)

    // ── Clima ─────────────────────────────────────────────────────────
    suspend fun clima(context: Context, ciudad: String?): String =
        withContext(Dispatchers.IO) {
            val punto = if (!ciudad.isNullOrBlank()) {
                geocodificar(ciudad)
                    ?: throw IllegalStateException("No encontré la ciudad «$ciudad».")
            } else {
                ubicacionDeTelefono(context) ?: run {
                    // AUTONOMÍA: sin ubicación, usa la ciudad recordada (v1.64.24).
                    val guardada = ciudadRecordada(context)
                    if (!guardada.isNullOrBlank()) {
                        geocodificar(guardada)
                            ?: throw IllegalStateException("No pude ubicarte ni con «$guardada».")
                    } else {
                        throw IllegalStateException(
                            "No pude ubicarte: dime tu ciudad o permite la ubicación de Marionett."
                        )
                    }
                }
            }
            // Recuerda la ciudad usada: la próxima no hace falta repetirla.
            if (!ciudad.isNullOrBlank()) {
                recordarCiudad(context, ciudad)
            } else if (punto.lugar.any { it.isLetter() }) {
                recordarCiudad(context, punto.lugar)
            }
            val url = "https://api.open-meteo.com/v1/forecast" +
                "?latitude=${punto.lat}&longitude=${punto.lon}" +
                "&current=temperature_2m,relative_humidity_2m,apparent_temperature," +
                "weather_code,wind_speed_10m" +
                "&daily=temperature_2m_max,temperature_2m_min,weather_code" +
                "&timezone=auto&forecast_days=1"
            val json = httpGet(url)
                ?: throw IllegalStateException("El servicio de clima no respondió (revisa internet).")
            val o = JSONObject(json)
            val cur = o.getJSONObject("current")
            val dia = o.getJSONObject("daily")
            val temp = cur.optDouble("temperature_2m", Double.NaN)
            val sens = cur.optDouble("apparent_temperature", temp)
            val hum = cur.optInt("relative_humidity_2m", -1)
            val viento = cur.optDouble("wind_speed_10m", -1.0)
            val codigo = cur.optInt("weather_code", -1)
            val tmax = dia.optJSONArray("temperature_2m_max")?.optDouble(0, Double.NaN)
                ?: Double.NaN
            val tmin = dia.optJSONArray("temperature_2m_min")?.optDouble(0, Double.NaN)
                ?: Double.NaN
            if (temp.isNaN()) throw IllegalStateException("Respuesta de clima inesperada.")
            buildString {
                append("Clima en ").append(punto.lugar).append(": ")
                append(descripcionTiempo(codigo)).append(", ")
                append(grados(temp)).append("°C (sensación ")
                append(grados(sens)).append("°)")
                if (hum >= 0) append(", humedad ").append(hum).append("%")
                if (viento >= 0) append(", viento ").append(grados(viento)).append(" km/h")
                if (!tmax.isNaN() && !tmin.isNaN()) {
                    append(". Hoy máximo ").append(grados(tmax))
                    append("° / mínimo ").append(grados(tmin)).append("°")
                }
            }
        }

    // ── Noticias ──────────────────────────────────────────────────────
    suspend fun noticias(tema: String?): String = withContext(Dispatchers.IO) {
        val feeds = listOf(
            "BBC Mundo" to "https://feeds.bbci.co.uk/mundo/rss.xml",
            "El País" to "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada",
            "DW Español" to "https://rss.dw.com/rdf/rss-sp"
        )
        val items = mutableListOf<Pair<String, String>>()
        for ((fuente, url) in feeds) {
            val xml = httpGet(url) ?: continue
            items += parsearRss(xml, fuente).take(8)
            if (items.size >= 16) break
        }
        if (items.isEmpty()) {
            throw IllegalStateException("Las noticias no respondieron (revisa internet).")
        }
        val palabras = tema?.lowercase(Locale.ROOT)
            ?.split(Regex("\\s+"))
            ?.filter { it.length >= 3 }
            ?: emptyList()
        val elegidas = if (palabras.isEmpty()) {
            items
        } else {
            items.filter { (titulo, _) ->
                val t = titulo.lowercase(Locale.ROOT)
                palabras.any { t.contains(it) }
            }.ifEmpty { items }
        }
        buildString {
            append("Noticias de hoy")
            if (!tema.isNullOrBlank()) append(" sobre ").append(tema.trim())
            append(":\n")
            elegidas.take(10).forEach { (titulo, fuente) ->
                append("• ").append(titulo).append(" (").append(fuente).append(")\n")
            }
        }.trim()
    }

    // ── Ubicación ─────────────────────────────────────────────────────
    suspend fun ubicacion(context: Context): String = withContext(Dispatchers.IO) {
        val punto = ubicacionDeTelefono(context)
            ?: throw IllegalStateException(
                "No pude ubicarte: permite la ubicación de Marionett o dime tu ciudad."
            )
        punto.lugar + " — " + coordenada(punto.lat) + ", " + coordenada(punto.lon)
    }

    // ── Memoria de ciudad (ella la recuerda sola) ─────────────────────

    private const val PREFS_CIUDAD = "marionett_clima"

    fun ciudadRecordada(context: Context): String? =
        context.getSharedPreferences(PREFS_CIUDAD, Context.MODE_PRIVATE)
            .getString("ciudad", null)

    fun recordarCiudad(context: Context, ciudad: String) {
        if (ciudad.isBlank()) return
        context.getSharedPreferences(PREFS_CIUDAD, Context.MODE_PRIVATE)
            .edit()
            .putString("ciudad", ciudad.trim().take(60))
            .apply()
    }

    /**
     * DATO EN VIVO PARA SALUDOS AUTÓNOMOS (v1.64.24): clima (ubicación o
     * ciudad recordada). SIN noticias (v1.64.37): los titulares solo si
     * se los piden. null si no hubo datos (sin red).
     */
    suspend fun saludoAutomatico(context: Context): String = withContext(Dispatchers.IO) {
        // La HORA siempre está (funciona sin internet): es el piso del saludo
        // consciente — ella debe usar el saludo de ESTA franja (v1.64.26).
        val ahora = java.util.Calendar.getInstance()
        val hora = ahora.get(java.util.Calendar.HOUR_OF_DAY)
        val minuto = ahora.get(java.util.Calendar.MINUTE)
        val dias = listOf(
            "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"
        )
        val dia = dias[ahora.get(java.util.Calendar.DAY_OF_WEEK) - 1]
        val franja = when (hora) {
            in 6..11 -> "mañana → saluda «buenos días»"
            in 12..18 -> "tarde → saluda «buenas tardes»"
            else -> "noche → saluda «buenas noches»"
        }
        val climaTexto = try {
            clima(context, null)
        } catch (_: Exception) { null }
        buildString {
            append("HORA ACTUAL — son las ")
            append(if (hora < 10) "0$hora" else hora.toString()).append(":")
            append(if (minuto < 10) "0$minuto" else minuto.toString())
            append(", $dia. Franja: ").append(franja).append(". ")
            append("Si el usuario saludó con otro saludo, corrígelo con naturalidad en tu estilo.")
            if (climaTexto != null) append("\nCLIMA — ").append(climaTexto)
            if (climaTexto == null) {
                append("\nSin datos en vivo ahora: puedes intentar get_weather una vez; ")
                append("si falla, saluda sin dato (no insistas).")
            }
        }
    }

    /**
     * Frase HABLADA del clima para el saludo determinista (v1.64.37):
     * «En Puno, está nublado con12° (sensación de11°); llega a15° y
     * baja a6°.» — en vez del formato boletín de [clima]. Si el parseo
     * falla, devuelve el texto crudo (nunca rompe el saludo).
     */
    suspend fun climaNatural(context: Context): String? {
        val crudo = try {
            clima(context, null)
        } catch (_: Exception) { return null }
        val lugar = Regex("Clima en (.+?):").find(crudo)?.groupValues?.get(1)
            ?: return crudo
        val desc = Regex(": ([^,]+),").find(crudo)?.groupValues?.get(1) ?: return crudo
        val temps = Regex("(\\d+)°C \\(sensación (\\d+)°\\)").find(crudo)
        val t = temps?.groupValues?.get(1)
        val s = temps?.groupValues?.get(2)
        val maxmin = Regex("máximo (\\d+)° / mínimo (\\d+)°").find(crudo)
        val fraseDesc = when {
            desc.startsWith("niebla") -> "hay $desc"
            desc.startsWith("llovizna") || desc.startsWith("lluvia") -> "cae $desc"
            else -> "está $desc"
        }
        return buildString {
            append("En $lugar, $fraseDesc")
            if (t != null) {
                append(" con $t°")
                if (s != null && s != t) append(" (sensación de $s°)")
            }
            if (maxmin != null) {
                append("; llega a ${maxmin.groupValues[1]}° y baja a ${maxmin.groupValues[2]}°")
            }
        }
    }

    // ── Internos ──────────────────────────────────────────────────────

    private fun geocodificar(nombre: String): Punto? {
        val q = URLEncoder.encode(nombre.trim(), "UTF-8")
        val json = httpGet(
            "https://geocoding-api.open-meteo.com/v1/search" +
                "?name=$q&count=1&language=es&format=json"
        ) ?: return null
        val resultados = JSONObject(json).optJSONArray("results") ?: return null
        if (resultados.length() == 0) return null
        val r = resultados.getJSONObject(0)
        val lugar = buildString {
            append(r.optString("name", nombre.trim()))
            val admin = r.optString("admin1", "")
            if (admin.isNotEmpty()) append(", ").append(admin)
        }
        return Punto(r.getDouble("latitude"), r.getDouble("longitude"), lugar)
    }

    private fun ubicacionDeTelefono(context: Context): Punto? {
        val conPermiso =
            context.checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED ||
            context.checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
        if (!conPermiso) return null
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return null
        // FIX (v1.64.37): el fix ACTUAL va PRIMERO. Antes el lastKnown
        // (a veces de hace horas u otro día) venía primero y tapaba el
        // getCurrentLocation → «no usa la ubicación del dispositivo».
        var mejor: Location? = posicionFresca(lm)
        if (mejor == null) {
            for (proveedor in listOf(
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER
            )) {
                try {
                    val l = lm.getLastKnownLocation(proveedor)
                    if (l != null && (mejor == null || l.time > mejor.time)) mejor = l
                } catch (_: Exception) { }
            }
        }
        val loc = mejor ?: return null
        return Punto(
            loc.latitude,
            loc.longitude,
            lugarDeCoordenadas(context, loc.latitude, loc.longitude)
        )
    }

    /** Posición ACTUAL con tope de5 s por proveedor (red primero: rápido y cubierto). */
    private fun posicionFresca(lm: LocationManager): Location? {
        val proveedores = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            for (proveedor in proveedores) {
                try {
                    val latch = CountDownLatch(1)
                    var obtenida: Location? = null
                    lm.getCurrentLocation(proveedor, null, Executor { it.run() }) { l ->
                        obtenida = l
                        latch.countDown()
                    }
                    if (latch.await(5, TimeUnit.SECONDS) && obtenida != null) return obtenida
                } catch (_: Exception) { }
            }
        } else {
            for (proveedor in proveedores) {
                try {
                    val latch = CountDownLatch(1)
                    var obtenida: Location? = null
                    @Suppress("DEPRECATION")
                    val destino = android.location.LocationListener { l ->
                        obtenida = l
                        latch.countDown()
                    }
                    @Suppress("DEPRECATION")
                    lm.requestSingleUpdate(proveedor, destino, android.os.Looper.getMainLooper())
                    if (latch.await(5, TimeUnit.SECONDS) && obtenida != null) return obtenida
                } catch (_: Exception) { }
            }
        }
        return null
    }

    private fun lugarDeCoordenadas(context: Context, lat: Double, lon: Double): String {
        return try {
            @Suppress("DEPRECATION")
            val direcciones = Geocoder(context, Locale.getDefault()).getFromLocation(lat, lon, 1)
            val a = direcciones?.firstOrNull()
            val lugar = a?.locality ?: a?.subAdminArea ?: a?.adminArea
            if (!lugar.isNullOrBlank()) lugar else coordenada(lat) + ", " + coordenada(lon)
        } catch (_: Exception) {
            coordenada(lat) + ", " + coordenada(lon)
        }
    }

    private fun descripcionTiempo(codigo: Int): String = when (codigo) {
        0 -> "despejado"
        1 -> "mayormente despejado"
        2 -> "parcialmente nublado"
        3 -> "nublado"
        45, 48 -> "niebla"
        in 51..57 -> "llovizna"
        in 61..67 -> "lluvia"
        in 71..77 -> "nevada"
        in 80..82 -> "chubascos"
        in 85..87 -> "nevadas ligeras"
        in 95..99 -> "tormenta"
        else -> "cielo variable"
    }

    private fun parsearRss(xml: String, fuente: String): List<Pair<String, String>> {
        val salida = mutableListOf<Pair<String, String>>()
        try {
            val parser = XmlPullParserFactory.newInstance().newPullParser()
            parser.setInput(StringReader(xml))
            var evento = parser.eventType
            var dentroItem = false
            var enTitulo = false
            var titulo: String? = null
            while (evento != XmlPullParser.END_DOCUMENT) {
                when (evento) {
                    XmlPullParser.START_TAG -> {
                        val nombre = parser.name?.lowercase(Locale.ROOT)
                        if (nombre == "item") {
                            dentroItem = true
                            titulo = null
                        } else if (dentroItem && nombre == "title") {
                            enTitulo = true
                        }
                    }
                    XmlPullParser.TEXT -> if (enTitulo) {
                        titulo = (titulo ?: "") + parser.text
                    }
                    XmlPullParser.END_TAG -> {
                        val nombre = parser.name?.lowercase(Locale.ROOT)
                        if (nombre == "title" && enTitulo) {
                            enTitulo = false
                        } else if (nombre == "item" && dentroItem) {
                            dentroItem = false
                            titulo?.trim()?.takeIf { it.isNotEmpty() }
                                ?.let { salida.add(it to fuente) }
                        }
                    }
                }
                evento = parser.next()
            }
        } catch (_: Exception) { }
        return salida
    }

    private fun httpGet(url: String): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = URL(url).openConnection() as HttpURLConnection
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.setRequestProperty("User-Agent", "MarionettAssistant")
            conn.inputStream.use { entrada ->
                String(entrada.readBytes(), Charsets.UTF_8)
            }
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun grados(v: Double): String = round(v).toInt().toString()

    private fun coordenada(v: Double): String {
        val redondeada = if (v >= 0) floor(v * 100 + 0.5) / 100 else ceil(v * 100 - 0.5) / 100
        return String.format(Locale.US, "%.2f", redondeada)
    }
}
