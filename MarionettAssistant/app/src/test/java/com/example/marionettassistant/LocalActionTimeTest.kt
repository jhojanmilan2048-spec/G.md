package com.example.marionettassistant

import com.example.marionettassistant.service.LocalActionTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class LocalActionTimeTest {
    @Test
    fun routineUsesTheNextLocalOccurrenceForSelectedDay() {
        val now = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 8)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val dayMask = 1 shl (now.get(Calendar.DAY_OF_WEEK) - 1)
        val expected = (now.clone() as Calendar).apply {
            set(Calendar.HOUR_OF_DAY, 8)
            set(Calendar.MINUTE, 30)
        }

        val actual = LocalActionTime.nextRoutineOccurrence(
            nowMillis = now.timeInMillis,
            hourOfDay = 8,
            minute = 30,
            daysMask = dayMask
        )

        assertEquals(expected.timeInMillis, actual)
    }

    @Test
    fun routineSkipsPastTimeAndWaitsForNextSelectedWeekday() {
        val now = Calendar.getInstance().apply {
            clear()
            set(2026, Calendar.JANUARY, 1, 12, 0, 0)
        }
        val dayMask = 1 shl (now.get(Calendar.DAY_OF_WEEK) - 1)
        val expected = (now.clone() as Calendar).apply {
            add(Calendar.DAY_OF_YEAR, 7)
            set(Calendar.HOUR_OF_DAY, 11)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }

        val actual = LocalActionTime.nextRoutineOccurrence(
            nowMillis = now.timeInMillis,
            hourOfDay = 11,
            minute = 0,
            daysMask = dayMask
        )

        assertEquals(expected.timeInMillis, actual)
    }

    @Test
    fun allDaysMaskUsesSevenBitsAndRejectsInvalidSchedules() {
        assertEquals(0x7F, LocalActionTime.daysMaskForAllDays())
        assertNull(LocalActionTime.nextRoutineOccurrence(System.currentTimeMillis(), 24, 0, 1))
        assertNull(LocalActionTime.nextRoutineOccurrence(System.currentTimeMillis(), 9, 60, 1))
        assertNull(LocalActionTime.nextRoutineOccurrence(System.currentTimeMillis(), 9, 0, 0))
        assertTrue(LocalActionTime.nextRoutineOccurrence(System.currentTimeMillis(), 9, 0, 0x7F) != null)
    }
}
