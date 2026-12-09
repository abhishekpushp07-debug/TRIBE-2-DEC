package fat.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel

class FeedViewModel : ViewModel() {
    val title: String = "feed"
}

@Composable
fun Nest3(modifier: Modifier = Modifier) {
    Column(modifier) {
        Row {
            Text("three")
        }
    }
}

@Composable
fun Nest4(modifier: Modifier = Modifier) {
    Column(modifier) {
        Row {
            Box {
                Text("four")
            }
        }
    }
}

@Composable
fun TwoRoots(modifier: Modifier = Modifier) {
    Text("a", modifier)
    Text("b")
}

@Composable
fun FeedScreen(vm: FeedViewModel, modifier: Modifier = Modifier) {
    FeedList(vm, modifier)
}

@Composable
fun FeedList(vm: FeedViewModel, modifier: Modifier = Modifier) {
    Text(vm.title, modifier)
}

@Composable
fun Injected(modifier: Modifier = Modifier) {
    val vm = viewModel<FeedViewModel>()
    Text(vm.title, modifier)
}
