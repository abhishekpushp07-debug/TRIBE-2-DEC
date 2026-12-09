apply(plugin = "org.jetbrains.kotlin.jvm")
apply(plugin = "dev.detekt")

val cfg = providers.gradleProperty("cfg").orNull
configure<dev.detekt.gradle.extensions.DetektExtension> {
    buildUponDefaultConfig.set(true)
    if (cfg != null) config.setFrom(rootProject.file(cfg))
    if (providers.gradleProperty("ignore").isPresent) ignoreFailures.set(true)
    if (providers.gradleProperty("never").isPresent) failOnSeverity.set(dev.detekt.gradle.extensions.FailOnSeverity.Never)
}
dependencies {
    "implementation"(project(":stubs"))
    "detektPlugins"("io.nlopez.compose.rules:detekt:0.6.10")
    "detektPlugins"("dev.detekt:detekt-report-complexity:2.0.0-alpha.7")
    if (providers.gradleProperty("ktlint").isPresent) {
        "detektPlugins"("dev.detekt:detekt-rules-ktlint-wrapper:2.0.0-alpha.7")
    }
    "testImplementation"("com.lemonappdev:konsist:0.18.1")
    "testImplementation"("org.junit.jupiter:junit-jupiter:5.11.4")
    "testRuntimeOnly"("org.junit.platform:junit-platform-launcher:1.11.4")
}
tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    testLogging { events("passed", "failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL; showStandardStreams = false }
}
