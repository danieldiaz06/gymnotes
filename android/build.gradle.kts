plugins {
    // Trae Kotlin incluido. La app no tiene código propio: abre la web con el navegador del móvil.
    id("com.android.application") version "9.3.1"
}

// GitHub Actions pone el número de compilación; en local es 1 y la app no se actualiza sola.
val compilacion = System.getenv("COMPILACION")?.toIntOrNull() ?: 1
val almacen = System.getenv("FIRMA_ARCHIVO")

android {
    namespace = "com.misapps.gymnotes"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.misapps.gymnotes"
        minSdk = 26
        targetSdk = 36
        versionCode = compilacion
        versionName = "1.0.$compilacion"
    }
    signingConfigs {
        if (almacen != null) create("propia") {
            storeFile = file(almacen)
            storePassword = System.getenv("FIRMA_CLAVE")
            keyAlias = "agenda"
            keyPassword = System.getenv("FIRMA_CLAVE")
            storeType = "pkcs12"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName(if (almacen != null) "propia" else "debug")
        }
    }
    lint {
        disable += setOf("SetTextI18n", "HardcodedText")
    }
}

dependencies {
    // La forma oficial de abrir una web instalada como app, con el Chrome del móvil.
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
