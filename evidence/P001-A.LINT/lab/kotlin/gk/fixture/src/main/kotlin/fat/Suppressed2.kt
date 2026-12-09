package fat

@Suppress("detekt.complexity.LongParameterList")
fun sup2x0(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("complexity")
fun sup2x1(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt:complexity")
fun sup2x2(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt.complexity")
fun sup2x3(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("all")
fun sup2x4(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt:all")
fun sup2x5(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e
