apply(plugin = "org.jetbrains.kotlin.jvm")

fun flag(name: String) = providers.gradleProperty(name).map { it.toBoolean() }.orElse(false)

configure<org.jetbrains.kotlin.gradle.dsl.KotlinJvmProjectExtension> {
    compilerOptions {
        allWarningsAsErrors.set(flag("werror"))
        extraWarnings.set(flag("wextra"))
        freeCompilerArgs.add("-Xrender-internal-diagnostic-names")
        freeCompilerArgs.addAll(providers.gradleProperty("xargs").map { it.split(",").filter(String::isNotBlank) }.orElse(emptyList()))
    }
    if (flag("explicit").get()) explicitApi()
}
dependencies { "compileOnly"("com.google.code.findbugs:jsr305:3.0.2") }

if (flag("direct").get()) {
    configure<SourceSetContainer> { named("main") { java.srcDir("src/direct/java") } }
    configure<org.jetbrains.kotlin.gradle.dsl.KotlinJvmProjectExtension> { sourceSets.named("main") { kotlin.srcDir("src/direct/kotlin") } }
}

if (flag("rvdsl").get()) {
    configure<org.jetbrains.kotlin.gradle.dsl.KotlinJvmProjectExtension> {
        @OptIn(org.jetbrains.kotlin.gradle.ExperimentalKotlinGradlePluginApi::class)
        returnValueCheckerMode = org.jetbrains.kotlin.gradle.dsl.ReturnValueCheckerMode.Full
    }
}
