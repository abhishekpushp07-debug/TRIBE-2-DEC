package dev.tribe.app.shell

import android.content.Context
import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.core.content.edit
import dev.tribe.app.displayOption
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** The languages of the app. */
internal val LANGUAGES = listOf("hi", "en")

/** The language chosen inside the app; null follows the phone. Kept on the phone, read and written off the main thread. */
internal class Language(context: Context, private val scope: CoroutineScope) {
    private val app = context.applicationContext
    private val disk = Dispatchers.IO.limitedParallelism(1)
    private val chosen = MutableStateFlow<String?>(null)
    private var touched = false
    val choice: StateFlow<String?> = chosen.asStateFlow()

    /** The kept choice shows as soon as it is read; a choice made meanwhile wins. */
    fun load() {
        scope.launch(disk) {
            val kept = displayOption { file().all[KEY] as? String }.takeIf { it in LANGUAGES }
            scope.launch { if (!touched) chosen.value = kept }
        }
    }

    fun choose(language: String?) {
        touched = true
        chosen.value = language.takeIf { it in LANGUAGES }
        scope.launch(disk) { displayOption { file().edit { putString(KEY, chosen.value) } } }
    }

    private fun file() = app.getSharedPreferences("language", Context.MODE_PRIVATE)

    private companion object {
        const val KEY = "language"
    }
}

/**
 * Draws [content] in [language]. Only the words and the configuration change: the activity stays the owner of the screen,
 * so sharing, screen protection, the small window and the running video do not notice.
 */
@Composable
internal fun InLanguage(language: String?, content: @Composable () -> Unit) {
    val owner = LocalContext.current
    val phone = LocalConfiguration.current
    val words = remember(owner, phone, language) {
        val wanted = Configuration(phone)
        if (language != null) wanted.setLocale(Locale.forLanguageTag(language))
        owner.createConfigurationContext(wanted).resources
    }
    CompositionLocalProvider(
        LocalConfiguration provides words.configuration,
        LocalResources provides words,
        content = content,
    )
}
