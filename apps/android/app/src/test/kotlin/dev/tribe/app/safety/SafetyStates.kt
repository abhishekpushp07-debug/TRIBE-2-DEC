package dev.tribe.app.safety

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val safetyStates: List<Shown> = listOf(
    statesOf(Screen.Report("drama", "d1")) { ReportPage(it) },
    statesOf(Screen.AgeStep("d1")) { AgeStepPage(it) },
    statesOf(Screen.ChildMode) { ChildModePage(it) },
    statesOf(Screen.PinLock) { PinLockPage(it) },
    statesOf(Screen.Blocked) { BlockedPage(it) },
    statesOf(Screen.Rules("terms")) { RulesPage(it) },
    statesOf(Screen.Complaint) { ComplaintPage(it) },
).flatten()
