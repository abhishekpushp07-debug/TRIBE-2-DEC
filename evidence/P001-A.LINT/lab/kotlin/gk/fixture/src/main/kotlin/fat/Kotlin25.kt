package fat

data class Person(val name: String, val age: Int)

fun describe(person: Person): String {
    (val name, val age) = person
    return "$name $age"
}

fun firstTwo(person: Person): String {
    [val n, val a] = person
    return "$n $a"
}
