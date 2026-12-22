# P006-A.2B · What to carry into the Android comparison

Sources were reviewed on 21–22 December 2026 UTC. Dates beside sources are
publication or documentation update dates where available. The design choices
below are proposals for Tribe. No device measurements or rival timings were taken.

## Keep controls visible without covering the content

- [Apple, Meet Liquid Glass, WWDC25](https://developer.apple.com/videos/play/wwdc2025/219/)
  (9 June 2025). Apple separates navigation and controls from content. Its
  examples show dimming behind controls to protect legibility and warn that
  overlapping glass surfaces make the hierarchy harder to read.
- [Google Design, Better, Easier, Emotional UX](https://design.google/library/expressive-material-design-google-research)
  (undated). The Material 3 Expressive research describes benefits from making
  important actions easy to find. A rearranged playlist and email controls
  stripped of labels performed worse in their usability studies.
  [Google's Android announcement](https://blog.google/products-and-platforms/platforms/android/material-3-expressive-android-wearos-launch/)
  (13 May 2025) describes responsive controls and stronger type hierarchy.

**Apply in 2E.** Put one labelled primary action beside the relevant content.
Keep lesson order, controls and copy stable across all ten directions. Put
the lesson title on a dark scrim and prices on an opaque summary. Use the
same visible and spoken action in English and Hindi. On narrow screens let
the action wrap below the title. Check whether a reader can still identify
the next lesson at 200% text size. Keep the photo or video brighter than the
surface supporting its controls.

## Separate the backdrop from text before adding blur

- [Android, Blurring in Compose](https://developer.android.com/develop/ui/compose/graphics/blur/overview)
  (updated 9 December 2026). A surface blur includes the composable's children.
  It uses a separate graphics layer. Uniform blur needs API 31 and progressive
  blur API 33. Unsupported versions leave the content sharp. The edge treatment
  determines clipping and sampling beyond the bounds.
- [Android, RenderEffect](https://developer.android.com/reference/android/graphics/RenderEffect)
  (updated 17 December 2026). The API 31 blur operates on its input or the
  installed render node. The API 33 runtime shader effect can take the node
  contents as an input shader.
- [Android, Graphics modifiers](https://developer.android.com/develop/ui/compose/graphics/draw/modifiers)
  (updated 16 December 2026). Compose caches drawing objects until relevant
  size or state changes. An effect can also introduce an offscreen buffer.

**Apply in 2E and 2H.** Keep the seeded comparison sky cached and still.
For a later frosted header, isolate the matching region of the sky, allow
for edge sampling, and clip its output to the header shape. Draw crisp text
and icons afterward. Blurring a parent containing the title would blur the
title too. A shape clip alone gives no evidence of a smaller GPU workload.
Use tint, rim and a pre-blurred still when live blur cannot be supported.
Check bright edges, a scrolling cover and a solid fallback. Keep the player
free of blur over video. Tribe's two-layer ceiling comes from Rule 92.

## Keep any lens local

- [Android, AGSL](https://developer.android.com/develop/ui/views/graphics/agsl)
  and [Using AGSL](https://developer.android.com/develop/ui/views/graphics/agsl/using-agsl)
  (both updated 23 October 2026). Android 13 adds programmable RuntimeShader
  behaviour. Android describes the extra cost of applying a runtime effect
  to a parent and all its children compared with drawing a custom view.
- [Skia, SkSL and runtime effects](https://skia.org/docs/user/sksl/)
  (undated). Skia shaders receive local coordinates and return premultiplied
  colours. Both details matter at the edge of a translucent shape.

**Apply in 2H–2J.** Limit a candidate lens to the moving thumb on a supported
Full-tier device. Position the sample in the thumb's local coordinate space.
Compare the transparent edge against dark and bright backgrounds at both
phone sizes. Use the control's own ticks as the sample, never a playing
video. Keep the label and hit target independent of the shader. Release
the effect at rest and show a plain selected thumb with reduced motion.
Check API availability against the pinned Compose build before adoption.

## Measure the feed and the response to a tap separately

- [Meta, Accelerating our Android apps with Baseline Profiles](https://engineering.fb.com/2025/10/01/android/accelerating-our-android-apps-with-baseline-profiles/)
  (1 October 2025). Meta treats scrolling and navigation after launch as
  separate user journeys. It describes profiling Instagram feed scrolling
  and inbox navigation and observing regressions from some larger profiles.
- [Meta, Scaling Instagram Explore recommendations](https://engineering.fb.com/2023/08/09/ml-applications/scaling-instagram-explore-recommendations-system/)
  (9 August 2023). Explore narrows candidates in stages and reuses computed
  data to limit ranking work. This describes server ranking for Explore.
  It gives no Android tap-to-feedback time.
- [YouTube, recommendation system](https://blog.youtube/inside-youtube/on-youtubes-recommendation-system/)
  (15 September 2021) distinguishes Home discovery from suggestions beside
  the current video. [YouTube, player updates](https://blog.youtube/news-and-events/youtube-new-features-2023/)
  (17 October 2023) describes press-and-hold speed changes, larger previews
  while seeking, vibration at the original position and visible like feedback.

**Apply in 2E and 2Q.** Make the pressed state local. For a seek, show the
thumb and preview immediately and track the first frame after release as a
separate event. For an enrolment or payment, distinguish a press, waiting
for confirmation and an actual success. Only fixtures may simulate success
in the debug comparison. A feed should keep scrolling while more items load.
Profile a repeatable feed scroll and a trip from a feed cover to a lesson
separately from cold startup. Measure a press to its first visible response
separately from tap to first usable content.

**Evidence still needed.** These posts do not establish Instagram or
YouTube's current Android tap latency, cache policy for this journey, or
frame rate on the target phones. The under-100-ms response and 60 fps
targets are Tribe's own. Report real phone measurements under Rule 92.
Any rival comparison also needs the matched runs in
`docs/CLAUDE-DETAIL.md` section 2. A screenshot can show placement and
contrast. It cannot establish the timing of a response.
