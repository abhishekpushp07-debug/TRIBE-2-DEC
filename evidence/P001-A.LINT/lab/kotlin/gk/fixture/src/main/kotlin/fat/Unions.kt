package fat

sealed interface Shape {
    data class Circle(val r: Int) : Shape
    data class Square(val side: Int) : Shape
    data class Triangle(val base: Int, val height: Int) : Shape
}

enum class Color { RED, GREEN, BLUE }

fun areaElse(s: Shape): Int = when (s) {
    is Shape.Circle -> 3 * s.r * s.r
    else -> 0
}

fun colorElse(c: Color): String = when (c) {
    Color.RED -> "r"
    else -> "other"
}

fun area(s: Shape): Int = when (s) {
    is Shape.Circle -> 3 * s.r * s.r
    is Shape.Square -> s.side * s.side
    is Shape.Triangle -> s.base * s.height / 2
}

sealed interface Op {
    data object A : Op
    data object B : Op
    data object C : Op
    data object D : Op
    data object E : Op
    data object F : Op
    data object G : Op
    data object H : Op
}

/** Eight braceless entries: cyclomatic 9 when entries count, 2 with ignoreSimpleWhenEntries. */
fun opName(o: Op): String = when (o) {
    Op.A -> "a"
    Op.B -> "b"
    Op.C -> "c"
    Op.D -> "d"
    Op.E -> "e"
    Op.F -> "f"
    Op.G -> "g"
    Op.H -> "h"
}
