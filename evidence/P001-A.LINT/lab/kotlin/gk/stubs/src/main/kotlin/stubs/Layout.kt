package androidx.compose.foundation.layout

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable fun Column(modifier: Modifier = Modifier, content: @Composable () -> Unit) { content() }
@Composable fun Row(modifier: Modifier = Modifier, content: @Composable () -> Unit) { content() }
@Composable fun Box(modifier: Modifier = Modifier, content: @Composable () -> Unit) { content() }
