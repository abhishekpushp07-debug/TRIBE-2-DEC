package dev.tribe.app.net

import android.graphics.Bitmap
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Address
import dev.tribe.app.OffMain
import dev.tribe.app.Picture
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.path
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.Instant
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PicturesTest {
    init {
        OffMain.inline = true
    }

    private val server = FakeHttp()
    private val folder = File(ApplicationProvider.getApplicationContext<android.app.Application>().cacheDir, "test")
    private val spare = Address("https://second.test/c/d1/c1/", "", Instant.MAX)
    private val picture = Picture(Address("https://edge.test/c/d1/c1/", "", Instant.MAX, spare))

    private fun jpeg(width: Int): ByteArray = ByteArrayOutputStream().also { out ->
        Bitmap.createBitmap(width, width * 16 / 9, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, out)
    }.toByteArray()

    private fun serve() = server.on { asked ->
        HttpReply(200, jpeg(asked.path.substringAfterLast('/').removeSuffix(".jpg").toInt()))
    }

    @Test
    fun theSmallestStoredWidthThatIsEnlargedAtMostAFifthIsTaken() {
        val stored = listOf(270, 360, 720, 1080)
        val taken = listOf(100, 324, 325, 432, 433, 864, 865, 2000).map { storedWidth(stored, it) }
        assertEquals(listOf(270, 270, 360, 360, 720, 720, 1080, 1080), taken)
    }

    @Test
    fun aPictureIsDrawnAtItsPlaceAndAskedForOnce() = runBlocking {
        serve()
        val pictures = Pictures(server) { folder }
        val drawn = checkNotNull(pictures.load(picture, 300))
        assertTrue("${drawn.width}", drawn.width in 270..300)
        assertNotNull("the first frame of the next page has it", pictures.here(picture, 300))
        Pictures(server) { folder }.load(picture, 300)
        assertEquals("the second start reads the file", listOf("c/d1/c1/270.jpg"), server.asked.map { it.path })
    }

    @Test
    fun theSecondSupplierStepsInAndAPictureThatFailsIsNone() = runBlocking {
        val pictures = Pictures(server) { folder }
        assertNull(pictures.load(picture, 300))
        serve()
        server.on { asked -> HttpReply(503, ByteArray(0)).takeIf { "edge.test" in asked.address } }
        assertNotNull(pictures.load(picture, 300))
        assertTrue("second.test" in server.asked.last().address)
        pictures.clear()
        assertNull(pictures.here(picture, 300))
    }
}
