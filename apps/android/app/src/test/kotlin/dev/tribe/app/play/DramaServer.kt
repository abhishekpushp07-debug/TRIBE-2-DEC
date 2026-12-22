package dev.tribe.app.play

import android.os.SystemClock
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.net.Http
import dev.tribe.app.net.HttpReply
import dev.tribe.app.net.HttpRequest
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/** A drama as the public answers of the server tell it. Change it, and the next answer is another one. */
internal class Told(val id: String, val episodes: Int, val free: Int = 5) {
    /** The numbers that were out and are gone, and those that never came out. */
    val gone = mutableSetOf<Int>()
    val never = mutableSetOf<Int>()
    var channel = "c-$id"
    var completed = true
    var nextAt: Instant? = null
    var pick: String? = null
    var adult = false

    fun episode(number: Int) = "$id-e$number"

    fun out() = (1..episodes).filter { it !in gone && it !in never }
}

/** The public pages of [dramas]. An answer lives ten seconds on a phone. */
internal class DramaServer(vararg dramas: Told) {
    val http = FakeHttp()
    val dramas = dramas.associateBy { it.id }.toMutableMap()

    /** What stands beside each drama, the best first. */
    var related = emptyList<String>()

    init {
        http.on { request -> answer(request.address.substringAfter("/api/v1/public/dramas/", "")) }
    }

    fun asked(what: String = "") = http.asked.map { it.address.substringAfter("/api/v1/") }.filter { what in it }

    private fun answer(path: String): HttpReply? {
        if (path.isEmpty()) return null
        val drama = dramas[path.substringBefore('/')] ?: return reply(410, """{"code":"GONE","reason":"rules"}""")
        val rest = path.substringAfter('/', "")
        return reply(200, when {
            rest.isEmpty() -> drama.page()
            rest == "related" -> """{"language":"hi","dramas":[${related.mapNotNull { dramas[it]?.card() }.joinToString()}]}"""
            else -> """{"episodes":[${drama.cards(rest.substringAfter("after=").toInt())}],"next":null}"""
        })
    }

    private fun reply(status: Int, body: String): HttpReply {
        val date = DateTimeFormatter.RFC_1123_DATE_TIME.format(serverTime().atOffset(ZoneOffset.UTC))
        return HttpReply(status, body.toByteArray(), mapOf("date" to date, "cache-control" to "public, max-age=10"))
    }

    private fun Told.page() = """{"id":"$id","title":"Drama $id","synopsis":"","language":"hi","genres":[],
        "rating":"UA13","descriptors":[],"ai_made":false,"free_episodes":$free,"completed":$completed,
        "planned_episodes":null,"age_step":$adult,"next_drama_id":${pick?.let { "\"$it\"" }},
        "published_at":"2026-12-01T10:00:00Z","channel":${maker()},"cover":null,"trailer":null,"share":null,
        "total":$episodes,"released":${out().size},"away":[${gone.sorted().joinToString { away(it) }}],"wall":${wall()},
        "order":{"free":$free,"released":[${runs()}],"seasons":[[1,1]],"next_at":${nextAt?.let { "\"$it\"" }}},
        "episodes":[${cards(0)}],"next":null}"""

    private fun Told.card() = """{"id":"$id","title":"Drama $id","language":"hi","genres":[],"rating":"UA13",
        "ai_made":false,"completed":$completed,"published_at":"2026-12-01T10:00:00Z","channel":${maker()},
        "cover":{"manifest":{},"play":null},"wall":${wall()},
        "episode":{"id":"${episode(1)}","number":1,"duration_ms":90000,"poster":null,"play":${play(1)}}}"""

    private fun Told.maker() = """{"id":"$channel","handle":"$channel","name":"Channel $channel"}"""

    private fun Told.wall() =
        """{"free":$free,"of":$episodes,"words":{"en":"First $free of $episodes free","hi":"पहले $free मुफ़्त"}}"""

    private fun away(number: Int) = """{"number":$number,"words":{"en":"Episode $number is not available",
        "hi":"एपिसोड $number उपलब्ध नहीं है"}}"""

    private fun Told.runs() = out().fold(emptyList<List<Int>>()) { runs, number ->
        if (runs.lastOrNull()?.last() == number - 1) runs.dropLast(1) + listOf(listOf(runs.last().first(), number))
        else runs + listOf(listOf(number, number))
    }.joinToString()

    private fun Told.cards(after: Int) = out().filter { it > after }.take(50).joinToString { number ->
        val free = number <= free
        """{"id":"${episode(number)}","number":$number,"season":1,"title":"Title $number","duration_ms":90000,
            "free":$free,"share":null,"poster":null,"play":${if (free) play(number) else "null"}}"""
    }

    private fun Told.play(number: Int) = """{"base":"https://edge.test/p/$id/k$number/","file":"master.m3u8",
        "query":"","expires_at":"2030-01-01T00:00:00Z"}"""
}

/**
 * The edge before [api], as slow as it may be: it keeps an answer for 30 s, then gives the old one for 10 s more while it
 * asks for the new one, and that one was made up to 5 s ago.
 */
internal class Edge(private val api: Http) : Http {
    private class Kept(val reply: HttpReply, val at: Long)

    private val kept = HashMap<String, List<Kept>>()
    var reads = 0
        private set
    var fills = 0
        private set

    override suspend fun send(request: HttpRequest): HttpReply {
        reads++
        val now = SystemClock.elapsedRealtime()
        val all = kept[request.address].orEmpty()
        val held = all.lastOrNull { now - it.at < 30_000 } ?: all.lastOrNull { now - it.at < 40_000 }
        if (held == null || now - held.at >= 30_000) {
            fills++
            kept[request.address] = listOfNotNull(held) + Kept(api.send(request), now - 5_000)
        }
        val given = held ?: kept.getValue(request.address).last()
        val headers = mapOf("cache-control" to "public, max-age=10", "age" to "${(now - given.at) / 1000}")
        return HttpReply(given.reply.status, given.reply.body, headers + ("date" to given.reply["date"].orEmpty()))
    }
}
