package dev.tribe.app.net

import dev.tribe.app.Fault
import dev.tribe.app.kit.FakeHttp
import dev.tribe.app.kit.MemoryVault
import dev.tribe.app.kit.answer
import dev.tribe.app.kit.path
import dev.tribe.app.kit.phone
import dev.tribe.contracts.ProblemCode
import java.io.IOException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WishesTest {
    private val server = FakeHttp()
    private val wishes = phone(server, vault = MemoryVault(Login("a1", "long"))).wishes

    private fun serve(status: Int, body: String = "") = server.on { asked ->
        if (asked.path.endsWith("refresh")) answer(200, """{"accessToken":"t","accessExpiresAt":"2099-01-01T00:00:00Z"}""")
        else answer(status, body)
    }

    private fun sent() = server.asked.filterNot { it.path.endsWith("refresh") }.map { "${it.method} ${it.path}" }

    @Test
    fun aTapShowsAtOnceAndOnlyTheLastWishGoesOut() = runBlocking {
        serve(204)
        wishes.want(Wish.SAVE_DRAMA, "d1", on = true)
        wishes.want(Wish.SAVE_DRAMA, "d1", on = false)
        wishes.want(Wish.LIKE_EPISODE, "e1", on = true)
        assertEquals(false, wishes.of(Wish.SAVE_DRAMA, "d1").first())
        assertTrue(wishes.send())
        assertEquals(listOf("DELETE api/v1/me/dramas/d1/save", "PUT api/v1/me/episodes/e1/like"), sent())
        assertTrue(wishes.send())
        assertEquals("nothing goes out twice", 2, sent().size)
    }

    @Test
    fun aBrokenLineKeepsTheWish() = runBlocking {
        server.on { throw IOException() }
        wishes.want(Wish.LIKE_EPISODE, "e1", on = true)
        assertFalse(wishes.send())
        serve(204)
        assertTrue(wishes.send())
        assertEquals("PUT api/v1/me/episodes/e1/like", sent().last())
    }

    @Test
    fun aRefusedWishIsTakenBackAndToldOnce() = runBlocking {
        serve(403, """{"code":"FORBIDDEN"}""")
        val refused = async(start = CoroutineStart.UNDISPATCHED) { wishes.refused.first() }
        wishes.want(Wish.LIKE_EPISODE, "e1", on = true)
        assertTrue(wishes.send())
        assertNull(wishes.of(Wish.LIKE_EPISODE, "e1").first())
        assertEquals(Fault.Refused(ProblemCode.FORBIDDEN), refused.await().fault)
    }
}
