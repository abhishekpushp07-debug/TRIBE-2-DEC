plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.baselineprofile)
}
android {
    namespace = "dev.tribe.spike"
    compileSdk = 37
    compileSdkMinor = 2
    defaultConfig {
        applicationId = "dev.tribe.spike"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.0.1-spike"
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("debug") // spike only: size measurement, never distributed
        }
    }
    buildFeatures { compose = true }
}
dependencies {
    implementation(project(":shared"))
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.media3.exoplayer)
    implementation(libs.media3.exoplayer.hls)
    implementation(libs.media3.ui.compose)
    implementation(libs.profileinstaller)
    baselineProfile(project(":baselineprofile"))
}
