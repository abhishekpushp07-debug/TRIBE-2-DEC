# Tribe 1 · Book concept map (REQ-11)

Method: keyword and structure search over `mobile/app`, `mobile/src`, `mobile/constants`, `mobile/app.json`, `backend/server.py`, `frontend/src` (stock `components/ui/` excluded), plus reading every route file [observed].
Labels: **[observed]** seen in this run · **[reported]** from a document · **[inferred]** concluded.
"Adjacent plumbing" lists template code a future pocket might reuse; it does not count as the concept being present.

| # | Concept | Status | File reference / evidence | Adjacent plumbing | Built in | Label |
|---|---|---|---|---|---|---|
| 1 | Five tabs (Home · Colleges · Tribes · Connections · Create) | **absent** | `mobile/app/_layout.tsx` renders a plain `Stack`; no `(tabs)/` group, no `Tabs`/`NativeTabs` import | `react-native-screens`, `expo-router` installed | Tribe 4 | [observed] |
| 2 | Colleges | **absent** | no route, model, collection or string "college" | — | Tribe 23–24 | [observed] |
| 3 | 12 Tribes | **absent** | "tribe" appears only in `mobile/app.json` bundle id / package `com.emergent.tribecampus.iqrp7l` | — | Tribe 25–26 | [observed] |
| 4 | Posts | **absent** | the only "post" hits are HTTP `POST` (`backend/server.py:76`, `mobile/src/utils/upload.ts`) | — | Tribe 28–29 | [observed] |
| 5 | Feed | **absent** | no match | `@tanstack/react-query` client in `mobile/src/query-client.ts` | Tribe 30–31 | [observed] |
| 6 | Confessions | **absent** | no match | — | Tribe 51–52 | [observed] |
| 7 | Connections | **absent** | the only "connection" hit is the MongoDB connection comment `backend/server.py:20` | — | Tribe 47–50 | [observed] |
| 8 | Dating | **absent** | no match | — | Tribe 68–69 | [observed] |
| 9 | Files (Tribe resources) | **absent** | no file model or route | generic multipart helper `mobile/src/utils/upload.ts`; unused boto3 S3 client `backend/server.py:43-50` (`TIGRIS_*`) | Tribe 39–40 (storage authority Tribe 16) | [observed] |
| 10 | Google Drive | **absent** | no match | — | Tribe 63–64 | [observed] |
| 11 | Media (photo / video) | **absent** | only the stock splash image in `mobile/app/index.tsx` | `expo-image` installed but unused; same upload helper and S3 client as #9 | Tribe 54–57 | [observed] |
| 12 | Live | **absent** | the only "live" hits are words in comments (`mobile/src/theme.ts`, `storage-base.ts`, `constants/testIds/index.js`) and the web dev endpoint `/health/live` | — | Tribe 58–59 | [observed] |
| 13 | Games | **absent** | no match | — | Tribe 60–61 | [observed] |
| 14 | AItools link | **absent** | no match | `expo-web-browser` and `react-native-webview` installed but unused | Tribe 7 (CS-232, flag-off), switched on at Tribe 67 | [observed] |

**Totals: present 0 · partial 0 · absent 14** [observed]. Consistent with "Greenfield: prior app contracts absent" in `baseline.md` [inferred].

Other template pieces found (not book concepts, listed so later pockets know they exist) [observed]:
- `mobile/src/theme.ts`: neutral light-only tokens and `makeStyles`; it has a baseline type error (see `commands.md`).
- `mobile/src/utils/storage/`: key-value wrapper (AsyncStorage / SecureStore / web).
- `mobile/src/components/error-boundary.tsx`: app-level error boundary.
- `mobile/constants/testIds/auth.js`: test-ID constants for login/register/logout, with no screens using them.
- `backend/requirements.txt` already lists `pyjwt`, `bcrypt`, `passlib`, `python-jose`, `emergentintegrations`, none imported by `server.py`.
