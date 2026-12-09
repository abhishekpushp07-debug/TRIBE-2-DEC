package fat

class K4(private val a: Int, private val b: Int, private val c: Int, private val d: Int) {
    fun sum(): Int = a + b + c + d
}

class K5(private val a: Int, private val b: Int, private val c: Int, private val d: Int, private val e: Int) {
    fun sum(): Int = a + b + c + d + e
}

class Six {
    fun f1(): Int = 1
    fun f2(): Int = 2
    fun f3(): Int = 3
    fun f4(): Int = 4
    fun f5(): Int = 5
    fun f6(): Int = 6
}

class Seven {
    fun f1(): Int = 1
    fun f2(): Int = 2
    fun f3(): Int = 3
    fun f4(): Int = 4
    fun f5(): Int = 5
    fun f6(): Int = 6
    fun f7(): Int = 7
}

interface FiveDefs {
    fun a(): Int
    fun b(): Int
    fun c(): Int
    fun d(): Int
    fun e(): Int
}

interface SixDefs {
    fun a(): Int
    fun b(): Int
    fun c(): Int
    fun d(): Int
    fun e(): Int
    fun f(): Int
}
