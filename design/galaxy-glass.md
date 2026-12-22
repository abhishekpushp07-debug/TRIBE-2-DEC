# Galaxy Glass on Android

**Start with the content.** Give the screen one primary action. Keep the
background dark in both languages. A user should be able to read a price,
identify the selected control and leave the screen with motion disabled.

## Choose a surface

| Content | Surface | Example |
|---|---|---|
| Header, tab bar, chip, toast or bottom sheet | Cropped glass over a visible background. Use a stable dark backing below labels. | [Selected screen](../apps/android/app/src/test/screenshots/club-picker/picker-hi-small.png) |
| Lesson, club or feed card | Tint and rim around a short summary. Give artwork more light than the card. | [Lesson](../apps/android/app/src/test/screenshots/class/astra-en-small.png) |
| Video | Full bleed above the sky. Keep the picture clear. Place controls on their own backing. | [Paused player](../apps/android/app/src/test/screenshots/player/astra-hi-small.png) |
| Unlock wall or checkout | Glass can frame the action. Place each amount on solid colour. A confirmation or receipt panel must be at least 92% opaque. | [Price](../apps/android/app/src/test/screenshots/paywall/astra-hi-small.png) |
| Forms, long text, legal copy, statements, financial errors and staff tools | Solid surfaces. Keep staff consoles dense and still. | [Console guidance](../specs/P006-2/brief.md) |

A translucent rim is decorative. Use an outline or another shape for a
selected row, focus or incomplete progress. Keep the same state available
to accessibility services. A slide to confirm needs an equivalent button
and a way to leave. A partial drag or cancellation must leave it unconfirmed.

## Choose colour and type

- Use named roles from [the palette](../specs/P006-2/directions.md). Keep
  raw colour values in tokens. Use at most **two accents** per screen.
  Cool blue marks actions. Warm Sunrise marks a like, celebration or live
  moment. If an error needs another colour, drop a competing accent and
  include a clear text explanation. Limit glow to live, unlocked, selected
  and focused elements.
- Check the brightest sky and the lightest point of every image behind
  the control. Put a scrim behind words over a moving sky. Require 4.5:1
  for body text and 3:1 for large text and meaningful control outlines.
  A good average cannot compensate for an unreadable patch.
- Use a line height of at least 1.5 times the font size for Hindi. Avoid
  synthesized bold. Let headings and amounts wrap. Give each action a
  minimum 48 × 48 dp target. At 200% text, keep a reachable way back and
  scroll remaining content. Check clipped vowel marks and missing labels.

## Control motion and cost

| Tier | Rendering allowed after phone verification |
|---|---|
| Static | Fixed sky. Over the sky use pre-rendered blur, tint, rim and shadow. Provide a readable solid backing where the background cannot be pre-rendered. |
| Lite | Static sky and cropped header blur on supported Android 12+ devices. |
| Full | Galaxy drift up to 30 fps and cropped blur. Lens effects require Android 13+ and a measured frame budget. |

Start at Static without device evidence. On a missed frame budget step down
for the session. Limit live blur to two layers across the whole screen,
including any held or moving lens. Avoid full-screen blur and live blur over
playing video on budget phones. Pause hidden and background work. A still
screen should schedule no decorative frames.

Use one renderer. Limit the screen to one droplet action, one moving badge
and one open list. Give tap feedback within 100 ms. Finish a spring in
under 300 ms. Only a knob or lens may overshoot once, by up to 4% of travel.
Avoid bouncing loaders. With reduced motion show the final state immediately
and retain every action. Reserve toasts for new information.

## Review before shipping

1. Match the feature to its [reference rows](../memory/product/TRIBE-BUILD-GUIDE/GALAXY-GLASS.md#12-the-owners-11-videos-12-dec-2026-every-element-and-where-it-lives).
   Exercise the loading, empty, ready, failed and access-changed states
   that apply. Include offline and recovery behavior.
2. Inspect English and Hindi at default and double text size. Check
   TalkBack order, selected state, Back, keyboard access and cancellation.
   Record device, tier, font scale and screen dimensions.
3. On the ₹10–15k phone, measure 60 fps scroll and tap feedback under
   100 ms. Record the cold start and compare release bundles with and
   without the design layer. Its allowance is 350 KB. A screenshot or
   a debug APK size cannot establish those measurements.

The [scorecard](scorecard.md) records the static comparison. The final
direction, error token, moving-content fallback and phone results remain
open. See [the design budget](../docs/CLAUDE-DETAIL.md#6-galaxy-glass-design),
the [phase](../memory/product/TRIBE-BUILD-GUIDE/phases/P006.md) and
[rulings C-018, C-052, C-053 and C-054](../plan/conflicts.md). D-218
supersedes the old light-theme request.
