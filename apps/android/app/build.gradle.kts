import java.time.Duration

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.baselineprofile)
}

android {
    namespace = "dev.tribe.app"
    compileSdk = 37
    compileSdkMinor = 2
    // The in-app switch must work on a split install without a download.
    bundle.language.enableSplit = false

    defaultConfig {
        applicationId = "dev.tribe.local" // Local builds only, pending OA-04.
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Our server. A build against another one: -Ptribe.api=https://…
        val api = providers.gradleProperty("tribe.api").getOrElse("https://api.tribe.invalid")
        buildConfigField("String", "API", "\"$api\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    // Only the explicit offline comparison gets a separate identity and launcher.
    if (providers.gradleProperty("tribeCompare").orNull == "true") {
        buildTypes.getByName("debug").applicationIdSuffix = ".compare"
        sourceSets.getByName("debug").manifest.srcFile("src/debug/compare/AndroidManifest.xml")
    }

    // The client of the API is made from the contract and compiled into the app where it stands.
    sourceSets.getByName("main").kotlin.directories.add("../../../packages/contracts/src/kotlin")

    buildFeatures {
        buildConfig = true
        compose = true
    }

    testOptions.unitTests.isIncludeAndroidResources = true

    lint {
        warningsAsErrors = true
        checkDependencies = true
        // The player is made of parts that Media3 calls unstable; its version is pinned with a checksum.
        disable += "UnsafeOptInUsageError"
    }
}

kotlin {
    compilerOptions {
        allWarningsAsErrors.set(true)
        extraWarnings.set(true)
        freeCompilerArgs.addAll("-Xjsr305=strict", "-Xjspecify-annotations=strict")
    }
}

// Robolectric fetches its Android jar itself, past Gradle's checksums. Resolve it here and keep Robolectric offline.
val robolectricSdk: Configuration = configurations.create("robolectricSdk") {
    isCanBeConsumed = false
    isTransitive = false
}

class RobolectricSdk(@get:Classpath val jars: FileCollection) : CommandLineArgumentProvider {
    override fun asArguments() = listOf(
        "-Drobolectric.offline=true",
        "-Drobolectric.dependency.dir=${jars.singleFile.parent}",
    )
}

tasks.withType<Test>().configureEach {
    jvmArgumentProviders.add(RobolectricSdk(robolectricSdk))
    maxHeapSize = "1g"
    maxParallelForks = 1
    // RatingTest reads the server's written cases, so a change of them runs it again.
    inputs.file(rootProject.file("../../packages/validators/test/rating.json")).withPathSensitivity(PathSensitivity.RELATIVE)
    // One test that hangs must not hold everybody up.
    timeout = Duration.ofMinutes(15)
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.compose.runtime)
    implementation(libs.compose.ui)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.compose)
    implementation(libs.media3.datasource)
    implementation(libs.media3.exoplayer)
    implementation(libs.media3.hls)
    implementation(libs.media3.session)
    implementation(libs.media3.ui.compose)
    // Keep Compose transitives on the versions verified in P001-A.I without adding libraries.
    constraints {
        implementation(libs.savedstate)
        implementation(libs.concurrent.futures)
        implementation(libs.coroutines.core)
        implementation(libs.profileinstaller)
    }
    testImplementation(libs.junit)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.androidx.junit)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.media3.test.robolectric)
    testImplementation(libs.mockwebserver)
    testImplementation(libs.robolectric)
    robolectricSdk(libs.robolectric.android)
    debugImplementation(libs.compose.ui.test.manifest)
    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.compose.ui.test.junit4)
    baselineProfile(project(":baselineprofile"))
}
