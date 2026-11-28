package com.example.marionettassistant.study

import java.util.Locale
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

class MathExpressionException(message: String) : IllegalArgumentException(message)

/** Expresión local y determinista para graficar y calcular integrales sin red. */
class EngineeringFunction private constructor(private val root: Expr) {
    fun evaluate(x: Double): Double {
        val value = root.eval(x)
        if (!value.isFinite()) throw MathExpressionException("La función no está definida en x = ${formatNumber(x)}.")
        return value
    }

    /** Primitiva exacta para las familias reconocidas; null significa que debe usarse el cálculo numérico. */
    fun symbolicAntiderivative(): String? = symbolicIntegral(root)

    /** Regla de Simpson compuesta. El resultado siempre se etiqueta como aproximación. */
    fun definiteIntegral(a: Double, b: Double, intervals: Int = DEFAULT_INTERVALS): Double {
        if (!a.isFinite() || !b.isFinite()) throw MathExpressionException("Los límites deben ser números finitos.")
        if (a == b) return 0.0
        val n = intervals.coerceAtLeast(2).let { if (it % 2 == 0) it else it + 1 }
        val h = (b - a) / n
        var sum = evaluate(a) + evaluate(b)
        for (i in 1 until n) {
            val y = evaluate(a + h * i)
            sum += if (i % 2 == 0) 2.0 * y else 4.0 * y
        }
        val result = sum * h / 3.0
        if (!result.isFinite()) throw MathExpressionException("No se pudo aproximar la integral en ese intervalo.")
        return result
    }

    companion object {
        private const val DEFAULT_INTERVALS = 2_000
        private const val MAX_EXPRESSION_CHARS = 180

        fun parse(source: String): EngineeringFunction {
            val text = source.trim().replace('π', 'p').replace(',', '.')
            if (text.isEmpty()) throw MathExpressionException("Escribe una función, por ejemplo sin(x) + x^2.")
            if (text.length > MAX_EXPRESSION_CHARS) throw MathExpressionException("La función supera el límite de $MAX_EXPRESSION_CHARS caracteres.")
            return EngineeringFunction(Parser(text).parse())
        }
    }
}

private sealed interface Expr {
    fun eval(x: Double): Double
    fun format(): String
}

private data class NumberExpr(val value: Double) : Expr {
    override fun eval(x: Double): Double = value
    override fun format(): String = formatNumber(value)
}

private data class NamedConstantExpr(val name: String, val value: Double) : Expr {
    override fun eval(x: Double): Double = value
    override fun format(): String = name
}

private object VariableExpr : Expr {
    override fun eval(x: Double): Double = x
    override fun format(): String = "x"
}

private data class UnaryExpr(val sign: Char, val child: Expr) : Expr {
    override fun eval(x: Double): Double = if (sign == '-') -child.eval(x) else child.eval(x)
    override fun format(): String = if (sign == '-') "(-${child.format()})" else child.format()
}

private data class BinaryExpr(val operator: Char, val left: Expr, val right: Expr) : Expr {
    override fun eval(x: Double): Double {
        val a = left.eval(x)
        val b = right.eval(x)
        return when (operator) {
            '+' -> a + b
            '-' -> a - b
            '*' -> a * b
            '/' -> a / b
            '^' -> a.pow(b)
            else -> throw MathExpressionException("Operador matemático no reconocido.")
        }
    }

    override fun format(): String = "(${left.format()} $operator ${right.format()})"
}

private data class FunctionExpr(val name: String, val argument: Expr) : Expr {
    override fun eval(x: Double): Double {
        val value = argument.eval(x)
        return when (name) {
            "sin" -> sin(value)
            "cos" -> cos(value)
            "tan" -> tan(value)
            "asin" -> asin(value)
            "acos" -> acos(value)
            "atan" -> atan(value)
            "sqrt" -> sqrt(value)
            "abs" -> abs(value)
            "exp" -> exp(value)
            "ln" -> ln(value)
            "log", "log10" -> log10(value)
            "floor" -> floor(value)
            "ceil" -> ceil(value)
            else -> throw MathExpressionException("Función '$name' no compatible.")
        }
    }

    override fun format(): String = "$name(${argument.format()})"
}

private class Parser(private val source: String) {
    private var index = 0

    fun parse(): Expr {
        val result = parseExpression()
        skipSpaces()
        if (index != source.length) fail("Símbolo inesperado '${source[index]}'.")
        return result
    }

    private fun parseExpression(): Expr {
        var expression = parseTerm()
        while (true) {
            skipSpaces()
            expression = when {
                consume('+') -> BinaryExpr('+', expression, parseTerm())
                consume('-') -> BinaryExpr('-', expression, parseTerm())
                else -> return expression
            }
        }
    }

    private fun parseTerm(): Expr {
        var expression = parseUnary()
        while (true) {
            skipSpaces()
            expression = when {
                consume('*') -> BinaryExpr('*', expression, parseUnary())
                consume('/') -> BinaryExpr('/', expression, parseUnary())
                startsPrimary() -> BinaryExpr('*', expression, parseUnary()) // 2x, 3(x+1), xsin(x)
                else -> return expression
            }
        }
    }

    private fun parseUnary(): Expr {
        skipSpaces()
        return when {
            consume('+') -> UnaryExpr('+', parseUnary())
            consume('-') -> UnaryExpr('-', parseUnary())
            else -> parsePower()
        }
    }

    private fun parsePower(): Expr {
        val base = parsePrimary()
        skipSpaces()
        return if (consume('^')) BinaryExpr('^', base, parseUnary()) else base
    }

    private fun parsePrimary(): Expr {
        skipSpaces()
        if (consume('(')) {
            val nested = parseExpression()
            skipSpaces()
            if (!consume(')')) fail("Falta cerrar un paréntesis.")
            return nested
        }
        if (index >= source.length) fail("La función está incompleta.")
        val current = source[index]
        if (current.isDigit() || current == '.') return NumberExpr(readNumber())
        if (current.isLetter()) {
            val name = readIdentifier().lowercase(Locale.ROOT)
            return when (name) {
                "x" -> VariableExpr
                "pi", "p" -> NamedConstantExpr("pi", Math.PI)
                "e" -> NamedConstantExpr("e", Math.E)
                else -> {
                    if (name !in SUPPORTED_FUNCTIONS) fail("Función '$name' no compatible.")
                    skipSpaces()
                    if (!consume('(')) fail("Escribe $name(...) con paréntesis.")
                    val argument = parseExpression()
                    skipSpaces()
                    if (!consume(')')) fail("Falta cerrar el argumento de $name.")
                    FunctionExpr(name, argument)
                }
            }
        }
        fail("Se esperaba un número, x, una función o un paréntesis.")
    }

    private fun startsPrimary(): Boolean {
        skipSpaces()
        if (index >= source.length) return false
        val c = source[index]
        return c.isDigit() || c == '.' || c == '(' || c.isLetter()
    }

    private fun readNumber(): Double {
        val start = index
        var hasDigit = false
        while (index < source.length && (source[index].isDigit() || source[index] == '.')) {
            if (source[index].isDigit()) hasDigit = true
            index++
        }
        if (index < source.length && source[index] in "eE") {
            val exponentStart = index++
            if (index < source.length && source[index] in "+-") index++
            val digitsStart = index
            while (index < source.length && source[index].isDigit()) index++
            if (digitsStart == index) index = exponentStart
        }
        if (!hasDigit) fail("Número no válido.")
        return source.substring(start, index).toDoubleOrNull()?.takeIf { it.isFinite() }
            ?: fail("Número fuera de rango.")
    }

    private fun readIdentifier(): String {
        val start = index
        while (index < source.length && source[index].isLetterOrDigit()) index++
        return source.substring(start, index)
    }

    private fun consume(expected: Char): Boolean {
        skipSpaces()
        if (index >= source.length || source[index] != expected) return false
        index++
        return true
    }

    private fun skipSpaces() {
        while (index < source.length && source[index].isWhitespace()) index++
    }

    private fun fail(message: String): Nothing = throw MathExpressionException("$message Cerca de la posición ${index + 1}.")

    companion object {
        private val SUPPORTED_FUNCTIONS = setOf(
            "sin", "cos", "tan", "asin", "acos", "atan", "sqrt", "abs", "exp", "ln", "log", "log10", "floor", "ceil"
        )
    }
}

private fun symbolicIntegral(expression: Expr): String? {
    if (containsNamedConstant(expression)) return null
    polynomial(expression)?.let { coefficients ->
        return formatPolynomialIntegral(coefficients)
    }

    val (scale, core) = extractScale(expression)
    if (scale == 0.0) return "C"
    if (core is BinaryExpr && core.operator == '/' && core.left is NumberExpr && core.right == VariableExpr) {
        return "${formatSignedRatio(scale * core.left.value, 1.0)}ln|x| + C"
    }
    if (core is BinaryExpr && core.operator == '^' && core.left == VariableExpr) {
        val power = constantValue(core.right) ?: return null
        if (power != -1.0) {
            val next = power + 1.0
            return if (next == 1.0) "${formatSignedRatio(scale, next)}x + C"
            else "${formatSignedRatio(scale, next)}x^(${formatNumber(next)}) + C"
        }
        return "${formatSignedRatio(scale, 1.0)}ln|x| + C"
    }
    if (core is FunctionExpr) {
        val linear = linearCoefficients(core.argument) ?: return null
        val slope = linear.first
        if (slope == 0.0) {
            val constant = scale * core.eval(0.0)
            if (!constant.isFinite()) return null
            if (constant == 0.0) return "C"
            return "${formatSignedRatio(constant, 1.0)}x + C"
        }
        val argument = core.argument.format()
        return when (core.name) {
            "sin" -> "${formatSignedRatio(-scale, slope)}cos($argument) + C"
            "cos" -> "${formatSignedRatio(scale, slope)}sin($argument) + C"
            "tan" -> "${formatSignedRatio(-scale, slope)}ln|cos($argument)| + C"
            "exp" -> "${formatSignedRatio(scale, slope)}exp($argument) + C"
            "ln" -> if (core.argument == VariableExpr) {
                "${formatSignedRatio(scale, 1.0)}(x ln|x| - x) + C"
            } else null
            "log", "log10" -> if (core.argument == VariableExpr) {
                "${formatSignedRatio(scale, 1.0)}(x log10|x| - x/ln(10)) + C"
            } else null
            "sqrt" -> if (core.argument == VariableExpr) {
                "${formatSignedRatio(scale * 2.0, 3.0)}x^(3/2) + C"
            } else null
            else -> null
        }
    }
    return null
}

private fun containsNamedConstant(expression: Expr): Boolean = when (expression) {
    is NamedConstantExpr -> true
    is NumberExpr, VariableExpr -> false
    is UnaryExpr -> containsNamedConstant(expression.child)
    is BinaryExpr -> containsNamedConstant(expression.left) || containsNamedConstant(expression.right)
    is FunctionExpr -> containsNamedConstant(expression.argument)
}

private fun constantValue(expression: Expr): Double? = when (expression) {
    is NumberExpr -> expression.value
    is UnaryExpr -> constantValue(expression.child)?.let { if (expression.sign == '-') -it else it }
    else -> null
}

private fun extractScale(expression: Expr): Pair<Double, Expr> = when (expression) {
    is NumberExpr -> expression.value to NumberExpr(1.0)
    is UnaryExpr -> {
        val (scale, core) = extractScale(expression.child)
        (if (expression.sign == '-') -scale else scale) to core
    }
    is BinaryExpr -> when {
        expression.operator == '*' && expression.left is NumberExpr -> {
            val (scale, core) = extractScale(expression.right)
            expression.left.value * scale to core
        }
        expression.operator == '*' && expression.right is NumberExpr -> {
            val (scale, core) = extractScale(expression.left)
            expression.right.value * scale to core
        }
        expression.operator == '/' && expression.right is NumberExpr && expression.right.value != 0.0 -> {
            val (scale, core) = extractScale(expression.left)
            scale / expression.right.value to core
        }
        else -> 1.0 to expression
    }
    else -> 1.0 to expression
}

private fun linearCoefficients(expression: Expr): Pair<Double, Double>? {
    val values = polynomial(expression) ?: return null
    if (values.keys.any { it > 1 }) return null
    return (values[1] ?: 0.0) to (values[0] ?: 0.0)
}

private fun polynomial(expression: Expr): Map<Int, Double>? {
    return when (expression) {
        is NumberExpr -> mapOf(0 to expression.value)
        is NamedConstantExpr -> mapOf(0 to expression.value)
        VariableExpr -> mapOf(1 to 1.0)
        is UnaryExpr -> polynomial(expression.child)?.mapValues { (_, value) -> if (expression.sign == '-') -value else value }
        is FunctionExpr -> null
        is BinaryExpr -> {
            val left = polynomial(expression.left) ?: return null
            val right = polynomial(expression.right) ?: return null
            when (expression.operator) {
                '+' -> combinePolynomials(left, right, 1.0)
                '-' -> combinePolynomials(left, right, -1.0)
                '*' -> multiplyPolynomials(left, right)
                '/' -> {
                    val divisor = right[0]
                    if (right.keys.any { it != 0 } || divisor == null || divisor == 0.0) null
                    else left.mapValues { (_, value) -> value / divisor }
                }
                '^' -> {
                    val exponent = right[0]
                    if (right.keys.any { it != 0 } || exponent == null || exponent !in 0.0..12.0 || exponent % 1.0 != 0.0) null
                    else {
                        var result: Map<Int, Double> = mapOf(0 to 1.0)
                        repeat(exponent.toInt()) { result = multiplyPolynomials(result, left) ?: return null }
                        result
                    }
                }
                else -> null
            }
        }
    }
}

private fun combinePolynomials(left: Map<Int, Double>, right: Map<Int, Double>, rightSign: Double): Map<Int, Double> =
    (left.keys + right.keys).associateWith { degree -> (left[degree] ?: 0.0) + rightSign * (right[degree] ?: 0.0) }
        .filterValues { abs(it) > 1e-12 }

private fun multiplyPolynomials(left: Map<Int, Double>, right: Map<Int, Double>): Map<Int, Double>? {
    val result = mutableMapOf<Int, Double>()
    for ((leftDegree, leftCoefficient) in left) {
        for ((rightDegree, rightCoefficient) in right) {
            val degree = leftDegree + rightDegree
            if (degree > 12) return null
            result[degree] = (result[degree] ?: 0.0) + leftCoefficient * rightCoefficient
        }
    }
    return result.filterValues { abs(it) > 1e-12 }
}

private fun formatPolynomialIntegral(coefficients: Map<Int, Double>): String {
    if (coefficients.isEmpty()) return "C"
    val integrated = coefficients.mapNotNull { (degree, coefficient) ->
        val nextDegree = degree + 1
        if (nextDegree > 13) return@mapNotNull null
        nextDegree to coefficient
    }.sortedByDescending { it.first }
    val body = buildString {
        integrated.forEach { (degree, coefficient) ->
            if (abs(coefficient) < 1e-12) return@forEach
            if (isNotEmpty()) append(if (coefficient < 0) " - " else " + ") else if (coefficient < 0) append('-')
            val fraction = exactRatio(abs(coefficient), degree.toDouble())
            if (fraction != "1") {
                append(fraction)
                if (degree > 1) append('·')
            }
            if (degree == 1) append('x')
            if (degree > 1) append("x^").append(degree)
        }
    }
    return if (body.isBlank()) "C" else "$body + C"
}

private fun formatSignedRatio(numerator: Double, denominator: Double): String {
    val ratio = exactRatio(numerator, denominator)
    return when (ratio) {
        "1" -> ""
        "-1" -> "-"
        else -> "$ratio·"
    }
}

private fun exactRatio(numerator: Double, denominator: Double): String {
    if (!numerator.isFinite() || !denominator.isFinite() || denominator == 0.0) return formatNumber(numerator / denominator)
    val (numeratorValue, numeratorDenominator) = rationalParts(numerator)
    val (denominatorValue, denominatorDenominator) = rationalParts(denominator)
    if (denominatorValue == java.math.BigInteger.ZERO) return formatNumber(numerator / denominator)
    var top = numeratorValue.multiply(denominatorDenominator)
    var bottom = numeratorDenominator.multiply(denominatorValue)
    if (bottom.signum() < 0) {
        top = top.negate()
        bottom = bottom.negate()
    }
    val gcd = top.abs().gcd(bottom)
    if (gcd != java.math.BigInteger.ZERO) {
        top = top.divide(gcd)
        bottom = bottom.divide(gcd)
    }
    return if (bottom == java.math.BigInteger.ONE) top.toString() else "$top/$bottom"
}

/** Conserva fracciones sencillas (por ejemplo 1/3) y evita vender un decimal redondeado como exacto. */
private fun rationalParts(value: Double): Pair<java.math.BigInteger, java.math.BigInteger> {
    if (value == 0.0) return java.math.BigInteger.ZERO to java.math.BigInteger.ONE
    if (abs(value) <= 1e9) {
        for (denominator in 1..RATIONAL_DENOMINATOR_LIMIT) {
            val numerator = kotlin.math.round(value * denominator)
            if (abs(value - numerator / denominator) <= RATIONAL_TOLERANCE * maxOf(1.0, abs(value))) {
                var top = java.math.BigInteger.valueOf(numerator.toLong())
                var bottom = java.math.BigInteger.valueOf(denominator.toLong())
                val gcd = top.abs().gcd(bottom)
                if (gcd != java.math.BigInteger.ZERO) {
                    top = top.divide(gcd)
                    bottom = bottom.divide(gcd)
                }
                return top to bottom
            }
        }
    }
    val decimal = java.math.BigDecimal.valueOf(value).stripTrailingZeros()
    var top = decimal.unscaledValue()
    var bottom = if (decimal.scale() >= 0) java.math.BigInteger.TEN.pow(decimal.scale())
    else java.math.BigInteger.ONE
    if (decimal.scale() < 0) top = top.multiply(java.math.BigInteger.TEN.pow(-decimal.scale()))
    val gcd = top.abs().gcd(bottom)
    if (gcd != java.math.BigInteger.ZERO) {
        top = top.divide(gcd)
        bottom = bottom.divide(gcd)
    }
    return top to bottom
}

private const val RATIONAL_DENOMINATOR_LIMIT = 10_000
private const val RATIONAL_TOLERANCE = 1e-14

private fun formatNumber(value: Double): String {
    if (!value.isFinite()) return value.toString()
    val rounded = String.format(Locale.ROOT, "%.8g", value)
    val plain = java.math.BigDecimal(rounded).stripTrailingZeros().toPlainString()
    return if (plain == "-0") "0" else plain
}
