package dev.tribe.app.glass

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun DesignButton(direction: Direction, changeDirection: () -> Unit) {
    val description = stringResource(R.string.lesson_change, direction.label)
    Box(
        Modifier.sizeIn(minWidth = 48.dp, minHeight = 48.dp)
            .clip(CircleShape).background(Glass.Scrim).border(1.dp, direction.rim, CircleShape)
            .clickable(role = Role.Button, onClick = changeDirection)
            .clearAndSetSemantics { contentDescription = description }
            .padding(horizontal = 20.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            stringResource(R.string.lesson_demo, direction.label),
            style = Glass.Label.copy(textAlign = TextAlign.Center),
        )
    }
}
