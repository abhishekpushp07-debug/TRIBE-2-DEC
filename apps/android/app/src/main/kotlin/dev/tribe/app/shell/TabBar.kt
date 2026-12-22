package dev.tribe.app.shell

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R
import dev.tribe.app.ui.Galaxy
import dev.tribe.app.ui.Text
import dev.tribe.app.ui.focusRing

/** The four tabs. The chosen one has a mark of its own beside its colour; with very large letters they take two rows. */
@Composable
internal fun TabBar(chosen: Tab, choose: (Tab) -> Unit) = FlowRow(
    Modifier.fillMaxWidth().background(Galaxy.scrim).selectableGroup(),
    horizontalArrangement = Arrangement.SpaceEvenly,
) {
    for (tab in Tab.entries) {
        val here = tab == chosen
        Column(
            Modifier
                .weight(1f)
                .focusRing(Galaxy.gap)
                .sizeIn(minHeight = Galaxy.touch)
                .selectable(here, role = Role.Tab) { choose(tab) }
                .padding(Galaxy.gap),
            Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
            Alignment.CenterHorizontally,
        ) {
            Box(Modifier.size(20.dp, 3.dp).background(if (here) Galaxy.action else Color.Transparent, Galaxy.pill))
            Text(tab.word(), style = Galaxy.label, color = if (here) Galaxy.star else Galaxy.muted, align = TextAlign.Center)
        }
    }
}

private fun Tab.word(): Int = when (this) {
    Tab.HOME -> R.string.shell_tab_home
    Tab.SWIPE -> R.string.shell_tab_swipe
    Tab.FOLLOWING -> R.string.shell_tab_following
    Tab.YOU -> R.string.shell_tab_you
}
