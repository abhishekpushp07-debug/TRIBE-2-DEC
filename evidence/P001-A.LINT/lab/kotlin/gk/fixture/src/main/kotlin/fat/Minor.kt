package fat

fun dupStrings(): List<String> = listOf("duplicate", "duplicate", "duplicate")

fun alsoApply(): MutableList<Int> = mutableListOf<Int>().also {
    it.add(1)
    it.add(2)
}

fun redundantType(): Int {
    val s: String = "x"
    return s.length
}

fun collapsible(a: Boolean, b: Boolean): Int {
    var r = 0
    if (a) {
        if (b) {
            r = 1
        }
    }
    return r
}

fun chained(s: String?): Int? = s?.length?.plus(1)

class Outer {
    inner class Inner {
        fun f(): Int = 1
    }
}

data class Mut(var x: Int)
