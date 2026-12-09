package fat

fun depth2(xs: List<Int>): Int {
    var n = 0
    for (x in xs) {
        if (x > 0) {
            n += x
        }
    }
    return n
}

fun depth3(rows: List<List<Int>>): Int {
    var n = 0
    for (row in rows) {
        for (x in row) {
            if (x > 0) {
                n += x
            }
        }
    }
    return n
}

fun cond2(a: Int, b: Int): Int {
    var r = 0
    if (a > 0 && b > 0) r = 1
    return r
}

fun cond3(a: Int, b: Int, c: Int): Int {
    var r = 0
    if (a > 0 && b > 0 || c > 0) r = 1
    return r
}

fun p4(a: Int, b: Int, c: Int, d: Int): Int = a + b + c + d

fun p5(a: Int, b: Int, c: Int, d: Int, e: Int): Int = a + b + c + d + e
