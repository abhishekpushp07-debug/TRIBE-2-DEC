# Owner actions (ready to sign)

Only the owner can do these (CLAUDE.md section 8). Each sheet says what, why, the exact steps, the cost, and what happens if there is no answer. Work never waits: every item has a default, and the build continues elsewhere.

**Hinglish mein:** Ye kaam sirf aap kar sakte ho (account, paisa, Play Store, naam, legal). Har sheet mein likha hai kya karna hai, kyun, kaise, kitna kharcha, aur aap jawab na do to kya hoga. Tab tak kaam rukta nahi.

| ID | Action | Needed by | Status |
|---|---|---|---|
| OA-01 | Make the repository private (recommended; public today by the owner's choice, which stands; D-198) | before any real configuration, and before the first phone-app pre-release (P006-A.1S): a GitHub pre-release on a public repository is a public URL (CLAUDE.md:385, :448; C-020) | open: the owner's act whenever he wishes; nothing is asked |
| OA-02 | Provide three benchmark phones (budget, mid, upper) | P006-B (first device benchmark); every device number and every B-phase win claim waits on it | open |
| OA-03 | Connect a phone over USB to a Claude Code session on your computer | P006-B, with OA-02 | open |
| OA-04 | Sign the final Android package name (this sheet names one recommended ID before the first upload; D-198) | before the first Play Store upload | open |
| OA-05 | Create the outside accounts, when their phase arrives | P013 onward | not yet needed |
| OA-06 | Legal texts: terms, privacy, refunds, community rules | before any public release; its sign-in items before anyone other than you signs in, even a shared preview (D-196) | not yet needed |
| OA-07 | Question: sign-in only with Google on Android? (D-185) | P007 (sign-in) | answered 2026-12-08: no; mobile number plus PIN, forgot PIN, OTP before launch; designed in D-196 (2026-12-09) (see the sheet) |
| OA-08 | Hosting by ready-to-sign steps instead of the Deploy button (D-190; decided by D-198) | before the first deploy | decided 2026-12-09 without asking (D-198); the steps are written before the first deploy; not yet needed |
| OA-09 | Real SMS for sign-in codes: register the business for SMS (DLT), open an SMS supplier account, paste two keys (D-196) | the first time the app's server goes online, even as a preview (from P007 on); at the latest before the launch gate P100-A.J | not yet needed |
| OA-10 | Play review sign-in: a review number, its PIN and a fixed review code (D-196) | the first Play release that Google reviews (P100-A.L) | not yet needed |

---

## OA-01 · Repository visibility
- **Today (measured, GitHub API, 8 Dec 2026):** `tribe-2-dec` is **public**. The owner chose this.
- **Why it matters:** anyone can read the four books, the guide and every future file. Nothing secret is ever committed (CLAUDE.md section 5), so the risk is your plans and books, not passwords.
- **Recommendation:** make it private before any real service is connected. Claude's GitHub App keeps working on a private repository.
- **Steps:** GitHub → `tribe-2-dec` → Settings → General → Danger Zone → Change visibility → Private.
- **Cost:** none to change it. After the change, GitHub Actions runs on a private repository draw from the account's monthly included usage, and use beyond it is billed to the repository owner; standard runners on a public repository are free (GitHub Docs, GitHub Actions billing, https://docs.github.com/en/billing/concepts/product-billing/github-actions, read 9 Dec 2026; the amounts are not verified here). The expected monthly CI cost in rupees (runner minutes at GitHub's per-minute rate, plus artifact storage) is written here before you change it, as CLAUDE.md:242 and :258 ask before the owner pays for hosting or Mux.
- **Until it is private:** no pre-release is published (C-020). The phone app's build still runs.
- **If it stays public:** the build continues with no secrets in the repository, and no pre-release is published.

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
- **Recommendation (D-198, never a question):** before the first Play Store upload, this sheet names one ready-to-sign ID (written backwards from a domain the owner controls; buying one is the owner's act), and the owner only signs it. Until then, development builds use a clearly temporary ID (`dev.tribe.app.debug`), which is never uploaded to the Play Store.
- **If no answer:** nothing is uploaded; development continues.

## OA-05 · Outside accounts (later)
Each is needed only when its phase starts; a sheet with exact steps and prices will be written then. Until then every provider runs as a test double behind an adapter (guide Part 3).
- Managed PostgreSQL in DigitalOcean's Bangalore region, created at PostgreSQL 18, chosen by name rather than left to the default (D-190, D-201: the same major as the session and CI; upgrade by 7 May 2030; how it is created depends on OA-08).
  - **Cost, the preview's database:** $15.15 a month for the smallest Standard Edition plan (1 GiB memory, 1 vCPU, 10 GiB disk, one node), at PostgreSQL 18 in Bangalore: $13 for the server plus its 10 GiB of disk at $0.215 per GiB. That is the figure on DigitalOcean's pricing page; its documentation's pricing page says single nodes "begin at $15.00" (both read 13 Dec 2026), and this file counts the higher one. No backup price was found on either pricing page. **Hinglish mein:** Preview ke database ka kharcha $15.15 mahina: Standard Edition ka sabse chhota plan (1 GiB memory, 1 vCPU, 10 GiB disk, ek node), PostgreSQL 18, Bangalore mein: server $13 aur 10 GiB disk $0.215 per GiB ke hisaab se. DigitalOcean ke pricing page par $15.15 likha hai, unke docs mein "$15.00 se shuru"; yahan zyada wala gina gaya hai. Backup ka daam dono pricing pages par nahi mila.
  - **Cost, later, with one standby node (a second server that takes over by itself if the first one fails):** about $271.50 a month: the smallest Advanced Edition plan (8 GiB memory, 2 vCPUs) is $130 for the server plus its 50 GiB of disk at $0.115 per GiB, $135.75, and the standby is billed the same, so twice that (worked out from DigitalOcean's two pricing pages, read 13 Dec 2026). Since 30 November 2026 a new Standard Edition database cannot add a standby node or use a plan above 4 GiB, so a standby needs Advanced. DigitalOcean's pages do not say whether Advanced Edition is offered in Bangalore, so this price holds only if it is. **Hinglish mein:** Baad mein, agar ek standby chahiye (doosra server jo pehla ruk jaye to apne aap uski jagah le leta hai): lagbhag $271.50 mahina. Advanced Edition ka sabse chhota plan (8 GiB, 2 vCPU): server $130 aur 50 GiB disk $0.115 per GiB, kul $135.75, aur standby ka bhi utna hi, isliye do guna. 30 November 2026 se naya Standard database na standby jod sakta hai, na 4 GiB se bada plan le sakta hai; isliye standby ke liye Advanced chahiye. DigitalOcean ke pages yeh nahi batate ki Advanced Bangalore mein milta hai ya nahi; yeh daam tabhi sahi hai jab mile.
  - **Cost, the API on App Platform:** $5.00 a month for one `apps-s-1vcpu-0.5gb` instance (1 shared vCPU, 512 MiB memory, 50 GiB of bandwidth a month, no scaling); the migration job at the same size, billed only while it runs, prorated per second (DigitalOcean's App Platform pricing page, read 13 Dec 2026, `evidence/P001-A.V/sources.txt:84`, :86). The page gives one table with no regions, so Bangalore's price is not documented, and the static site's price was not read here; P002-A.Q checks both. F measured the API at 127 MiB after 1000 requests here, so 512 MiB leaves room [inferred]; P007-A.PIN re-runs at this size and may raise it (D-229, D-221).
  - **Hinglish mein:** App ka server (API) DigitalOcean par sabse chhote size par chalega: $5 mahina, ek chhota server (512 MB memory). Database ke badlaav wala chhota job bhi isi size par, sirf chalne ke waqt ka paisa lega. Bangalore ka rate aur website (static site) ka rate page par alag nahi likha, isliye P002-A.Q pakka karega. Ye kharcha tab shuru hoga jab aap OA-08 ke steps follow karke app online karenge; abhi kuch nahi lagta.
- Object storage for images and files: two Spaces buckets (one public behind the CDN, one private) in DigitalOcean's Bangalore region (BLR1), in the same account as OA-08, so no new sign-up (D-225). Price: $5.00 a month from the first bucket, which includes 250 GiB stored and 1,024 GiB of downloads for both buckets together; beyond that, $0.02 per GiB stored and $0.01 per GiB downloaded (DigitalOcean's Spaces pricing page, read 12 Dec 2026). Created by OA-08's steps before the first pocket that stores an image. Each bucket gets its own per-bucket access key (read, write and delete on that bucket only), which goes into the app as a secret, never into the repository.
- A spend alert: in DigitalOcean's billing settings, a monthly budget of $100 on total spend, with an email at 80% and again at 100% (D-225). Spend alerts email when spending crosses a percentage of a monthly budget, and only the owner or a biller can create them (DigitalOcean's Spend alerts page, read 12 Dec 2026). If it fires, the head re-weighs the storage supplier.
- Video upload, conversion and delivery (P013 to P017).
- Live rooms (live-class phases).
- Payments (D-227), when their phase arrives:
  1. Razorpay test mode: create the account; make a test-mode key ID and key secret (no website needed) and a webhook secret; paste each into the host's settings by name. No real money moves in test mode. Phase: the Razorpay adapter's pocket.
  2. Razorpay live mode: activate the account (its KYC steps are read then); fees unknown until read. Phase: before the first real payment, the owner's call.
  3. Google Play Console: create the account (US$25 once, read 13 Dec 2026), set up its payments profile, choose the final package name (OA-04), put the app on an internal testing track, and create the in-app products and subscriptions. Phase: P020 onward.
  4. License testers: name the testers' Gmail accounts (no fee; anyone else is charged real money for a test purchase). Phase: the Play adapter's pocket.
  5. Server checks: a Google Cloud project with Pub/Sub for real-time notifications, and a service account for the Play Developer API; costs unknown until read. Phase: the Play adapter's pocket.
- No crash-reporting account: crashes come from Play Console's own reports (D-188).
- Real SMS for sign-in codes (DLT registration and an SMS supplier): OA-09, before the app first goes online.

## OA-06 · Legal texts
- **What:** terms of use, privacy policy, refund policy and community rules.
- **Why owner-only:** legal text binds you (CLAUDE.md section 8).
- **What the build can do:** prepare clearly marked drafts from the books for your lawyer to review.
- **Sign-in (D-196):** needed before anyone other than you signs in (a live preview shared with others, or the launch): the privacy notice on the first sign-in screen, and consent (your lawyer chooses the legal basis: consent, s.6, or a legitimate use, s.7(a)); sign-in records kept 1 year from each event, and at least 180 days after an account is closed; automatic deletion of real data starts only when you approve it (CLAUDE.md:388); a Grievance Officer (a named person who answers complaints, whose name and contact are published); the SMS supplier's data-processing contract (it keeps the logs 1 year, then deletes them); the account-deletion web page Play asks for (built in P080 on the static site, D-189; you publish it); and a CERT-In Point of Contact (CERT-In is the government's cyber-security team; a break-in must be reported to it within 6 hours of noticing it). The full list and two questions for your lawyer: `docs/design/sign-in.md` section 16.
- **Clocks, notices and the steps of an order (VD-705.11):** needed before the first report from the public. One command prints them all with a number: `node scripts/drama/legal-print.ts`. An Indian lawyer reads that print, signs it and dates it. You keep the paper; we only need its number and the day, for `docs/approvals/legal-print.json`. When any word changes later, the command says `Signed: no`, and the new print has to be read again.
- **If no answer:** no public release.

## OA-07 · Sign-in: mobile number and PIN (answered)
- **Your answer, verbatim (8 Dec 2026):** "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena". In English: sign-in is only a mobile number and a PIN that the user sets, with forgot PIN; OTP by SMS goes live before launch, and its pipeline is built now. This replaces D-185 (Google sign-in).
- **What was decided from it (D-196, 9 Dec 2026):** the first screen says the pilot is 18+ and asks only for the mobile number. A new number gets an SMS code, passes the 18+ step, then creates a 6-digit PIN. On a phone already used for the account, only the PIN is needed; on any other phone, a code and then the PIN, and the number gets an SMS that a new phone signed in.
- **Forgot PIN:** on a phone already used for the account, a code and a new PIN; anywhere else, "Find my work", which staff check (built in P081, before launch). Changing or resetting the PIN signs out every other phone and sends an SMS. No Google, no password, no email.
- **OTP:** the pipeline is built now, with a test sender that never sends a real SMS. Real SMS is switched on after OA-09. Until then, from P007 on, the app's server cannot go online at all, not even as a preview for you, because every server now includes sign-in, which refuses to start without the SMS key, and no switch turns codes off. You can still open every screen in the test app's demo mode (sample data, no SMS).
- **Nothing more to decide now.** Before any sign-in code is written, the session posts you a short summary of what it will build (CLAUDE.md:287). Sign-in code starts only after you have seen it; other work goes on meanwhile. The full design: `docs/design/sign-in.md`.
- **Hinglish mein:** Aapke jawab par design taiyaar hai. Login: mobile number aur 6 digit ka PIN, jo user khud banata hai. Pehli screen par likha hoga ki pilot sirf 18+ ke liye hai. Naya number: SMS code, phir 18+ step, phir PIN. Wahi phone: sirf PIN. Naya phone: pehle code, phir PIN, aur number par SMS jaata hai ki naye phone par login hua. PIN bhool gaye: purane phone par code aur naya PIN; naye phone par "Find my work", jise staff check karega. PIN badalne ya reset karne par baaki sab phones se sign out ho jaata hai, aur ek SMS jaata hai. Google, password, email nahi. SMS ka poora pipeline abhi banega, test sender ke saath, jo kabhi asli SMS nahi bhejta. Asli SMS OA-09 ke baad chalu hoga; tab tak app online nahi jayega, par test app ke demo mode mein saari screens dekh sakte ho. Abhi aapko kuch nahi karna: sign-in ka code likhne se pehle hum aapko ek chhota summary dikhayenge.

## OA-08 · Hosting: ready-to-sign steps instead of the "Deploy" button (decided, D-198)
- **The owner's answer so far, verbatim (8 Dec 2026):** "Baad me dekhte" (we will see later). Since the owner's message of 9 Dec 2026 ("Never ask me anything"), it is decided without asking (D-198).
- **The decision (D-198):** the "Deploy to DigitalOcean" button is replaced by short ready-to-sign steps in this file, written before the first deploy.
- **Why:** DigitalOcean's Deploy button can create only a test database ("Dev Databases"), not the paid managed database in Bangalore that we planned (DigitalOcean documentation, "add-deploy-do-button", read 8 Dec 2026; D-190).
- **What changes for you:** instead of "click the button, click Create", you follow about five numbered steps here: sign up with Google, add a payment method, create the managed database and its two database logins (one for the app's updates, one for the app itself), create the app from the repository's file `.do/app.yaml`, and paste the supplier keys. Every step will say exactly what to click.
- **Cost:** the same as before; the database's price is shown before you confirm.
- **Until then:** nothing is deployed, and building continues.
- **Added by D-196 (9 Dec 2026):** from P007 on, the app's server does not start without two secret values from OA-09 (SMS_API_KEY and AUTH_PEPPER), so the first deploy waits for OA-09. Two more come later with OA-10 (REVIEW_PHONE and REVIEW_CODE): paste both or neither.
- **Hinglish mein:** DigitalOcean ka "Deploy" button sirf test database bana sakta hai, asli (paid, Bangalore) database nahi. Isliye button ki jagah 5 chhote steps likhe jayenge (har step mein kya click karna hai), jinse database, uske users aur app ban jaayein. Aapko kuch decide nahi karna; pehle deploy se pehle ye steps yahan honge.

## OA-09 · Real SMS for sign-in codes (before the app first goes online)
- **Why:** sign-in sends its codes and notices by SMS (OA-07). In India, a business may send them only after registering on DLT, the phone companies' register of businesses that send SMS. It includes a physical check of the business and a biometric check of the person who signs for it (TRAI, 12 Feb 2025).
- **Needed by:** the first time the app's server goes online, even as a preview (from P007 on), and at the latest before the launch gate P100-A.J. OA-06's sign-in items are needed by the same date.
- **Steps:**
  1. Choose the business that sends the messages: the same one that offers Tribe and that the privacy notice names [inferred]. If you have no company, Jio's DLT portal also accepts a sole proprietor (Exotel's guide).
  2. Register it as a Principal Entity on one operator's DLT portal (suggested: Jio, whose price and sole-proprietor option are documented; Airtel, Vi and BSNL also work). This needs the two checks above and "linking of the entity with a unique mobile number". Then register one sender name (a header for Service messages, suffix -S) and the six message texts the session gives you (templates in category Service, in English and Hindi).
  3. Open a prepaid account with the SMS supplier (suggested: MSG91). Complete its KYC, sign its data-processing contract (it keeps the logs 1 year, then deletes them; OA-06), and link it to your DLT registration. Turn off automatic top-up, set a low-balance alert to your email, and buy the smallest pack first; P100-A.SMS measures delivery on real phones before more is bought. Then open the same kind of account with a second supplier, on the same DLT registration: when the first one is down, or silent for 5 seconds, the second sends the code (VD-122.11).
  4. In the DigitalOcean app's settings, add two secret values (DigitalOcean calls them encrypted environment variables): SMS_API_KEY, the sending keys from your two SMS suppliers' websites (MSG91 calls it the Authkey), the first supplier's first and a comma between them; and AUTH_PEPPER, a long random secret that protects every PIN: 32 random bytes you make once on your own computer, for example with `openssl rand -base64 32` (the session gives the exact steps for your computer). Keep a copy of AUTH_PEPPER in your password manager: if it is lost or changed, every PIN stops working and everyone must reset by SMS. If both the pepper and the database leak, PINs can be guessed offline [inferred]. Never send either value in chat.
  5. Tell the session the sender name and the template ids (the DLT portal shows one id for each approved message); they are not secret. When the session says sign-up works on real phones, sign up on your own phone with your own number and type the code you receive. After that the session sends 200 real codes to phones you name on Jio, Airtel, Vi and BSNL: 95 of 100 must arrive within 30 seconds.
  6. If a key leaks, tell the session at once. It changes the SMS key; for the pepper, it makes everyone reset their PIN by code, with a notice in the app. Report it to CERT-In "within 6 hours of noticing such incidents" (CERT-In Directions of 28 Apr 2022); from May 2027, also to the Data Protection Board within 72 hours, and to each person affected (DPDP Rules r.7).
- **What each supplier must be able to do:** say, for an id, whether it already has that message, or drop a repeated id. Every message leaves our server with its own id. If our server stops in the moment after a send, the next one first asks the suppliers for that id, and sends only when none of them has it. A supplier that can do neither sends the same code twice in that rare moment. Ask this before you open the accounts in step 3; whether MSG91 does it is not checked yet.
- **Cost:** DLT on Jio: about ₹5,900 to ₹7,000 a year with GST (guides differ; the portal shows the price before you pay). Each SMS: ₹0.18 to ₹0.25 plus 18 % GST, about 21 to 30 paise (msg91.com/in/pricing/otp). For example, 15,000 SMS in a month cost ₹3,300 + GST = ₹3,894 (sources: section 14 of the design).
- **Time:** operator approval takes 3-5 business days (Jio, Vi), 5-7 (Airtel) and 5-10 (BSNL), per Exotel's guide; about 1 to 2 weeks in all [guessed]. Do not start much earlier: a sender name or message text unused for "ninety days" is switched off, so register close to the first send.
- **If no answer:** nothing goes online. The build and its tests continue with the test sender, and you can see every screen in demo mode.
- **Hinglish mein:** App online laane se pehle asli SMS chalu karna hoga; tab tak app online nahi jayega, par demo mode mein saari screens dekh sakte ho. Business ka DLT registration karein (SMS bhejne wale businesses ka register). SMS company (suggestion: MSG91) mein prepaid account kholein, bina auto top-up, aur sabse chhota pack lein. Ek doosri SMS company mein bhi waisa hi account kholein: pehli band ho ya 5 second tak jawab na de, to doosri code bhejti hai. DigitalOcean mein do keys paste karein: SMS_API_KEY aur AUTH_PEPPER. AUTH_PEPPER password manager mein rakhein, chat mein kabhi na bhejein. Kharcha: DLT lagbhag ₹5,900-7,000 saal ka (GST ke saath); har SMS ₹0.18-0.25 + GST, yaani lagbhag 21-30 paise. Samay: 1-2 hafte. Key leak ho to turant session ko batayein; CERT-In ko 6 ghante mein report.

## OA-10 · Play review sign-in (before the first reviewed release)
- **Why:** Google's reviewers must be able to sign in, with details that are "accessible at all times, reusable, and valid regardless of user location" (support.google.com/googleplay/android-developer/answer/15748846). Tribe sends codes only to Indian numbers, so a reviewer abroad cannot receive one. The review login is one number and one fixed code.
- **Needed by:** the first Play release that Google reviews (P100-A.L).
- **Steps:**
  1. Get a spare Indian SIM, used only for review.
  2. After OA-09, when the session says sign-up works on real phones: sign up in Tribe with this SIM (the code arrives on it), pass the 18+ step and set its PIN. Put no real data in this account.
  3. Choose a fixed 6-digit review code that is hard to guess: not a pattern like 123456 or 111111, and not one Tribe refuses as a PIN.
  4. Paste REVIEW_PHONE (the number) and REVIEW_CODE as secret values in DigitalOcean, as in OA-09 step 4. Paste both or neither: the server does not start with only one.
  5. In Play Console, open the app, then Monitor and improve > Policy and programs > App content; under "Sign-in details", click Start declaration (or Manage), then "+ Add new instructions", and enter the number, the code and the PIN (support.google.com/googleplay/android-developer/answer/9859455, read 9 Dec 2026). Write any note in English (Play asks for English).
- **Security:** the code works only for that number; the PIN is still needed; every use writes an audit row, and the review SIM gets an SMS when a new phone signs in; the account holds no real data.
- **Cost:** the SIM's plan only.
- **If no answer:** the app cannot pass Play review. Nothing else waits.
- **Hinglish mein:** Google ke reviewers ke paas Indian SIM nahi hota, isliye unke liye ek alag login chahiye. OA-09 ke baad, ek alag Indian SIM se Tribe mein sign up karein aur PIN banayein. Ek fixed 6 digit ka review code chunein (123456 jaisa aasaan nahi). Number aur code DigitalOcean mein secret ki tarah paste karein. Play Console mein number, code aur PIN bharein. Yeh code sirf us number par chalega, aur PIN phir bhi lagega.

## OA-11 · Two reviewers, and a third for leave days (VD-707.09)
- **Why:** when we remove something, a second person decides about the appeal, never the one who decided first. The app enforces this, so with only one reviewer an appeal could never be decided. The law gives us 7 days (India IT Rules), and some reports must be decided within 2 to 36 hours, also at night.
- **Needed by:** the first day on which people outside your own circle can upload or comment.
- **Steps:**
  1. Choose two adults who read Hindi and English well, and a third one for leave days. Decide who can be woken at night; it may be one of the three.
  2. Each of them signs up in Tribe on their own phone, as any member does.
  3. You and the second admin give each of them the role "reviewer" in the staff pages: one of you asks for the role, the other one confirms it. A role ends after 90 days and is then given again.
  4. Before each month starts, save its duty list in the staff pages: two different reviewers and one person for the night for every day. A month with a short day is refused, and the day is named.
- **Security:** never send the names, numbers or passwords of these people in the chat or put them in the repository.
- **Cost:** what you agree with them; the app needs no paid service for this.
- **If no answer:** the code and its tests go on with test people. The app does not open to strangers before these people exist.
- **Hinglish mein:** Appeal ka faisla hamesha koi doosra insaan karta hai, isliye kam se kam do reviewer chahiye, aur chhutti ke dinon ke liye teesra. Teeno Hindi aur English padh sakein. Woh apne phone se Tribe mein sign up karein, phir aap aur doosra admin unhe "reviewer" ka role dein. Har mahine ki duty list pehle se save karein: har din do alag reviewer aur raat ke liye ek insaan. Naam, number ya password chat mein kabhi na bhejein.
