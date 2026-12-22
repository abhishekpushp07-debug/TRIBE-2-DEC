package dev.tribe.app.glass

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun MiniPlayer(direction: Direction, state: PlayerState, open: () -> Unit, dismiss: () -> Unit) {
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(Glass.Scrim)
            .background(direction.fill).border(1.dp, direction.rim, shape).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.weight(1f).heightIn(min = 48.dp).clickable(role = Role.Button, onClick = open),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (LocalDensity.current.fontScale <= 1.3f) {
                Box(Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).episodeCover(direction))
            }
            Column {
                BasicText(stringResource(R.string.mini_open), style = Glass.Body)
                BasicText(
                    stringResource(R.string.mini_paused, state.seconds, state.speed.factor),
                    style = Glass.Label,
                )
            }
        }
        val close = stringResource(R.string.mini_dismiss)
        Canvas(
            Modifier.size(48.dp).clip(CircleShape).background(Glass.Deep)
                .clickable(role = Role.Button, onClick = dismiss)
                .semantics { contentDescription = close }.padding(16.dp),
        ) {
            val line = 2.dp.toPx()
            drawLine(direction.action, Offset.Zero, Offset(size.width, size.height), line, StrokeCap.Round)
            drawLine(direction.action, Offset(size.width, 0f), Offset(0f, size.height), line, StrokeCap.Round)
        }
    }
}
