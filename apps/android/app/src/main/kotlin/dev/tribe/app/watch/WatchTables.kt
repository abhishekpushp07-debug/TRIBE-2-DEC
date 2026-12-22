package dev.tribe.app.watch

/** Places, watch records, typed text and settings of a viewer. */
internal val watchTables = Tables(
    "watch",
    "create table places (episode text primary key, drama text not null, number int not null, " +
        "place_ms int not null, length_ms int, finished int not null, at int not null)",
    "create index places_drama on places (drama, at)",
    "create table records (id text primary key, episode text not null, at int not null, body text not null, " +
        "closed int not null)",
    "create table drafts (name text primary key, body text not null, version text, operation text, at int not null)",
    "create table settings (name text primary key, value text not null)",
    "create table finished (drama text primary key)",
)
