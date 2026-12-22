package dev.tribe.app.kit

import dev.tribe.app.net.Login
import dev.tribe.app.net.Vault

/** The sealed record of a test: it lives as long as the test. */
internal class MemoryVault(var kept: Login? = null) : Vault {
    override suspend fun read(): Login? = kept

    override suspend fun write(login: Login?) {
        kept = login
    }
}
