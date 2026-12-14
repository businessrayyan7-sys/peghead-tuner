plugins {
    id("com.android.application")
}

// Signing comes from environment variables (set by the GitHub workflow from repo secrets).
// Without them the release build is left unsigned, which is fine for a CI check.
val keystorePath: String? = System.getenv("PEGHEAD_KEYSTORE")

android {
    namespace = "com.peghead.tuner"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.peghead.tuner"
        minSdk = 23
        targetSdk = 36
        versionCode = (System.getenv("VERSION_CODE") ?: "11").toInt()
        versionName = System.getenv("VERSION_NAME") ?: "11.0"
    }

    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("PEGHEAD_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("PEGHEAD_KEY_ALIAS") ?: "peghead"
                keyPassword = System.getenv("PEGHEAD_KEY_PASSWORD") ?: System.getenv("PEGHEAD_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystorePath != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.android.billingclient:billing:9.2.1")
}
