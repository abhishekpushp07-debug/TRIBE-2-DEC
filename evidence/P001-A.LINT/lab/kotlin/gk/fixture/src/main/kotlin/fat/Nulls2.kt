package fat

fun canBeNonNull(a: Int?) {
    if (a != null) {
        println(a)
    }
}

fun scopes2(a: Int): Int = a.run { toString().run { length } }

fun scopes1(a: Int): String = a.run { toString() }

fun letSafe(s: String?): Int? = s?.let { it.length }

fun stub(): Int = TODO("later")

class Holder {
    lateinit var name: String
}
