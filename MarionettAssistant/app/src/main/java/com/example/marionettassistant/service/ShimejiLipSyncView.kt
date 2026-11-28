package com.example.marionettassistant.service

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View

/** Dibuja una boca 2D simple; la apertura la gobierna el progreso del TTS local. */
internal class ShimejiLipSyncView(context: Context) : View(context) {

    private val density = resources.displayMetrics.density
    private var opening = 0f
    private var mouthAnimator: ValueAnimator? = null

    private val closedMouth = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(63, 18, 22)
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        strokeWidth = dp(1.15f)
    }
    private val openMouth = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(63, 18, 22)
        style = Paint.Style.FILL
    }
    private val tongue = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(192, 78, 94)
        style = Paint.Style.FILL
    }
    private val smilePath = Path()
    private val mouthRect = RectF()
    private val tongueRect = RectF()

    init {
        isClickable = false
        isFocusable = false
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun animateOpening(amount: Float, durationMs: Long = 65L) {
        val target = amount.coerceIn(0f, 1f)
        mouthAnimator?.cancel()
        if (durationMs <= 0L) {
            opening = target
            invalidate()
            return
        }
        mouthAnimator = ValueAnimator.ofFloat(opening, target).apply {
            duration = durationMs
            addUpdateListener { animator ->
                opening = animator.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val centerX = width / 2f
        val centerY = height / 2f

        val closedAlpha = ((1f - opening) * 255f).toInt().coerceIn(0, 255)
        if (closedAlpha > 0) {
            closedMouth.alpha = closedAlpha
            smilePath.reset()
            smilePath.moveTo(centerX - dp(5.1f), centerY - dp(0.8f))
            smilePath.quadTo(
                centerX,
                centerY + dp(2.8f),
                centerX + dp(5.1f),
                centerY - dp(0.8f)
            )
            canvas.drawPath(smilePath, closedMouth)
        }

        if (opening > 0.02f) {
            val alpha = (opening * 255f).toInt().coerceIn(0, 255)
            openMouth.alpha = alpha
            tongue.alpha = alpha
            val halfWidth = dp(2.9f + 0.35f * opening)
            val mouthHeight = dp(1.4f + 4.0f * opening)
            mouthRect.set(
                centerX - halfWidth,
                centerY - mouthHeight * 0.42f,
                centerX + halfWidth,
                centerY + mouthHeight * 0.58f
            )
            canvas.drawOval(mouthRect, openMouth)

            if (opening > 0.42f) {
                tongueRect.set(
                    centerX - dp(1.7f),
                    centerY + dp(0.7f),
                    centerX + dp(1.7f),
                    centerY + dp(2.35f)
                )
                canvas.drawOval(tongueRect, tongue)
            }
        }
    }

    override fun onDetachedFromWindow() {
        mouthAnimator?.cancel()
        mouthAnimator = null
        super.onDetachedFromWindow()
    }

    private fun dp(value: Float): Float = value * density
}
