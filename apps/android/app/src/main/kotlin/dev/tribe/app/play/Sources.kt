package dev.tribe.app.play

import android.net.Uri
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.ResolvingDataSource
import dev.tribe.app.Address
import dev.tribe.app.Open
import dev.tribe.app.PlayItem
import java.io.FileNotFoundException
import java.util.concurrent.ConcurrentHashMap

private const val SCHEME = "tribe"
private const val FOLDERS = 3

/**
 * The name of an episode's playlist inside this app: `tribe://p/<drama>/<package>/master.m3u8`. It is the same today and
 * tomorrow and under every supplier, so it names the video in the cache; no signature ever stands in it.
 */
internal fun playName(path: String): Uri = Uri.parse("$SCHEME://$path")

/**
 * Opens our own names at the address of now. A renewed signature or the second supplier acts on the next request, and the
 * player does not notice.
 */
internal class Sources(private val http: DataSource.Factory) : ResolvingDataSource.Resolver {
    /** By the folder of the package, with a slash at its end. */
    private val addresses = ConcurrentHashMap<String, Address>()

    /** Puts [item] where the player finds it; again with a newer address when a signature is renewed. */
    fun know(item: PlayItem) {
        val open = item.open as? Open.Yes ?: return
        addresses[folder(open.path)] = open.address
    }

    /** For a media source: everything it opens goes through here. */
    fun factory(): DataSource.Factory = ResolvingDataSource.Factory(http, this)

    override fun resolveDataSpec(dataSpec: DataSpec): DataSpec {
        val path = dataSpec.uri.takeIf { it.scheme == SCHEME }?.schemeSpecificPart?.removePrefix("//") ?: return dataSpec
        val folder = folder(path)
        val address = addresses[folder] ?: throw FileNotFoundException("no address for this package")
        return dataSpec.withUri(Uri.parse(address.file(path.removePrefix(folder))))
    }

    /** Our name again: the names inside a playlist are read beside it, and the cache would write any other to the disk. */
    override fun resolveReportedUri(uri: Uri): Uri {
        val real = uri.toString()
        val (folder, address) = addresses.entries.find { real.startsWith(it.value.base) } ?: return uri
        return playName(folder + real.removePrefix(address.base).substringBefore('?'))
    }

    private fun folder(path: String) = path.split("/").take(FOLDERS).joinToString("/", postfix = "/")
}
