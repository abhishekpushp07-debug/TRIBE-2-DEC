package dev.tribe.app.studio

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

private val PICKED = listOf("ep1.mp4", "ep2.mp4", "ep3.mp4", "cut.mp4").map { Picked("content://$it", it, 1) }

/** Every screen of this folder in every state it can have. */
internal val studioStates: List<Shown> = listOf(
    statesOf(Screen.Studio) { StudioPage(it) },
    statesOf(Screen.StudioChannel) { ChannelFormPage(it) },
    statesOf(Screen.StudioDrama("d1")) { DramaFormPage(it) },
    statesOf(Screen.StudioEpisodes("d1"), EpisodeList((1..3).map(::episode), setOf("e2"))) { EpisodeListPage(it) },
    statesOf(Screen.StudioAdd("d1"), BulkPick(Drama(1, mapOf(3 to 1), false, false), PICKED)) { BulkPickPage(it) {} },
    statesOf(Screen.StudioPlan("d1")) { PlanPage(it) },
    statesOf(Screen.StudioCover("d1")) { CoverPage(it) },
    statesOf(Screen.StudioCaptions("e1")) { CaptionEditorPage(it) },
    statesOf(Screen.StudioNumbers("d1")) { NumbersPage(it) },
    statesOf(Screen.StudioCurve("e1")) { CurvePage(it) },
    statesOf(Screen.StudioCodes("d1")) { CodesPage(it) },
    statesOf(Screen.StudioTeam) { TeamPage(it) },
    statesOf(Screen.StudioGuides) { GuidesPage(it) },
).flatten()
