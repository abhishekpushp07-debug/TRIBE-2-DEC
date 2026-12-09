apply(plugin = "dev.detekt")
configure<dev.detekt.gradle.extensions.DetektExtension> {
    buildUponDefaultConfig.set(true)
    providers.gradleProperty("cfg").orNull?.let { config.setFrom(rootProject.file(it)) }
    source.setFrom(rootProject.file("../spike-src"))
}
dependencies { "detektPlugins"("io.nlopez.compose.rules:detekt:0.6.10") }
