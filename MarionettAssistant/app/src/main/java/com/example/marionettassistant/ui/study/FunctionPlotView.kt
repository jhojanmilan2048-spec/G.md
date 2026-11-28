package com.example.marionettassistant.ui.study

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import com.example.marionettassistant.study.EngineeringFunction
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** Gráfico cartesiano vectorial generado en el dispositivo, sin bibliotecas ni servicios remotos. */
class FunctionPlotView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {
    private var function: EngineeringFunction? = null
    private var xMinimum = -10.0
    private var xMaximum = 10.0

    // 1.28: los colores salen de la paleta (colors.xml) para que la gráfica
    // nunca se desvíe del resto de la app si la paleta vuelve a cambiar.
    private fun paleta(res: Int) = androidx.core.content.ContextCompat.getColor(context, res)
    private fun conAlpha(color: Int, alpha: Int) =
        Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color))

    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = conAlpha(paleta(com.example.marionettassistant.R.color.marionett_border), 110)
        strokeWidth = dp(1f)
        style = Paint.Style.STROKE
    }
    private val axisPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = conAlpha(paleta(com.example.marionettassistant.R.color.marionett_gold), 155)
        strokeWidth = dp(1.4f)
        style = Paint.Style.STROKE
    }
    private val curvePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = paleta(com.example.marionettassistant.R.color.marionett_gold)
        strokeWidth = dp(2.6f)
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = paleta(com.example.marionettassistant.R.color.marionett_text)
        textSize = dp(11f)
    }
    private val plotBackground = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = paleta(com.example.marionettassistant.R.color.marionett_bg)
        style = Paint.Style.FILL
    }

    fun plot(function: EngineeringFunction, from: Double, to: Double) {
        this.function = function
        xMinimum = from
        xMaximum = to
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val inset = dp(34f)
        val rect = RectF(inset, dp(16f), width - dp(12f), height - dp(28f))
        if (rect.width() <= 0f || rect.height() <= 0f) return
        canvas.drawRoundRect(rect, dp(10f), dp(10f), plotBackground)

        val fn = function ?: run {
            canvas.drawText(context.getString(com.example.marionettassistant.R.string.engineering_graph_empty), rect.left + dp(12f), rect.centerY(), labelPaint)
            return
        }
        val count = SAMPLE_COUNT
        val xs = DoubleArray(count + 1)
        val ys = DoubleArray(count + 1) { Double.NaN }
        var yMinimum = Double.POSITIVE_INFINITY
        var yMaximum = Double.NEGATIVE_INFINITY
        for (i in 0..count) {
            val x = xMinimum + (xMaximum - xMinimum) * i / count
            xs[i] = x
            val y = runCatching { fn.evaluate(x) }.getOrNull() ?: continue
            if (!y.isFinite() || abs(y) > MAX_PLOT_ABS_VALUE) continue
            ys[i] = y
            yMinimum = min(yMinimum, y)
            yMaximum = max(yMaximum, y)
        }
        if (!yMinimum.isFinite() || !yMaximum.isFinite()) {
            canvas.drawText(context.getString(com.example.marionettassistant.R.string.engineering_graph_no_finite_points), rect.left + dp(12f), rect.centerY(), labelPaint)
            return
        }
        if (abs(yMaximum - yMinimum) < 1e-9) {
            val padding = max(1.0, abs(yMaximum) * 0.2)
            yMinimum -= padding
            yMaximum += padding
        } else {
            val padding = (yMaximum - yMinimum) * Y_PADDING_FRACTION
            yMinimum -= padding
            yMaximum += padding
        }

        for (i in 0..GRID_DIVISIONS) {
            val x = rect.left + rect.width() * i / GRID_DIVISIONS
            val y = rect.top + rect.height() * i / GRID_DIVISIONS
            canvas.drawLine(x, rect.top, x, rect.bottom, gridPaint)
            canvas.drawLine(rect.left, y, rect.right, y, gridPaint)
        }
        if (0.0 in xMinimum..xMaximum) {
            val x0 = mapX(0.0, rect)
            canvas.drawLine(x0, rect.top, x0, rect.bottom, axisPaint)
            canvas.drawText("0", x0 + dp(3f), rect.bottom + dp(15f), labelPaint)
        }
        if (0.0 in yMinimum..yMaximum) {
            val y0 = mapY(0.0, yMinimum, yMaximum, rect)
            canvas.drawLine(rect.left, y0, rect.right, y0, axisPaint)
        }
        canvas.drawText("${short(xMinimum)}", rect.left, rect.bottom + dp(15f), labelPaint)
        canvas.drawText("${short(xMaximum)}", rect.right - dp(32f), rect.bottom + dp(15f), labelPaint)

        val path = Path()
        var drawing = false
        for (i in 0..count) {
            val y = ys[i]
            if (!y.isFinite()) {
                drawing = false
                continue
            }
            val px = mapX(xs[i], rect)
            val py = mapY(y, yMinimum, yMaximum, rect)
            if (drawing) path.lineTo(px, py) else path.moveTo(px, py)
            drawing = true
        }
        canvas.save()
        canvas.clipRect(rect)
        canvas.drawPath(path, curvePaint)
        canvas.restore()
    }

    private fun mapX(x: Double, rect: RectF): Float =
        (rect.left + (x - xMinimum) / (xMaximum - xMinimum) * rect.width()).toFloat()

    private fun mapY(y: Double, minY: Double, maxY: Double, rect: RectF): Float =
        (rect.bottom - (y - minY) / (maxY - minY) * rect.height()).toFloat()

    private fun short(value: Double): String =
        if (abs(value - value.toLong()) < 1e-8 && abs(value) < 1e9) value.toLong().toString()
        else String.format(java.util.Locale.ROOT, "%.3g", value)

    private fun dp(value: Float): Float = value * resources.displayMetrics.density

    private companion object {
        const val SAMPLE_COUNT = 600
        const val GRID_DIVISIONS = 10
        const val Y_PADDING_FRACTION = 0.08
        const val MAX_PLOT_ABS_VALUE = 1e12
    }
}
