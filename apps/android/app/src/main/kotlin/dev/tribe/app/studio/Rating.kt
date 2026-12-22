package dev.tribe.app.studio

/** The age ratings of the drama rules, lowest first. */
enum class Rating { U, UA7, UA13, UA16 }

/** Why a drama is rated above U, in the order of the seven questions. */
enum class Reason { THEMES, VIOLENCE, NUDITY, SEX, LANGUAGE, SUBSTANCE, HORROR }

sealed interface Rated {
    data class Shown(val rating: Rating, val reasons: List<Reason>) : Rated

    /** The last answer of at least one question: such a drama cannot be shown here at all. */
    data class NotHere(val reasons: List<Reason>) : Rated
}

/**
 * VD-110.07: the rating a creator gets for the answers to the seven questions, each 0 to 4 in the order of [Reason]. The same rule
 * as `ratingOf` of the server; both are checked against the same 50 written cases.
 */
fun ratingOf(answers: List<Int>): Rated {
    val last = Rating.entries.size
    require(answers.size == Reason.entries.size && answers.all { it in 0..last }) { "seven answers from 0 to $last" }
    val refused = Reason.entries.filter { answers[it.ordinal] == last }
    if (refused.isNotEmpty()) return Rated.NotHere(refused)
    return Rated.Shown(Rating.entries[answers.max()], Reason.entries.filter { answers[it.ordinal] > 0 })
}
