package com.example.marionettassistant.ui.chat

import android.graphics.Rect
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import com.example.marionettassistant.ui.avatar.AvatarView
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * GestosAvatar.kt — auditoría Ponytail (1.59.0)
 * ────────────────────────────────────────────────
 * Un solo trabajo: observar los toques del avatar SIN consumirlos (la UI
 * subyacente conserva sus eventos): mirada, giro, inclinación, pellizco
 * y doble toque. Estaba incrustado en ChatActivity (5 800+ líneas) con
 *15 campos de estado propios; ahora viven aquí.
 *
 * La Activity crea una instancia tras inicializar las vistas y delega en
 * `dispatchTouchEvent`.
 */
class GestosAvatar(
    private val avatar: AvatarView,
    private val zonaRapida: View,
    private val zonaPista: View,
    private val zonaInput: View,
    private val zonaEstado: View,
    private val zonaCarga: View,
    private val touchSlop: Float,
    private val dpPx: (Int) -> Int
) {

    private var avatarGestureActive = false
    private var avatarGestureMoved = false
    private var avatarPinching = false
    private var avatarGestureAxis = 0 // 0=sin decidir, 1=giro horizontal, 2=desplazamiento vertical, 3=zoom
    private var avatarTouchStartX = 0f
    private var avatarTouchStartY = 0f
    private var avatarLastX = 0f
    private var avatarLastY = 0f
    private var avatarTouchStartedAt = 0L
    private var avatarLastPinchDistance = 0f
    private var avatarLastLookUpdateAt = 0L
    private var lastAvatarTapAt = 0L
    private var lastAvatarTapX = 0f
    private var lastAvatarTapY = 0f

    fun observar(event: MotionEvent) {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                avatarGestureActive = estaEnZonaInteractivaAvatar(event.rawX, event.rawY)
                avatarGestureMoved = false
                avatarPinching = false
                avatarGestureAxis = 0
                if (!avatarGestureActive) {
                    lastAvatarTapAt = 0L
                    avatar.clearInteractionFocus()
                    return
                }
                avatarTouchStartX = event.rawX
                avatarTouchStartY = event.rawY
                avatarLastX = event.rawX
                avatarLastY = event.rawY
                avatarTouchStartedAt = event.eventTime
                avatarLastPinchDistance = 0f
                actualizarMiradaAvatar(event.rawX, event.rawY, event.eventTime, force = true)
            }

            MotionEvent.ACTION_POINTER_DOWN -> {
                if (avatarGestureActive && event.pointerCount >= 2) {
                    if (!todosLosDedosEnZonaAvatar(event)) {
                        limpiarEstadoGestoAvatar()
                        return
                    }
                    avatarGestureMoved = true
                    avatarPinching = true
                    avatarGestureAxis = 3
                    lastAvatarTapAt = 0L
                    avatarLastPinchDistance = distanciaEntrePrimerosDedos(event)
                    actualizarMiradaAvatar(event.rawX, event.rawY, event.eventTime, force = true)
                }
            }

            MotionEvent.ACTION_MOVE -> {
                if (!avatarGestureActive) return
                if (event.pointerCount >= 2) {
                    if (!todosLosDedosEnZonaAvatar(event)) {
                        limpiarEstadoGestoAvatar()
                        return
                    }
                    if (!avatarPinching) {
                        avatarPinching = true
                        avatarGestureAxis = 3
                        avatarGestureMoved = true
                        lastAvatarTapAt = 0L
                        avatarLastPinchDistance = distanciaEntrePrimerosDedos(event)
                    } else {
                        val distance = distanciaEntrePrimerosDedos(event)
                        if (avatarLastPinchDistance > 0f && distance > 0f) {
                            val scale = distance / avatarLastPinchDistance
                            if (scale.isFinite() && abs(scale - 1f) >= 0.015f) {
                                avatar.zoomAvatarBy(scale.coerceIn(0.90f, 1.10f))
                            }
                        }
                        avatarLastPinchDistance = distance
                    }
                    actualizarMiradaAvatar(event.rawX, event.rawY, event.eventTime)
                    return
                }
                if (avatarPinching) return

                val totalX = event.rawX - avatarTouchStartX
                val totalY = event.rawY - avatarTouchStartY
                if (!avatarGestureMoved &&
                    (abs(totalX) > touchSlop || abs(totalY) > touchSlop)
                ) {
                    avatarGestureMoved = true
                    lastAvatarTapAt = 0L
                }
                val axisBeforeDetection = avatarGestureAxis
                if (avatarGestureAxis == 0 && avatarGestureMoved) {
                    when {
                        abs(totalX) > abs(totalY) * 1.15f -> avatarGestureAxis = 1
                        abs(totalY) > abs(totalX) * 1.15f -> avatarGestureAxis = 2
                    }
                }
                if (avatarGestureAxis == 2) {
                    if (axisBeforeDetection != 2) avatar.clearInteractionFocus()
                    // M7.3: el arrastre vertical inclina la cámara del mundo
                    // (en el chat no hace nada: el motor lo ignora).
                    val height = avatar.height.coerceAtLeast(1).toFloat()
                    val deltaPitch = (event.rawY - avatarLastY) / height *
                        Math.PI.toFloat() * 0.9f
                    if (abs(deltaPitch) >= 0.002f) avatar.inclinarCamara(deltaPitch)
                } else {
                    actualizarMiradaAvatar(event.rawX, event.rawY, event.eventTime)
                }
                if (avatarGestureAxis == 1) {
                    val width = avatar.width.coerceAtLeast(1).toFloat()
                    val deltaRadians = (event.rawX - avatarLastX) / width * Math.PI.toFloat() * 0.9f
                    if (abs(deltaRadians) >= 0.002f) avatar.rotateBy(deltaRadians)
                }
                avatarLastX = event.rawX
                avatarLastY = event.rawY
            }

            MotionEvent.ACTION_POINTER_UP -> {
                if (avatarGestureActive && event.pointerCount >= 2) {
                    // No convertir en giro el movimiento del dedo restante tras un pellizco.
                    avatarPinching = true
                    avatarGestureAxis = 3
                    avatarLastPinchDistance = 0f
                }
            }

            MotionEvent.ACTION_UP -> {
                if (avatarGestureActive) {
                    val duration = event.eventTime - avatarTouchStartedAt
                    val dx = event.rawX - avatarTouchStartX
                    val dy = event.rawY - avatarTouchStartY
                    val esToque = !avatarGestureMoved && !avatarPinching &&
                        duration <= ViewConfiguration.getLongPressTimeout().toLong() &&
                        sqrt(dx * dx + dy * dy) <= touchSlop
                    val dobleToque = esToque && manejarToqueAvatar(event)
                    limpiarEstadoGestoAvatar(limpiarMirada = !esToque || dobleToque)
                } else {
                    limpiarEstadoGestoAvatar()
                }
            }

            MotionEvent.ACTION_CANCEL -> limpiarEstadoGestoAvatar()
        }
    }

    private fun estaEnZonaInteractivaAvatar(rawX: Float, rawY: Float): Boolean {
        if (avatar.visibility != View.VISIBLE || avatar.width <= 0 || avatar.height <= 0) {
            return false
        }
        val avatarRect = Rect()
        val quickRect = Rect()
        val hintRect = Rect()
        val inputRect = Rect()
        if (!avatar.getGlobalVisibleRect(avatarRect) ||
            !zonaRapida.getGlobalVisibleRect(quickRect) ||
            !zonaPista.getGlobalVisibleRect(hintRect) ||
            !zonaInput.getGlobalVisibleRect(inputRect)
        ) return false

        val x = rawX.toInt()
        val y = rawY.toInt()
        val top = maxOf(quickRect.bottom, hintRect.bottom) + dpPx(4)
        val bottom = inputRect.top - dpPx(4)
        if (bottom <= top || y < top || y > bottom) return false

        // Zona centrada sobre el personaje: los bordes de los mensajes quedan fuera.
        val radiusX = avatarRect.width() * 0.34f
        val radiusY = (bottom - top) * 0.46f
        val normalizedX = (x - (avatarRect.left + avatarRect.right) / 2f) / radiusX
        val normalizedY = (y - (top + bottom) / 2f) / radiusY
        if (normalizedX * normalizedX + normalizedY * normalizedY > 1f) return false

        if (zonaEstado.visibility == View.VISIBLE) {
            val statusRect = Rect()
            if (zonaEstado.getGlobalVisibleRect(statusRect) && statusRect.contains(x, y)) {
                return false
            }
        }
        if (zonaCarga.visibility == View.VISIBLE) {
            val loadingRect = Rect()
            if (zonaCarga.getGlobalVisibleRect(loadingRect) && loadingRect.contains(x, y)) {
                return false
            }
        }
        return true
    }

    private fun todosLosDedosEnZonaAvatar(event: MotionEvent): Boolean {
        if (event.pointerCount < 2) return false
        val rawOffsetX = event.rawX - event.getX(0)
        val rawOffsetY = event.rawY - event.getY(0)
        return (0 until event.pointerCount).all { index ->
            estaEnZonaInteractivaAvatar(
                event.getX(index) + rawOffsetX,
                event.getY(index) + rawOffsetY
            )
        }
    }

    private fun distanciaEntrePrimerosDedos(event: MotionEvent): Float {
        if (event.pointerCount < 2) return 0f
        val dx = event.getX(0) - event.getX(1)
        val dy = event.getY(0) - event.getY(1)
        return sqrt(dx * dx + dy * dy)
    }

    private fun coordenadasNormalizadasAvatar(rawX: Float, rawY: Float): Pair<Float, Float>? {
        val rect = Rect()
        if (!avatar.getGlobalVisibleRect(rect) || rect.width() <= 0 || rect.height() <= 0) {
            return null
        }
        val x = ((rawX - rect.left) / rect.width().toFloat()).coerceIn(0f, 1f)
        val y = ((rawY - rect.top) / rect.height().toFloat()).coerceIn(0f, 1f)
        return x to y
    }

    private fun actualizarMiradaAvatar(
        rawX: Float,
        rawY: Float,
        eventTime: Long,
        force: Boolean = false
    ) {
        if (!force && eventTime - avatarLastLookUpdateAt < 32L) return
        val (x, y) = coordenadasNormalizadasAvatar(rawX, rawY) ?: return
        avatar.updateInteractionFocus(x, y)
        avatarLastLookUpdateAt = eventTime
    }

    private fun manejarToqueAvatar(event: MotionEvent): Boolean {
        val elapsed = event.eventTime - lastAvatarTapAt
        val dx = event.rawX - lastAvatarTapX
        val dy = event.rawY - lastAvatarTapY
        val doubleTapDistance = dpPx(48).toFloat()
        if (lastAvatarTapAt > 0L && elapsed in 1L..ViewConfiguration.getDoubleTapTimeout().toLong() &&
            sqrt(dx * dx + dy * dy) <= doubleTapDistance
        ) {
            avatar.resetView()
            lastAvatarTapAt = 0L
            return true
        }
        val (x, y) = coordenadasNormalizadasAvatar(event.rawX, event.rawY) ?: return false
        avatar.reactToTap(x, y)
        lastAvatarTapAt = event.eventTime
        lastAvatarTapX = event.rawX
        lastAvatarTapY = event.rawY
        return false
    }

    private fun limpiarEstadoGestoAvatar(limpiarMirada: Boolean = true) {
        avatarGestureActive = false
        avatarGestureMoved = false
        avatarPinching = false
        avatarGestureAxis = 0
        avatarLastPinchDistance = 0f
        if (limpiarMirada) avatar.clearInteractionFocus()
    }
}
