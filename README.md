# MediVault — MVP

Emergency medical identity app. Create a real account, fill in your
medical details (and your family's), upload a report for an AI summary,
then scan a QR → see verified blood group, allergies, conditions,
medications, and emergency contact — no login needed for the responder.
Full profile management stays behind your own sign-in.

**🔗 Live demo:** https://medivault-roan.vercel.app

## Tech Stack

| Layer          | Technology |
| -------------- | ---------- |
| **Frontend**   | React + Vite |
| **Styling**    | Inline styles + `src/styles.css` |
| **Backend**    | Vercel serverless functions (`api/`) |
| **Database**   | MongoDB (Atlas) — users and family profiles |
| **Auth**       | bcrypt-hashed passwords, signed JWT in an HttpOnly session cookie, login lockout after repeated failures |
| **QR Code**    | Generated client-side, encodes emergency data + link |
| **AI Summary** | Google Gemini API, called via a Vercel serverless function (`api/summarize.js`) |
| **PWA**        | `manifest.json` + service worker — installable on Android/iOS |
| **Hosting**    | Vercel |

## Workflow — how a user moves through the app

```mermaid
flowchart TD
    A[New user opens app] --> B[Create your MediVault ID<br/>3-step signup]
    B --> B1[Step 1: Account<br/>name, email, phone, password]
    B1 --> B2[Step 2: Medical details<br/>blood group, allergies,<br/>conditions, medications]
    B2 --> B3[Step 3: Optional report upload<br/>+ AI summary]
    B3 --> C[Dashboard]
    C --> D[Add family member profiles]
    D --> C
    C --> E[Open a profile]
    E --> F[Real QR code generated<br/>encodes data + emergency link]

    G[Returning user opens app] --> H[Sign in<br/>from any device]
    H --> C

    F --> I{Responder scans QR<br/>at the scene}
    I -->|No signal| J[Phone's camera / any scanner<br/>shows blood group, allergies,<br/>conditions, meds, contact<br/>as plain text — instantly]
    I -->|Has signal| K[Taps through to<br/>Emergency Mode webpage]
    K --> L[Live location sharing]
    K --> M[Nearby hospitals]
    K --> N[One-tap 112 dial]
    K --> O[AI report summary]
```

**In short:**
1. **Sign up once** → fill your own + family medical details → optionally upload a report for an AI summary.
2. **Every profile gets a QR code** the moment it's created — no extra step.
3. **At the scene**, anyone can scan that QR:
   - **No internet needed** — the critical fields are encoded directly in the QR as text, so any camera or scanner shows them immediately.
   - **If the responder's phone has signal**, the same QR also opens the full Emergency Mode page — live location, nearby hospitals, one-tap emergency dialing, and the AI summary.
4. **Managing profiles** (editing details, adding family members, viewing the AI summary again) always stays behind your own sign-in — only the emergency snapshot is public.

## Environment variables

Copy `.env.example` to `.env` and fill in:

| Variable         | What it is |
| ---------------- | ---------- |
| `MONGODB_URI`    | MongoDB connection string. Free option: a MongoDB Atlas M0 cluster (Atlas → Connect → Drivers). Allow your deployment's IPs under Network Access (for Vercel, `0.0.0.0/0` is the usual setting). |
| `MONGODB_DB`     | Optional. Database name, defaults to `medivault`. |
| `JWT_SECRET`     | Random string, **at least 32 characters**, used to sign session cookies. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Changing it signs everyone out. |
| `GEMINI_API_KEY` | Optional. Only needed for the AI report summary (see below). |

## Run locally

The app now has a real backend, and plain `npm run dev` does **not** run
the `api/` functions. Use the Vercel CLI instead — it serves the frontend
and the API together:

```
npm install
npm install -g vercel
vercel dev
```

Open the URL it prints (usually `http://localhost:3000`). First run:
you'll land on **Create your MediVault ID** — a 3-step signup (account →
your medical details → optional report upload). Finishing it logs you
straight into the dashboard. Open any profile to see a real QR code
pointing at `<your-url>/emergency/<token>` — open that link in a private
window (no login) to see the public responder view.

## Deploy to Vercel (so the QR opens a real, public link)

1. Push this folder to a GitHub repo (or use `vercel` CLI directly from
   this folder without git — see step 4).
2. Go to https://vercel.com → **Add New → Project** → import the repo.
   Framework preset: **Vite** (auto-detected). Leave build command
   (`vite build`) and output directory (`dist`) as default.
3. Before deploying, add `MONGODB_URI`, `JWT_SECRET` (and optionally
   `GEMINI_API_KEY`) under **Settings → Environment Variables**.
   Deploy. Vercel gives you a URL like `https://medivault-xyz.vercel.app`.
4. **CLI alternative** (no GitHub needed):
   ```
   npm install -g vercel
   vercel login
   vercel        # deploy a preview
   vercel --prod # deploy to your real production URL
   ```
5. Open the deployed URL, create your account, open a profile — the QR
   now encodes your real Vercel URL. Scanning it with any phone opens
   that exact page.

## Signing in and accounts — how it actually works

- Accounts and family profiles live in MongoDB. Passwords are hashed
  with bcrypt on the server; the hash never leaves it.
- Signing in sets a signed session cookie (`HttpOnly`, `SameSite=Lax`,
  `Secure` in production, 7-day expiry), so page scripts can't read it.
  Five wrong passwords lock an account for 15 minutes.
- Sign in from any device and your profiles are there. "Sign out" clears
  the session cookie.
- Every profile has its own random 24-character emergency token. The
  public `/api/emergency?token=…` endpoint returns only what a responder
  needs (blood group, allergies, conditions, medications, emergency
  contact, AI summary) — never your email, phone, or other profiles.
  Removing a profile immediately kills its link.
- The service worker never caches `/api/*`, so private data isn't kept in
  the browser's offline cache.

## Installing on Android (and iOS) as a real app

`public/manifest.json` and `public/sw.js` make this an installable PWA:
open the deployed site in Chrome on Android → menu → **Add to Home
screen**. It launches full-screen with its own icon, like an installed
app — no Play Store needed. Safari on iOS has the same option under the
Share sheet.

## Turning on the AI report summary (optional but recommended)

The "Generate AI summary" button (in signup step 3, and again from any
profile's dashboard) calls a serverless function (`api/summarize.js`)
that talks to Google's Gemini API. Your API key must live on the server,
never in the browser:

1. Get a free key from https://aistudio.google.com/apikey.
2. In your Vercel project → **Settings → Environment Variables**, add:
   - Name: `GEMINI_API_KEY`
   - Value: your key
   - Environment: Production (and Preview, if you want it there too)
3. Redeploy (Vercel → Deployments → ⋯ → Redeploy) so the function picks
   up the new variable.

Without this key set, the upload button still works but shows a message
telling you the key isn't configured — it won't crash the app. Locally,
`vercel dev` reads it from your `.env` file.

## Known limitations

- Medical details are stored as plain fields in MongoDB (Atlas encrypts
  the disk at rest, but there is no field-level encryption). Treat this
  as a prototype and don't put real patients' data in it without a
  proper security and privacy review.
- `/api/summarize` is not tied to a login (signup step 3 runs before the
  account exists), so anyone could call it and use your Gemini quota.
  Add rate limiting or move report upload after account creation before
  heavy use.
- Emergency tokens can't be rotated yet; removing the profile is the only
  way to invalidate a QR.
- Profiles created before the backend existed lived only in the browser's
  `localStorage` and are not migrated — re-create them after signing up.

## Project structure

```
index.html              entry HTML + PWA meta tags
public/manifest.json    PWA manifest (installable on Android/iOS)
public/sw.js            service worker (app-shell caching; never caches /api)
public/icon-*.png       app icons
src/main.jsx            React bootstrap + service worker registration
src/App.jsx             all UI: signup wizard, login, dashboard, profile+QR, uploads, responder view
src/styles.css          auth screens styling
api/auth.js             signup / login / logout / current session
api/members.js          family profiles: list, create, update, delete
api/emergency.js        public QR lookup by token (responder-safe fields only)
api/summarize.js        serverless function → Gemini API (report → summary)
api/_lib/               shared helpers: db connection, sessions, validation
vercel.json             routes /emergency/:token to the SPA, leaves /api alone
```
