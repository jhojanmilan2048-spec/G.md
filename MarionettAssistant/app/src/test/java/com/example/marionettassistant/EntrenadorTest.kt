package com.example.marionettassistant

import com.example.marionettassistant.domain.entrenamiento.EntrenaRegistro
import com.example.marionettassistant.domain.entrenamiento.Entrenador
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M2/M3 — el libro: XP solo por fórmula, verificación y libertad de elección. */
class EntrenadorTest {

    @Test
    fun formulaUnicaDeXp() {
        assertEquals(20, Entrenador.xpDe("saltos", 10))
        assertEquals(24, Entrenador.xpDe("sentadillas", 12))
        assertEquals(30, Entrenador.xpDe("correr", 30))
        assertEquals(0, Entrenador.xpDe("flexiones", 10))  // tipo fuera del catálogo
        assertEquals(0, Entrenador.xpDe("saltos", -5))     // medida imposible
        assertEquals(0, Entrenador.xpDe("saltos", 0))
    }

    @Test
    fun registrarSoloAceptaLoQueLaFormulaRespaldA() {
        val e = Entrenador()
        assertNotNull(e.registrar("2026-11-29", "saltos", 10))
        assertNull(e.registrar("2026-11-29", "flexiones", 10)) // nadie regala XP
        assertNull(e.registrar("2026-11-29", "saltos", 0))
        assertEquals(20, e.xpTotal())
        assertEquals(1, e.entradas().size)
    }

    @Test
    fun verificarSellaLasSesionesReales() {
        val e = Entrenador()
        e.registrar("2026-11-29", "saltos", 10)
        e.registrar("2026-11-29", "correr", 15)
        assertTrue(e.verificar().ok)
        assertEquals(35, e.xpTotal())
    }

    @Test
    fun verificarDetectaXpInflado() {
        val e = Entrenador()
        e.registrar("2026-11-29", "saltos", 10)
        // Una entrada cruda con XP mentido (como si alguien tocara las prefs).
        e.agregarCrudoParaPrueba(EntrenaRegistro("2026-11-29", "saltos", 10, 9999))
        val v = e.verificar()
        assertFalse(v.ok)
        assertTrue(v.motivo.contains("fórmula"))
    }

    @Test
    fun elegirTipoPrefiereLoMenosEntrenadoHoy() {
        val e = Entrenador()
        val hoy = "2026-11-29"
        e.registrar(hoy, "saltos", 10)
        e.registrar(hoy, "saltos", 10)
        // saltos×2 hoy → elige entre sentadillas/correr (nunca repite lo más fuerte).
        val elegido = e.elegirTipo(hoy)
        assertTrue(elegido == "sentadillas" || elegido == "correr")
    }

    @Test
    fun elegirTipoRotaEnEmpate() {
        // Día vacío: todos empatan en 0 → la rotación del día decide (M3).
        val e = Entrenador()
        val a = e.elegirTipo("2026-11-29")  // día 29
        val b = e.elegirTipo("2026-11-30")  // día 30
        val c = e.elegirTipo("2026-12-01")  // día 01
        val distintos = setOf(a, b, c)
        assertTrue("la rotación debe variar: $a $b $c", distintos.size >= 2)
    }

    @Test
    fun habilidadesNuevasUsanLaMismaFormula() {
        val e = Entrenador()
        // Drills del catálogo: medida × ppu de HABILIDADES.
        assertNotNull(e.registrar("2026-11-29", "memoria", 1))
        assertNotNull(e.registrar("2026-11-29", "identidad", 1))
        assertEquals(4 + 6, e.xpTotal())
        // Creada: ppu declarada con tope; fuera de rango → la fórmula la rechaza.
        assertNotNull(e.registrar("2026-11-29", "creada_repaso", 3, 5))
        assertEquals(4 + 6 + 15, e.xpTotal())
        assertNull(e.registrar("2026-11-29", "creada_mala", 3, 99))
        // y la verificación sigue sellando cada XP contra la fórmula.
        assertTrue(e.verificar().ok)
        e.agregarCrudoParaPrueba(
            EntrenaRegistro("2026-11-29", "creada_repaso", 3, 999, 5)
        )
        assertFalse(e.verificar().ok)
    }

    @Test
    fun cuerpoUsaLaMismaFormula() {
        val e = Entrenador()
        assertNotNull(e.registrar("2026-11-29", "cuerpo_conocer", 5))   // 5 poses
        assertNotNull(e.registrar("2026-11-29", "cuerpo_caminar", 30))  // 30 s
        assertNotNull(e.registrar("2026-11-29", "cuerpo_inventar", 1))  // 1 movimiento
        assertEquals(5 * 4 + 30 * 1 + 8, e.xpTotal())
        assertNull(e.registrar("2026-11-29", "cuerpo_inventar", 0))     // medida 0 → 0
        assertTrue(e.verificar().ok)
    }

    @Test
    fun resumenesHablanConCifrasYConSello() {
        val vacio = Entrenador()
        assertTrue(vacio.resumenHoy("2026-11-29").contains("todavía no he entrenado"))
        assertTrue(vacio.resumenXP().contains("Todavía no tengo XP"))

        val e = Entrenador()
        e.registrar("2026-11-29", "sentadillas", 12)
        val hoy = e.resumenHoy("2026-11-29")
        assertTrue(hoy.contains("sentadillas 12 reps"))
        assertTrue(hoy.contains("24 XP"))
        assertTrue(hoy.contains("verificada"))

        val xp = e.resumenXP()
        assertTrue(xp.contains("Llevo 24 XP"))
        assertTrue(xp.contains("Verificado"))
    }
}
