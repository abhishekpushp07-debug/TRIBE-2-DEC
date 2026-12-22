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
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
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
    val view = LocalView.current
    val context = LocalContext.current
    val system = LocalConfiguration.current
    var language by remember {
        mutableStateOf(if (system.locales[0].language == "hi") "hi" else "en")
    }
    var direction by remember { mutableStateOf(Direction.ASTRA) }
    var showing by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf(SceneHistory()) }
    var feed by remember { mutableStateOf(FeedState()) }
    val choose = { showing = true }
    val back = { history = history.back() }
    BackHandler(enabled = history.canGoBack && !showing, onBack = back)
    val localized = remember(context, system, language) {
        val config = Configuration(system)
        config.setLocale(Locale.forLanguageTag(language))
        context.createConfigurationContext(config)
    }
    CompositionLocalProvider(
        LocalContext provides localized,
        LocalConfiguration provides localized.resources.configuration,
        // A dialog has its own window context. Keep the chosen language for stringResource.
        LocalResources provides localized.resources,
    ) {
        val title = stringResource(history.current.label)
        Box(Modifier.semantics { paneTitle = title }, propagateMinConstraints = true) {
            when (history.current) {
                Scene.CLASS -> ClassScene(direction) { choose() }
                Scene.CLUB -> ClubScene(direction) { choose() }
                Scene.PLAYER -> PlayerScene(direction, history.snapshot ?: PlayerState(), choose) {
                    history = history.minimize(it)
                }
                Scene.PAYWALL -> PaywallScene(direction, back, choose)
                Scene.FEED -> FeedScene(
                    direction = direction,
                    state = feed,
                    update = {
                        if (feed != it) view.signal(Feedback.SELECTION)
                        feed = it
                    },
                    openLesson = { history = history.open(Scene.CLASS) },
                    openEpisode = { history = history.open(Scene.PLAYER) },
                    openClub = { history = history.open(Scene.CLUB) },
                    changeDirection = choose,
                    snapshot = history.snapshot,
                    dismiss = { history = history.dismiss() },
                )
            }
        }
        if (showing) {
            DesignPicker(
                selected = direction,
                currentScene = history.current,
                switchScene = { history = history.open(it) },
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
    currentScene: Scene,
    switchScene: (Scene) -> Unit,
    select: (Direction) -> Unit,
    toggle: () -> Unit,
    dismiss: () -> Unit,
) {
    var guide by remember { mutableStateOf(false) }
    if (guide) {
        DesignGuide(selected) { guide = false }
        return
    }
    Dialog(onDismissRequest = dismiss) {
        val card = RoundedCornerShape(24.dp)
        var screens by remember { mutableStateOf(false) }
        Column(
            Modifier.widthIn(max = 440.dp).fillMaxWidth().clip(card).background(Glass.Deep)
                .border(1.dp, selected.rim, card).padding(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                BasicText(
                    stringResource(if (screens) R.string.scenes_choose else R.string.comparison_title),
                    Modifier.weight(1f).padding(start = 8.dp).semantics { heading() },
                    style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
                )
                MenuButton(stringResource(R.string.comparison_close), selected, dismiss, Modifier.weight(0.72f))
            }
            if (screens) {
                ScreenList(currentScene, selected, { screens = false }) {
                    switchScene(it)
                    dismiss()
                }
            } else {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    MenuButton(stringResource(R.string.scenes_choose), selected, { screens = true })
                    MenuButton(stringResource(R.string.comparison_locale), selected, {
                        toggle()
                        dismiss()
                    })
                    MenuButton(stringResource(R.string.guide_title), selected, { guide = true })
                    DesignList(selected) {
                        select(it)
                        dismiss()
                    }
                }
            }
        }
    }
}

private val Scene.label: Int
    get() = when (this) {
        Scene.CLASS -> R.string.scenes_class
        Scene.CLUB -> R.string.scenes_club
        Scene.FEED -> R.string.scenes_feed
        Scene.PLAYER -> R.string.scenes_player
        Scene.PAYWALL -> R.string.scenes_paywall
    }

@Composable
private fun ScreenList(current: Scene, selected: Direction, designs: () -> Unit, open: (Scene) -> Unit) {
    Column(Modifier.verticalScroll(rememberScrollState())) {
        MenuButton(stringResource(R.string.scenes_designs), selected, designs)
        Column(Modifier.selectableGroup()) {
            val shape = RoundedCornerShape(16.dp)
            Scene.entries.forEach { scene ->
                val active = scene == current
                BasicText(
                    stringResource(scene.label),
                    Modifier.fillMaxWidth().sizeIn(minHeight = 48.dp)
                        .background(if (active) selected.fill else Glass.Deep, shape)
                        .then(if (active) Modifier.border(2.dp, selected.action, shape) else Modifier)
                        .selectable(selected = active, role = Role.RadioButton) { open(scene) }
                        .padding(12.dp),
                    style = Glass.Body,
                )
            }
        }
    }
}

@Composable
private fun DesignList(selected: Direction, select: (Direction) -> Unit) {
    Column(Modifier.selectableGroup()) {
        Direction.entries.forEach { option ->
            val current = option == selected
            Row(
                Modifier.fillMaxWidth().sizeIn(minHeight = 48.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(if (current) selected.fill else Glass.Deep)
                    .selectable(selected = current, role = Role.RadioButton) {
                        select(option)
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
}

@Composable
private fun MenuButton(text: String, selected: Direction, action: () -> Unit, modifier: Modifier = Modifier.fillMaxWidth()) {
    Box(
        modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp).clip(CircleShape)
            .clickable(role = Role.Button, onClick = action).padding(8.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(text, style = Glass.Body.copy(color = selected.action))
    }
}
