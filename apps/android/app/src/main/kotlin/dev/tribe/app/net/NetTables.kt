package dev.tribe.app.net

import dev.tribe.app.watch.Tables

/** The last wish of a viewer for each target. */
internal val netTables = Tables(
    "net",
    "create table wishes (kind text not null, target text not null, wanted int not null, sent int not null, " +
        "at int not null, primary key (kind, target))",
)
