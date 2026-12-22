package dev.tribe.app.glass

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

@Composable
internal fun FeedScene(
    direction: Direction,
    state: FeedState,
    update: (FeedState) -> Unit,
    openLesson: () -> Unit,
    openEpisode: () -> Unit,
    openClub: () -> Unit,
    changeDirection: () -> Unit,
    snapshot: PlayerState?,
    dismiss: () -> Unit,
) {
    BoxWithConstraints(
        Modifier.fillMaxSize().galaxy(direction).windowInsetsPadding(WindowInsets.safeDrawing),
    ) {
        val margin = if (maxWidth < 400.dp) 16.dp else 24.dp
        val compact = maxHeight < 700.dp
        val stackLike = maxWidth < 300.dp * LocalDensity.current.fontScale
        val changeLike: (Boolean) -> Unit = { update(state.copy(episodeLiked = it)) }
        val corner = RoundedCornerShape(24.dp)
        val card = Modifier.fillMaxWidth().clip(corner).background(Glass.Scrim)
            .background(direction.fill).border(1.dp, direction.rim, corner)
        val art = Modifier.size(if (compact) 74.dp else 100.dp)
        val rows: LazyListScope.() -> Unit = {
            item { DesignButton(direction, changeDirection) }
            item { FeedTabs(direction, state.tab) { update(state.copy(tab = it)) } }
            items(state.tab.items, key = { it.name }) { entry ->
                when (entry) {
                    FeedItem.LESSON -> {
                        val lesson = Lesson()
                        FeedRow(
                            card.clickable(role = Role.Button, onClick = openLesson),
                            art.recordCover(direction),
                            stringResource(R.string.lesson_title),
                            stringResource(R.string.lesson_progress, lesson.completed, lesson.total),
                        )
                    }
                    FeedItem.CLUB -> FeedRow(
                        card.clickable(role = Role.Button, onClick = openClub),
                        art.clubCover(direction),
                        stringResource(R.string.club_title),
                        stringResource(R.string.club_tier),
                    )
                    FeedItem.EPISODE -> Column(card.clickable(role = Role.Button, onClick = openEpisode)) {
                        Box(
                            Modifier.fillMaxWidth().height(if (compact) 128.dp else 214.dp)
                                .episodeCover(direction),
                        )
                        Row(
                            Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Column(Modifier.weight(1f)) {
                                BasicText(stringResource(R.string.feed_episode), style = Glass.Label)
                                BasicText(stringResource(R.string.player_title), style = direction.display)
                                if (stackLike) EpisodeLike(state, changeLike)
                            }
                            if (!stackLike) EpisodeLike(state, changeLike)
                        }
                    }
                }
            }
        }
        Column(Modifier.fillMaxSize()) {
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = margin, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(if (compact) 12.dp else 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                content = rows,
            )
            if (snapshot != null) {
                Box(Modifier.padding(horizontal = margin, vertical = 8.dp)) {
                    MiniPlayer(direction, snapshot, openEpisode, dismiss)
                }
            }
        }
    }
}

@Composable
private fun FeedRow(modifier: Modifier, cover: Modifier, title: String, detail: String) {
    Row(
        modifier.padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(cover)
        Column(Modifier.weight(1f)) {
            BasicText(title, style = Glass.Body.copy(fontWeight = FontWeight.SemiBold))
            BasicText(detail, style = Glass.Label)
        }
    }
}

@Composable
private fun FeedTabs(direction: Direction, tab: FeedTab, select: (FeedTab) -> Unit) {
    val position by animateFloatAsState(tab.ordinal.toFloat(), tween(240))
    Box(
        Modifier.fillMaxWidth().clip(CircleShape).background(Glass.Scrim)
            .border(1.dp, direction.rim, CircleShape).padding(4.dp),
    ) {
        Box(Modifier.matchParentSize()) {
            Box(
                Modifier.fillMaxHeight().fillMaxWidth(0.5f)
                    .graphicsLayer { translationX = size.width * position }
                    .background(direction.fill, CircleShape).border(1.dp, direction.action, CircleShape),
            )
        }
        Row(Modifier.selectableGroup()) {
            FeedTab.entries.forEach { choice ->
                val active = tab == choice
                val label = when (choice) {
                    FeedTab.FOR_YOU -> R.string.feed_for_you
                    FeedTab.LATEST -> R.string.feed_latest
                }
                Box(
                    Modifier.weight(1f).heightIn(min = 48.dp).clip(CircleShape)
                        .selectable(selected = active, role = Role.Tab) { select(choice) }.padding(8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(
                        stringResource(label),
                        style = Glass.Body.copy(
                            color = if (active) Glass.Star else Glass.Muted,
                            textAlign = TextAlign.Center,
                        ),
                    )
                }
            }
        }
    }
}

@Composable
private fun EpisodeLike(state: FeedState, change: (Boolean) -> Unit) {
    val description = stringResource(R.string.feed_like, state.episodeLikes)
    val liked = state.episodeLiked
    Row(
        Modifier.heightIn(min = 48.dp).clip(CircleShape).background(Glass.Deep)
            .toggleable(value = liked, role = Role.Checkbox, onValueChange = change)
            .clearAndSetSemantics { contentDescription = description }.padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            Modifier.size(20.dp).drawWithCache {
                val s = size.width
                val heart = Path().apply {
                    moveTo(s * 0.5f, s * 0.9f)
                    cubicTo(-s * 0.38f, s * 0.28f, s * 0.28f, -s * 0.12f, s * 0.5f, s * 0.28f)
                    cubicTo(s * 0.72f, -s * 0.12f, s * 1.38f, s * 0.28f, s * 0.5f, s * 0.9f)
                    close()
                }
                val style = if (liked) Fill else Stroke(1.6.dp.toPx())
                onDrawBehind { drawPath(heart, if (liked) Glass.Warm else Glass.Star, style = style) }
            },
        )
        AnimatedContent(
            targetState = state.episodeLikes,
            transitionSpec = {
                val step = if (targetState > initialState) 1 else -1
                slideInVertically(tween(180)) { it * step } togetherWith
                    slideOutVertically(tween(180)) { -it * step }
            },
        ) { count ->
            BasicText(stringResource(R.string.feed_count, count), style = Glass.Body)
        }
    }
}
