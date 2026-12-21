package dev.tribe.app

import android.app.Application
import android.os.SystemClock
import dev.tribe.app.shell.PhoneStore
import dev.tribe.app.shell.SessionRoutes

class TribeApplication : Application() {
    internal val sessions by lazy {
        SessionRoutes(PhoneStore.queryFiles(this), PhoneStore.draftFiles(this), SystemClock::elapsedRealtime)
    }
}
