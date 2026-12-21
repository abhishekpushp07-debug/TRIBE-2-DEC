package dev.tribe.app.baselineprofile

import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.benchmark.macro.StartupMode
import androidx.benchmark.macro.StartupTimingMetric
import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.benchmark.macro.junit4.MacrobenchmarkRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Until
import java.util.regex.Pattern
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val TARGET = "dev.tribe.local"
private val emptyHome = Pattern.compile("Your space is ready|आपकी जगह तैयार है")

private fun MacrobenchmarkScope.openHome() {
    startActivityAndWait()
    val home = By.pkg(TARGET).text(emptyHome)
    assertTrue("Empty Home did not appear", device.wait(Until.hasObject(home), 5_000L))
}

@RunWith(AndroidJUnit4::class)
class HomeBaseline {
    @get:Rule val profile = BaselineProfileRule()

    @Test
    fun start() = profile.collect(packageName = TARGET, includeInStartupProfile = true) {
        pressHome()
        openHome()
    }
}

@RunWith(AndroidJUnit4::class)
class HomeStartup {
    @get:Rule val benchmark = MacrobenchmarkRule()

    @Test
    fun coldStart() = benchmark.measureRepeated(
        packageName = TARGET,
        metrics = listOf(StartupTimingMetric()),
        startupMode = StartupMode.COLD,
        iterations = 5,
        setupBlock = { pressHome() },
    ) { openHome() }
}
