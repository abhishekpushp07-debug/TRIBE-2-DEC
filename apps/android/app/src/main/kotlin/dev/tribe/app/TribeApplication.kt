package dev.tribe.app

import android.app.Application

class TribeApplication : Application() {
    private var made: Graph? = null

    /** Made when somebody first asks, not with the process: a job or an alert that needs one part makes only that part. */
    internal var graph: Graph
        get() = made ?: Graph(this).also { made = it }
        set(value) {
            made = value
        }
}
