package fat

fun unitExplicit(): Unit {
    println("x")
}

class Point(val x: Int, val y: Int)

fun one(): Int {
    return 1
}

abstract class NoConcrete {
    abstract fun a(): Int
}

abstract class NoAbstract {
    fun b(): Int = 1
}
