package dev.tribe.app

import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.ReportDrawnWhen
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.edit
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.tribe.app.shell.Home
import dev.tribe.app.shell.PhoneStore
import dev.tribe.app.shell.ScreenState
import dev.tribe.app.shell.displayOption
import dev.tribe.app.shell.offlineStatus
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private fun String?.supportedLanguage() = this?.takeIf { it == "hi" || it == "en" }

class MainActivity : ComponentActivity() {
    private companion object {
        // Keep file access ordered across activity replacements. Edits hold no activity.
        val languageIO = Dispatchers.IO.limitedParallelism(1)
        val languageEdits = CoroutineScope(SupervisorJob() + languageIO)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dark = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = dark, navigationBarStyle = dark)
        setContent { Tribe() }
    }

    @Composable
    private fun Tribe() {
        val network = remember { offlineStatus(applicationContext) }
        val offline by network.collectAsStateWithLifecycle(initialValue = false)
        val settings = remember { displayOption { getPreferences(MODE_PRIVATE) } }
        var choice by rememberSaveable { mutableStateOf<String?>(null) }
        var attempt by remember { mutableIntStateOf(0) }
        var state by remember { mutableStateOf<ScreenState<String>>(ScreenState.Loading) }

        LaunchedEffect(Unit) {
            val saved = withContext(languageIO) {
                displayOption {
                    val language = if (settings == null) null else settings.all["language"] as? String
                    language.supportedLanguage()
                }
            }
            if (choice == null) choice = saved
        }

        LaunchedEffect(attempt) {
            state = ScreenState.Loading
            state = try {
                withContext(Dispatchers.IO) {
                    PhoneStore.update(applicationContext)
                    Unit
                }
                // Opening the local record grants no account access.
                ScreenState.Empty
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                ScreenState.Failed { attempt++ }
            }
        }

        ReportDrawnWhen { state is ScreenState.Empty || state is ScreenState.Ready }

        val system = LocalConfiguration.current
        val localized = remember(system, choice) {
            val config = Configuration(system)
            choice.supportedLanguage()?.let { config.setLocale(Locale.forLanguageTag(it)) }
            createConfigurationContext(config)
        }
        val config = localized.resources.configuration
        CompositionLocalProvider(LocalContext provides localized, LocalConfiguration provides config) {
            Home(state, offline, choice.supportedLanguage()) { next ->
                // null clears the preference. An empty choice also wins over a late read.
                choice = next.orEmpty()
                languageEdits.launch {
                    displayOption { settings?.edit { putString("language", next) } }
                }
            }
        }
    }
}
