package dev.tribe.app.ui

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.platform.LocalResources
import dev.tribe.app.R

private const val THOUSAND = 1_000L
private const val LAKH = 100_000L
private const val CRORE = 10_000_000L

/**
 * A number of people or views in the few signs that fit on a card, as India counts: 999, 1.2K, 3.4 lakh, 5 crore. It never
 * says more than there is.
 */
internal fun Resources.count(number: Long): String {
    val (unit, word) = when {
        number < THOUSAND -> return number.toString()
        number < LAKH -> THOUSAND to R.string.ui_count_thousand
        number < CRORE -> LAKH to R.string.ui_count_lakh
        else -> CRORE to R.string.ui_count_crore
    }
    val tenths = number / (unit / 10)
    val short = if (tenths >= 100 || tenths % 10 == 0L) "${tenths / 10}" else "${tenths / 10}.${tenths % 10}"
    return getString(word, short)
}

@Composable
@ReadOnlyComposable
internal fun count(number: Long): String = LocalResources.current.count(number)
