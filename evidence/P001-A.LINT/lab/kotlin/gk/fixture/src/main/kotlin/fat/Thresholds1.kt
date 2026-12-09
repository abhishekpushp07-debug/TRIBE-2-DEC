package fat

/** Cyclomatic 7 = 1 + 6 ifs: at the proposed limit, must not be reported. Cognitive 6. */
fun cc7(a: Int): Int {
    var r = 0
    if (a > 1) r++
    if (a > 2) r++
    if (a > 3) r++
    if (a > 4) r++
    if (a > 5) r++
    if (a > 6) r++
    return r
}

/** Cyclomatic 8 = 1 + 7 ifs: one past the limit, must be reported. Cognitive 7 (at its limit). */
fun cc8(a: Int): Int {
    var r = 0
    if (a > 1) r++
    if (a > 2) r++
    if (a > 3) r++
    if (a > 4) r++
    if (a > 5) r++
    if (a > 6) r++
    if (a > 7) r++
    return r
}

/** Cognitive 7 = three if/else (2 each) + one if. Cyclomatic 5. */
fun cog7(a: Int): Int {
    var r = 0
    if (a > 1) r++ else r--
    if (a > 2) r++ else r--
    if (a > 3) r++ else r--
    if (a > 4) r++
    return r
}

/** Cognitive 8 = four if/else. Cyclomatic 5. */
fun cog8(a: Int): Int {
    var r = 0
    if (a > 1) r++ else r--
    if (a > 2) r++ else r--
    if (a > 3) r++ else r--
    if (a > 4) r++ else r--
    return r
}

fun ret2(a: Int): String {
    if (a > 0) return "pos"
    return "other"
}

fun ret3(a: Int): String {
    if (a > 0) return "pos"
    if (a < 0) return "neg"
    return "zero"
}
