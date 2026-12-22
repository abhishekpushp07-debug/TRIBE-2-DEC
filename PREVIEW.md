# Tribe Android preview

Home par **हिन्दी** ya **English** dabakar bhasha turant badlein.
**Settings** ya **सेटिंग्स** mein teen vikalp hain. Bhara hua gola
maujooda chunaav batata hai. **Phone language** ya **फ़ोन की भाषा**
chunein to app phone ki bhasha ke saath badlega. Hindi aur English
dono bina download ke milengi. **Back** ya **वापस** se chunaav
badle bina Home par laut sakte hain.

Bhasha ke button ke peeche ab gehra rang hai. Agar setting save na ho,
tab bhi phone ghumane par aapki chuni bhasha screen par bani rehti hai.
Bilkul nayi shuruaat par wahi bhasha khulti hai jo save hui thi.
Bade font par heading aur button ko alag jagah milti hai. Phone ki
local files backup aur transfer se bahar rakhi gayi hain.

## Home aur Settings

| Screen | हिन्दी | English |
|---|---|---|
| Home | [देखें](evidence/P006-1/settings/png/hi-100-home.png) | [View](evidence/P006-1/settings/png/en-100-home.png) |
| Settings | [देखें](evidence/P006-1/settings/png/hi-100-settings.png) | [View](evidence/P006-1/settings/png/en-100-settings.png) |
| Settings at 200% | [देखें](evidence/P006-1/settings/png/hi-200-settings.png) | [View](evidence/P006-1/settings/png/en-200-settings.png) |

[Saari 12 tasveerein aur jaanch](reports/P006-1.md) mein dono bhashaon
mein button aur chunaav dekh sakte hain. Ye Android ke local test mein
li gayi hain. Phone par jaanch abhi baaki hai.

## Pehle ka Home

| Screen | हिन्दी | English |
|---|---|---|
| Small | [देखें](apps/android/app/src/test/screenshots/home/hi-small.png) | [View](apps/android/app/src/test/screenshots/home/en-small.png) |
| Large | [देखें](apps/android/app/src/test/screenshots/home/hi-large.png) | [View](apps/android/app/src/test/screenshots/home/en-large.png) |
| Small at 200% | [देखें](apps/android/app/src/test/screenshots/home/hi-small-200.png) | [View](apps/android/app/src/test/screenshots/home/en-small-200.png) |

Chhoti window mein bhi “फिर कोशिश करें” ki dono line button ke beech mein dikhti hain.

[240 dp par dekhein](evidence/P006-1/header/narrow/hi-240-failed-bottom.png) · [Capture details](reports/P006-1.md)

## Local debug build

APK ka naam `Tribe-P006-debug.apk` hai. Yeh offline Home kholta hai.
Public download abhi publish nahi hua hai.

1. Chat se APK ko apne Android test phone par download karein.
2. File kholein aur zaroorat ho to isi file manager ko install ki permission dein.
3. Install karke Tribe kholein. Permission di thi to kaam ke baad hata dein.
# Tribe · Galaxy Glass

Class, Club, Feed, Player aur keemat ke demo ko 10 design mein dekh sakte hain.
Class mein paanch mein se do paath poore hain. Yeh sample data hai.
Tribe Demo aur Home alag install hote hain. Demo bina internet ke chalega.

1. Chat se `Tribe-Design-Demo.apk` apne Android test phone par download karein.
2. File kholein, zaroorat ho to sirf isi installer ko permission dein aur install karein.
3. Tribe Demo kholein. Agar install permission di thi to use wapas hata dein.

Upar design ka naam dabakar Hindi, English ya koi doosra design chunein.
**Choose a screen** ya **स्क्रीन चुनें** se paanchon screen khulti hain.
Jis screen par aap hain uske naam ke chaaron taraf ek lakeer dikhegi.
Back se pichhli screen par laut sakte hain.
**Design guide** ya **डिज़ाइन गाइड** se chune hue design ke rang aur
aksharon ka aakar dekhein. Timeline ko khiskayein. Reset se sirf guide
ka samay 13 second par lautega. Uske neeche **Screen states** ya
**स्क्रीन की स्थितियाँ** mein **अगली स्थिति** dabayein. Loading, khaali
Home, taiyaar content, access hatna aur error dekhein. Error par
**फिर कोशिश करें** se content wapas aata hai. Yeh sample offline hai.

Aur neeche **अपलोड का नमूना** mein 8 MB mein se 2 MB poore hain.
**रोकें** aur phir **जारी रखें** se ginti wahin rahegi. **अगला भाग**
dabane par 2 MB aur judenge. 100% par **फिर शुरू करें** se namoona
wapas 25% par aayega. Koi file nahin bheji jaati.
[रुका हुआ](evidence/P006-2/guide-upload/card-hi-100-paused.png) ·
[पूरा हुआ](evidence/P006-2/guide-upload/card-hi-200-100.png)

Wapas dabakar design menu kholein.

- **Music lesson** mein **अगला पाठ** aur phir **पाठ पूरा करें** dabayein.
  Neeche [paath ka number](evidence/P006-2/lesson-toast/hi-100-3.png)
  aur **वापस लें** dikhega. Card hatne par bhi **पिछले पाठ को अधूरा करें**
  se pichhla kadam wapas le sakte hain.
- **Orbit Club** mein ₹99 mahine ki sample keemat hai. Join karke demo club
  chhod sakte hain. Koi charge nahi lagega.
- **Feed** mein Latest dabakar kram badlein. Dil dabakar episode ko like
  karein. Dobara dabane par like hat jayega. Card se uski screen khulegi.
- **Episode player** mein line par ungli khiskakar 42 second ke episode ka
  samay badlein. Speed se gati chunein. Yeh tasveer hai, video nahi chalta.
  **Minimize** ya **छोटा करें** se Feed mein lautein. Neeche **प्लेयर खोलें**
  ya episode par tap karne se samay aur gati dono wapas milenge.
  Card hatane ke liye × dabayein ya card ki chaudai ka kam se kam
  40% baayen ya daayen swipe karke ungli chhodein. Agli baar episode
  13 second aur 1× se khulega. Chhota swipe karne par card wahin rahega.
  [हिन्दी](apps/android/app/src/test/screenshots/mini-player/mini-hi-small.png)
  · [English](apps/android/app/src/test/screenshots/mini-player/mini-en-small.png)
- **Price preview** mein ₹19 sirf demo hai. Teer ko daayin taraf poora
  khiskayein ya rakam ka button dabayein. Abhi nahin se laut sakte hain.
  Koi paisa nahi katega aur koi episode unlock nahi hoga.

Phone par touch feedback chalu ho to Feed ka tab, like ya speed badalne par
halka sanket mil sakta hai. Android 11 se paath poora karne aur slide adhoori
chhodne ke alag sanket hain. Demo mein paise katne ka sanket nahi aata.

Demo band karne par badlaav bhool jaata hai.
Yeh local debug build hai. Koi public release upload nahi hua hai.

[200 screenshots, dono menu aur design guide](reports/P006-2.md)

## Music lesson

| Design | हिन्दी | English |
|---|---|---|
| Astra Tribe | [देखें](apps/android/app/src/test/screenshots/class/astra-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/astra-en-small.png) |
| Tidal Nebula | [देखें](apps/android/app/src/test/screenshots/class/tidal-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/tidal-en-small.png) |
| Dune Aurora | [देखें](apps/android/app/src/test/screenshots/class/dune-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/dune-en-small.png) |
| Night Calm | [देखें](apps/android/app/src/test/screenshots/class/night-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/night-en-small.png) |
| Stage Light | [देखें](apps/android/app/src/test/screenshots/class/stage-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/stage-en-small.png) |
| Film Grain | [देखें](apps/android/app/src/test/screenshots/class/film-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/film-en-small.png) |
| Bloom | [देखें](apps/android/app/src/test/screenshots/class/bloom-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/bloom-en-small.png) |
| Warm Studio | [देखें](apps/android/app/src/test/screenshots/class/warm-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/warm-en-small.png) |
| Sticker Galaxy | [देखें](apps/android/app/src/test/screenshots/class/sticker-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/sticker-en-small.png) |
| Velocity | [देखें](apps/android/app/src/test/screenshots/class/velocity-hi-small.png) | [View](apps/android/app/src/test/screenshots/class/velocity-en-small.png) |

## Orbit Club

| Design | हिन्दी | English |
|---|---|---|
| Astra Tribe | [देखें](apps/android/app/src/test/screenshots/club/astra-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/astra-en-small.png) |
| Tidal Nebula | [देखें](apps/android/app/src/test/screenshots/club/tidal-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/tidal-en-small.png) |
| Dune Aurora | [देखें](apps/android/app/src/test/screenshots/club/dune-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/dune-en-small.png) |
| Night Calm | [देखें](apps/android/app/src/test/screenshots/club/night-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/night-en-small.png) |
| Stage Light | [देखें](apps/android/app/src/test/screenshots/club/stage-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/stage-en-small.png) |
| Film Grain | [देखें](apps/android/app/src/test/screenshots/club/film-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/film-en-small.png) |
| Bloom | [देखें](apps/android/app/src/test/screenshots/club/bloom-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/bloom-en-small.png) |
| Warm Studio | [देखें](apps/android/app/src/test/screenshots/club/warm-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/warm-en-small.png) |
| Sticker Galaxy | [देखें](apps/android/app/src/test/screenshots/club/sticker-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/sticker-en-small.png) |
| Velocity | [देखें](apps/android/app/src/test/screenshots/club/velocity-hi-small.png) | [View](apps/android/app/src/test/screenshots/club/velocity-en-small.png) |

## Feed

| Design | हिन्दी | English |
|---|---|---|
| Astra Tribe | [देखें](apps/android/app/src/test/screenshots/feed/astra-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/astra-en-small.png) |
| Tidal Nebula | [देखें](apps/android/app/src/test/screenshots/feed/tidal-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/tidal-en-small.png) |
| Dune Aurora | [देखें](apps/android/app/src/test/screenshots/feed/dune-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/dune-en-small.png) |
| Night Calm | [देखें](apps/android/app/src/test/screenshots/feed/night-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/night-en-small.png) |
| Stage Light | [देखें](apps/android/app/src/test/screenshots/feed/stage-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/stage-en-small.png) |
| Film Grain | [देखें](apps/android/app/src/test/screenshots/feed/film-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/film-en-small.png) |
| Bloom | [देखें](apps/android/app/src/test/screenshots/feed/bloom-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/bloom-en-small.png) |
| Warm Studio | [देखें](apps/android/app/src/test/screenshots/feed/warm-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/warm-en-small.png) |
| Sticker Galaxy | [देखें](apps/android/app/src/test/screenshots/feed/sticker-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/sticker-en-small.png) |
| Velocity | [देखें](apps/android/app/src/test/screenshots/feed/velocity-hi-small.png) | [View](apps/android/app/src/test/screenshots/feed/velocity-en-small.png) |

## Episode player

| Design | हिन्दी | English |
|---|---|---|
| Astra Tribe | [देखें](apps/android/app/src/test/screenshots/player/astra-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/astra-en-small.png) |
| Tidal Nebula | [देखें](apps/android/app/src/test/screenshots/player/tidal-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/tidal-en-small.png) |
| Dune Aurora | [देखें](apps/android/app/src/test/screenshots/player/dune-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/dune-en-small.png) |
| Night Calm | [देखें](apps/android/app/src/test/screenshots/player/night-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/night-en-small.png) |
| Stage Light | [देखें](apps/android/app/src/test/screenshots/player/stage-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/stage-en-small.png) |
| Film Grain | [देखें](apps/android/app/src/test/screenshots/player/film-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/film-en-small.png) |
| Bloom | [देखें](apps/android/app/src/test/screenshots/player/bloom-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/bloom-en-small.png) |
| Warm Studio | [देखें](apps/android/app/src/test/screenshots/player/warm-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/warm-en-small.png) |
| Sticker Galaxy | [देखें](apps/android/app/src/test/screenshots/player/sticker-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/sticker-en-small.png) |
| Velocity | [देखें](apps/android/app/src/test/screenshots/player/velocity-hi-small.png) | [View](apps/android/app/src/test/screenshots/player/velocity-en-small.png) |

## Price preview

| Design | हिन्दी | English |
|---|---|---|
| Astra Tribe | [देखें](apps/android/app/src/test/screenshots/paywall/astra-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/astra-en-small.png) |
| Tidal Nebula | [देखें](apps/android/app/src/test/screenshots/paywall/tidal-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/tidal-en-small.png) |
| Dune Aurora | [देखें](apps/android/app/src/test/screenshots/paywall/dune-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/dune-en-small.png) |
| Night Calm | [देखें](apps/android/app/src/test/screenshots/paywall/night-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/night-en-small.png) |
| Stage Light | [देखें](apps/android/app/src/test/screenshots/paywall/stage-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/stage-en-small.png) |
| Film Grain | [देखें](apps/android/app/src/test/screenshots/paywall/film-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/film-en-small.png) |
| Bloom | [देखें](apps/android/app/src/test/screenshots/paywall/bloom-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/bloom-en-small.png) |
| Warm Studio | [देखें](apps/android/app/src/test/screenshots/paywall/warm-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/warm-en-small.png) |
| Sticker Galaxy | [देखें](apps/android/app/src/test/screenshots/paywall/sticker-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/sticker-en-small.png) |
| Velocity | [देखें](apps/android/app/src/test/screenshots/paywall/velocity-hi-small.png) | [View](apps/android/app/src/test/screenshots/paywall/velocity-en-small.png) |

## Design chunein

| Size | हिन्दी | English |
|---|---|---|
| Small | [देखें](apps/android/app/src/test/screenshots/picker/picker-hi-small.png) | [View](apps/android/app/src/test/screenshots/picker/picker-en-small.png) |
| Large | [देखें](apps/android/app/src/test/screenshots/picker/picker-hi-large.png) | [View](apps/android/app/src/test/screenshots/picker/picker-en-large.png) |

## Screen chunein

| Size | हिन्दी | English |
|---|---|---|
| Small | [देखें](apps/android/app/src/test/screenshots/club-picker/picker-hi-small.png) | [View](apps/android/app/src/test/screenshots/club-picker/picker-en-small.png) |
| Large | [देखें](apps/android/app/src/test/screenshots/club-picker/picker-hi-large.png) | [View](apps/android/app/src/test/screenshots/club-picker/picker-en-large.png) |

## Design guide

| Size | हिन्दी | English |
|---|---|---|
| Small | [देखें](apps/android/app/src/test/screenshots/guide/guide-hi-small.png) | [View](apps/android/app/src/test/screenshots/guide/guide-en-small.png) |
| Large | [देखें](apps/android/app/src/test/screenshots/guide/guide-hi-large.png) | [View](apps/android/app/src/test/screenshots/guide/guide-en-large.png) |
| Small · 200% | [देखें](evidence/P006-2/guide-large/hi-200-timeline.png) | [View](evidence/P006-2/guide-large/en-200-timeline.png) |
