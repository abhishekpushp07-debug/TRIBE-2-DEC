package dev.tribe.app.kit

import dev.tribe.app.account.accountStates
import dev.tribe.app.cast.castStates
import dev.tribe.app.channel.channelStates
import dev.tribe.app.comments.commentsStates
import dev.tribe.app.drama.dramaStates
import dev.tribe.app.feed.feedStates
import dev.tribe.app.home.homeStates
import dev.tribe.app.library.libraryStates
import dev.tribe.app.links.linksStates
import dev.tribe.app.offline.offlineStates
import dev.tribe.app.push.pushStates
import dev.tribe.app.safety.safetyStates
import dev.tribe.app.search.searchStates
import dev.tribe.app.settings.settingsStates
import dev.tribe.app.social.socialStates
import dev.tribe.app.studio.studioStates
import dev.tribe.app.upload.uploadStates

/** Every screen of the app in every state, collected once. A folder adds to its own `…States.kt` and never to this file. */
internal val ALL_SCREENS: List<Shown> = listOf(
    homeStates,
    feedStates,
    dramaStates,
    searchStates,
    channelStates,
    libraryStates,
    socialStates,
    commentsStates,
    accountStates,
    settingsStates,
    safetyStates,
    pushStates,
    linksStates,
    offlineStates,
    uploadStates,
    studioStates,
    castStates,
).flatten()
