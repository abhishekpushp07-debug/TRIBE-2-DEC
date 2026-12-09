package kc

public fun pub(): Int = 1

final class Fin

fun unitType(): Unit {
    println()
}

fun canBeVal(): Int {
    var x = 1
    return x
}

fun unusedVar() {
    val unused = 1
}

fun template(s: String): String = "$s"

fun anon(xs: List<Int>) {
    xs.forEachIndexed { i, x -> println(x) }
}
