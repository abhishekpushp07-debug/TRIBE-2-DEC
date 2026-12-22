package dev.tribe.app

import android.app.Application
import android.os.SystemClock
import dev.tribe.app.design.FrameProof
import dev.tribe.app.design.QualitySession
import dev.tribe.app.design.phoneSignals
import dev.tribe.app.shell.PhoneStore
import dev.tribe.app.shell.SessionRoutes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class TribeApplication : Application() {
    internal val quality = QualitySession()

    override fun onCreate() {
        super.onCreate()
        quality.start(FrameProof()) { phoneSignals(this) }
    }

    internal val sessions by lazy {
        SessionRoutes(PhoneStore.queryFiles(this), PhoneStore.draftFiles(this),
            forgetLogin = {
                withContext(Dispatchers.IO) {
                    PhoneStore.update(this@TribeApplication) { it.signOut() }
                }
            },
            nowMillis = SystemClock::elapsedRealtime,
        )
    }
}
