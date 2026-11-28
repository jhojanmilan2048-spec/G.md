package com.example.marionettassistant

import com.example.marionettassistant.data.local.LocalDocumentTextFormatter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalDocumentTextFormatterTest {
    @Test
    fun addsOneBasedLineMarkersToPlainText() {
        val result = LocalDocumentTextFormatter.numberLines("primera\nsegunda\ntercera", 200)

        assertEquals("Línea 1: primera\nLínea 2: segunda\nLínea 3: tercera\n", result.content)
        assertFalse(result.truncated)
    }

    @Test
    fun marksTextTruncatedWhenLineNumberPrefixesReachBudget() {
        val result = LocalDocumentTextFormatter.numberLines("una línea larga\notra línea", 16)

        assertEquals("Línea 1: una lín", result.content)
        assertTrue(result.truncated)
    }
}
