package dev.tribe.app.glass

import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import dev.tribe.app.R
import java.util.Locale

/** Separate launcher for -PtribeCompare=true. No extras or account state. */
class CompareActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dark = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = dark, navigationBarStyle = dark)
        setContent { Comparison() }
    }
}

@Composable
internal fun Comparison() {
    val context = LocalContext.current
    val system = LocalConfiguration.current
    var language by remember {
        mutableStateOf(if (system.locales[0].language == "hi") "hi" else "en")
    }
    var direction by remember { mutableStateOf(Direction.ASTRA) }
    var showing by remember { mutableStateOf(false) }
    var club by remember { mutableStateOf(false) }
    BackHandler(enabled = club && !showing) { club = false }
    val localized = remember(context, system, language) {
        val config = Configuration(system)
        config.setLocale(Locale.forLanguageTag(language))
        context.createConfigurationContext(config)
    }
    CompositionLocalProvider(
        LocalContext provides localized,
        LocalConfiguration provides localized.resources.configuration,
    ) {
        if (club) {
            ClubScene(direction) { showing = true }
        } else {
            ClassScene(direction) { showing = true }
        }
        if (showing) {
            DesignPicker(
                selected = direction,
                club = club,
                switchScene = { club = !club },
                select = { direction = it },
                toggle = { language = if (language == "hi") "en" else "hi" },
                dismiss = { showing = false },
            )
        }
    }
}

@Composable
internal fun DesignPicker(
    selected: Direction,
    club: Boolean,
    switchScene: () -> Unit,
    select: (Direction) -> Unit,
    toggle: () -> Unit,
    dismiss: () -> Unit,
) {
    Dialog(onDismissRequest = dismiss) {
        val card = RoundedCornerShape(24.dp)
        Column(
            Modifier.fillMaxWidth().clip(card).background(Glass.Deep)
                .border(1.dp, selected.rim, card).verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            BasicText(
                stringResource(R.string.comparison_title),
                Modifier.semantics { heading() },
                style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
            )
            MenuButton(stringResource(if (club) R.string.club_lesson else R.string.club_open), selected) {
                switchScene()
                dismiss()
            }
            MenuButton(stringResource(R.string.comparison_locale), selected) {
                toggle()
                dismiss()
            }
            Column(Modifier.selectableGroup()) {
                Direction.entries.forEach { option ->
                    val current = option == selected
                    Row(
                        Modifier.fillMaxWidth().sizeIn(minHeight = 48.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(if (current) selected.fill else Glass.Deep)
                            .selectable(selected = current, role = Role.RadioButton) {
                                select(option)
                                dismiss()
                            }.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            Modifier.size(22.dp).clip(CircleShape).galaxy(option)
                                .border(if (current) 3.dp else 1.dp, if (current) selected.action else Glass.Muted, CircleShape),
                        )
                        BasicText(option.label, style = Glass.Body)
                    }
                }
            }
            MenuButton(stringResource(R.string.comparison_close), selected, dismiss)
        }
    }
}

@Composable
private fun MenuButton(text: String, selected: Direction, action: () -> Unit) {
    Box(
        Modifier.fillMaxWidth().sizeIn(minHeight = 48.dp).clip(CircleShape)
            .clickable(role = Role.Button, onClick = action).padding(8.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(text, style = Glass.Body.copy(color = selected.action))
    }
}
