package dev.tribe.app.design

import android.app.ActivityManager
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display

/** Use the OS low-RAM classification. A missing display or service has no verified live tier. */
internal fun phoneSignals(context: Context): DisplayHints? {
    val sdk = Build.VERSION.SDK_INT
    if (sdk < 31) return null
    val memory = context.getSystemService(ActivityManager::class.java) ?: return null
    val lowRam = memory.isLowRamDevice
    if (lowRam) return DisplayHints(sdk, lowRam, 0f)
    val displays = context.getSystemService(DisplayManager::class.java) ?: return null
    val panel = displays.getDisplay(Display.DEFAULT_DISPLAY) ?: return null
    return DisplayHints(sdk, lowRam, panel.refreshRate)
}
