package dev.tribe.app.play

import dev.tribe.app.Address
import dev.tribe.app.Face
import dev.tribe.app.Open
import dev.tribe.app.Picture
import dev.tribe.app.PlayItem
import dev.tribe.contracts.GetFeedPageDrama
import dev.tribe.contracts.GetPublicChannelDramaCover
import dev.tribe.contracts.GetPublicChannelDramaCoverPlay
import dev.tribe.contracts.GetPublicDramaAnswer
import dev.tribe.contracts.GetPublicDramaEpisode
import java.time.Instant

// From the shared answers to what the player takes: the one place here that knows how they are written.

/** A drama to watch next, as its card shows it; a tap plays [first] at once. [channel]: whose it is. */
internal class OtherDrama(val id: String, val title: String, val channel: String, val first: PlayItem)

/** A sentence that the server wrote in both languages, so that every phone and every page says the same. */
internal class Words(val en: String, val hi: String)

/**
 * An episode of this drama. The door decides where the answer names no address, and everywhere in a drama with an age step:
 * the wall, a pass, or the step itself.
 */
internal fun GetPublicDramaAnswer.item(card: GetPublicDramaEpisode) = PlayItem(
    drama = id,
    episode = card.id,
    number = card.number.toInt(),
    open = card.play?.value?.takeUnless { ageStep }?.open() ?: Open.Checking,
    face = Face(title, cover?.picture(), card.durationMs),
)

/** The drama itself as a card, or null when nothing of it is out. */
internal fun GetPublicDramaAnswer.offered(): OtherDrama? =
    episodes.firstOrNull()?.let { OtherDrama(id, title, channel.id, item(it)) }

/** The card of a shared list, or null when a tap on it could not play. */
internal fun GetFeedPageDrama.offered(): OtherDrama? = episode.play?.let { play ->
    val face = Face(title, cover.picture(), episode.durationMs)
    OtherDrama(id, title, channel.id, PlayItem(id, episode.id, episode.number.toInt(), play.open(), face))
}

private fun GetPublicChannelDramaCover.picture(): Picture? = play?.let { Picture(it.address()) }

/** The last three folders of every supplier's base are the same: `p/<drama>/<package>/`. */
private fun GetPublicChannelDramaCoverPlay.open(): Open.Yes {
    val folder = base.trimEnd('/').split("/").takeLast(3).joinToString("/")
    return Open.Yes("$folder/$file", address())
}

private fun GetPublicChannelDramaCoverPlay.address() =
    Address(base, query, Instant.ofEpochMilli(expiresAt.millis ?: 0))
