package dev.tribe.app.studio

import dev.tribe.app.Screen
import dev.tribe.app.kit.Shown
import dev.tribe.app.kit.statesOf

/** Every screen of this folder in every state it can have. */
internal val studioStates: List<Shown> = listOf(
    statesOf(Screen.Studio) { StudioPage(it) },
    statesOf(Screen.StudioChannel) { ChannelFormPage(it) },
    statesOf(Screen.StudioDrama("d1")) { DramaFormPage(it) },
    statesOf(Screen.StudioEpisodes("d1")) { EpisodeListPage(it) },
    statesOf(Screen.StudioPlan("d1")) { PlanPage(it) },
    statesOf(Screen.StudioCover("d1")) { CoverPage(it) },
    statesOf(Screen.StudioCaptions("e1")) { CaptionEditorPage(it) },
    statesOf(Screen.StudioNumbers("d1")) { NumbersPage(it) },
    statesOf(Screen.StudioCurve("e1")) { CurvePage(it) },
    statesOf(Screen.StudioCodes("d1")) { CodesPage(it) },
    statesOf(Screen.StudioTeam) { TeamPage(it) },
    statesOf(Screen.StudioGuides) { GuidesPage(it) },
).flatten()
