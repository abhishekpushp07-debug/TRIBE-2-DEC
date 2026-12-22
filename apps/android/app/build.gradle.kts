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

    buildFeatures { compose = true }

    lint {
        warningsAsErrors = true
        checkDependencies = true
    }
}

kotlin {
    compilerOptions {
        allWarningsAsErrors.set(true)
        extraWarnings.set(true)
        freeCompilerArgs.addAll("-Xjsr305=strict", "-Xjspecify-annotations=strict")
    }
}

// RatingTest reads the server's written cases, so a change of them runs it again.
tasks.withType<Test>().configureEach {
    inputs.file(rootProject.file("../../packages/validators/test/rating.json")).withPathSensitivity(PathSensitivity.RELATIVE)
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.compose.runtime)
    implementation(libs.compose.ui)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.compose)
    // Keep Compose transitives on the versions verified in P001-A.I without adding libraries.
    constraints {
        implementation(libs.savedstate)
        implementation(libs.concurrent.futures)
        implementation(libs.coroutines.core)
        implementation(libs.profileinstaller)
    }
    testImplementation(libs.junit)
    baselineProfile(project(":baselineprofile"))
}
