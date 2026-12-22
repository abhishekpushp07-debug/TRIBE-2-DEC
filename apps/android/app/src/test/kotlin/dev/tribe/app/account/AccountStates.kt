package dev.tribe.app.account

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val accountStates: List<Shown> = listOf(
    statesOf(Screen.SignIn) { NumberPage(it) },
    statesOf(Screen.Code) { CodePage(it) },
    statesOf(Screen.Pin) { PinPage(it) },
    statesOf(Screen.BirthDate) { BirthDatePage(it) },
    statesOf(Screen.Account) { AccountPage(it) },
    statesOf(Screen.Phones) { PhonesPage(it) },
    statesOf(Screen.SignOut) { SignOutPage(it) },
).flatten()
