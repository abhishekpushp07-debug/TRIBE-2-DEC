package dev.tribe.app.library

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val libraryStates: List<Shown> = listOf(
    statesOf(Screen.You) { LibraryPage(it) },
    statesOf(Screen.History) { HistoryPage(it) },
    statesOf(Screen.MyList) { MyListPage(it) },
    statesOf(Screen.Liked) { LikedPage(it) },
    statesOf(Screen.Playlists) { PlaylistsPage(it) },
    statesOf(Screen.Playlist("d1")) { PlaylistPage(it) },
    statesOf(Screen.Downloads) { DownloadsPage(it) },
).flatten()
