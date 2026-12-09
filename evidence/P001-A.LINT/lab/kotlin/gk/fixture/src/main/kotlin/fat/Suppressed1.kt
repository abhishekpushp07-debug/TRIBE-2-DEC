package fat

@Suppress("LongParameterList")
fun sup1x0(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("complexity.LongParameterList")
fun sup1x1(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("complexity:LongParameterList")
fun sup1x2(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt:LongParameterList")
fun sup1x3(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt.LongParameterList")
fun sup1x4(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e

@Suppress("detekt:complexity:LongParameterList")
fun sup1x5(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e
