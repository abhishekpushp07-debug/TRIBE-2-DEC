package dev.tribe.app.kit

import android.app.Application
import android.content.Context
import androidx.media3.exoplayer.ExoPlayer
import androidx.test.core.app.ApplicationProvider
import dev.tribe.app.Graph
import dev.tribe.app.OffMain
import dev.tribe.app.Outside
import dev.tribe.app.net.Http
import dev.tribe.app.net.Network
import dev.tribe.app.net.Vault
import dev.tribe.app.play.Sources
import dev.tribe.app.play.makePlayer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * The long-lived objects of the app over a [server] of written answers. Disk and database work is done where it stands, so
 * a test never waits for another thread; a delay passes when the test moves the clock of the main looper.
 */
internal fun phone(
    server: Http,
    line: StateFlow<Network> = MutableStateFlow(Network.OPEN),
    vault: Vault = MemoryVault(),
    player: (Context, Sources) -> ExoPlayer = ::makePlayer,
): Graph {
    OffMain.inline = true
    val app = ApplicationProvider.getApplicationContext<Application>()
    return Graph(app, Outside(server, "https://server.test", network = { _, _ -> line }, vault = { vault }, player = player))
}
