package dev.tribe.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import dev.tribe.app.R

/**
 * The one bottom sheet, drawn in the window of the app, so it has the app's language and the video goes on above it. A tap
 * beside it, Back and the reader's own gesture [close] it. [height] is told in pixels.
 */
@Composable
internal fun Sheet(
    @StringRes title: Int,
    close: () -> Unit,
    height: (Int) -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    val name = stringResource(title)
    val beside = stringResource(R.string.ui_sheet_close)
    val most = with(LocalWindowInfo.current) { containerDpSize.height } * 0.7f
    Box(Modifier.fillMaxSize(), Alignment.BottomCenter) {
        Box(
            Modifier.fillMaxSize().pointerInput(close) { detectTapGestures { close() } }
                .semantics { onClick(beside) { close(); true } },
        )
        Column(
            Modifier
                .onSizeChanged { height(it.height) }
                .widthIn(max = Galaxy.readable)
                .fillMaxWidth()
                .heightIn(max = most)
                .background(Galaxy.deep, Galaxy.sheet)
                .border(Galaxy.hairline, Galaxy.rim, Galaxy.sheet)
                .pointerInput(Unit) { detectTapGestures {} }
                .semantics {
                    paneTitle = name
                    dismiss { close(); true }
                }
                .navigationBarsPadding()
                .padding(Galaxy.space),
            Arrangement.spacedBy(Galaxy.space),
        ) {
            Heading(name)
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp), content = content)
        }
    }
}
