plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.kmp.library)
}
kotlin {
    android {
        namespace = "dev.tribe.spike.shared"
        compileSdk { version = release(37) { minorApiLevel = 2 } }
        minSdk = 26
    }
    sourceSets {
        commonMain.dependencies { implementation(libs.kotlinx.coroutines.core) }
    }
}
