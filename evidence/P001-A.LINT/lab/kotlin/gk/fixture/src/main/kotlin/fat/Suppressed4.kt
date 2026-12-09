package fat

@Suppress(names = ["Dummy", "LongParameterList"])
fun sup4x0(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("Dummy", "LongParameterList")
fun sup4x1(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("Long" + "ParameterList")
fun sup4x2(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e
