package dev.tribe.app.design

import java.util.concurrent.CancellationException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class QualitySessionTest {
    private val modern = DisplayHints(sdk = 37, lowRam = false, hz = 120f)
    private val both = FrameProof(lite = true, full = true)

    private fun select(hints: DisplayHints?, proof: FrameProof = both): QualitySession =
        QualitySession().apply { start(proof) { hints } }

    @Test
    fun noProofDoesNotTouchDisplayServicesOrRetryOnAnotherActivity() {
        val session = QualitySession()
        assertEquals(Tier.STATIC, session.current)
        var reads = 0
        session.start(FrameProof()) {
            reads++
            modern
        }
        session.start(both) { modern }
        assertEquals(0, reads)
        assertEquals(Tier.STATIC, session.current)
        val active = QualitySession()
        repeat(3) {
            active.start(both) {
                reads++
                modern
            }
        }
        assertEquals(1, reads)
        assertEquals(Tier.FULL, active.current)
    }

    @Test
    fun unsupportedOrUnknownPhonesStayStatic() {
        assertEquals(Tier.STATIC, select(null).current)
        assertEquals(Tier.STATIC, select(modern.copy(lowRam = true)).current)
        assertEquals(Tier.STATIC, select(modern.copy(sdk = 30)).current)
        for (hz in listOf(Float.POSITIVE_INFINITY, Float.NaN, -1f, 0f, 48f, 59f)) {
            assertEquals(Tier.STATIC, select(modern.copy(hz = hz)).current)
        }
    }

    @Test
    fun proofIsSpecificToTheSelectedApiAndLevel() {
        val twelve = modern.copy(sdk = 31, hz = 59.94f)
        assertEquals(Tier.LITE, select(twelve).current)
        assertEquals(Tier.LITE, select(twelve.copy(sdk = 32)).current)
        assertEquals(Tier.FULL, select(twelve.copy(sdk = 33)).current)
        assertEquals(Tier.STATIC, select(twelve, FrameProof(full = true)).current)
        assertEquals(Tier.LITE, select(modern, FrameProof(lite = true)).current)
        assertEquals(Tier.FULL, select(modern, FrameProof(full = true)).current)
    }

    @Test
    fun aMissOnlyDowngradesTheActiveLevelToAProvenFallback() {
        val session = select(modern)
        session.missedBudget(Tier.LITE)
        assertEquals(Tier.FULL, session.current)
        session.missedBudget(Tier.FULL)
        session.missedBudget(Tier.FULL)
        assertEquals(Tier.LITE, session.current)
        session.missedBudget(Tier.LITE)
        session.start(both) { modern }
        assertEquals(Tier.STATIC, session.current)
        val noLite = select(modern, FrameProof(full = true))
        noLite.missedBudget(Tier.FULL)
        assertEquals(Tier.STATIC, noLite.current)
    }

    @Test
    fun reducedMotionAndVisibilityOnlyRestrictTheCurrentLevel() {
        val session = select(modern)
        assertEquals(Tier.STATIC, session.effective(visible = false, reducedMotion = false))
        assertEquals(Tier.STATIC, session.effective(visible = true, reducedMotion = true))
        session.missedBudget(Tier.FULL)
        assertEquals(Tier.LITE, session.effective(visible = true, reducedMotion = false))
    }

    @Test
    fun optionalSignalFailureIsSafeAndCancellationPropagates() {
        val session = QualitySession()
        session.start(both) { throw SecurityException() }
        assertEquals(Tier.STATIC, session.current)
        assertThrows(CancellationException::class.java) {
            QualitySession().start(both) { throw CancellationException() }
        }
    }
}
