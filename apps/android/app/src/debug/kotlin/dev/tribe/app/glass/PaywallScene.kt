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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun PaywallScene(direction: Direction, dismiss: () -> Unit, changeDirection: () -> Unit) {
    var state by remember { mutableStateOf(PaywallState.READY) }
    val confirm = { state = state.confirm() }
    BoxWithConstraints(
        Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
        contentAlignment = Alignment.TopCenter,
    ) {
        val margin = if (maxWidth < 400.dp) 16.dp else 24.dp
        val compact = maxHeight < 700.dp
        Column(
            Modifier.widthIn(max = 488.dp).fillMaxWidth().verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight).padding(horizontal = margin, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (compact) 8.dp else 16.dp),
        ) {
            DesignButton(direction, changeDirection)
            Spacer(Modifier.weight(1f))
            Summary(direction, compact)
            when (state) {
                PaywallState.READY -> {
                    ConfirmationRail(direction, confirm)
                    Action(direction, R.string.paywall_confirm, confirm)
                    Action(direction, R.string.paywall_later, dismiss, primary = false)
                }
                PaywallState.CONFIRMED -> {
                    BasicText(
                        stringResource(R.string.paywall_result),
                        Modifier.fillMaxWidth().background(Glass.Deep, RoundedCornerShape(16.dp))
                            .padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite },
                        style = Glass.Body.copy(textAlign = TextAlign.Center),
                    )
                    Action(direction, R.string.paywall_reset, { state = state.reset() })
                    Action(direction, R.string.paywall_back, dismiss, primary = false)
                }
            }
            Spacer(Modifier.weight(1f))
        }
    }
}

@Composable
private fun Action(direction: Direction, label: Int, onClick: () -> Unit, primary: Boolean = true) {
    Box(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape)
            .background(if (primary) direction.action else Glass.Scrim)
            .border(1.dp, direction.rim, CircleShape)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 18.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            stringResource(label),
            style = Glass.Body.copy(
                color = if (primary) Glass.Deep else Glass.Star,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
            ),
        )
    }
}

@Composable
private fun Summary(direction: Direction, compact: Boolean) {
    val card = RoundedCornerShape(24.dp)
    Column(
        Modifier.fillMaxWidth().clip(card).background(Glass.Deep).border(1.dp, direction.rim, card),
    ) {
        Box(Modifier.fillMaxWidth().height(if (compact) 112.dp else 192.dp).episodeCover(direction))
        Column(Modifier.padding(horizontal = 18.dp, vertical = 12.dp)) {
            BasicText(stringResource(R.string.paywall_episode), style = Glass.Label.copy(color = direction.action))
            BasicText(stringResource(R.string.player_title), Modifier.semantics { heading() }, style = direction.display)
            BasicText(
                stringResource(R.string.paywall_price),
                Modifier.padding(top = 6.dp),
                style = Glass.Body.copy(fontWeight = FontWeight.SemiBold),
            )
            BasicText(stringResource(R.string.paywall_notice), style = Glass.Label)
        }
    }
}
