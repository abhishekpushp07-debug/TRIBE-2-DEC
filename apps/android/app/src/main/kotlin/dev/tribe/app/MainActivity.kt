package dev.tribe.app

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dev.tribe.app.shell.LINKS
import dev.tribe.app.shell.ShellModel
import dev.tribe.app.shell.TribeApp

/**
 * The one activity. The manifest says that it takes every change of the phone itself, so turning, folding, another language
 * or another size of the letters never makes a second one and the video goes on.
 */
class MainActivity : ComponentActivity() {
    internal var shell: ShellModel? = null
        private set
    private var waiting: Arrival? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dark = SystemBarStyle.dark(Color.TRANSPARENT)
        enableEdgeToEdge(dark, dark)
        // Android gives the old intent again when it brings the app back; the shell has kept its place by itself.
        if (savedInstanceState == null) arrive(intent)
        setContent {
            TribeApp((application as TribeApplication).graph) { model ->
                shell = model
                waiting?.let(model::arrive)
                waiting = null
            }
        }
    }

    /** Every finger and every key, wherever it lands: somebody is watching. */
    override fun onUserInteraction() = (application as TribeApplication).graph.autoplay.touch()

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        arrive(intent)
    }

    /** One way in for a link, an alert and a player outside the app. */
    private fun arrive(intent: Intent) {
        val arrival = intent.arrival() ?: return
        shell?.arrive(arrival) ?: run { waiting = arrival }
    }

    private fun Intent.arrival(): Arrival? =
        getStringExtra(VIDEO)?.let(Target::of)?.let(Arrival::Video)
            ?: getStringExtra(PAGE)?.let(Screen::of)?.let(Arrival::Page)
            ?: data?.let { address -> LINKS.firstNotNullOfOrNull { it.read(address) } }

    internal companion object {
        private const val VIDEO = "video"
        private const val PAGE = "page"

        /** Opens this video from outside the app: an alert, the media card. */
        fun opens(context: Context, target: Target): Intent = intent(context).putExtra(VIDEO, target.line)

        /** Opens this page from outside the app. */
        fun opens(context: Context, screen: Screen): Intent = intent(context).putExtra(PAGE, screen.line)

        private fun intent(context: Context) = Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
    }
}
