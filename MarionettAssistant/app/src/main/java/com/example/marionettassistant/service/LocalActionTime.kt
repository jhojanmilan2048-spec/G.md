package com.example.marionettassistant.service

import java.util.Calendar

/** Utilidades de hora local para recordatorios aproximados, nunca alarmas exactas. */
object LocalActionTime {
    const val MIN_LEAD_TIME_MS = 60_000L

    fun nextRoutineOccurrence(
        nowMillis: Long,
        hourOfDay: Int,
        minute: Int,
        daysMask: Int
    ): Long? {
        if (hourOfDay !in 0..23 || minute !in 0..59 || daysMask !in 1..127) return null
        val firstAllowed = nowMillis + MIN_LEAD_TIME_MS
        val base = Calendar.getInstance().apply { timeInMillis = nowMillis }
        for (offset in 0..7) {
            val candidate = (base.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, offset)
                set(Calendar.HOUR_OF_DAY, hourOfDay)
                set(Calendar.MINUTE, minute)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val dayBit = 1 shl (candidate.get(Calendar.DAY_OF_WEEK) - 1)
            if ((daysMask and dayBit) != 0 && candidate.timeInMillis >= firstAllowed) {
                return candidate.timeInMillis
            }
        }
        return null
    }

    fun daysMaskForAllDays(): Int = 0x7F
}
