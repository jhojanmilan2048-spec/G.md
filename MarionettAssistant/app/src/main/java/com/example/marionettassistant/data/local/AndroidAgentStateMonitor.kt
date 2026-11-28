package com.example.marionettassistant.data.local

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.PowerManager
import com.example.marionettassistant.domain.agent.AgentSelfState

/** Lee el estado del dispositivo al comienzo de cada turno, no mediante sondeo continuo. */
class AndroidAgentStateMonitor(context: Context) {
    private val appContext = context.applicationContext

    fun snapshot(localModelInstalled: Boolean): AgentSelfState {
        val connectivity = appContext.getSystemService(ConnectivityManager::class.java)
        val activeNetwork = connectivity?.activeNetwork
        val capabilities = if (connectivity != null && activeNetwork != null) {
            connectivity.getNetworkCapabilities(activeNetwork)
        } else null
        val online = capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

        val activityManager = appContext.getSystemService(ActivityManager::class.java)
        val memoryInfo = ActivityManager.MemoryInfo().also { info ->
            activityManager?.getMemoryInfo(info)
        }
        val batteryManager = appContext.getSystemService(BatteryManager::class.java)
        val batteryLevel = batteryManager
            ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            ?.takeIf { it in 0..100 }
            ?: readBatteryIntent()?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                ?.takeIf { it in 0..100 }
        val batteryStatus = batteryManager
            ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_STATUS)
            ?: readBatteryIntent()?.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
            ?: -1
        val powerManager = appContext.getSystemService(PowerManager::class.java)

        return AgentSelfState(
            isOnline = online,
            batteryLevel = batteryLevel,
            availableRamMb = memoryInfo.availMem / BYTES_PER_MB,
            totalRamMb = memoryInfo.totalMem / BYTES_PER_MB,
            memoryClassMb = activityManager?.memoryClass ?: 0,
            isLowMemory = memoryInfo.lowMemory || activityManager?.isLowRamDevice == true,
            isPowerSaveMode = powerManager?.isPowerSaveMode == true,
            isCharging = batteryStatus == BatteryManager.BATTERY_STATUS_CHARGING ||
                batteryStatus == BatteryManager.BATTERY_STATUS_FULL,
            localModelInstalled = localModelInstalled
        )
    }

    @Suppress("DEPRECATION")
    private fun readBatteryIntent(): Intent? = appContext.registerReceiver(
        null,
        IntentFilter(Intent.ACTION_BATTERY_CHANGED)
    )

    companion object {
        private const val BYTES_PER_MB = 1024L * 1024L
    }
}
