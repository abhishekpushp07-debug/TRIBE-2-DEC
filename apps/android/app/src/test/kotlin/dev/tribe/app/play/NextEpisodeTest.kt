package dev.tribe.app.play

import dev.tribe.contracts.GetPublicDramaOrder
import dev.tribe.contracts.GetPublicDramaOrderForm
import dev.tribe.contracts.Json
import dev.tribe.contracts.ListForm
import dev.tribe.contracts.MomentForm
import dev.tribe.contracts.WholeForm
import dev.tribe.contracts.fields
import dev.tribe.contracts.must
import dev.tribe.contracts.readJson
import java.io.File
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NextEpisodeTest {
    /** The server's tests read the same file, so a change of the rule on one side is red on the other. */
    private val shared = (readJson(File("../../../packages/policy/test/next.json").readBytes()) as Json.Items).values

    @Test
    fun theThreeHundredSharedExamplesHoldOnThePhone() {
        assertEquals(300, shared.size)
        assertEquals(emptyList<Int>(), wrong(shared))
    }

    @Test
    fun oneChangedSharedExampleIsFoundOnThePhone() {
        val changed = shared.toMutableList()
        changed[7] = Json.Fields(shared[7].fields() + ("after" to Json.Number("99")))
        assertEquals(listOf(7), wrong(changed))
    }

    @Test
    fun theEpisodeBeforeIsTheLastOneThatIsOut() {
        val order = GetPublicDramaOrder(5, listOf(listOf(1, 2), listOf(4, 8)), emptyList(), null)
        assertEquals(listOf(null, 1, 2, 2, 4, 5), (1..6).map(order::previous))
        assertEquals("after the end", 8, order.previous(9))
        assertNull("nothing is out", GetPublicDramaOrder(5, emptyList(), emptyList(), null).previous(3))
    }

    private fun wrong(examples: List<Json>): List<Int> = examples.indices.filter { i ->
        val example = examples[i].fields()
        val order = example.getValue("order").fields() + ("seasons" to Json.Items(emptyList()))
        val opened = example.numbers("opened")
        val next = GetPublicDramaOrderForm.read(Json.Fields(order)).next(example.number("after"), opened::contains)
        next != expected(example.getValue("next").fields())
    }

    private fun expected(next: Map<String, Json>): Next = when (val kind = (next["kind"] as Json.Text).value) {
        "soon" -> Next.Soon(Instant.ofEpochMilli(checkNotNull(next.must("at", MomentForm).millis)))
        "end" -> Next.End
        else -> Next.Episode(next.number("number"), kind == "play", next.numbers("away"))
    }

    private fun Map<String, Json>.number(name: String): Int = must(name, WholeForm).toInt()

    private fun Map<String, Json>.numbers(name: String): List<Int> = must(name, ListForm(WholeForm)).map(Long::toInt)
}
