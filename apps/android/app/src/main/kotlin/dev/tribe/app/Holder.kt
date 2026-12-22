package dev.tribe.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel

/**
 * What one page has loaded. It lives as long as the page stands in a stack, also while the player covers it or another tab
 * is open, and ends when Back takes the page away.
 */
internal class Holder {
    val scope: CoroutineScope = MainScope()
    private val things = HashMap<Class<*>, Any>()

    fun <T : Any> get(type: Class<T>, make: (CoroutineScope) -> T): T =
        checkNotNull(type.cast(things.getOrPut(type) { make(scope) }))

    fun close() {
        scope.cancel()
        things.clear()
    }
}

internal val LocalHolder = staticCompositionLocalOf<Holder> { error("A page is drawn inside the shell or by AppRule") }

/** The state holder of this page, made once: `val page = held { HomePage(graph.pages, it) }`. */
@Composable
internal inline fun <reified T : Any> held(noinline make: (CoroutineScope) -> T): T =
    LocalHolder.current.get(T::class.java, make)
