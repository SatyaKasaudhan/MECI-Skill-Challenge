# MECI Skill Challenge

**Marvellous Education Computer Institute (MECI)**  
*Learn. Participate. Achieve.*  
Birdpur, Siddharthnagar, Uttar Pradesh, India

## Architecture Overview

1. **Hosted Full-Stack Web App (Recommended for 100–500 Participants)**:
   - Express + SQLite backend with server-authoritative timers, scrypt admin authentication, secure random participant session tokens, PDF landscape A4 certificate generation, and optional real-time mirror webhook to Google Sheets.
2. **Google Apps Script + Google Sheets Bundle (Zero-Cost)**:
   - Complete `.gs` backend files, 12+ auto-created worksheets, `LockService` concurrency control, `CacheService` read caching, formula-injection sanitization, and 100 bilingual questions in `QuestionBank.csv`.

## Concurrency & Scaling Notice (Google Apps Script vs Managed Backend)

- Google Apps Script Web Apps enforce a platform limit of **~30 simultaneous executions per Google account** and Google Sheets write locks serialize concurrent edits.
- For workshops of **30–120 students** arriving staggered over 2–5 minutes, Apps Script with `CacheService` + `LockService` and client-side exponential backoff works reliably at zero cost.
- For **200–500 simultaneous students** scanning a projector QR at the exact same second, run the included **Node.js / Express + SQLite (or Cloud SQL / PostgreSQL)** full-stack app and configure the **Google Apps Script Webhook URL** in Admin Settings so rows mirror asynchronously into your private Google Sheet without blocking students.

## Odoo Website Integration (`/skill-challenge` & `/verify-certificate`)

### Option 1 — Direct External Link (Recommended for Mobile Reliability)
1. In Odoo Website Builder, create a new page at `/skill-challenge` (and `/verify-certificate`).
2. Add a branded banner with your MECI logo and a prominent button linking directly to your deployed MECI Skill Challenge URL (or set up an Odoo Website Redirect `302` from `/skill-challenge` -> `https://your-deployed-app-url`).
3. This avoids mobile iOS/Android third-party cookie restrictions and guarantees instant PDF certificate downloads.

### Option 2 — Embedded iframe (Where Supported)
```html
<iframe
  src="https://your-deployed-app-url"
  style="width: 100%; min-height: 92vh; border: 0;"
  allow="fullscreen"
  title="MECI Skill Challenge"
></iframe>
```
*Note: Google Apps Script `script.google.com` blocks some cross-origin embeds; for seamless embedding inside Odoo, host the React+Express app on Cloud Run / Render / Railway and sync data to Google Sheets via Webhook.*

## Backup & Recovery
- Export a complete JSON database backup anytime from **Admin Dashboard -> Reports -> Download Full JSON Backup**.
- In Google Sheets, use **File -> Version History** and schedule a weekly Drive copy of your spreadsheet.
