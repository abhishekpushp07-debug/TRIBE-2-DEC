package dev.tribe.app

import java.net.URLDecoder
import java.net.URLEncoder

/**
 * Every place in the app. One value is one line of text, so a stack is saved as lines, and a line that this version does
 * not know is dropped. A new place is one line here, one in [READERS] and one in `shell/ScreenPage.kt`.
 */
internal sealed class Screen(word: String, vararg parts: String?) {
    /** `word/part/part`, each part written as in an address. */
    val line: String = (listOf(word) + parts.map { it?.let(::safe).orEmpty() }).joinToString("/").trimEnd('/')

    // home
    /** Shelves of dramas; the first tab. */
    data object Home : Screen("home")

    /** The whole of one shelf. */
    data class Shelf(val list: String, val genre: String?) : Screen("shelf", list, genre)

    // feed
    /** The swipe feed; the second tab. */
    data object Swipe : Screen("swipe")

    /** New episodes of what the viewer follows; the third tab. */
    data object Following : Screen("following")

    /** The choices of the first start. */
    data object FirstChoices : Screen("choices")

    // drama
    /** One drama and its episodes. */
    data class Drama(val id: String) : Screen("drama", id)

    // search
    /** The search box and what it finds. */
    data class Search(val words: String?) : Screen("search", words)

    // channel
    /** A creator's page. */
    data class Channel(val handle: String) : Screen("channel", handle)

    // library
    /** What this viewer keeps; the fourth tab. */
    data object You : Screen("you")

    /** Watched episodes by day. */
    data object History : Screen("history")

    /** Dramas kept for later. */
    data object MyList : Screen("mylist")

    /** Liked episodes. */
    data object Liked : Screen("liked")

    /** The viewer's playlists. */
    data object Playlists : Screen("playlists")

    /** One playlist. */
    data class Playlist(val id: String) : Screen("playlist", id)

    /** What lies on this phone. */
    data object Downloads : Screen("downloads")

    // social
    /** Followed channels and dramas. */
    data object Follows : Screen("follows")

    /** The waiting page of a first showing. */
    data class Premiere(val episode: String) : Screen("premiere", episode)

    // comments
    /** The comments of an episode as a page, for an alert. */
    data class Comments(val episode: String) : Screen("comments", episode)

    // account
    /** The first step of signing in: the number. */
    data object SignIn : Screen("signin")

    /** The one-time code. */
    data object Code : Screen("code")

    /** Entering or making the PIN. */
    data object Pin : Screen("pin")

    /** Asked once, checked and not kept. */
    data object BirthDate : Screen("birthdate")

    /** The signed-in account. */
    data object Account : Screen("account")

    /** The phones of this account. */
    data object Phones : Screen("phones")

    /** What is lost by signing out, and one yes. */
    data object SignOut : Screen("signout")

    // settings
    /** Every setting. */
    data object Settings : Screen("settings")

    /** The language of the app. */
    data object Language : Screen("language")

    /** Quality, small window, sound with the screen off. */
    data object PlaySettings : Screen("playing")

    /** Room taken on the phone. */
    data object StoreRoom : Screen("storage")

    // safety
    /** Tell us what is wrong with something. */
    data class Report(val kind: String, val id: String) : Screen("report", kind, id)

    /** The one age step before a UA16 drama. */
    data class AgeStep(val drama: String) : Screen("age", drama)

    /** What a child may watch here. */
    data object ChildMode : Screen("child")

    /** The lock on settings and older dramas. */
    data object PinLock : Screen("lock")

    /** People this viewer has blocked. */
    data object Blocked : Screen("blocked")

    /** One of the texts that bind us. */
    data class Rules(val text: String) : Screen("rules", text)

    /** Who answers a complaint, and by when. */
    data object Complaint : Screen("complaint")

    // push
    /** The bell list. */
    data object Inbox : Screen("inbox")

    /** Which alerts may come. */
    data object AlertChoices : Screen("alerts")

    // links
    /** A shared link on its way to its drama. */
    data class Link(val code: String) : Screen("link", code)

    // offline
    /** How much, how good, and is there room. */
    data class Download(val drama: String) : Screen("download", drama)

    // upload
    /** A new episode from this phone. */
    data object Upload : Screen("upload")

    /** What is on its way to us. */
    data object UploadQueue : Screen("uploads")

    // studio
    /** A creator's first page. */
    data object Studio : Screen("studio")

    /** Name, handle and picture. */
    data object StudioChannel : Screen("mychannel")

    /** The texts of one drama. */
    data class StudioDrama(val id: String) : Screen("mydrama", id)

    /** All episodes of one drama. */
    data class StudioEpisodes(val drama: String) : Screen("myepisodes", drama)

    /** Many videos at once for one drama. */
    data class StudioAdd(val drama: String) : Screen("addmany", drama)

    /** When which episode comes out. */
    data class StudioPlan(val drama: String) : Screen("plan", drama)

    /** Choosing and cutting a cover. */
    data class StudioCover(val drama: String) : Screen("cover", drama)

    /** Mending caption lines. */
    data class StudioCaptions(val episode: String) : Screen("captions", episode)

    /** Views and watch time. */
    data class StudioNumbers(val drama: String?) : Screen("numbers", drama)

    /** The leaving curve of one episode. */
    data class StudioCurve(val episode: String) : Screen("curve", episode)

    /** Codes that open episodes. */
    data class StudioCodes(val drama: String) : Screen("codes", drama)

    /** Who works on this channel. */
    data object StudioTeam : Screen("team")

    /** Short lessons for creators. */
    data object StudioGuides : Screen("guides")

    // cast
    /** The TVs near this phone. */
    data object Cast : Screen("cast")

    companion object {
        /** Null for a line that this version does not know. */
        fun of(line: String): Screen? {
            val parts = line.split("/")
            val reader = READERS[parts.first()] ?: return null
            return try {
                reader(Parts(parts.drop(1).map { URLDecoder.decode(it, "UTF-8") }))
            } catch (_: IllegalArgumentException) {
                null
            }
        }
    }
}

/** The parts behind the first word; one that is empty or missing is null. */
private class Parts(private val all: List<String>) {
    operator fun get(index: Int): String? = all.getOrNull(index)?.takeIf { it.isNotEmpty() }

    /** For a place that needs its first part: without it there is no such place. */
    inline fun first(make: (String) -> Screen?): Screen? = get(0)?.let(make)
}

private fun safe(part: String): String = URLEncoder.encode(part, "UTF-8").replace("+", "%20")

private val READERS: Map<String, (Parts) -> Screen?> = mapOf(
    "home" to { Screen.Home },
    "shelf" to { parts -> parts.first { Screen.Shelf(it, parts[1]) } },
    "swipe" to { Screen.Swipe },
    "following" to { Screen.Following },
    "choices" to { Screen.FirstChoices },
    "drama" to { it.first(Screen::Drama) },
    "search" to { Screen.Search(it[0]) },
    "channel" to { it.first(Screen::Channel) },
    "you" to { Screen.You },
    "history" to { Screen.History },
    "mylist" to { Screen.MyList },
    "liked" to { Screen.Liked },
    "playlists" to { Screen.Playlists },
    "playlist" to { it.first(Screen::Playlist) },
    "downloads" to { Screen.Downloads },
    "follows" to { Screen.Follows },
    "premiere" to { it.first(Screen::Premiere) },
    "comments" to { it.first(Screen::Comments) },
    "signin" to { Screen.SignIn },
    "code" to { Screen.Code },
    "pin" to { Screen.Pin },
    "birthdate" to { Screen.BirthDate },
    "account" to { Screen.Account },
    "phones" to { Screen.Phones },
    "signout" to { Screen.SignOut },
    "settings" to { Screen.Settings },
    "language" to { Screen.Language },
    "playing" to { Screen.PlaySettings },
    "storage" to { Screen.StoreRoom },
    "report" to { parts -> parts.first { one -> parts[1]?.let { Screen.Report(one, it) } } },
    "age" to { it.first(Screen::AgeStep) },
    "child" to { Screen.ChildMode },
    "lock" to { Screen.PinLock },
    "blocked" to { Screen.Blocked },
    "rules" to { it.first(Screen::Rules) },
    "complaint" to { Screen.Complaint },
    "inbox" to { Screen.Inbox },
    "alerts" to { Screen.AlertChoices },
    "link" to { it.first(Screen::Link) },
    "download" to { it.first(Screen::Download) },
    "upload" to { Screen.Upload },
    "uploads" to { Screen.UploadQueue },
    "studio" to { Screen.Studio },
    "mychannel" to { Screen.StudioChannel },
    "mydrama" to { it.first(Screen::StudioDrama) },
    "myepisodes" to { it.first(Screen::StudioEpisodes) },
    "addmany" to { it.first(Screen::StudioAdd) },
    "plan" to { it.first(Screen::StudioPlan) },
    "cover" to { it.first(Screen::StudioCover) },
    "captions" to { it.first(Screen::StudioCaptions) },
    "numbers" to { Screen.StudioNumbers(it[0]) },
    "curve" to { it.first(Screen::StudioCurve) },
    "codes" to { it.first(Screen::StudioCodes) },
    "team" to { Screen.StudioTeam },
    "guides" to { Screen.StudioGuides },
    "cast" to { Screen.Cast },
)
