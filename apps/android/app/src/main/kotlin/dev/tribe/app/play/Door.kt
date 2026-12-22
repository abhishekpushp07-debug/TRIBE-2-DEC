package dev.tribe.app.play

import dev.tribe.app.Address
import dev.tribe.app.Again
import dev.tribe.app.Face
import dev.tribe.app.Fault
import dev.tribe.app.GoneReason
import dev.tribe.app.Open
import dev.tribe.app.Picture
import dev.tribe.app.PlayItem
import dev.tribe.app.Target
import dev.tribe.app.net.Heard
import dev.tribe.app.net.Pages
import dev.tribe.app.watch.Viewer
import dev.tribe.contracts.Ask
import dev.tribe.contracts.FlagForm
import dev.tribe.contracts.Json
import dev.tribe.contracts.MomentForm
import dev.tribe.contracts.TextForm
import dev.tribe.contracts.WholeForm
import dev.tribe.contracts.fields
import dev.tribe.contracts.may
import dev.tribe.contracts.must
import dev.tribe.contracts.part
import dev.tribe.contracts.readJson
import java.time.Instant

/** What came of looking for a [Target]. */
internal sealed interface Found {
    class Episode(val item: PlayItem, val placeMs: Long) : Found

    class No(val fault: Fault) : Found
}

/**
 * Turns a target into an episode, from the public answer about its drama, and decides whether this viewer may see it. It
 * also answers the player's one fresh question about an episode ([Again]).
 */
internal class Door(private val pages: Pages, private val viewer: suspend () -> Viewer) : Again {
    override suspend fun ask(item: PlayItem): Open = when (val found = find(Target(item.drama, item.number))) {
        is Found.Episode -> found.item.open
        is Found.No -> (found.fault as? Fault.Gone)?.let { Open.Gone(it.reason) } ?: item.open
    }

    /** The copy on this phone is enough as long as the signature in it lives. */
    suspend fun find(target: Target): Found {
        var found: Found = Found.No(Fault.Unreadable)
        // A generated call as soon as the client knows it: `Api(it).getPublicDrama(target.drama)`.
        val ask = Ask("GET", "/api/v1/public/dramas/${part(target.drama)}")
        pages.ask { calls -> calls.ask(ask) { drama(readJson(it)) } }.collect { heard ->
            found = when (heard) {
                is Heard.Value -> episode(heard.value, target)
                is Heard.No -> if (found is Found.Episode) found else Found.No(heard.fault)
            }
        }
        return found
    }

    /** Where this viewer left the episode; its beginning when he has seen it to the end. */
    suspend fun placeOf(item: PlayItem): Long =
        viewer().places.of(item.episode)?.takeUnless { it.finished }?.placeMs ?: 0

    private suspend fun episode(drama: PublicDrama, target: Target): Found {
        val number = target.episode ?: next(drama)
        val item = drama.episodes.find { it.number == number } ?: return Found.No(Fault.Gone(GoneReason.UNAVAILABLE))
        return Found.Episode(item, target.second?.times(1000L) ?: placeOf(item))
    }

    /** The episode on which this viewer stands, the one after it when he saw that to its end, else the first. */
    private suspend fun next(drama: PublicDrama): Int? {
        val numbers = drama.episodes.map { it.number }
        val last = viewer().places.last(drama.id) ?: return numbers.minOrNull()
        return if (last.finished) numbers.filter { it > last.number }.minOrNull() ?: last.number else last.number
    }
}

private class PublicDrama(val id: String, val episodes: List<PlayItem>)

private fun drama(json: Json): PublicDrama {
    val from = json.fields()
    val id = from.must("id", TextForm)
    val title = from.must("title", TextForm)
    // Behind the age step nothing plays with this answer: a pass opens it.
    val ageStep = from.must("age_step", FlagForm)
    val cover = (from["cover"] as? Json.Fields)?.values?.let { it["play"] as? Json.Fields }
        ?.let { Picture(address(it.values)) }
    val episodes = (from["episodes"] as? Json.Items)?.values.orEmpty().map { one ->
        val episode = one.fields()
        val play = (episode["play"] as? Json.Fields)?.values
        val open = when {
            play != null -> Open.Yes(path(play), address(play))
            ageStep && episode.must("free", FlagForm) -> Open.AgeStep
            else -> Open.Locked()
        }
        PlayItem(
            drama = id,
            episode = episode.must("id", TextForm),
            number = episode.must("number", WholeForm).toInt(),
            open = open,
            face = Face(title, cover, episode.may("duration_ms", WholeForm)),
        )
    }
    return PublicDrama(id, episodes)
}

private fun address(play: Map<String, Json>): Address {
    val until = Instant.ofEpochMilli(play.must("expires_at", MomentForm).millis ?: 0)
    val spare = (play["spare"] as? Json.Fields)?.values
    return Address(
        base = play.must("base", TextForm),
        query = play.must("query", TextForm),
        until = until,
        spare = spare?.let { Address(it.must("base", TextForm), it.must("query", TextForm), until) },
    )
}

/** The last three folders of every supplier's base are the same: `p/<drama>/<package>/`. */
private fun path(play: Map<String, Json>): String =
    play.must("base", TextForm).trimEnd('/').split("/").takeLast(3).joinToString("/") + "/" + play.must("file", TextForm)
