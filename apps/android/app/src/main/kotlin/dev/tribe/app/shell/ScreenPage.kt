package dev.tribe.app.shell

import androidx.compose.runtime.Composable
import dev.tribe.app.Screen
import dev.tribe.app.account.AccountScreen
import dev.tribe.app.account.BirthDateScreen
import dev.tribe.app.account.CodeScreen
import dev.tribe.app.account.NumberScreen
import dev.tribe.app.account.PhonesScreen
import dev.tribe.app.account.PinScreen
import dev.tribe.app.account.SignOutScreen
import dev.tribe.app.cast.CastScreen
import dev.tribe.app.channel.ChannelScreen
import dev.tribe.app.comments.CommentsScreen
import dev.tribe.app.drama.DramaScreen
import dev.tribe.app.feed.FirstChoicesScreen
import dev.tribe.app.feed.FollowingScreen
import dev.tribe.app.feed.SwipeScreen
import dev.tribe.app.home.HomeScreen
import dev.tribe.app.home.ShelfScreen
import dev.tribe.app.library.DownloadsScreen
import dev.tribe.app.library.HistoryScreen
import dev.tribe.app.library.LibraryScreen
import dev.tribe.app.library.LikedScreen
import dev.tribe.app.library.MyListScreen
import dev.tribe.app.library.PlaylistScreen
import dev.tribe.app.library.PlaylistsScreen
import dev.tribe.app.links.LinkScreen
import dev.tribe.app.offline.DownloadScreen
import dev.tribe.app.push.AlertChoicesScreen
import dev.tribe.app.push.InboxScreen
import dev.tribe.app.safety.AgeStepScreen
import dev.tribe.app.safety.BlockedScreen
import dev.tribe.app.safety.ChildModeScreen
import dev.tribe.app.safety.ComplaintScreen
import dev.tribe.app.safety.PinLockScreen
import dev.tribe.app.safety.ReportScreen
import dev.tribe.app.safety.RulesScreen
import dev.tribe.app.search.SearchScreen
import dev.tribe.app.settings.LanguageScreen
import dev.tribe.app.settings.PlaySettingsScreen
import dev.tribe.app.settings.SettingsScreen
import dev.tribe.app.settings.StoreRoomScreen
import dev.tribe.app.social.FollowsScreen
import dev.tribe.app.social.PremiereScreen
import dev.tribe.app.studio.BulkPickScreen
import dev.tribe.app.studio.CaptionEditorScreen
import dev.tribe.app.studio.ChannelFormScreen
import dev.tribe.app.studio.CodesScreen
import dev.tribe.app.studio.CoverScreen
import dev.tribe.app.studio.CurveScreen
import dev.tribe.app.studio.DramaFormScreen
import dev.tribe.app.studio.EpisodeListScreen
import dev.tribe.app.studio.GuidesScreen
import dev.tribe.app.studio.NumbersScreen
import dev.tribe.app.studio.PlanScreen
import dev.tribe.app.studio.StudioScreen
import dev.tribe.app.studio.TeamScreen
import dev.tribe.app.upload.UploadQueueScreen
import dev.tribe.app.upload.UploadScreen

/** Who draws which place. A new place is one line here. */
@Composable
internal fun ScreenPage(screen: Screen) = when (screen) {
    Screen.Home -> HomeScreen()
    is Screen.Shelf -> ShelfScreen(screen.list, screen.genre)
    Screen.Swipe -> SwipeScreen()
    Screen.Following -> FollowingScreen()
    Screen.FirstChoices -> FirstChoicesScreen()
    is Screen.Drama -> DramaScreen(screen.id)
    is Screen.Search -> SearchScreen(screen.words)
    is Screen.Channel -> ChannelScreen(screen.handle)
    Screen.You -> LibraryScreen()
    Screen.History -> HistoryScreen()
    Screen.MyList -> MyListScreen()
    Screen.Liked -> LikedScreen()
    Screen.Playlists -> PlaylistsScreen()
    is Screen.Playlist -> PlaylistScreen(screen.id)
    Screen.Downloads -> DownloadsScreen()
    Screen.Follows -> FollowsScreen()
    is Screen.Premiere -> PremiereScreen(screen.episode)
    is Screen.Comments -> CommentsScreen(screen.episode)
    Screen.SignIn -> NumberScreen()
    Screen.Code -> CodeScreen()
    Screen.Pin -> PinScreen()
    Screen.BirthDate -> BirthDateScreen()
    Screen.Account -> AccountScreen()
    Screen.Phones -> PhonesScreen()
    Screen.SignOut -> SignOutScreen()
    Screen.Settings -> SettingsScreen(SETTINGS)
    Screen.Language -> LanguageScreen()
    Screen.PlaySettings -> PlaySettingsScreen()
    Screen.StoreRoom -> StoreRoomScreen()
    is Screen.Report -> ReportScreen(screen.kind, screen.id)
    is Screen.AgeStep -> AgeStepScreen(screen.drama)
    Screen.ChildMode -> ChildModeScreen()
    Screen.PinLock -> PinLockScreen()
    Screen.Blocked -> BlockedScreen()
    is Screen.Rules -> RulesScreen(screen.text)
    Screen.Complaint -> ComplaintScreen()
    Screen.Inbox -> InboxScreen()
    Screen.AlertChoices -> AlertChoicesScreen()
    is Screen.Link -> LinkScreen(screen.code)
    is Screen.Download -> DownloadScreen(screen.drama)
    Screen.Upload -> UploadScreen()
    Screen.UploadQueue -> UploadQueueScreen()
    Screen.Studio -> StudioScreen()
    Screen.StudioChannel -> ChannelFormScreen()
    is Screen.StudioDrama -> DramaFormScreen(screen.id)
    is Screen.StudioEpisodes -> EpisodeListScreen(screen.drama)
    is Screen.StudioAdd -> BulkPickScreen(screen.drama)
    is Screen.StudioPlan -> PlanScreen(screen.drama)
    is Screen.StudioCover -> CoverScreen(screen.drama)
    is Screen.StudioCaptions -> CaptionEditorScreen(screen.episode)
    is Screen.StudioNumbers -> NumbersScreen(screen.drama)
    is Screen.StudioCurve -> CurveScreen(screen.episode)
    is Screen.StudioCodes -> CodesScreen(screen.drama)
    Screen.StudioTeam -> TeamScreen()
    Screen.StudioGuides -> GuidesScreen()
    Screen.Cast -> CastScreen()
}
