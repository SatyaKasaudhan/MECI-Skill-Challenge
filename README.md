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

## Deploy Live
- **Google AI Studio**: Click **Deploy** (Cloud Run) in the top bar, or connect your GitHub repository via the **GitHub** button in the top bar.
- **Docker / Cloud Run / Render / Railway**: Connect your GitHub repository directly—the included `Dockerfile` builds the Vite frontend and runs `node server.ts` on `$PORT`.
