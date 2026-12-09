import com.lemonappdev.konsist.api.Konsist
import com.lemonappdev.konsist.api.ext.list.withNameEndingWith
import com.lemonappdev.konsist.api.verify.assertEmpty
import com.lemonappdev.konsist.api.verify.assertFalse
import com.lemonappdev.konsist.api.verify.assertTrue
import org.junit.jupiter.api.Test

class ArchTest {
    private val scope = Konsist.scopeFromProduction(moduleName = "fixture")

    @Test
    fun `public functions neither take nor return Any`() {
        scope.functions().filter { it.hasPublicOrDefaultModifier }
            .assertFalse(additionalMessage = "Replace Any with the real type or a sealed interface.") { fn ->
                fn.returnType?.name == "Any" || fn.parameters.any { it.type.name == "Any" }
            }
    }

    @Test
    fun `screen state is a sealed interface, never a class named UiState`() {
        scope.classes().withNameEndingWith("UiState")
            .assertEmpty(additionalMessage = "Model UiState as a sealed interface: Loading, Empty, Failed, Ready.")
    }

    @Test
    fun `an interface has two production implementations or is sealed`() {
        val parentNames = scope.classes().flatMap { c -> c.parents().map { it.name } } +
            scope.objects().flatMap { o -> o.parents().map { it.name } }
        scope.interfaces().filterNot { it.hasSealedModifier || it.hasFunModifier }
            .assertTrue(additionalMessage = "One implementation is a needless layer: delete the interface and use the class, or make it sealed.") { iface ->
                parentNames.count { it == iface.name } >= 2
            }
    }

    @Test
    fun `state holders do not carry two Boolean flags`() {
        scope.classes().withNameEndingWith("State")
            .assertFalse(additionalMessage = "Two Boolean flags allow impossible states: replace them with one sealed interface.") { cls ->
                cls.properties().count { it.type?.name == "Boolean" } >= 2
            }
    }
}
