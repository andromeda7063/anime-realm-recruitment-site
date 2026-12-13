# Deployment Guide — Anime Realm Tech Team Recruitment

This site is built as a **100% static Next.js export (`out/`)**, so it deploys identically to **Cloudflare Pages** or **Vercel** with zero backend servers to maintain. Authentication uses **Google Identity Services (GIS)** restricted to `@vitstudent.ac.in`, and responses/drafts sync directly to your **Google Sheet** via **Google Apps Script**.

---

## 1. Set Up Google OAuth Client ID

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Open **APIs & Services → OAuth consent screen**:
   - Choose **External** (or **Internal** if you are inside the VIT Workspace org).
   - Fill in App Name (`Anime Realm Tech Recruitment`) and support email.
3. Open **APIs & Services → Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - `http://localhost:3000` and `http://localhost` (local dev)
     - Your production URL (e.g. `https://join-anime-realm.pages.dev` or `https://your-site.vercel.app`)
     - Any custom domain you attach.
   - *(Authorized redirect URIs can be left blank — GIS popup mode only uses Authorized JavaScript origins.)*
4. Copy the **Client ID** (`...apps.googleusercontent.com`).

---

## 2. Set Up Google Sheet & Apps Script Backend

1. Create a new Google Sheet (e.g. `Anime Realm Tech Recruitment Responses`).
2. In the Sheet menu, open **Extensions → Apps Script**.
3. Replace the contents of `Code.gs` with the full contents of [`apps-script/Code.gs`](./apps-script/Code.gs).
4. Click **Project Settings** (gear icon on the left) → scroll to **Script Properties** → **Add script property**:
   - Property: `GOOGLE_CLIENT_ID`
   - Value: your Google OAuth Client ID from Step 1.
5. Switch back to the Editor, select `setupSheet` in the top toolbar dropdown, and click **Run** once to pre-create and style both the `Applications` and `Dashboard` tabs.
6. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, authorize the script when prompted, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

> **Reviewer features & Excel export**:
> - The **`Dashboard`** tab summarizes live counts (`Total`, `Submitted`, `Drafts`, `Shortlisted`, `HIGH RISK`, `Canary Caught`, `Paste Flagged`), average completion duration, average subjective word count, and domain distribution.
> - The **`Applications`** tab puts `Status`, `Review Risk` (`CLEAN` / `WATCH` / `HIGH RISK`), `Canary Hit`, `Paste Flagged`, `Question Copied`, and preserved triage columns (`Reviewer Decision` dropdown, `Reviewer Score`, `Reviewer Notes`) right at the front—student re-saves never overwrite your triage notes or decision.
> - Anytime you want an Excel file, click **File → Download → Microsoft Excel (.xlsx)** in Google Sheets.

---

## 3. Configure Environment Variables

For local development, copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in both variables:

```env
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
NEXT_PUBLIC_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
```

---

## 4. Deploy to Cloudflare Pages or Vercel

### Option A: Cloudflare Pages
1. Connect your Git repository in the Cloudflare Dashboard → **Workers & Pages → Create → Pages**.
2. Build settings:
   - **Framework preset**: `Next.js (Static HTML Export)`
   - **Build command**: `bun run build` *(or `npm run build`)*
   - **Build output directory**: `out`
3. Add the two `NEXT_PUBLIC_*` environment variables under **Settings → Environment variables**.
4. `public/_headers` is picked up automatically by Cloudflare Pages for asset caching and Google Sign-In popup headers (`Cross-Origin-Opener-Policy: same-origin-allow-popups`).

### Option B: Vercel
1. Import your Git repository in [Vercel](https://vercel.com/new).
2. Add the two `NEXT_PUBLIC_*` environment variables in Project Settings.
3. Deploy — `vercel.json` automatically configures the same cache and COOP headers.
4. Remember to add your live `.pages.dev` or `.vercel.app` URL to **Authorized JavaScript origins** in Google Cloud Console (Step 1).
