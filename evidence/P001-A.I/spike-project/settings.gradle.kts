// Spike for P001-A.I (deleted in P001-A.W). Maven Central is reached through Google's mirror first (D-158).
pluginManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}
rootProject.name = "tribe-spike"
include(":shared", ":androidApp", ":baselineprofile", ":macrobenchmark")
