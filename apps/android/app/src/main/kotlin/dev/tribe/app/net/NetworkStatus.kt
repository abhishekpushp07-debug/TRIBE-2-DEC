package dev.tribe.app.net

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import dev.tribe.app.displayOption
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn

/** The line that Android uses now. */
internal enum class Network {
    /** No line, or one that Android holds back from this app. */
    NONE,

    /** A Wi-Fi that wants a sign-in page first. */
    LOGIN,

    /** Mobile data, or a Wi-Fi that counts the bytes. */
    METERED,
    OPEN,
}

/** Only the system's current default network counts; a line is a line once Android has tried it. */
internal class DefaultNetwork<N : Any> {
    private var active: N? = null
    private var kind = Network.NONE
    private var blocked = false
    val now: Network get() = if (active == null || blocked) Network.NONE else kind

    fun available(network: N) {
        if (active == network) return
        active = network
        kind = Network.NONE
        blocked = false
    }

    fun capabilities(network: N, seen: Network) {
        if (network == active) kind = seen
    }

    fun blocked(network: N, blocked: Boolean) {
        if (network == active) this.blocked = blocked
    }

    fun lost(network: N) {
        if (network == active) active = null
    }
}

private fun NetworkCapabilities?.kind(): Network = when {
    this == null || !hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) -> Network.NONE
    hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL) -> Network.LOGIN
    !hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) || suspended() -> Network.NONE
    hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) -> Network.OPEN
    else -> Network.METERED
}

private fun NetworkCapabilities.suspended() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
    !hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_SUSPENDED)

/** The line of now for as long as somebody looks. It sends nothing and wakes nothing up. */
internal fun networks(context: Context): Flow<Network> = callbackFlow {
    val service = displayOption { context.getSystemService(ConnectivityManager::class.java) } ?: run {
        close()
        return@callbackFlow
    }
    val state = DefaultNetwork<android.net.Network>()
    val listener = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: android.net.Network) = tell { state.available(network) }

        override fun onCapabilitiesChanged(network: android.net.Network, capabilities: NetworkCapabilities) =
            tell { state.capabilities(network, capabilities.kind()) }

        override fun onBlockedStatusChanged(network: android.net.Network, blocked: Boolean) =
            tell { state.blocked(network, blocked) }

        override fun onLost(network: android.net.Network) = tell { state.lost(network) }

        private fun tell(change: () -> Unit) {
            change()
            trySend(state.now)
        }
    }
    val registered = displayOption {
        service.registerDefaultNetworkCallback(listener, Handler(Looper.getMainLooper()))
    } != null
    try {
        // Android limits the number of callbacks; the line of this moment is told without one.
        displayOption {
            service.activeNetwork?.let { network ->
                state.available(network)
                state.capabilities(network, service.getNetworkCapabilities(network).kind())
            }
            trySend(state.now)
        }
        if (registered) awaitClose() else close()
    } finally {
        if (registered) displayOption { service.unregisterNetworkCallback(listener) }
    }
    // The last word of a burst counts, also when the screen is busy.
}.conflate().distinctUntilChanged()

/** [networks] for everybody who asks in between. Until Android has answered it is an open line, so nothing waits for it. */
internal fun networkState(context: Context, scope: CoroutineScope): StateFlow<Network> =
    networks(context).stateIn(scope, SharingStarted.Eagerly, Network.OPEN)
