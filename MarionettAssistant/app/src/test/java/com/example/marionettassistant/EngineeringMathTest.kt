package com.example.marionettassistant

import com.example.marionettassistant.study.EngineeringFunction
import com.example.marionettassistant.study.MathExpressionException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test

class EngineeringMathTest {
    @Test
    fun evaluaOperacionesTrigonometriaYConstantesSinRed() {
        val function = EngineeringFunction.parse("2*x^2 + sin(pi/2)")
        assertEquals(9.0, function.evaluate(2.0), 1e-9)
        assertEquals(2.5, EngineeringFunction.parse("2,5*x").evaluate(1.0), 1e-9)
    }

    @Test
    fun integraPolinomiosSimbolicamenteYConSimpson() {
        val function = EngineeringFunction.parse("x^2")
        assertEquals("1/3·x^3 + C", function.symbolicAntiderivative())
        assertEquals(9.0, function.definiteIntegral(0.0, 3.0), 1e-8)
    }

    @Test
    fun reconocePrimitivasDeSenoYDeUnoSobreX() {
        assertEquals("-cos(x) + C", EngineeringFunction.parse("sin(x)").symbolicAntiderivative())
        assertEquals("ln|x| + C", EngineeringFunction.parse("1/x").symbolicAntiderivative())
        assertEquals("x + C", EngineeringFunction.parse("cos(0)").symbolicAntiderivative())
        assertEquals("C", EngineeringFunction.parse("sin(0)").symbolicAntiderivative())
    }

    @Test
    fun conservaAproximacionCuandoNoHayPrimitivaSimbolicaLocal() {
        val function = EngineeringFunction.parse("sin(x^2)")
        assertNull(function.symbolicAntiderivative())
        assertEquals(0.3102683, function.definiteIntegral(0.0, 1.0), 1e-6)
    }

    @Test
    fun noPresentaConstantesIrracionalesComoPrimitivasExactasRedondeadas() {
        val function = EngineeringFunction.parse("pi*x^2")
        assertNull(function.symbolicAntiderivative())
        assertEquals(kotlin.math.PI / 3.0, function.definiteIntegral(0.0, 1.0), 1e-8)
    }

    @Test
    fun aceptaLosEjemplosDeFuncionDeLaInterfazGrafica() {
        assertEquals(0.0, EngineeringFunction.parse("x^2 - 4").evaluate(2.0), 1e-9)
        assertEquals(1.0, EngineeringFunction.parse("sin(x)").evaluate(kotlin.math.PI / 2.0), 1e-9)
        assertEquals(1.0 / kotlin.math.E, EngineeringFunction.parse("exp(-x^2)").evaluate(1.0), 1e-9)
    }

    @Test
    fun detectaExpresionesMalFormadas() {
        try {
            EngineeringFunction.parse("sin(x")
            fail("Se esperaba un error por paréntesis sin cerrar")
        } catch (_: MathExpressionException) {
            // Esperado.
        }
    }
}
