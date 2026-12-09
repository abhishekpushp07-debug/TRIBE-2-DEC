package kc

sealed interface S {
    data object A : S
    data object B : S
}

fun unchecked(a: Any): List<String> = a as List<String>

fun ignoredStdlib(xs: List<Int>) {
    xs.map { it + 1 }
}

fun redundantElse(s: S): Int = when (s) {
    S.A -> 1
    S.B -> 2
    else -> 0
}

fun elseHides(s: S): Int = when (s) {
    S.A -> 1
    else -> 0
}

fun bang(s: String?): Int = s!!.length

fun inferredAny(x: Int) = if (x > 0) x else "s"
