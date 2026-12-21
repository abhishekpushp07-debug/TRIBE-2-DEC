# P006-A.2D · Ten Galaxy Glass directions

These are proposals for the offline comparison. Each direction changes the sky,
glass and display treatment. Hold the content, controls, scroll position, text
scale and language constant when comparing two directions. No winner yet.

## Colour and type

Use the four bands below as source colours. The last row follows reference
04 and C-054. Keep raw colours in the palette, with named roles in screens.

| Band | First | Second | Third | Fourth |
|---|---|---|---|---|
| Sunrise | #FEE2CE | #FDD2C7 | #FCA3A4 | #E78DA5 |
| Cloud Line | #B7E3FB | #ABE0FD | #B7CAFA | #E4C3EA |
| Cruising | #64C5FC | #59BEFD | #489EF4 | #3A86EB |
| Stratosphere | #6F96F0 | #628DEC | #626ACE | #4854B7 |

Keep the galaxy dark. Fade each sky into Deep (#0A0D24), then Void (#05060F).
Use Nebula (#1B1F4B) for depth. A sky colour below is the peak of a translucent
wash on that base. It never fills a page at full strength. Use fixed positions
and seed 18 for any stars or grain. Position pairs give percentages across and
down the viewport from its top left.

Use Star (#F5F7FF) for headings and Muted (#B7C3E8) for supporting words on
a Deep scrim. Use Deep ink on the bright action pill. One cool action colour
also marks focus and progress. Reserve Sunrise #FCA3A4 for a like or celebration.
Do not assign a third accent. Final error colour and contrast checks belong
to 2G and 2P. Give money and long text their own solid Deep surface.

Pair Noto Sans for English with Noto Sans Devanagari for Hindi. Body is 16/24 sp
and labels 14/21 sp. Display entries give size and line height in sp, then
weight, with the same metrics in both scripts. Until 2K verifies an OFL display
face and the delivery cost, use available native faces for a prototype and
record the actual fonts. Use real weights, preserve joined letters and never
add letter spacing in Hindi. Wrap text before reducing space for the action.

## Recipes

Glass entries give Cloud Line #B7CAFA fill opacity, white rim opacity and
Full-tier blur radius in dp. The rim is 1 dp, with white fading from 30% at
the top edge to transparent. Use one soft black shadow at 35%, 8 dp down,
32 dp blur. Actions are pills. Sheet and card corners are 24 dp, menus 16 dp.
Motion specifies the target settling time of a control on supported devices.
Capture the resting state. Keep decoration still in the first comparison.

| ID and name | Sky and distinguishing shape | Action | Glass | Display | Motion target |
|---|---|---|---|---|---|
| ASTRA · Astra Tribe | Indigo #4854B7 at 36% with a tight cyan #59BEFD core at 74,23 and 84 crisp stars | #59BEFD | 12%, 22%, 24 | 28/42, 600 | Tab lens stretches halfway, settles in 240 ms |
| TIDAL · Tidal Nebula | Ocean #489EF4 at 25%, two broad curved bands crossing the left edge at 28% and 44% height | #64C5FC | 10%, 20%, 20 | 30/45, 500 | A shallow horizontal stretch settles in 260 ms |
| DUNE · Dune Aurora | Violet #626ACE at 30% above an arc of Sunrise #FCA3A4 at 16% near 50,78 | #59BEFD | 14%, 22%, 24 | 30/45, 600 | A pill expands from the touch point in 230 ms |
| NIGHT · Night Calm | Void dominates, #4854B7 at 12% in the bottom right and 18 faint stars | #64C5FC | 8%, 18%, 0 | 26/39, 500 | No drift, a 140 ms selection fade |
| STAGE · Stage Light | Two narrow cones in #628DEC at 24% from 22,0 and 78,0 meet behind the cover | #59BEFD | 12%, 24%, 24 | 32/48, 600 | Selected rim brightens once in 200 ms |
| FILM · Film Grain | Low #4854B7 horizon at 18%, fixed fine grain on the sky only, edges fall to Void | #64C5FC | 10%, 18%, 16 | 28/42, 500 | A cover expands in 250 ms, controls wait for it to settle |
| BLOOM · Bloom | Three overlapping soft lobes of #E4C3EA at 12% and #E78DA5 at 10% near 75,25 | #59BEFD | 14%, 24%, 22 | 30/45, 500 | Action group swells together in 240 ms |
| WARM · Warm Studio | One low pool of #FDD2C7 at 14% behind a lesson cover at 32,62, sparse stars above | #64C5FC | 13%, 20%, 20 | 28/42, 600 | A lesson card rises 4 dp on press in 210 ms |
| STICKER · Sticker Galaxy | #6F96F0 at 24% and two fixed original orbit cutouts at 12,22 and 88,66, away from words | #59BEFD | 12%, 24%, 18 | 30/45, 600 | A save icon fills in 180 ms with no bounce |
| VELOCITY · Velocity | #628DEC at 28% behind 24 diagonal star trails, 4–14 dp long on a 25° axis | #64C5FC | 9%, 20%, 16 | 26/39, 600 | Tab indicator travels in 170 ms, no overshoot |

Static uses a pre-blurred still backdrop, tint, rim and shadow. Lite reserves
supported blur for a header. Full may use cropped blur on Android 12+ and
AGSL lenses on Android 13+. Count a moving or held lens as one live layer.
Use one renderer, stop it at rest and pause the sky when the app or screen is hidden.
Limit any later moving sky to 30 fps. With reduced motion show the new state
directly. Springs settle in under 300 ms. A knob or lens may overshoot once
by at most 4% of its travel. Keep at most one droplet action, one moving badge
and one open list per screen. All motion remains subject to the phone gate.

## Five shared debug scenes

Use the same authored local fixtures and native semantics for all ten rows.
Mark the comparison as Demo / डेमो. Back goes to the previous comparison
screen. The public app starts on empty Home as before. None of these fixtures
grants access, makes a purchase or represents actual member activity.

| Scene | Shared first frame and local action | Relevant Galaxy Glass §12 rows |
|---|---|---|
| FEED | For you / आपके लिए selected beside Latest / नया. One lesson cover, one episode and a club entry. Switching tabs moves the selected pill. A like toggles 128 and 129. | Feed and Home, V7 tabs, V9 like, V6 cover and Back |
| PLAYER | A paused episode at 00:13 of 00:42. Scrub / आगे या पीछे करें changes local progress. Show speed in its own sheet. Keep the frame edge to edge with shadowed controls and no blur sampling. | Player, V5 scrubber and speed, V7 volume |
| CLASS | Music lesson / संगीत की क्लास. Two of five lessons complete, five segments and a round play action on Next lesson / अगला पाठ. | Class and club, V6 progress and next card |
| CLUB | A creator tier at ₹99 per month / ₹99 प्रति माह on a solid strip. Two small planets on the cover. Join / जुड़ें changes to Joining / जुड़ रहे हैं and Joined / जुड़ गए in demo state. | Class and club, V1 tier and V7, V4, V9, V6 join states |
| PAYWALL | Single episode, one-time ₹19 / एक बार ₹19. Solid summary and amount, separate slide control with ticks, equivalent accessible button and Not now / अभी नहीं. End the local interaction with an explicit demo result. | Paywall, V4 and V5 confirmation rail, V6 summary |

Start with 16 dp side margins at 320 × 640 dp and 24 dp at 412 × 915 dp.
Keep native safe insets, a 48 dp minimum hit area and flexible text height.
When copy grows, wrap or stack the actions and let the page scroll. Never
crop a price or hide the exit. Localize every visible and spoken string.
Later media, billing and enrolment behavior belong to their own phases.
