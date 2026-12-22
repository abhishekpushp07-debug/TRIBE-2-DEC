package dev.tribe.app.studio

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.IntSize
import java.io.File
import kotlin.math.abs
import kotlin.random.Random
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CutTest {
    private val window = Size(270f, 480f)

    /** Written once, for the rule of the worker and for this one. */
    private val examples = JSONArray(File("../../../packages/policy/test/cuts.json").readText())
        .let { all -> List(all.length()) { all.getJSONObject(it) } }

    private fun JSONObject.picture() = getJSONArray("picture").let { IntSize(it.getInt(0), it.getInt(1)) }

    private fun JSONObject.cut() =
        getJSONObject("cut").let { Cut(it.getDouble("x"), it.getDouble("y"), it.getDouble("zoom")) }

    private fun JSONObject.part() =
        getJSONObject("part").let { Part(it.getInt("x"), it.getInt("y"), it.getInt("w"), it.getInt("h")) }

    @Test
    fun `VD-215-07 the phone cuts the 27 examples and the nearer ones as the worker does, pixel for pixel`() {
        assertTrue(examples.size >= 27)
        for (one in examples) assertEquals("$one", one.part(), one.cut().of(one.picture()))
    }

    @Test
    fun `VD-821-09 what two fingers hold stays under them, and the cut never leaves the picture`() {
        val chance = Random(7)
        for (picture in listOf(IntSize(4000, 3000), IntSize(1080, 1920), IntSize(6000, 700), IntSize(700, 9000))) {
            var cut = Cut()
            repeat(200) {
                val middle = Offset(chance.nextFloat() * window.width, chance.nextFloat() * window.height)
                val pan = Offset(chance.nextFloat() * 60 - 30, chance.nextFloat() * 60 - 30)
                val next = cut.moved(picture, window, Fingers(middle, pan, 0.8f + chance.nextFloat() * 0.5f))
                val part = next.of(picture)
                assertTrue("$next", part.x >= 0 && part.y >= 0)
                assertTrue("$next", part.x + part.w <= picture.width && part.y + part.h <= picture.height)
                assertTrue("$next", next.zoom in 1.0..most(picture))
                cut = next
            }
        }
        // Away from the edges nothing is held back, so the point under the fingers is the same before and after.
        val picture = IntSize(8000, 8000)
        val before = Cut(0.5, 0.5, 2.0)
        val fingers = Fingers(Offset(60f, 300f), Offset(20f, -15f), 1.3f)
        val after = before.moved(picture, window, fingers)
        val from = before.under(picture, fingers.middle - fingers.pan)
        val to = after.under(picture, fingers.middle)
        assertEquals(2.6, after.zoom, 1e-6)
        assertTrue("$from $to", abs(from.x - to.x) <= 2 && abs(from.y - to.y) <= 2)
    }

    @Test
    fun `VD-821-09 a cover keeps at least 540 pixels of a large picture and all of a small one`() {
        assertEquals(1.0, most(IntSize(500, 900)), 0.0)
        assertEquals(2.0, most(IntSize(1080, 1920)), 1e-9)
        val far = Cut().moved(IntSize(1080, 1920), window, Fingers(Offset(135f, 240f), zoom = 50f))
        assertEquals(540, far.of(IntSize(1080, 1920)).w)
    }

    /** The point of [picture] that is shown at [place] of the window. */
    private fun Cut.under(picture: IntSize, place: Offset): Offset {
        val part = of(picture)
        return Offset(part.x + place.x / window.width * part.w, part.y + place.y / window.height * part.h)
    }
}
