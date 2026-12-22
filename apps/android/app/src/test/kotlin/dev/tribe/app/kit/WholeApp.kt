package dev.tribe.app.kit

import android.content.Intent
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.test.core.app.ActivityScenario
import dev.tribe.app.MainActivity
import dev.tribe.app.TribeApplication
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runners.model.Statement

/** The real activity with every tab, over a [server] of written answers. [start] it, then ask [compose]. */
internal class WholeApp : TestRule {
    val compose = createEmptyComposeRule()
    val server = FakeHttp()
    val graph = phone(server)
    private val app = graph.app as TribeApplication
    private var running: ActivityScenario<MainActivity>? = null

    override fun apply(base: Statement, description: Description): Statement = compose.apply(
        object : Statement() {
            override fun evaluate() = try {
                app.graph = graph
                base.evaluate()
            } finally {
                running?.close()
            }
        },
        description,
    )

    /** Opens the app as the launcher does, or with the [intent] of a link or an alert. */
    fun start(intent: Intent = Intent(app, MainActivity::class.java)): ActivityScenario<MainActivity> =
        ActivityScenario.launch<MainActivity>(intent).also { running = it }
}
