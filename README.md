# Anime Realm — Tech Team Recruitment Portal

An interactive, scroll-driven 3D manga landing page and recruitment questionnaire for the **Anime Realm Technical Team**, built with **Next.js 15**, **React 19**, **Three.js**, and **Tailwind CSS**.

## Highlights

- **3D Sakura Street Overworld** — Low-poly Tokyo street rendered with camera-locked 45° screen-space halftone shaders, Day (Riso) and Night (Lantern) themes, drifting 3D petals, and interactive world-space typography stations.
- **3D Infinity Castle Questionnaire** — Smooth descent transition into four themed Castle Wings (21 questions total: Personal Info, Technical Background, Practical Problem-Solving, and Learning & Collaboration) ending at Akaza's Compass Arena.
- **Responsive Viewport Advisory** — Detects narrow/mobile viewports (`< 768px`) and presents a sleek, dismissible desktop recommendation overlay before entry.
- **Strict `@vitstudent.ac.in` Google Sign-In** — Powered by Google Identity Services (GIS) with client- and server-side JWT verification restricted strictly to VIT student accounts.
- **Explore Mode** — Visitors who choose not to sign in can tour Sakura Street (with recruitment pitch cards removed and the final CTA switched to `explore castle`) and fly through all wings of the 3D Infinity Castle without questionnaire inputs, with a one-click `Sign In to Apply` prompt always available.
- **Dual Local + Cloud Progress Sync** — Auto-saves drafts per Google account in `localStorage` and syncs to Google Sheets (exportable as Excel `.xlsx`) via a self-contained [Google Apps Script](apps-script/Code.gs) backend (1 row per student, editable after submission).
- **Silent Copy-Paste Telemetry** — Silently monitors subjective `textarea` questions (Q10–Q19, Q21) for paste and drag-drop insertions (exempting plain project URLs in Q12) and reports per-question ratios and flags directly into the Google Sheet.
- **Static-Export Ready** — Builds cleanly to `out/` for zero-server deployment on **Cloudflare Pages** or **Vercel**.

---

## Tech Stack

- **Frontend**: Next.js 15 (`output: 'export'`), React 19, TypeScript, Tailwind CSS
- **3D Graphics**: Three.js (custom halftone GLSL shaders, procedural geometry, WebP/PNG sprites, GLB model)
- **Auth**: Google Identity Services (GIS) ID Tokens (JWT)
- **Backend / Sheet Storage**: Google Apps Script (`apps-script/Code.gs`) → Google Sheets (`.xlsx` exportable)
- **Testing**: Bun Test (`bun run test`)

---

## Local Development

### Prerequisites
- [Bun](https://bun.sh/) (recommended) or Node.js 20+

### 1. Install Dependencies
```bash
bun install
```

### 2. Configure Environment Variables
Copy the template and add your Google OAuth Client ID and Apps Script Web App URL:
```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
NEXT_PUBLIC_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
```

### 3. Start Dev Server
```bash
bun run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start Next.js development server (Turbopack) |
| `bun run build` | Build production static export to `out/` |
| `bun run test` | Run unit & sandboxed Apps Script backend test suite |
| `bunx tsc --noEmit` | Run strict TypeScript type check |
| `bun run lint` | Run Next.js ESLint checks |

---

## Project Structure

```text
├── apps-script/
│   └── Code.gs                     # Google Apps Script backend (token verification, upsert, paste flags)
├── public/
│   ├── _headers                    # Cloudflare Pages headers (COOP for Google popup + immutable cache)
│   ├── characters/                 # Optimized WebP + PNG fallback character sprites
│   └── models/ae86.glb             # 3D AE86 model
├── src/
│   ├── app/                        # Next.js App Router layout, page, and global riso/castle CSS
│   ├── components/
│   │   ├── AccessGate.tsx          # Phone advisory + VIT Google Sign-In / Explore Mode gate
│   │   ├── InfinityCastleExploreHud.tsx # Lightweight 3D tour HUD for Explore Mode
│   │   ├── InfinityCastleForm.tsx  # 21-question Castle form, cloud sync & silent paste listeners
│   │   └── SakuraStreetLander.tsx  # Top-level scene, auth state, and HUD orchestration
│   └── lib/
│       ├── appsScriptClient.ts     # CORS-safe Apps Script sync client
│       ├── auth.ts                 # GIS loader, strict @vitstudent.ac.in JWT validator, VIT prefill
│       ├── infinityCastle.js       # Three.js Infinity Castle 3D world engine
│       ├── pasteTracker.ts         # Subjective textbox paste/drop tracker & URL exemption
│       ├── questionnaireData.ts    # 21 questions, 4 wings, and scroll timeline definitions
│       ├── sakuraScene.js          # Three.js Sakura Street overworld & Explore Mode controller
│       └── scenePerf.js            # Adaptive DPR, FPS watchdog, and geometry batching utilities
├── tests/                          # Unit tests + VM-sandboxed Apps Script backend tests
├── DEPLOYMENT.md                   # Complete Google OAuth, Apps Script, Cloudflare Pages & Vercel guide
├── next.config.ts                  # Static export configuration
└── vercel.json                     # Vercel headers configuration
```

---

## Deployment

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for the complete step-by-step guide to:
1. Creating the free Google Cloud OAuth 2.0 Web Client ID
2. Deploying [apps-script/Code.gs](./apps-script/Code.gs) to your Google Sheet
3. Connecting GitHub to **Cloudflare Pages** (`bun run build`, output directory `out`) or **Vercel**
