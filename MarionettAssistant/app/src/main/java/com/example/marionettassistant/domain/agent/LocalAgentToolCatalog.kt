package com.example.marionettassistant.domain.agent

import org.json.JSONArray
import org.json.JSONObject

/** Herramientas que LiteRT-LM puede solicitar. search_web se excluye deliberadamente. */
object LocalAgentToolCatalog {

    /**
     * ÚNICA fuente de verdad de los nombres permitidos — el gate de
     * ChatViewModel usa este set (auditoría Ponytail: la allowlist estaba
     * duplicada en ChatViewModel). El test la fija contra `schemas()`.
     */
    val nombres: Set<String> = setOf(
        "search_local_memory", "search_conversation", "save_note",
        "open_allowed_app", "get_local_datetime", "buscar_contacto"
    )

    fun schemas(): List<String> = listOf(
        tool(
            name = "search_local_memory",
            description = "Busca recuerdos, notas y fragmentos de TXT locales; úsala solo si el usuario pregunta por datos guardados.",
            properties = JSONObject().put("query", stringProperty("Términos concretos de búsqueda, hasta 120 caracteres.", 3, 120))
                .put("max_results", integerProperty(1, 4)),
            required = JSONArray().put("query")
        ),
        tool(
            name = "search_conversation",
            description = "Busca mensajes previos del chat cuando el usuario pregunta qué dijo o qué respondió Marionett.",
            properties = JSONObject().put("query", stringProperty("Palabra o frase corta, hasta 120 caracteres.", 3, 120))
                .put("max_results", integerProperty(1, 4)),
            required = JSONArray().put("query")
        ),
        tool(
            name = "save_note",
            description = "Guarda una nota local solo tras una orden explícita de guardar o anotar; hasta 500 caracteres.",
            properties = JSONObject().put("content", stringProperty("Contenido exacto que el usuario pidió guardar.", 1, 500)),
            required = JSONArray().put("content")
        ),
        tool(
            name = "open_allowed_app",
            description = "Abre una app permitida solo cuando el usuario lo solicita explícitamente.",
            properties = JSONObject().put("app", JSONObject()
                .put("type", "string")
                .put("enum", JSONArray().put("youtube").put("minecraft").put("albion").put("drive"))),
            required = JSONArray().put("app")
        ),
        tool(
            name = "buscar_contacto",
            description = "Busca en la agenda del usuario por nombre (parcial) y devuelve nombres con sus números. Úsala cuando mencione a una persona para llamarle, escribirle o programarle un mensaje de WhatsApp.",
            properties = JSONObject().put("nombre", stringProperty(
                "Nombre o parte del nombre, por ejemplo: mamá, Juan, Ana.", 1, 60)),
            required = JSONArray().put("nombre")
        ),
        tool(
            name = "get_local_datetime",
            description = "Devuelve la fecha, hora y zona horaria actuales del dispositivo.",
            properties = JSONObject(),
            required = JSONArray()
        )
    )

    private fun tool(
        name: String,
        description: String,
        properties: JSONObject,
        required: JSONArray
    ): String = JSONObject()
        .put("name", name)
        .put("description", description)
        .put("parameters", JSONObject()
            .put("type", "object")
            .put("properties", properties)
            .put("required", required)
            .put("additionalProperties", false))
        .toString()

    private fun stringProperty(description: String, minLength: Int, maxLength: Int): JSONObject =
        JSONObject()
            .put("type", "string")
            .put("description", description)
            .put("minLength", minLength)
            .put("maxLength", maxLength)

    private fun integerProperty(minimum: Int, maximum: Int): JSONObject = JSONObject()
        .put("type", "integer")
        .put("minimum", minimum)
        .put("maximum", maximum)
}
