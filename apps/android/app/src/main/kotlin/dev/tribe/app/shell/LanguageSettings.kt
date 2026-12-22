package dev.tribe.app.shell

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.tribe.app.R

@Composable
internal fun LanguageSettings(language: String?, choose: (String?) -> Unit) {
    val title = stringResource(R.string.language)

    @Composable
    fun Option(label: Int, tag: String?) {
        val selected = language == tag
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .focusOutline(8.dp)
                .selectable(selected, role = Role.RadioButton, onClick = { choose(tag) })
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Canvas(Modifier.size(22.dp)) {
                drawCircle(Galaxy.Cloud, 10.dp.toPx(), style = Stroke(2.dp.toPx()))
                if (selected) drawCircle(Galaxy.Blue, 6.dp.toPx())
            }
            BasicText(
                text = stringResource(label),
                style = TextStyle(color = Galaxy.Star, fontSize = 16.sp, lineHeight = 24.sp),
            )
        }
    }

    Column(Modifier.semantics { paneTitle = title }) {
        BasicText(
            text = title,
            modifier = Modifier.padding(bottom = 12.dp).semantics { heading() },
            style = TextStyle(color = Galaxy.Blue, fontSize = 22.sp, lineHeight = 33.sp, fontWeight = FontWeight.SemiBold),
        )
        Column(Modifier.selectableGroup()) {
            Option(R.string.phone_language, null)
            Option(R.string.language_en, "en")
            Option(R.string.language_hi, "hi")
        }
    }
}
