package dev.tribe.app.net

import dev.tribe.contracts.Answer
import dev.tribe.contracts.Api
import dev.tribe.contracts.Session
import dev.tribe.contracts.SignUpAnswer
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Who uses this phone now. */
internal sealed interface Who {
    data object Guest : Who

    data class Person(val account: String) : Who
}

/** A person's long session. [toString] tells nothing. */
internal class Login(val account: String, val token: String, val number: String? = null)

/** The sealed place where a [Login] outlives the process. A place that is lost or broken holds nobody. */
internal interface Vault {
    suspend fun read(): Login?

    /** Null: nobody any more. The number stays known to this phone. */
    suspend fun write(login: Login?)
}

/** What has to happen around a change of person: his calls, his drafts, his database, his pages. */
internal interface Doors {
    /** Null: the guest of this phone. */
    suspend fun enter(account: String?, shared: Boolean = false)

    /** Deletes what the person who goes away did on this phone. */
    suspend fun leave()
}

/**
 * The login of this phone for the generated client. A guest has no token. A person's long session lies in the [vault]; the
 * token of each call lives ten minutes and only in memory. Ten calls that meet an old token cause one renewal, and a
 * renewal that the server refuses makes the phone a guest again.
 */
internal class PhoneSession(
    private val vault: Vault,
    private val doors: Doors,
    private val server: Server,
) : Session {
    private val shown = MutableStateFlow<Who?>(null)

    /** Null until the record has been read; no page waits for it. */
    val who: StateFlow<Who?> = shown.asStateFlow()
    private val one = Mutex()
    private var login: Login? = null
    private var short: String? = null

    /** Reads the record once. Called after the first page is drawn, and before the first call that needs a token. */
    suspend fun open() {
        // While somebody goes away the lock is held, and his own things still have to be found.
        if (shown.value == null) one.withLock { read() }
    }

    /** After the server's yes and never before it. On a [shared] phone nothing outlives the process. */
    suspend fun signedIn(answer: SignUpAnswer, number: String?, shared: Boolean = false): Unit = one.withLock {
        read()
        if (login != null && login?.account != answer.accountId) doors.leave()
        doors.enter(answer.accountId, shared)
        val next = Login(answer.accountId, answer.sessionToken, number)
        vault.write(if (shared) null else next)
        login = next
        short = answer.accessToken
        shown.value = Who.Person(next.account)
    }

    suspend fun signOut(): Unit = one.withLock { out() }

    override suspend fun token(): String? = one.withLock {
        read()
        if (login == null) null else short ?: renewed()
    }

    override suspend fun renew(old: String): String? = one.withLock {
        // Somebody else has renewed it while this call waited.
        if (short != old) short else renewed()
    }

    private suspend fun read() {
        if (shown.value != null) return
        val kept = vault.read()
        doors.enter(kept?.account)
        login = kept
        shown.value = kept?.let { Who.Person(it.account) } ?: Who.Guest
    }

    private suspend fun renewed(): String? {
        val now = login ?: return null
        short = null
        return when (val answer = Api(server.calls(Only(now.token))).refreshAccess()) {
            is Answer.Value -> answer.value.accessToken.also { short = it }
            is Answer.NoNetwork -> throw IOException("no network")
            // A busy server is no reason to sign anybody out.
            is Answer.Problem -> if (answer.status == 401) null.also { out() } else throw Refusal(answer.fault())
        }
    }

    private suspend fun out() {
        login = null
        short = null
        vault.write(null)
        doors.leave()
        doors.enter(null)
        shown.value = Who.Guest
    }
}

/** The long session itself as the token of one call. */
private class Only(private val token: String) : Session {
    override suspend fun token(): String = token

    override suspend fun renew(old: String): String? = null
}
