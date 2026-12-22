package dev.tribe.app.shell

import dev.tribe.app.LinkRule
import dev.tribe.app.account.accountLinks
import dev.tribe.app.account.accountSettings
import dev.tribe.app.account.accountTables
import dev.tribe.app.cast.castLinks
import dev.tribe.app.cast.castSettings
import dev.tribe.app.cast.castTables
import dev.tribe.app.channel.channelLinks
import dev.tribe.app.channel.channelSettings
import dev.tribe.app.channel.channelTables
import dev.tribe.app.comments.commentsLinks
import dev.tribe.app.comments.commentsSettings
import dev.tribe.app.comments.commentsTables
import dev.tribe.app.drama.dramaLinks
import dev.tribe.app.drama.dramaSettings
import dev.tribe.app.drama.dramaTables
import dev.tribe.app.feed.feedLinks
import dev.tribe.app.feed.feedSettings
import dev.tribe.app.feed.feedTables
import dev.tribe.app.home.homeLinks
import dev.tribe.app.home.homeSettings
import dev.tribe.app.home.homeTables
import dev.tribe.app.library.libraryLinks
import dev.tribe.app.library.librarySettings
import dev.tribe.app.library.libraryTables
import dev.tribe.app.links.linksLinks
import dev.tribe.app.links.linksSettings
import dev.tribe.app.links.linksTables
import dev.tribe.app.offline.offlineLinks
import dev.tribe.app.offline.offlineSettings
import dev.tribe.app.offline.offlineTables
import dev.tribe.app.push.pushLinks
import dev.tribe.app.push.pushSettings
import dev.tribe.app.push.pushTables
import dev.tribe.app.safety.safetyLinks
import dev.tribe.app.safety.safetySettings
import dev.tribe.app.safety.safetyTables
import dev.tribe.app.search.searchLinks
import dev.tribe.app.search.searchSettings
import dev.tribe.app.search.searchTables
import dev.tribe.app.settings.settingsLinks
import dev.tribe.app.settings.settingsSettings
import dev.tribe.app.settings.settingsTables
import dev.tribe.app.social.socialLinks
import dev.tribe.app.social.socialSettings
import dev.tribe.app.social.socialTables
import dev.tribe.app.studio.studioLinks
import dev.tribe.app.studio.studioSettings
import dev.tribe.app.studio.studioTables
import dev.tribe.app.upload.uploadLinks
import dev.tribe.app.upload.uploadSettings
import dev.tribe.app.upload.uploadTables
import dev.tribe.app.net.netTables
import dev.tribe.app.ui.SettingsRow
import dev.tribe.app.watch.Tables
import dev.tribe.app.watch.watchTables

// What every folder brings, collected once. A folder adds to its own file and never to this one.

internal val TABLES: List<Tables> = listOf(
    watchTables,
    netTables,
    homeTables,
    feedTables,
    dramaTables,
    searchTables,
    channelTables,
    libraryTables,
    socialTables,
    commentsTables,
    accountTables,
    settingsTables,
    safetyTables,
    pushTables,
    linksTables,
    offlineTables,
    uploadTables,
    studioTables,
    castTables,
)

internal val SETTINGS: List<SettingsRow> = listOf(
    homeSettings,
    feedSettings,
    dramaSettings,
    searchSettings,
    channelSettings,
    librarySettings,
    socialSettings,
    commentsSettings,
    accountSettings,
    settingsSettings,
    safetySettings,
    pushSettings,
    linksSettings,
    offlineSettings,
    uploadSettings,
    studioSettings,
    castSettings,
).flatten()

internal val LINKS: List<LinkRule> = listOf(
    homeLinks,
    feedLinks,
    dramaLinks,
    searchLinks,
    channelLinks,
    libraryLinks,
    socialLinks,
    commentsLinks,
    accountLinks,
    settingsLinks,
    safetyLinks,
    pushLinks,
    linksLinks,
    offlineLinks,
    uploadLinks,
    studioLinks,
    castLinks,
).flatten()
