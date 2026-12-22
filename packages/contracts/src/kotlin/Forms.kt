package dev.tribe.contracts

/** How one type stands in JSON. */
internal interface Form<T> {
    fun read(json: Json): T

    fun write(value: T): Json
}

/** A field that was sent, also when it was sent empty. No [Given] at all means that the field was left out. */
data class Given<out T>(val value: T)

/** A word of a fixed list. A list that is read from an answer ends with UNKNOWN, for the words that came after this app. */
interface Word {
    val text: String
}

internal object TextForm : Form<String> {
    override fun read(json: Json): String = (json as? Json.Text)?.value ?: throw Unreadable("no text")

    override fun write(value: String): Json = Json.Text(value)
}

internal object WholeForm : Form<Long> {
    override fun read(json: Json): Long = digits(json).toLongOrNull() ?: throw Unreadable("no whole number")

    override fun write(value: Long): Json = Json.Number(value.toString())
}

internal object NumberForm : Form<Double> {
    override fun read(json: Json): Double = digits(json).toDouble()

    override fun write(value: Double): Json = Json.Number(value.toString().removeSuffix(".0"))
}

internal object FlagForm : Form<Boolean> {
    override fun read(json: Json): Boolean = (json as? Json.Flag)?.value ?: throw Unreadable("no true or false")

    override fun write(value: Boolean): Json = Json.Flag(value)
}

internal object MomentForm : Form<Moment> {
    override fun read(json: Json): Moment = Moment(TextForm.read(json))

    override fun write(value: Moment): Json = Json.Text(value.text)
}

internal object DayForm : Form<Day> {
    override fun read(json: Json): Day = Day(TextForm.read(json))

    override fun write(value: Day): Json = Json.Text(value.text)
}

/** An object that the contract leaves open: its fields are the server's own. */
internal object FreeForm : Form<Json.Fields> {
    override fun read(json: Json): Json.Fields = json as? Json.Fields ?: throw Unreadable("no object")

    override fun write(value: Json.Fields): Json = value
}

internal class MaybeForm<T : Any>(private val form: Form<T>) : Form<T?> {
    override fun read(json: Json): T? = if (json == Json.Null) null else form.read(json)

    override fun write(value: T?): Json = if (value == null) Json.Null else form.write(value)
}

internal class ListForm<T>(private val form: Form<T>) : Form<List<T>> {
    override fun read(json: Json): List<T> =
        (json as? Json.Items)?.values?.map(form::read) ?: throw Unreadable("no list")

    override fun write(value: List<T>): Json = Json.Items(value.map(form::write))
}

internal class MapForm<T>(private val form: Form<T>) : Form<Map<String, T>> {
    override fun read(json: Json): Map<String, T> = json.fields().mapValues { form.read(it.value) }

    override fun write(value: Map<String, T>): Json = Json.Fields(value.mapValues { form.write(it.value) })
}

internal class WordForm<T : Word>(private val words: List<T>, private val unknown: T? = null) : Form<T> {
    override fun read(json: Json): T {
        val said = TextForm.read(json)
        return words.find { it.text == said } ?: unknown ?: throw Unreadable("no word of the list")
    }

    override fun write(value: T): Json = Json.Text(value.text)
}

/** A list of numbers is sent as numbers. */
internal class CountForm<T : Word>(private val words: List<T>) : Form<T> {
    override fun read(json: Json): T {
        val said = digits(json)
        return words.find { it.text == said } ?: throw Unreadable("no number of the list")
    }

    override fun write(value: T): Json = Json.Number(value.text)
}

internal fun Json.fields(): Map<String, Json> = FreeForm.read(this).values

internal fun <T> Map<String, Json>.must(name: String, form: Form<T>): T =
    form.read(get(name) ?: throw Unreadable("$name is missing"))

internal fun <T : Any> Map<String, Json>.may(name: String, form: Form<T>): T? = given(name, MaybeForm(form))?.value

internal fun <T> Map<String, Json>.given(name: String, form: Form<T>): Given<T>? = get(name)?.let { Given(form.read(it)) }

/** An object of the fields that have a value; a null here is a field that is left out. */
internal fun fieldsOf(vararg fields: Pair<String, Json?>): Json {
    val sent = LinkedHashMap<String, Json>()
    for ((name, value) in fields) if (value != null) sent[name] = value
    return Json.Fields(sent)
}

private fun digits(json: Json): String = (json as? Json.Number)?.digits ?: throw Unreadable("no number")
