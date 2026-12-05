# Akshara Registry

This web app manages data collection for the Akshara study in both branches, Sinhala (`SI-xxx`) and Tamil (`TA-xxx`).

| Who | What they do |
|---|---|
| **Admins** (research team) | Three sidebar tabs: **Dataset** (upload, check, browse with filters, writers & consent, export), **Perception study** and **Main study** (one of each per script: pick samples, start, share the link, follow readers and responses). The main-study questions are fixed in code (Rubric v1: O, flags, A1–A8, L, each 1–10; `lib/rubric/si.ts`). **Team access** in the sidebar adds or removes team logins |
| **Raters with a login (accounts study)** | The **Raters** tab in the sidebar manages rater logins: **New rater** (name, optional username and password, age, occupation / education, contact, first language), **Edit details**, **New password**, **Turn off login**, and each rater's progress per survey. A study set to **Raters I add (username + password)** then picks raters from that list (study page → **Add raters**). Each rater gets **every** sample of the study in one queue; every answer is saved on submit, so they can stop at any time and sign in again (study link or `/login`, any device) to continue where they stopped. Samples added later go to all raters |
| **Readers and raters (study link)** | Open a study's link, enter name, age, occupation/education, contact and first-language answer, confirm 18+ and consent, then rate the samples the system hands them (main study: forms of 10, text 1 then text 2, least-rated first, with an optional one-minute tour and "rate 10 more" at the end). No account; progress is kept on that device. Perception: score, reasons and optional good / could-be-better boxes. Main (Sinhala, one page per sample): overall, decoration, crossings-out, A1–A8, legibility and optional weak-region boxes with issue tag and severity. They never see participant codes |

Stack: Next.js 15 (App Router) on **Vercel**, with **Firestore**, **Cloud Storage** and **Firebase Auth** (email + password; email link also works).

## Datasets

Each script can hold several **datasets** (separate sets of scans, e.g. "Initial dataset" and a later school visit). Pick one, create a new one or rename it from the picker under the Sinhala/Tamil switch in the sidebar. The chosen dataset applies to the Dataset tab, uploads, both survey tabs and the Export menu; a survey only uses samples from its own dataset. Writers and their consent are shared by all datasets of a script, so the same code can have scans in more than one dataset (once per dataset).

Everything uploaded before datasets existed is the **Initial dataset** (`si-initial` / `ta-initial`). It is created, and existing scans and surveys are tagged with it, the first time an admin page loads; scans or surveys without a `datasetId` are treated as part of it.

## How access works

- Browsers only use Firebase Auth. After sign-in, the ID token is exchanged for an httpOnly `__session` cookie (`app/api/session`).
- **All** Firestore and Storage access happens on the server with the Admin SDK, after `lib/auth.ts` checks the session and the `users/{uid}` role. `firestore.rules` and `storage.rules` deny all client access.
- Scans are served only through `/api/image/[sampleId]`. That route allows admins and raters who have the sample in one of their studies; in production it redirects to a 15-minute signed URL.
- Only people an admin has added can sign in with a password: team members (sidebar → Team access) and rater logins (an accounts study's page → Add rater). A rater login is a Firebase email + password account whose email is `{username}@raters.akshara.invalid` (`lib/rater-login.ts`); raters only ever type the username. They can sign in only to studies they were added to. Link readers sign in anonymously through a study link and can only reach their own queue.

## Privacy, following the consent form

- The app stores **no names and no consent scans**, only the date consent was recorded and who recorded it. Paper consent forms stay locked away.
- Each participant gets a random `writerId`. **Public** exports contain writer IDs only, never `SI-`/`TA-` codes. Raters appear only as aliases (`R03`; survey-link readers get random ones like `R-K7M2QX`).
- Withdrawing a participant excludes their samples from rating and from all exports immediately. "Delete data" then permanently removes their scans and every rating of them.

## Run locally (emulators, no real project needed)

You need Node 20+ and **JDK 21+** for the Firebase emulators.

```bash
cp .env.example .env.local      # already points at the emulators
npm install
npm run emulators               # terminal 1: auth, firestore, storage, UI on http://127.0.0.1:4000
npm run seed:demo               # terminal 2: demo users, fake scans, a perception and a rubric study
npm run dev                     # http://localhost:3000
```

Sign in on `/login` as `admin@akshara.test` (or `rater1.si@akshara.test`) with the password `Demo#2026`. Survey links: `/sin/survey/demo-si`, `/tam/survey/demo-ta` (perception), `/sin/survey/demo-si-main` (Sinhala main study) and `/sin/survey/demo-si-raters` (main study with rater logins: username `nimal`, same password). Old `/join/{id}` links redirect to these.

## Deploy (Vercel + Firebase)

The app runs on **Vercel**. Firebase provides only Auth, Firestore and Storage (project `akshara-fyp`).

1. **Firebase console** (Blaze plan):
   - **Authentication → Sign-in method:** enable **Email/Password** (Email link optional) and **Anonymous** (used by public survey links).
   - **Authentication → Settings → Authorized domains:** add `registry.akshara.website` (and the `*.vercel.app` production URL).
   - Firestore (production mode) and Storage created.
2. **Rules:** `npx firebase deploy --only firestore:rules,firestore:indexes,storage`.
3. **Bucket CORS**, so browsers can upload scans straight to Storage: `npm run cors:prod` (add origins with `-- --origins https://a,https://b`).
4. **Vercel → New Project →** import the GitHub repo, set **Root Directory = `Registry`** (framework: Next.js), and add these environment variables (Production):
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_FIREBASE_API_KEY`, `…_AUTH_DOMAIN`, `…_PROJECT_ID`, `…_STORAGE_BUCKET`, `…_APP_ID` | same values as in `.env.prod` |
   | `FIREBASE_SERVICE_ACCOUNT` | the service account JSON, one line |

   Leave all `*_EMULATOR_HOST` and `NEXT_PUBLIC_USE_EMULATORS` variables **unset**.
5. **Domain:** Vercel → Project → Settings → Domains → add `registry.akshara.website`, then at your DNS provider add a **CNAME** `registry` → `cname.vercel-dns.com` (or whatever value Vercel shows).
6. **First admin** (from your machine; real-project config and key live in the gitignored `.env.prod`):
   ```bash
   npm run set-admin:prod -- you@uom.lk --name "Your Name" --scripts si --password   # asks for the password, hidden
   ```

Because Vercel caps request and response bodies at about 4.5 MB, scans never pass through the server. Uploads go straight to Storage with signed PUT URLs, and `/api/image/*` checks access and then redirects to a 15-minute signed URL. Full image exports can exceed the function time limit, so use `npm run export:prod -- --out ../data/akshara` for those; label-only exports work fine on the Export page. Add `--datasets si-initial` (comma-separated ids) to export only some datasets.

`npm run env:prod` / `npm run env:emulators` switch what a local `npm run dev` talks to.

## Typical workflow

1. **Dataset → Writers:** issue codes (or add a pre-written code) and mark consent when a signed form comes back.
2. **Dataset → Upload scans:**
   - **Forms (2 paragraphs)** tab: drop the scanner's PDFs (every page is one form) or JPEG/PNG scans. The browser finds the two handwritten paragraphs (the blank line between them) and shows the zoomed code box; type the code (`S001`, `1` or `SI-001`), drag the boxes if needed, and upload. Each form becomes two samples, `SI-001-1` and `SI-001-2`; the full page is kept too (open it from the sample's side panel).
   - **Single images** tab: one sample per file, named `SI-001.jpg`, `TA-014_p2.png`… (others: type the code). A thumbnail is made in the browser.
3. **Dataset:** click a scan to check it (approve / reject) or make it a calibration anchor. Filter by *not rated / in progress / fully rated*, phase, check status or study.
4. **Perception study** (Phase A, switch Sinhala/Tamil in the sidebar): choose 10–15 pilot samples (or select them in Dataset → *Add to study*), press **Start study** and share the link. By default each reader rates all samples; set "samples per reader" to hand out the least-rated samples first instead.
5. **Main study** (Phase C): choose the approved main samples (questions are fixed: Rubric v1) (calibration anchors are shown first to every rater), set form size (10), target and max ratings per sample, blinded repeats, then start and share the link with the raters.
6. **Study page:** status (open / no new readers / closed), readers with their details and progress, samples with response counts, every response with its boxes on the scan, CSV download. Remove a reader to delete spam or test responses.
7. **Dataset → Export:** labels-only or public ZIP; for the full image set run `npm run export:prod -- --out ../data/akshara`.

## Export layout

```
manifest.json          filters, counts, rubric versions, sha256 per image
samples.csv            sample_id, writer_id, script, dataset_id, phase, page_no, file, width, height, status, is_anchor
ratings.csv            one row per rubric rating: study, rater alias, kind (normal | anchor | repeat), overall, legibility, duration
criterion_scores.csv   long format: rating_id × criterion_key → score
regions.json           COCO-style boxes (pixels) with criterion category, rater and note
criteria.json          the fixed Rubric v1 criteria (A1–A8)
perception_responses.csv  (optional) study, sample, rater alias, score, liked / disliked text, box counts
perception_marks.json  (optional) COCO-style perception boxes: good | weak, rater and note
studies.json           every study: type, scales, rubric version
images/                {sample_id}.jpg|png
```

Group cross-validation folds by `writer_id`. Use `kind=repeat` rows for intra-rater reliability. Leave `kind=anchor` out of training labels.

## Development

```bash
npm test            # unit tests: filename parsing, assignment planner, export privacy
npm run typecheck
npm run lint
npm run build
```

| Path | Purpose |
|---|---|
| `lib/assign.ts` | Assignment planner: anchors first, balanced coverage, blinded repeats |
| `lib/export.ts` | Dataset builder (pure functions, unit tested) |
| `lib/auth.ts`, `lib/data.ts` | Session and role checks, Firestore access |
| `app/admin/dataset`, `app/admin/perception`, `app/admin/main` | The three admin tabs; both study pages share `app/admin/_study` |
| `components/admin/SampleBrowser.tsx` | Shared filter bar + infinite-scroll sample grid (Dataset and study picker) |
| `app/rate/*` | Reader home, perception form, main-study form |
| `app/sin/survey/[id]`, `app/tam/survey/[id]`, `app/_survey`, `app/api/public-join` | Survey-link sign-up (`/join/[token]` redirects here); `lib/assign.ts → planForNewReader` hands out anchors, least-covered samples and blinded repeats |
