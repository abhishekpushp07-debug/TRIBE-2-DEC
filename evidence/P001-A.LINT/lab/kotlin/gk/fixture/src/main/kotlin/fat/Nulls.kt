package fat

fun bang(s: String?): Int = s!!.length

fun castNullable(a: Any?): String? = a as String?

fun castNullableToNonNull(a: Any?): String = a as String

fun downcastAny(a: Any): String = a as String

fun neverCast(i: Int): String = i as String

fun mutable(xs: List<Int>): MutableList<Int> = xs as MutableList<Int>
