package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.random.Random

/**
 * M45-r2 — PERFIL MUSICAL.
 *
 * «Reproduce Ado» y «reproduce Michael Jackson» ya funcionan (M7.12), pero
 * ella no sabía QUÉ escuchas ni QUÉ odias: le pediste música aleatoria y el
 * reproductor metió reguetón que detestas. Este store da a Marionett:
 *
 *  - HISTORIAL real de lo que suena (título/artista/fecha; máximo200) — lo
 *    apunta NowPlayingWatcher. Solo metadatos de MediaSession: nunca audio
 *    ni el contenido de las notificaciones. Sin retroactivo: se apunta desde
 *    que suena algo con el acceso a notificaciones activo.
 *  - GUSTOS y ODIOS que tú enseñas en el chat («me gusta Ado», «odio el
 *    reguetón»): el aleatorio sale de TU historial sin lo odiado y lo
 *    odiado NO se reproduce ni siquiera pedido a la letra.
 */
object PerfilMusical {

    private const val TAG = "PerfilMusical"
    private const val PREFS = "perfil_musical"
    private const val CLAVE_HISTORIAL = "historial"
    private const val CLAVE_GUSTOS = "gustos"
    private const val MAX_HISTORIAL = 200
    private const val MAX_GUSTOS = 40

    /** Una reproducción apuntada. */
    data class Pista(val titulo: String, val artista: String, val cuando: Long)

    /** Un gusto u odio enseñado. */
    data class Gusto(val nombre: String, val like: Boolean, val cuando: Long)

    private val bloqueo = Any()

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    // ── Historial: lo que realmente suena ────────────────────────────────

    /**
     * Apunta una reproducción. La MISMA pista (título+artista) con menos de
     * 10 minutos no se re-apunta: el sondeo corre cada1,5 s y no queremos
     * inflar el conteo. `true` si la pista entró nueva.
     */
    fun registrar(context: Context, titulo: String?, artista: String?): Boolean {
        val t = titulo?.trim().orEmpty().take(120)
        if (t.length < 2) return false
        val a = artista?.trim().orEmpty().take(80)
        val ahora = System.currentTimeMillis()
        synchronized(bloqueo) {
            try {
                val arr = JsonListStore.leer(context, PREFS, CLAVE_HISTORIAL)
                for (i in (arr.length() - 1).downTo(maxOf(0, arr.length() - 3))) {
                    val o = arr.optJSONObject(i) ?: continue
                    if (o.optString("titulo").equals(t, ignoreCase = true) &&
                        o.optString("artista").equals(a, ignoreCase = true) &&
                        ahora - o.optLong("fecha") < 10 * 60_000L
                    ) return false
                }
                JsonListStore.agregar(
                    context, PREFS, CLAVE_HISTORIAL, MAX_HISTORIAL,
                    JSONObject()
                        .put("fecha", ahora)
                        .put("titulo", t)
                        .put("artista", a)
                )
                return true
            } catch (t2: Throwable) {
                Log.w(TAG, "No pude apuntar la pista: ${t2.message}")
                return false
            }
        }
    }

    /** Historial completo, la más reciente primero. */
    fun historial(context: Context): List<Pista> {
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE_HISTORIAL)
            val out = ArrayList<Pista>(arr.length())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                out.add(Pista(o.optString("titulo"), o.optString("artista"), o.optLong("fecha")))
            }
            out.sortedByDescending { it.cuando }
        } catch (t: Throwable) {
            emptyList()
        }
    }

    /** Artistas más repetidos (clave en minúsculas, con conteo). */
    fun artistasFrecuentes(context: Context, maximo: Int = 5): List<Pair<String, Int>> {
        val conteo = HashMap<String, Int>()
        for (p in historial(context)) {
            val a = p.artista.trim()
            if (a.length < 2) continue
            val clave = a.lowercase(Locale.ROOT)
            conteo[clave] = (conteo[clave] ?: 0) + 1
        }
        return conteo.entries.sortedByDescending { it.value }.take(maximo)
            .map { it.key to it.value }
    }

    // ── Gustos y odios (enseñados en el chat) ────────────────────────────

    /** Anota/reemplaza un gusto u odio; `true` si cambió el perfil. */
    fun fijarGusto(context: Context, nombre: String, like: Boolean): Boolean {
        val n = nombre.trim().take(60)
        if (n.length < 3) return false
        synchronized(bloqueo) {
            try {
                val clave = n.lowercase(Locale.ROOT)
                val arr = JsonListStore.leer(context, PREFS, CLAVE_GUSTOS)
                val lista = ArrayList<JSONObject>()
                var cambio = true
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    if (o.optString("nombre").lowercase(Locale.ROOT) == clave) {
                        cambio = o.optBoolean("like") != like
                    } else lista.add(o)
                }
                while (lista.size >= MAX_GUSTOS) lista.removeAt(0) // fuera el más viejo
                lista.add(
                    JSONObject()
                        .put("fecha", System.currentTimeMillis())
                        .put("like", like)
                        .put("nombre", n)
                )
                val nuevo = JSONArray()
                lista.forEach { nuevo.put(it) }
                prefs(context).edit().putString(CLAVE_GUSTOS, nuevo.toString()).apply()
                return cambio
            } catch (t: Throwable) {
                Log.w(TAG, "No pude anotar el gusto: ${t.message}")
                return false
            }
        }
    }

    /**
     * M45-r14 — «olvida que odio/me gusta X»: quita la entrada que
     * coincida con el pedido (tildes ignoradas, cruce por substring con
     * mínimo de 3). Devuelve `true` si realmente se borró algo.
     */
    fun quitar(context: Context, pedido: String): Boolean = synchronized(bloqueo) {
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE_GUSTOS)
            var borrado = false
            val lista = ArrayList<JSONObject>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val nombre = o.optString("nombre")
                if (!borrado && Logica.coincideParaQuitar(nombre, pedido)) {
                    borrado = true // solo la PRIMERA coincidencia
                } else lista.add(o)
            }
            if (!borrado) return@synchronized false
            val nuevo = JSONArray()
            lista.forEach { nuevo.put(it) }
            prefs(context).edit().putString(CLAVE_GUSTOS, nuevo.toString()).apply()
            true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude olvidar el gusto: ${t.message}")
            false
        }
    }

    /** Todos los gustos y odios anotados, el más reciente primero. */
    fun gustos(context: Context): List<Gusto> {
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE_GUSTOS)
            val out = ArrayList<Gusto>(arr.length())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                out.add(Gusto(o.optString("nombre"), o.optBoolean("like"), o.optLong("fecha")))
            }
            out.sortedByDescending { it.cuando }
        } catch (t: Throwable) {
            emptyList()
        }
    }

    /**
     * `true` si la consulta pide algo que el usuario enseñó a ODIAR
     * («reproduce reguetón» tras haber enseñado «odio el reguetón»).
     */
    fun esOdiado(context: Context, consulta: String): Boolean =
        Logica.esOdiadoEn(gustos(context), consulta)

    // ── «Aleatorio» que respeta tus odios ────────────────────────────────

    /**
     * Elige una pista del HISTORIAL real del usuario (no del reproductor),
     * descartando lo enseñado como odio. `null` si no hay historial útil
     * (entonces ella lo dice y pide que le enseñes un gusto).
     */
    fun elegirAleatorio(context: Context): Pista? =
        Logica.elegirAleatorioDe(
            historial(context),
            Logica.odiadosDe(gustos(context)),
            Random.nextInt(Int.MAX_VALUE)
        )

    /**
     * M45-r9 (N5): las REGLAS PURAS del perfil, separadas del almacenamiento
     * para poder probarlas sin Android (JVM). El objeto de arriba delega aquí.
     */
    object Logica {

        /** Cruce bidireccional (el mínimo de 4 lo aplica cada llamador al campo
         *  grande — así un odio de 3 letras como «pop» sigue filtrando). */
        fun cruza(a: String, b: String): Boolean = a.contains(b) || b.contains(a)

        /**
         * M45-r14 — ¿el gusto guardado `nombreGusto` es el que el usuario
         * pidió olvidar (`pedido`)? Sin tildes, bidireccional, mínimo 3.
         * «Reguetón» coincide con «regueton» y con «regueton viejo».
         */
        fun coincideParaQuitar(nombreGusto: String, pedido: String): Boolean {
            fun limpio(s: String): String =
                java.text.Normalizer.normalize(s.trim(), java.text.Normalizer.Form.NFD)
                    .replace(Regex("\\p{M}+"), "").lowercase(Locale.ROOT)
            val g = limpio(nombreGusto)
            val p = limpio(pedido)
            if (g.length < 3 || p.length < 3) return false
            return g == p || g.contains(p) || p.contains(g)
        }

        fun odiadosDe(gustos: List<Gusto>): List<String> =
            gustos.filter { !it.like }.map { it.nombre.lowercase(Locale.ROOT) }

        fun esOdiadoEn(gustos: List<Gusto>, consulta: String): Boolean {
            val t = consulta.trim().lowercase(Locale.ROOT)
            if (t.length < 4) return false
            return gustos.any { !it.like && cruza(t, it.nombre.lowercase(Locale.ROOT)) }
        }

        /**
         * Elige entre `historial` (puro: quien llama aporta datos, no Context),
         * descartando lo odiado. `indice` permite semilla determinista en tests.
         */
        fun elegirAleatorioDe(
            historial: List<Pista>,
            odiados: List<String>,
            indice: Int
        ): Pista? {
            if (historial.isEmpty()) return null
            val candidatas = historial.filter { p ->
                val a = p.artista.lowercase(Locale.ROOT)
                val t = p.titulo.lowercase(Locale.ROOT)
                odiados.none { o ->
                    (a.length >= 4 && (a.contains(o) || o.contains(a))) ||
                        (t.length >= 4 && (t.contains(o) || o.contains(t)))
                }
            }
            if (candidatas.isEmpty()) return null
            return candidatas[Math.floorMod(indice, candidatas.size)]
        }
    }

    /** Resumen legible para «¿qué sabes de mi música?». */
    fun resumen(context: Context): String {
        val h = historial(context)
        val gs = gustos(context)
        if (h.isEmpty() && gs.isEmpty()) {
            return "Nada anotado todavía: dime «me gusta X» o «odio Y» y lo aplico; " +
                "y cuando suene algo con el acceso a notificaciones activo, lo voy apuntando sola."
        }
        val sb = StringBuilder()
        if (h.isNotEmpty()) {
            val top = artistasFrecuentes(context, 3)
            if (top.isNotEmpty()) {
                sb.append("Lo más escuchado: ").append(top.joinToString(", ") { it.first }).append(". ")
            }
            val ultima = h.first()
            if (ultima.artista.isNotBlank()) sb.append("Última pista: «${ultima.titulo}» de ${ultima.artista}. ")
            else sb.append("Última pista: «${ultima.titulo}». ")
        }
        val likes = gs.filter { it.like }
        val odios = gs.filter { !it.like }
        if (likes.isNotEmpty()) sb.append("Te gusta: ").append(likes.joinToString(", ") { it.nombre }).append(". ")
        if (odios.isNotEmpty()) sb.append("Y NUNCA te pongo: ").append(odios.joinToString(", ") { it.nombre }).append(".")
        return sb.toString().trim()
    }
}
