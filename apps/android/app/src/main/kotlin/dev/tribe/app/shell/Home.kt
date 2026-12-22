package dev.tribe.app.shell

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.tribe.app.R

@Composable
internal fun Home(
    state: ScreenState<String>,
    offline: Boolean,
    language: String?,
    choose: (String?) -> Unit,
) {
    var settings by rememberSaveable { mutableStateOf(false) }
    val opener = remember { FocusRequester() }
    val input = LocalInputModeManager.current
    var wasOpen by remember { mutableStateOf(false) }
    LaunchedEffect(settings) {
        if (wasOpen && !settings && input.inputMode == InputMode.Keyboard) {
            opener.requestFocus()
        }
        wasOpen = settings
    }
    BackHandler(settings) { settings = false }
    BoxWithConstraints(
        Modifier.fillMaxSize().nightSky().windowInsetsPadding(WindowInsets.safeDrawing),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight)
                .padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Let the control wrap as a unit when a large label no longer fits.
            FlowRow(
                modifier = Modifier.widthIn(max = 560.dp).fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                BasicText(
                    text = stringResource(R.string.app_name),
                    modifier = Modifier.padding(end = 12.dp),
                    style = TextStyle(color = Galaxy.Star, fontSize = 26.sp, lineHeight = 39.sp, fontWeight = FontWeight.Bold),
                )
                if (!settings) {
                    val shortcut = stringResource(R.string.language_target)
                    Box(Modifier.padding(end = 8.dp)) {
                        Action(
                            label = stringResource(R.string.other_language),
                            description = stringResource(R.string.change_language),
                            onClick = { choose(shortcut) },
                        )
                    }
                }
                Action(
                    label = stringResource(if (settings) R.string.back else R.string.settings),
                    modifier = Modifier.focusRequester(opener),
                    onClick = { settings = !settings },
                )
            }
            if (offline) {
                BasicText(
                    text = stringResource(R.string.offline),
                    modifier = Modifier
                        .padding(top = 12.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                    style = TextStyle(color = Galaxy.Star, fontSize = 16.sp, lineHeight = 24.sp, textAlign = TextAlign.Center),
                )
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.padding(vertical = 32.dp)) {
                Panel {
                    if (settings) {
                        LanguageSettings(language) { next ->
                            settings = false
                            choose(next)
                        }
                    } else HomePanel(state)
                }
            }
            Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun Panel(content: @Composable () -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier = Modifier
            .widthIn(max = 400.dp)
            .fillMaxWidth()
            .background(Galaxy.Deep.copy(alpha = 0.85f), shape)
            .background(Galaxy.Glass, shape)
            .border(1.dp, Galaxy.Rim, shape)
            .padding(24.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = { content() },
    )
}

@Composable
private fun HomePanel(state: ScreenState<String>) {
    when (state) {
        ScreenState.Loading -> Title(stringResource(R.string.loading))
        ScreenState.Empty -> {
            Orbit()
            Title(stringResource(R.string.empty))
            Detail(stringResource(R.string.empty_detail))
        }
        is ScreenState.Ready -> {
            Title(stringResource(R.string.ready))
            Detail(state.data)
        }
        is ScreenState.Failed -> {
            Title(stringResource(state.text))
            state.retry?.let { Action(stringResource(R.string.retry), onClick = it) }
        }
        ScreenState.AccessChanged -> Title(stringResource(R.string.access_changed))
    }
}

@Composable
private fun Title(text: String) {
    BasicText(
        text = text,
        modifier = Modifier.semantics { heading() },
        style = TextStyle(
            color = Galaxy.Star,
            fontSize = 26.sp,
            lineHeight = 39.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
        ),
    )
}

@Composable
private fun Detail(text: String) {
    BasicText(
        text = text,
        style = TextStyle(color = Galaxy.Muted, fontSize = 16.sp, lineHeight = 26.sp, textAlign = TextAlign.Center),
    )
}

@Composable
private fun Action(
    label: String,
    modifier: Modifier = Modifier,
    description: String = label,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .sizeIn(minWidth = 48.dp, minHeight = 48.dp)
            .focusOutline()
            .clip(CircleShape)
            .background(Galaxy.Deep)
            .background(Galaxy.Glass)
            .border(1.dp, Galaxy.Cloud, CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics { contentDescription = description }
            .padding(horizontal = 18.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            text = label,
            style = TextStyle(color = Galaxy.Star, fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center),
        )
    }
}
