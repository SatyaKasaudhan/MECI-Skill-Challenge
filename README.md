# MECI Skill Challenge

Interactive bilingual (English & Hindi) Workshop Participation, Live Quiz, Digital Certificate, QR Verification, and Admission Management web application for **Marvellous Education Computer Institute (MECI)**, Birdpur, Siddharthnagar, Uttar Pradesh.

Official Website: [https://marvellous-eucation.odoo.com/](https://marvellous-eucation.odoo.com/)

## Key Capabilities
- **Multi-Institution Workshop Management**: Create, duplicate, archive, and run workshops with per-event registration links and downloadable QR codes.
- **Participant Portal & Bilingual Quiz Engine**: Indian mobile validation, session recovery PINs, live audience polls, shuffled anti-cheat timed MCQs, and server-side grading.
- **QR-Verified A4 PDF Certificates**: Automatic Participation, Excellence (80%+), and Top-3 Achievement certificates featuring institute logo, handwritten director signature, and public `/verify` authenticity lookup.
- **Instructor Projector Mode (`/presenter/:eventId`)**: Clean full-screen presentation view for live registration counts, polls, questions, and masked Top-10 leaderboard.
- **Admin Console (`/admin`)**: Full CRUD for events, students, 100+ bilingual question bank, results, certificates, admission leads, analytics charts, and CSV/JSON exports.
- **Google Sheets & Apps Script Sync**: Direct Google Sheets OAuth 12-tab sync plus real-time Google Apps Script CRUD webhook mirroring (`MECI-Skill-Challenge/`).

## Quick Start (Local Development)

Requires **Node.js 22+**.

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000` (Admin Console at `/admin`).

## Production Build & Run

```bash
npm install
npm run build
NODE_ENV=production ADMIN_PASSWORD="your-strong-password" npm start
```

Health check endpoint: `GET /api/health`

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Recommended | Protects `/admin`. If unset, the first visit to `/admin` prompts to set one securely. |
| `PORT` | Optional | Listening port (defaults to `3000`; set automatically by Cloud Run, Render, Railway). |
| `DB_PATH` | Optional | Path to persistent SQLite file (defaults to `./meci_skill_challenge.db`). |
| `GAS_WEBHOOK_URL` | Optional | Deployed Google Apps Script Web App `/exec` URL for live Google Sheets CRUD sync. |
| `GAS_WEBHOOK_SECRET` | Optional | Shared secret matching Apps Script `SYNC_SECRET`. |

## Push to GitHub

```bash
git init
git add .
git commit -m "Initial production release of MECI Skill Challenge"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Deploy Live from GitHub

### Option 1: GitHub Pages (Automatic via GitHub Actions — Recommended for Instant Live Hosting)
This repository includes `.github/workflows/deploy-gh-pages.yml` and an automatic static browser engine (`npm run build:gh-pages`) so all workshops, live animated leaderboard + charts/SmartArt, bilingual quiz, instant A4 PDF certificates, QR verification, and Admin Demo Console (`MECI@Admin2026`) work live on `https://<username>.github.io/<repo>/`.

1. Push / sync the latest code to your GitHub repository (`main` branch).
2. Open your repository on GitHub -> **Settings** -> **Pages** (left sidebar).
3. Under **Build and deployment -> Source**, select **GitHub Actions**.
4. Open the **Actions** tab and wait ~1 minute for **Deploy MECI Skill Challenge to GitHub Pages** to turn green. Your live URL will appear at the top of **Settings -> Pages**!

> **Optional Shared Multi-Device Backend:** If you later host the Express backend on Render/Railway, add `VITE_API_BASE_URL` under GitHub **Settings -> Secrets and variables -> Actions -> Variables** and re-run the workflow so GitHub Pages connects directly to your shared SQLite database.

### Option 2: Render.com (Free Full-Stack Node.js + SQLite Hosting)
1. Push this project to your GitHub repository (using AI Studio's **GitHub** button in the top bar).
2. Go to [https://render.com](https://render.com) -> Sign in with **GitHub**.
3. Click **New +** -> **Blueprint** (or **Web Service**) and select your repository.
4. Render automatically detects `render.yaml` and `Dockerfile`.
5. Set `ADMIN_PASSWORD` (your secret Admin Console password) when prompted, then click **Apply / Create Web Service**.
6. Wait 2–3 minutes—your live HTTPS URL (e.g., `https://meci-skill-challenge.onrender.com`) will be ready!

### Option 2: Railway.app (Auto-Deploy from GitHub)
1. Go to [https://railway.app](https://railway.app) -> Sign in with **GitHub**.
2. Click **New Project** -> **Deploy from GitHub repo** -> select your repository.
3. Railway automatically builds using `Dockerfile`. Add `ADMIN_PASSWORD` under **Variables** and generate a public domain under **Settings -> Networking**.

### Option 3: Google Cloud Run (via AI Studio or GitHub)
- Click **Deploy** in AI Studio's top bar, or connect your GitHub repo in Google Cloud Run (**Continuously deploy from a repository** -> Dockerfile).

### Data Persistence Tip
On free-tier hosts where local disk resets on restart, connect **Google Sheets / Apps Script Sync** inside `/admin -> Google Sheets & Reports` (or mount a persistent disk and set `DB_PATH=/app/data/meci_skill_challenge.db`).

