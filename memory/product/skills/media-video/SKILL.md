---
name: media-video
description: Use when Tribe needs user video (upload, transcode, captions) or a launch/promo video. Not needed for the core app build.
---

# Media and video for Tribe

Sources: remotion-dev/skills, heygen-com/hyperframes, browser-use/video-use, Leonxlnx/cinetic, FFmpeg. Load only when a phase needs video.

## In-app user video (a later phase, if approved)
- Client: expo-video for playback; pick with expo-image-picker; enforce a max duration and size before upload.
- Backend: FFmpeg transcodes to H.264/AAC MP4 (720p), writes a poster frame and duration, and stores everything in object storage.
  Run it as a background job, never in the request. [general]
- Feed: autoplay muted only when >= 50% visible and not on reduced-data; tap for sound; pause off-screen. [general]
- Captions: the Remotion `Caption` JSON shape `{text, startMs, endMs, timestampMs, confidence}` is a good storage format.
  Transcription needs an STT integration (e.g. OpenAI Whisper via the Emergent key), and that needs user approval.

## Launch and promo video (marketing stage)
| Tool | Strength | Licence and needs |
|---|---|---|
| **HyperFrames** (recommended) | HTML + GSAP rendered to video; `check --json` then `snapshot` as quality gates | Apache-2.0, no per-render fee; Node; cloud render is paid |
| Remotion + remotion skills | React to video, `<Player>` embed | Free for individuals and small teams; companies need a paid licence (check remotion.dev/license) |
| cinetic | Director-style launch films on Remotion | MIT skill but Remotion licence applies; Node 22+, ffmpeg 6+ |
| video-use | Edits real footage by conversation | Needs a paid ElevenLabs key + ffmpeg |
| Motion Canvas | Code-driven explainer animations | MIT; Node |

## Rules worth keeping
- **Story:** a story, not a feature list. A new beat every 0.8-2.2s, 2-6 words on screen at once, one palette and one type voice.
- **Determinism:** in HyperFrames, every timed element has `class="clip"` + `data-start` + `data-duration`. No `Date.now()`,
  unseeded random, network fetches or infinite repeats.
- **Safe zones:** content inside the 90% action-safe box, captions inside the 80% title-safe box.
- **Footage edits:** never cut inside a word; pad cuts 30-200ms; 30ms audio fades at every cut; subtitles last in the filter chain.
- **Captions:** an overlay, not a reserved band; drop filler words.
- Confirm the edit plan with the user before rendering. Licensed music and SFX only.
