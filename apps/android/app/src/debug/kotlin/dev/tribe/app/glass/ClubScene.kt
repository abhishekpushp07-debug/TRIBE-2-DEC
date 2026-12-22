package dev.tribe.app.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R
import kotlinx.coroutines.delay

@Composable
internal fun ClubScene(direction: Direction, changeDirection: () -> Unit) {
    var state by remember { mutableStateOf(ClubState.OPEN) }
    LaunchedEffect(state) {
        if (state == ClubState.JOINING) {
            delay(240)
            state = state.complete()
        }
    }
    BoxWithConstraints(
        Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
    ) {
        val margin = if (maxWidth < 400.dp) 16.dp else 24.dp
        val coverHeight = if (maxHeight < 700.dp) 142.dp else 216.dp
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight).padding(horizontal = margin, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val change = stringResource(R.string.lesson_change, direction.label)
            Box(
                Modifier.heightIn(min = 48.dp).clip(CircleShape).background(Glass.Scrim)
                    .border(1.dp, direction.rim, CircleShape)
                    .clickable(role = Role.Button, onClick = changeDirection)
                    .clearAndSetSemantics { contentDescription = change }
                    .padding(horizontal = 20.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                BasicText(
                    stringResource(R.string.lesson_demo, direction.label),
                    style = Glass.Label.copy(textAlign = TextAlign.Center),
                )
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.fillMaxWidth().height(coverHeight).clubCover(direction))
            Tier(direction, state) { state = it }
            Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun Tier(direction: Direction, state: ClubState, update: (ClubState) -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth().clip(shape)
            .background(Glass.Scrim).background(direction.fill)
            .border(1.dp, direction.rim, shape).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column {
            BasicText(
                stringResource(R.string.club_tier),
                style = Glass.Label.copy(color = direction.action, fontWeight = FontWeight.Medium),
            )
            BasicText(
                stringResource(R.string.club_title),
                Modifier.semantics { heading() },
                style = direction.display,
            )
        }
        BasicText(stringResource(R.string.club_details), style = Glass.Body)
        Price()
        JoinButton(direction, state, update)
    }
}

@Composable
private fun Price() {
    Column(
        Modifier.fillMaxWidth().background(Glass.Deep, RoundedCornerShape(16.dp))
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        BasicText(
            stringResource(R.string.club_price),
            style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
        )
        BasicText(stringResource(R.string.club_notice), style = Glass.Label)
    }
}

@Composable
private fun JoinButton(direction: Direction, state: ClubState, update: (ClubState) -> Unit) {
    if (state == ClubState.JOINED) {
        BasicText(
            stringResource(R.string.club_joined),
            Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
            style = Glass.Body.copy(textAlign = TextAlign.Center),
        )
    }
    val label = when (state) {
        ClubState.OPEN -> R.string.club_join
        ClubState.JOINING -> R.string.club_joining
        ClubState.JOINED -> R.string.club_leave
    }
    val member = state == ClubState.JOINED
    Box(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(CircleShape)
            .background(if (member) Glass.Deep else direction.action)
            .clickable(enabled = state != ClubState.JOINING, role = Role.Button) {
                update(if (member) state.leave() else state.join())
            }.padding(12.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            stringResource(label),
            style = Glass.Body.copy(
                color = if (member) Glass.Star else Glass.Deep,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
            ),
        )
    }
}
