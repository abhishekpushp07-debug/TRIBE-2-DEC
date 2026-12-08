# Tribe design direction (written 2026-12-03 by E3 under owner delegation)

> **SUPERSEDED IN PART (owner, 2026-12-07; D-150):** the visual direction is now **Galaxy Glass** (transparent, lucid glass over a living galaxy). See `try/GALAXY-GLASS.md`, which overrides any rule here on colour, purple, gradients, glow, Magic UI, Glow Border, Marquee or Bounce, and the paper/ink/teal look. The contrast floors, reduced motion, platform patterns, five states and Hindi parity in this file still apply.


- **Product:** A verified campus network. Students do useful things on their own campus first, then meet 12 permanent Tribes across colleges.
- **Character:** warm, candid, grounded.
- **World:** Indian campus material:
  - the notice-board sheet with pin holes
  - ink stamps on ID cards and fee receipts
  - chalk on green boards
  - hostel-corridor tile grids
  - The UI is quiet paper and ink. Colour comes from people's photos, event art and Tribe threads.
- **Moments (rich places, at most 1–2 per screen):**
  - **Event card:** a stamped date block, like a ticket stub.
  - **Tribe identity:** each Tribe gets a woven "thread" band in its own colour, shown only on Tribe surfaces.
- **Signature, the audience stamp:**
  - Every post, event and file carries a small ink-stamp label showing exactly who can see it: "Campus", "Tribe", "Invited colleges" or "Public".
  - The same stamp appears in Create before posting.
  - It is the books' rule (every item shows its source and audience) turned into Tribe's signature.

## Rulings for tokens (tribe-design §3–4)
- **Neutrals:** a warm paper-tinted neutral ramp.
  - Light ground is off-white paper, never pure #FFF for the page.
  - Dark ground is #0f0f0e to #121211, with off-white text.
- **Accent:** **ink green**, the chalkboard family. About #0E6E5C in light mode, with a lighter desaturated sibling in dark mode.
  - Used for the primary action, the selected state and the one number that matters, at most 2 uses per screen.
  - Never purple, indigo or blue-violet gradients.
- **Faces:**
  - Platform face (SF / Roboto with system Devanagari fallback) for all UI text.
  - One brand face, **Fraunces** (SIL OFL), only for the wordmark and rare display moments.
- **Icons:** one outline set, one stroke, 22 px on mobile, coloured by text role.
- **Languages:** English and Hindi labels for the five tabs and core actions (D-21), from one canonical string table.
