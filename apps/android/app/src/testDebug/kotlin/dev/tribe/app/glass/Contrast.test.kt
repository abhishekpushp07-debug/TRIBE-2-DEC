package dev.tribe.app.glass

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class ContrastTest {
    @Test
    fun glassRolesAcrossAllDirections() {
        for (direction in Direction.entries) checkGlass(direction)
    }

    @Test
    fun largeTitleAndBodyHaveDifferentFloors() {
        // Neutral grey on white has about 4:1 contrast.
        val grey = Color.Gray
        checkInk(grey, Color.White, "large title", textMinimum(24.sp))
        assertThrows(AssertionError::class.java) {
            checkInk(grey, Color.White, "regular label", textMinimum(16.sp))
        }
    }

    @Test
    fun reportsTheFailingClubLabel() {
        val failure = assertThrows(AssertionError::class.java) {
            checkGlass(Direction.ASTRA, action = Color.Transparent)
        }
        val expected = "Astra Tribe Club action label on bright card measured 1.0:1, minimum 4.5:1"
        assertTrue("Expected $expected, got ${failure.message}", failure.message == expected)
    }
}
