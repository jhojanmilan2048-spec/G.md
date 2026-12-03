package com.example.marionettassistant.domain.agent

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Auditoría Ponytail1.59.0 (#7): la allowlist de herramientas estaba
 * duplicada en ChatViewModel; ahora `nombres` es la única fuente y este
 * test la fija contra `schemas()`.
 */
class LocalAgentToolCatalogTest {

    private fun nombresDeSchemas(): Set<String> =
        LocalAgentToolCatalog.schemas().map { JSONObject(it).getString("name") }.toSet()

    @Test
    fun nombres_coincidenExactamenteConLosSchemas() {
        assertEquals(nombresDeSchemas(), LocalAgentToolCatalog.nombres)
    }

    @Test
    fun nombres_esLaAllowlistFijada() {
        assertEquals(
            setOf(
                "search_local_memory", "search_conversation", "save_note",
                "open_allowed_app", "get_local_datetime"
            ),
            LocalAgentToolCatalog.nombres
        )
    }

    @Test
    fun search_web_excluidaDeliberadamente() {
        assertFalse("search_web" in LocalAgentToolCatalog.nombres)
        assertTrue(LocalAgentToolCatalog.schemas().none { it.contains("search_web") })
    }

    @Test
    fun schemas_sonJsonValidos() {
        val schemas = LocalAgentToolCatalog.schemas()
        assertEquals(5, schemas.size)
        for (s in schemas) {
            val o = JSONObject(s)
            assertTrue(o.getString("name").isNotBlank())
            assertEquals("object", o.getJSONObject("parameters").getString("type"))
        }
    }
}
