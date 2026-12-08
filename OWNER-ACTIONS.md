# Owner actions (ready to sign)

Only the owner can do these (CLAUDE.md section 8). Each sheet says what, why, the exact steps, the cost, and what happens if there is no answer. Work never waits: every item has a default, and the build continues elsewhere.

**Hinglish mein:** Ye kaam sirf aap kar sakte ho (account, paisa, Play Store, naam, legal). Har sheet mein likha hai kya karna hai, kyun, kaise, kitna kharcha, aur aap jawab na do to kya hoga. Tab tak kaam rukta nahi.

| ID | Action | Needed by | Status |
|---|---|---|---|
| OA-01 | Decide the repository's visibility | before any real configuration | open (public today, by the owner's choice) |
| OA-02 | Provide three benchmark phones (budget, mid, upper) | P006-B (first device benchmark) | open |
| OA-03 | Connect a phone over USB to a Claude Code session on your computer | P006-B | open |
| OA-04 | Choose the final Android package name | before the first Play Store upload | open |
| OA-05 | Create the outside accounts, when their phase arrives | P013 onward | not yet needed |
| OA-06 | Legal texts: terms, privacy, refunds, community rules | before any public release | not yet needed |

---

## OA-01 · Repository visibility
- **Today (measured, GitHub API, 8 Dec 2026):** `tribe-2-dec` is **public**. The owner chose this.
- **Why it matters:** anyone can read the four books, the guide and every future file. Nothing secret is ever committed (CLAUDE.md section 5), so the risk is your plans and books, not passwords.
- **Recommendation:** make it private before any real service is connected. Claude's GitHub App keeps working on a private repository.
- **Steps:** GitHub → `tribe-2-dec` → Settings → General → Danger Zone → Change visibility → Private.
- **Cost:** none.
- **If no answer:** it stays public, and the build continues with no secrets in the repository.

## OA-02 · Three benchmark phones
- **Why:** Diamond Rules 5 and 14 need Tribe measured against YouTube and Instagram on real phones; an emulator never counts (CLAUDE.md section 2).
- **What is needed:** one phone per tier: budget (₹10,000 to ₹15,000, 4 GB RAM), mid-range (₹20,000 to ₹30,000), upper (₹40,000 and above). Phones you already own count. `benchmarks/devices.md` says how a model is chosen.
- **Cost:** none if you already own them; otherwise the phones' price. A paid device farm is a fallback, but signing in to YouTube and Instagram on farm phones is unreliable, so real phones are better.
- **If no answer:** every device number stays "not measured"; building and emulator checks continue, and no B phase can claim a win.

## OA-03 · Connect a phone for benchmark runs
- **Why:** the cloud container has no USB and no emulator (measured: no `/dev/kvm`). Benchmarks run through `adb`.
- **Steps:**
  1. On the phone: Settings → About phone → tap "Build number" 7 times → Developer options → turn on USB debugging.
  2. On your laptop: install Claude Code, open this repository, and connect the phone with a USB cable. Allow the debugging prompt on the phone.
  3. Tell the session the phone is connected. It runs `benchmarks/run_android.sh` and commits the results as CSV.
- **Cost:** none.
- **If no answer:** same as OA-02.

## OA-04 · The final Android package name
- **Why:** the package name is the app's permanent ID on the Play Store (for example `com.example.tribe`). It can never change after the first Play Store build (CLAUDE.md section 8).
- **Rules:** lowercase, dot-separated, and it starts with a domain you control, written backwards. If you own the domain `tribe.example`, the ID would start with `example.tribe`, for example `example.tribe.app`.
- **Default until you decide:** development builds use a clearly temporary ID (`dev.tribe.app.debug`), which is never uploaded to the Play Store.
- **If no answer:** nothing is uploaded; development continues.

## OA-05 · Outside accounts (later)
Each is needed only when its phase starts; a sheet with exact steps and prices will be written then. Until then every provider runs as a test double behind an adapter (guide Part 3).
- Managed PostgreSQL near Mumbai (P002 onward for staging; production later).
- Video upload, conversion and delivery (P013 to P017).
- Live rooms (live-class phases).
- Payments: Razorpay test mode, and Google Play Console with a payments profile (P020 onward; Google Play Console costs $25 once).
- Crash reporting (before the first internal test release).

## OA-06 · Legal texts
- **What:** terms of use, privacy policy, refund policy and community rules.
- **Why owner-only:** legal text binds you (CLAUDE.md section 8).
- **What the build can do:** prepare clearly marked drafts from the books for your lawyer to review.
- **If no answer:** no public release.
