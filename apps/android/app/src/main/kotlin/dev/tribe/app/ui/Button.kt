package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign

/** A button with a word on it. [strong]: the one thing to do on this page. */
@Composable
internal fun Button(@StringRes text: Int, modifier: Modifier = Modifier, strong: Boolean = false, act: () -> Unit) {
    val fill = if (strong) Galaxy.action else Galaxy.scrim
    Box(
        modifier
            .focusRing()
            .sizeIn(minWidth = Galaxy.touch, minHeight = Galaxy.touch)
            .clip(Galaxy.pill)
            .background(fill)
            .border(Galaxy.hairline, if (strong) fill else Galaxy.line, Galaxy.pill)
            .clickable(role = Role.Button, onClick = act)
            .padding(horizontal = Galaxy.wide, vertical = Galaxy.gap),
        contentAlignment = Alignment.Center,
    ) {
        val ink = if (strong) Galaxy.void else Galaxy.star
        Text(stringResource(text), color = ink, align = TextAlign.Center)
    }
}
