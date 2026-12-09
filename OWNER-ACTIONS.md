# Owner actions (ready to sign)

Only the owner can do these (CLAUDE.md section 8). Each sheet says what, why, the exact steps, the cost, and what happens if there is no answer. Work never waits: every item has a default, and the build continues elsewhere.

**Hinglish mein:** Ye kaam sirf aap kar sakte ho (account, paisa, Play Store, naam, legal). Har sheet mein likha hai kya karna hai, kyun, kaise, kitna kharcha, aur aap jawab na do to kya hoga. Tab tak kaam rukta nahi.

| ID | Action | Needed by | Status |
|---|---|---|---|
| OA-01 | Decide the repository's visibility | before any real configuration, and before the first phone-app pre-release (P006-A.1S): a GitHub pre-release on a public repository is a public URL (CLAUDE.md:385, :448; C-020) | open (public today, by the owner's choice) |
| OA-02 | Provide three benchmark phones (budget, mid, upper) | P006-B (first device benchmark); every device number and every B-phase win claim waits on it | open |
| OA-03 | Connect a phone over USB to a Claude Code session on your computer | P006-B, with OA-02 | open |
| OA-04 | Choose the final Android package name | before the first Play Store upload | open |
| OA-05 | Create the outside accounts, when their phase arrives | P013 onward | not yet needed |
| OA-06 | Legal texts: terms, privacy, refunds, community rules | before any public release | not yet needed |
| OA-07 | Question: sign-in only with Google on Android? (D-185) | P007 (sign-in) | answered 2026-12-08: no; mobile number plus PIN, forgot PIN, OTP before launch (see the sheet) |
| OA-08 | Question: ready-to-sign hosting steps instead of the Deploy button? (D-190) | before the first deploy | open: the owner will decide later (2026-12-08) |

---

## OA-01 · Repository visibility
- **Today (measured, GitHub API, 8 Dec 2026):** `tribe-2-dec` is **public**. The owner chose this.
- **Why it matters:** anyone can read the four books, the guide and every future file. Nothing secret is ever committed (CLAUDE.md section 5), so the risk is your plans and books, not passwords.
- **Recommendation:** make it private before any real service is connected. Claude's GitHub App keeps working on a private repository.
- **Steps:** GitHub → `tribe-2-dec` → Settings → General → Danger Zone → Change visibility → Private.
- **Cost:** none to change it. After the change, GitHub Actions runs on a private repository draw from the account's monthly included usage, and use beyond it is billed to the repository owner; standard runners on a public repository are free (GitHub Docs, GitHub Actions billing, https://docs.github.com/en/billing/concepts/product-billing/github-actions, read 9 Dec 2026; the amounts are not verified here). The expected monthly CI cost in rupees (runner minutes at GitHub's per-minute rate, plus artifact storage) is written here before you change it, as CLAUDE.md:242 and :258 ask before the owner pays for hosting or Mux.
- **Until you answer:** no pre-release is published (C-020). The phone app's build still runs.
- **If no answer:** it stays public, the build continues with no secrets in the repository, and no pre-release is published.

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
- Managed PostgreSQL in DigitalOcean's Bangalore region (D-190; how it is created depends on OA-08).
- Video upload, conversion and delivery (P013 to P017).
- Live rooms (live-class phases).
- Payments: Razorpay test mode, and Google Play Console with a payments profile (P020 onward; Google Play Console costs $25 once).
- No crash-reporting account: crashes come from Play Console's own reports (D-188).

## OA-06 · Legal texts
- **What:** terms of use, privacy policy, refund policy and community rules.
- **Why owner-only:** legal text binds you (CLAUDE.md section 8).
- **What the build can do:** prepare clearly marked drafts from the books for your lawyer to review.
- **If no answer:** no public release.

## OA-07 · Sign-in: only "Sign in with Google" on Android? (answered)
- **The owner's answer, verbatim (8 Dec 2026):** "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena". In English: sign-in is only a mobile number and a PIN that the user sets, with a forgot-PIN flow; OTP by SMS goes live before launch, and its pipeline is built now. This replaces D-185 (Google sign-in); the new register entry records the design.
- **The question:** may Tribe's sign-in be only "Sign in with Google" on Android?
- **What changes:** people without a Google account cannot join. The 18+ check moves to the separate age step (A03), because a Google sign-in does not carry the age.
- **Why we ask:** a self-run sign-in service (the books' Keycloak) is about 3 times more code and one more service to run; Google's sign-in is the best existing service (CLAUDE.md section 3, D-185).
- **If yes:** when the sign-in step arrives (P007), you create one Google sign-in client in your Google account; a sheet with the exact steps will be written then. It costs nothing.
- **If no answer:** the sign-in pocket waits; everything else continues.
- **Hinglish mein:** Kya Tribe mein sirf "Google se sign in" rakhein (Android par)? Jinke paas Google account nahi, woh join nahi kar payenge, aur 18+ ki jaanch alag age step mein hogi. Haan kaho, to sign-in wale step par aapko Google mein ek free sign-in client banana hoga (steps hum likh denge).

## OA-08 · Hosting: ready-to-sign steps instead of the "Deploy" button? (question)
- **The owner's answer so far, verbatim (8 Dec 2026):** "Baad me dekhte" (we will see later). It stays open until the first deploy.
- **The question:** may we replace the "Deploy to DigitalOcean" button with short ready-to-sign steps in this file?
- **Why:** DigitalOcean's Deploy button can create only a test database ("Dev Databases"), not the paid managed database in Bangalore that we planned (DigitalOcean documentation, "add-deploy-do-button", read 8 Dec 2026; D-190).
- **What changes for you:** instead of "click the button, click Create", you follow about five numbered steps here: sign up with Google, add a payment method, create the managed database, create the app from the repository's file `.do/app.yaml`, and paste the supplier keys. Every step will say exactly what to click.
- **Cost:** the same as before; the database's price is shown before you confirm.
- **If no answer:** nothing is deployed; building continues, and CLAUDE.md keeps the button's text until you answer.
- **Hinglish mein:** DigitalOcean ka "Deploy" button sirf test database bana sakta hai, asli (paid, Bangalore) database nahi. Kya button ki jagah hum 5 chhote steps likh dein (har step mein kya click karna hai), jinse database aur app dono ban jaayein?
