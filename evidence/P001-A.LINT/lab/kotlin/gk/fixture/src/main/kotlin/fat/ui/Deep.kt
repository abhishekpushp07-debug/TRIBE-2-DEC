package fat.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

@Composable
fun Nest5(modifier: Modifier = Modifier) {
    Column(modifier) {
        Row {
            Box {
                Column {
                    Text("five")
                }
            }
        }
    }
}
