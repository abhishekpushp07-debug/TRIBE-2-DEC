package dev.tribe.app.shell

import androidx.annotation.StringRes
import dev.tribe.app.R
import dev.tribe.contracts.Word

/**
 * What a screen says of a word of the server, for example the state of an episode. [known] gives null for UNKNOWN: the
 * word came after this app, so this one line asks for an update and the rest of the page stays as it is.
 */
@StringRes
internal fun <T : Word> T.sentence(known: (T) -> Int?): Int = known(this) ?: R.string.update_to_see
