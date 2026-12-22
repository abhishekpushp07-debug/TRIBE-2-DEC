package dev.tribe.app.studio

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.tribe.app.LocalGraph
import dev.tribe.app.LocalNav
import dev.tribe.app.Screen
import dev.tribe.app.held
import kotlinx.coroutines.launch

/** The queue of uploads (VD-820.11) takes the files of new drafts here. */
private val toQueue: suspend (List<DraftFile>) -> Unit = {}

/** Many videos at once for one drama. Android's own list of files opens, because only that one tells their names. */
@Composable
internal fun BulkPickScreen(drama: String) {
    val graph = LocalGraph.current
    val nav = LocalNav.current
    val page = held { BulkPicker(drama, StudioCalls(graph.api) { graph.network.value }, it, toQueue) }
    val files = LocalContext.current.contentResolver
    val scope = rememberCoroutineScope()
    val choose = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { picked ->
        scope.launch { page.add(files.picked(picked)) }
    }
    val state by page.state.collectAsStateWithLifecycle()
    BulkPickPage(state) { tap ->
        when (tap) {
            PickTap.Choose -> choose.launch(arrayOf("video/*"))
            PickTap.Uploads -> nav.open(Screen.UploadQueue)
            else -> page.tap(tap)
        }
    }
}
