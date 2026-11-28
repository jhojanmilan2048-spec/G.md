package com.example.marionettassistant.ui.study

import android.os.Bundle
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.content.Context
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.example.marionettassistant.R
import com.example.marionettassistant.study.EngineeringFunction
import com.example.marionettassistant.study.MathExpressionException
import java.util.Locale

/** Trazador e integrador numérico/simbólico elemental, totalmente local. */
class FunctionGraphActivity : AppCompatActivity() {
    private lateinit var functionInput: EditText
    private lateinit var minInput: EditText
    private lateinit var maxInput: EditText
    private lateinit var graphView: FunctionPlotView
    private lateinit var resultText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_function_graph)
        functionInput = findViewById(R.id.engineeringFunctionInput)
        minInput = findViewById(R.id.engineeringMinInput)
        maxInput = findViewById(R.id.engineeringMaxInput)
        graphView = findViewById(R.id.functionPlotView)
        resultText = findViewById(R.id.engineeringResultText)
        functionInput.setText(savedInstanceState?.getString(STATE_FUNCTION) ?: "x^2 - 4")
        minInput.setText(savedInstanceState?.getString(STATE_MINIMUM) ?: "-10")
        maxInput.setText(savedInstanceState?.getString(STATE_MAXIMUM) ?: "10")

        findViewById<Button>(R.id.engineeringBackButton).setOnClickListener { finish() }
        findViewById<Button>(R.id.engineeringCalculateButton).setOnClickListener { calculateAndPlot() }
        findViewById<Button>(R.id.engineeringPresetParabolaButton).setOnClickListener {
            applyPreset("x^2 - 4", "-5", "5")
        }
        findViewById<Button>(R.id.engineeringPresetSineButton).setOnClickListener {
            applyPreset("sin(x)", "-3.14159", "3.14159")
        }
        findViewById<Button>(R.id.engineeringPresetGaussianButton).setOnClickListener {
            applyPreset("exp(-x^2)", "-2", "2")
        }
        functionInput.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                calculateAndPlot()
                true
            } else false
        }
        calculateAndPlot()
    }

    private fun applyPreset(expression: String, minimum: String, maximum: String) {
        functionInput.setText(expression)
        functionInput.setSelection(functionInput.text.length)
        minInput.setText(minimum)
        maxInput.setText(maximum)
        calculateAndPlot()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(STATE_FUNCTION, functionInput.text?.toString())
        outState.putString(STATE_MINIMUM, minInput.text?.toString())
        outState.putString(STATE_MAXIMUM, maxInput.text?.toString())
        super.onSaveInstanceState(outState)
    }

    private fun calculateAndPlot() {
        currentFocus?.windowToken?.let { token ->
            (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager)
                .hideSoftInputFromWindow(token, 0)
        }
        val functionText = functionInput.text?.toString()?.trim().orEmpty()
        val from = parseBound(minInput.text?.toString().orEmpty())
        val to = parseBound(maxInput.text?.toString().orEmpty())
        if (from == null || to == null || from >= to) {
            resultText.setText(R.string.engineering_bad_interval)
            return
        }
        try {
            val function = EngineeringFunction.parse(functionText)
            graphView.plot(function, from, to)
            val antiderivative = function.symbolicAntiderivative()
            val integral = try {
                function.definiteIntegral(from, to)
            } catch (error: MathExpressionException) {
                showResults(functionText, from, to, antiderivative, null, error.message)
                return
            }
            showResults(functionText, from, to, antiderivative, integral, null)
        } catch (error: MathExpressionException) {
            resultText.text = error.message ?: getString(R.string.study_error_message)
        } catch (error: Exception) {
            resultText.text = error.message ?: getString(R.string.study_error_message)
        }
    }

    private fun showResults(
        functionText: String,
        from: Double,
        to: Double,
        antiderivative: String?,
        integral: Double?,
        integralError: String?
    ) {
        resultText.text = buildString {
            append("y = ").append(functionText).append("\n")
            append("Intervalo: [").append(format(from)).append(", ").append(format(to)).append("]\n\n")
            append(getString(R.string.engineering_symbolic_label)).append('\n')
            append(antiderivative ?: getString(R.string.engineering_symbolic_unavailable))
            append("\n\n")
            if (integral != null) {
                append(getString(R.string.engineering_numeric_label)).append('\n')
                append(format(integral)).append("\n\n")
                append(getString(R.string.engineering_numeric_notice))
            } else {
                append(getString(R.string.engineering_numeric_failure)).append('\n')
                append(integralError ?: getString(R.string.study_error_message))
            }
        }
    }

    private fun parseBound(source: String): Double? = source.trim()
        .replace(',', '.')
        .toDoubleOrNull()
        ?.takeIf { it.isFinite() }

    private fun format(value: Double): String = String.format(Locale.getDefault(), "%.8g", value)

    private companion object {
        const val STATE_FUNCTION = "engineering_function"
        const val STATE_MINIMUM = "engineering_minimum"
        const val STATE_MAXIMUM = "engineering_maximum"
    }
}
