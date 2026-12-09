package fat.ui

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier

@Composable
fun StateParamSample(count: State<Int>, modifier: Modifier = Modifier) {
    Text("n=${count.value}", modifier)
}

@Composable
fun MutableStateParamSample(count: MutableState<Int>, modifier: Modifier = Modifier) {
    Text("n=${count.value}", modifier)
}

@Composable
fun MutableParamsSample(items: MutableList<Int>, modifier: Modifier = Modifier) {
    Text("n=${items.size}", modifier)
}

@Composable
fun notReallyComposable(): Int = 1

@Composable
fun NoModifier() {
    Text("x")
}
