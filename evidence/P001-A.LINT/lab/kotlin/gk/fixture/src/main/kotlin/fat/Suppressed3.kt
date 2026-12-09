package fat

@Suppress("detekt.all")
fun sup3x0(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("UNCHECKED_CAST")
fun neverCastSuppressed(i: Int): String = i as String

@Suppress("UNCHECKED_CAST")
fun uncheckedSuppressed(a: Any): List<String> = a as List<String>

@Suppress("standard-library")
fun nestedSuppressedBySet(a: Int): Int = a.run { toString().run { length } }
