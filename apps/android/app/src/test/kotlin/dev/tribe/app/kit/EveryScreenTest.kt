package dev.tribe.app.kit

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.tribe.app.ui.Heading
import dev.tribe.app.ui.Text
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The check itself: a screen with one planted fault is found, and a good one is not. */
@RunWith(RobolectricTestRunner::class)
class EveryScreenTest {
    @get:Rule internal val app = AppRule()

    private fun found(content: @Composable () -> Unit): List<String> {
        app.show { Look(320, 100, "en").Around(content) }
        return app.compose.faults()
    }

    private fun finds(fault: String, content: @Composable () -> Unit) {
        val all = found(content)
        assertTrue("$all", all.size == 1 && fault in all.single())
    }

    @Test
    fun aGoodScreenHasNoFault() = assertEquals(
        emptyList<String>(),
        found { Column { Heading("Page"); Text("A sentence that is long enough to need more than one line.") } },
    )

    @Test
    fun aPlantedFaultIsFound() {
        finds("begins with 'First'") { Column { Text("First"); Heading("Page") } }
        finds("has no name") { Column { Heading("Page"); Box(Modifier.size(48.dp).clickable {}) } }
        finds("smaller than 48 dp") {
            Column { Heading("Page"); Box(Modifier.size(48.dp, 30.dp).clickable {}) { Text("Go") } }
        }
        finds("does not fit into its box") {
            Column { Heading("Page"); Text("Too tall for its box", Modifier.height(12.dp)) }
        }
        finds("ends outside the screen") { Column { Heading("Page"); Text("Far away", Modifier.offset(x = 290.dp)) } }
        finds("cannot be reached") { Column { Heading("Page"); Text("Far below", Modifier.offset(y = 700.dp)) } }
    }
}
