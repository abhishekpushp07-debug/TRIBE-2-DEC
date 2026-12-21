package dev.tribe.app.shell

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged

/** Only the system's current default network can change the banner. */
internal class DefaultNetwork<N : Any> {
    private var active: N? = null
    private var validated = false
    private var restricted = false
    val offline: Boolean get() = active == null || !validated || restricted

    fun available(network: N) {
        if (active == network) return
        active = network
        validated = false
        restricted = false
    }

    fun capabilities(network: N, usable: Boolean) {
        if (network == active) validated = usable
    }

    fun blocked(network: N, blocked: Boolean) {
        if (network == active) restricted = blocked
    }

    fun lost(network: N) {
        if (network == active) active = null
    }
}

private fun NetworkCapabilities?.usable() =
    this != null && hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
        hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

/** Collected on Main only while Home is started. No traffic and no periodic tasks. */
internal fun offlineStatus(context: Context): Flow<Boolean> = callbackFlow {
    val service = displayOption { context.getSystemService(ConnectivityManager::class.java) } ?: run {
        close()
        return@callbackFlow
    }
    val state = DefaultNetwork<Network>()
    val listener = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            state.available(network)
        }

        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            state.capabilities(network, capabilities.usable())
            trySend(state.offline)
        }

        override fun onBlockedStatusChanged(network: Network, blocked: Boolean) {
            state.blocked(network, blocked)
            trySend(state.offline)
        }

        override fun onLost(network: Network) {
            state.lost(network)
            trySend(state.offline)
        }
    }
    val registered = displayOption {
        service.registerDefaultNetworkCallback(listener, Handler(Looper.getMainLooper()))
    }
    if (registered == null) {
        // A missing system service or an exhausted callback quota must not break Home.
        close()
        return@callbackFlow
    }
    try {
        displayOption {
            service.activeNetwork?.let { network ->
                state.available(network)
                state.capabilities(network, service.getNetworkCapabilities(network).usable())
            }
            trySend(state.offline)
        }
        awaitClose()
    } finally {
        displayOption { service.unregisterNetworkCallback(listener) }
    }
}.distinctUntilChanged()
