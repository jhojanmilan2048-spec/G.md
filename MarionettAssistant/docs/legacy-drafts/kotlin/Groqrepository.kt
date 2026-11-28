package com.example.marionettassistant.data.remote

import android.util.Log
import com.example.marionettassistant.core.personality.TsunderePersonality
import com.example.marionettassistant.data.local.MemoriaDao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * GroqRepository.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Única clase responsable de comunicarse con la API de Groq.
 * - Mantiene el historial de conversación en memoria.
 * - Persiste el historial en SharedPreferences (entre sesiones).
 * - Inyecta contexto RAG desde Room.
 * - NUNCA modifica la personalidad tsundere.
 */
class GroqRepository(
    private val memoriaDao: MemoriaDao,
    private val prefsHistorial: android.content.SharedPreferences
) {

    companion object {
        // ⚠️  Mueve la API key a local.properties o a BuildConfig en producción.
        // Nunca subas la key a un repositorio público.
        private const val GROQ_API_KEY = "TU_API_KEY_AQUI"
        private const val GROQ_URL     = "https://api.groq.com/openai/v1/chat/completions"

        // Modelo recomendado: rápido y soporta contextos largos.
        // Alternativa con visión (Fase 2): "meta-llama/llama-4-scout-17b-16e-instruct"
        private const val GROQ_MODEL   = "llama-3.1-8b-instant"

        private const val MAX_TOKENS        = 150    // Respuestas cortas = personalidad tsundere
        private const val TEMPERATURE       = 0.85   // Creatividad para variedad de respuestas
        private const val TOP_P             = 0.9
        private const val MAX_TURNOS        = 20     // Últimos N turnos en el contexto
        private const val CONNECT_TIMEOUT   = 15_000 // ms
        private const val READ_TIMEOUT      = 30_000 // ms

        private const val PREFS_HISTORIAL_KEY = "groq_historial_json"
        private const val TAG = "GroqRepository"
    }

    // ─── Historial en memoria (lista de role/content) ────────────────────────
    private val historialGroq = mutableListOf<Map<String, String>>()

    init {
        cargarHistorialDesdePrefs()
    }

    // ─── API pública ──────────────────────────────────────────────────────────

    /**
     * Envía un mensaje a Groq y retorna la respuesta de Marionett.
     * Llama desde un contexto de coroutine (IO dispatcher recomendado).
     */
    suspend fun enviarMensaje(mensajeUsuario: String): Result<String> {
        return withContext(Dispatchers.IO) {
            try {
                val contextoRAG = recuperarContextoRAG(mensajeUsuario)
                val respuesta   = llamarAPI(mensajeUsuario, contextoRAG)

                // Actualizar historial y persistir
                historialGroq.add(mapOf("role" to "user",      "content" to mensajeUsuario))
                historialGroq.add(mapOf("role" to "assistant", "content" to respuesta))
                recortarHistorial()
                guardarHistorialEnPrefs()

                Result.success(respuesta)

            } catch (e: java.net.UnknownHostException) {
                Log.w(TAG, "Sin conexión: ${e.message}")
                Result.failure(NoInternetException())
            } catch (e: java.net.SocketTimeoutException) {
                Log.w(TAG, "Timeout: ${e.message}")
                Result.failure(TimeoutException())
            } catch (e: Exception) {
                Log.e(TAG, "Error inesperado: ${e.message}", e)
                Result.failure(e)
            }
        }
    }

    /**
     * Limpia el historial de conversación (en memoria y en prefs).
     */
    fun limpiarHistorial() {
        historialGroq.clear()
        prefsHistorial.edit().remove(PREFS_HISTORIAL_KEY).apply()
        Log.d(TAG, "Historial limpiado")
    }

    /**
     * Retorna una copia inmutable del historial actual (para debug o exportar).
     */
    fun obtenerHistorial(): List<Map<String, String>> = historialGroq.toList()

    // ─── Lógica interna ───────────────────────────────────────────────────────

    private suspend fun llamarAPI(mensajeUsuario: String, contextoRAG: String): String {
        val systemContent = if (contextoRAG.isNotEmpty()) {
            "${TsunderePersonality.SYSTEM_PROMPT}\n\n[Contexto recordado relevante]\n$contextoRAG"
        } else {
            TsunderePersonality.SYSTEM_PROMPT
        }

        // Construir array de mensajes
        val messages = JSONArray().apply {
            // 1. System prompt (siempre primero, siempre el mismo)
            put(JSONObject().apply {
                put("role", "system")
                put("content", systemContent)
            })
            // 2. Historial reciente
            for (turno in historialGroq.takeLast(MAX_TURNOS * 2)) {
                put(JSONObject().apply {
                    put("role", turno["role"] ?: "user")
                    put("content", turno["content"] ?: "")
                })
            }
            // 3. Mensaje actual
            put(JSONObject().apply {
                put("role", "user")
                put("content", mensajeUsuario)
            })
        }

        val body = JSONObject().apply {
            put("model",       GROQ_MODEL)
            put("messages",    messages)
            put("max_tokens",  MAX_TOKENS)
            put("temperature", TEMPERATURE)
            put("top_p",       TOP_P)
        }

        val url  = URL(GROQ_URL)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type",  "application/json")
            setRequestProperty("Authorization", "Bearer $GROQ_API_KEY")
            doOutput        = true
            connectTimeout  = CONNECT_TIMEOUT
            readTimeout     = READ_TIMEOUT
        }

        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
            writer.write(body.toString())
            writer.flush()
        }

        val responseCode = conn.responseCode
        if (responseCode != HttpURLConnection.HTTP_OK) {
            val error = conn.errorStream?.bufferedReader()?.readText() ?: "Sin detalle"
            Log.e(TAG, "HTTP $responseCode: $error")
            throw ApiException(responseCode, error)
        }

        val responseBody = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8))
            .readText()
        conn.disconnect()

        val json = JSONObject(responseBody)
        return json
            .getJSONArray("choices")
            .getJSONObject(0)
            .getJSONObject("message")
            .getString("content")
            .trim()
    }

    /**
     * RAG: busca en Room registros relevantes para el mensaje del usuario.
     */
    private suspend fun recuperarContextoRAG(consulta: String): String {
        return withContext(Dispatchers.IO) {
            try {
                val palabras = consulta.lowercase()
                    .split(" ", ",", ".", "?", "!", ";")
                    .filter { it.length > 3 }
                    .distinct()
                    .take(5)

                if (palabras.isEmpty()) return@withContext ""

                val registros = memoriaDao.obtenerTodos()
                val relevantes = registros
                    .filter { reg ->
                        val texto = "${reg.fraseUsuario} ${reg.etiqueta}".lowercase()
                        palabras.any { texto.contains(it) }
                    }
                    .take(3)

                if (relevantes.isEmpty()) return@withContext ""

                relevantes.joinToString("\n") {
                    "• ${it.fraseUsuario}: ${it.etiqueta.take(80)}"
                }
            } catch (e: Exception) {
                Log.w(TAG, "Error en RAG: ${e.message}")
                ""
            }
        }
    }

    // ─── Persistencia del historial entre sesiones ────────────────────────────

    private fun guardarHistorialEnPrefs() {
        try {
            val array = JSONArray()
            for (turno in historialGroq) {
                array.put(JSONObject().apply {
                    put("role",    turno["role"]    ?: "")
                    put("content", turno["content"] ?: "")
                })
            }
            prefsHistorial.edit()
                .putString(PREFS_HISTORIAL_KEY, array.toString())
                .apply()
        } catch (e: Exception) {
            Log.w(TAG, "Error guardando historial: ${e.message}")
        }
    }

    private fun cargarHistorialDesdePrefs() {
        try {
            val json = prefsHistorial.getString(PREFS_HISTORIAL_KEY, null) ?: return
            val array = JSONArray(json)
            historialGroq.clear()
            for (i in 0 until array.length()) {
                val obj = array.getJSONObject(i)
                historialGroq.add(mapOf(
                    "role"    to obj.getString("role"),
                    "content" to obj.getString("content")
                ))
            }
            Log.d(TAG, "Historial cargado: ${historialGroq.size} mensajes")
        } catch (e: Exception) {
            Log.w(TAG, "No se pudo cargar historial previo: ${e.message}")
            historialGroq.clear()
        }
    }

    private fun recortarHistorial() {
        val limite = MAX_TURNOS * 2  // cada turno = 2 entradas (user + assistant)
        while (historialGroq.size > limite) {
            historialGroq.removeAt(0)
        }
    }

    // ─── Excepciones personalizadas ───────────────────────────────────────────
    class NoInternetException : Exception("Sin conexión a internet")
    class TimeoutException    : Exception("Timeout en la petición")
    class ApiException(val code: Int, msg: String) : Exception("API error $code: $msg")
}