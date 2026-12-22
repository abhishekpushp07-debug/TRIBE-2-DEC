package dev.tribe.app

import androidx.compose.runtime.staticCompositionLocalOf

/** The long-lived objects of the app, for a page that makes its state holder. */
internal val LocalGraph = staticCompositionLocalOf<Graph> { error("A page is drawn inside the shell or by AppRule") }

/** The way to other places. */
internal val LocalNav = staticCompositionLocalOf<Nav> { error("A page is drawn inside the shell or by AppRule") }
