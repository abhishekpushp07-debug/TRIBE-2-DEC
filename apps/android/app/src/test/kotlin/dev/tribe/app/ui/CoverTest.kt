package dev.tribe.app.ui

import android.graphics.Bitmap
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import dev.tribe.app.Address
import dev.tribe.app.Picture
import dev.tribe.app.kit.AppRule
import dev.tribe.app.kit.path
import dev.tribe.app.net.HttpReply
import java.io.ByteArrayOutputStream
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CoverTest {
    @get:Rule internal val app = AppRule()
    private val picture = Picture(Address("https://edge.test/c/d1/c1/", "", Instant.MAX))

    private fun title() = app.compose.onNodeWithText("The drama")

    @Test
    fun theTitleStandsThereUntilThePictureComesAndWhenItNeverComes() {
        app.show { Cover(null, "The drama", Modifier.size(160.dp, 284.dp)) }
        title().assertIsDisplayed()
        app.show { Cover(picture, "The drama", Modifier.size(160.dp, 284.dp)) }
        title().assertIsDisplayed()
        val jpeg = ByteArrayOutputStream().also { Bitmap.createBitmap(270, 480, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, it) }
        app.server.on { HttpReply(200, jpeg.toByteArray()) }
        app.show { Cover(picture, "The drama", Modifier.size(160.dp, 284.dp)) }
        title().assertDoesNotExist()
        assertEquals("160 dp are 320 pixels here", "c/d1/c1/270.jpg", app.server.asked.last().path)
    }
}
