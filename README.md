# Lending Book

A small, private app for tracking money lent on monthly interest and short-term petty cash with friends.
It runs on Android and iPhone, works offline, and keeps all data on your phone.

- **Borrowers:** amount lent, monthly simple interest, each person's own due date, a Due / Paid / Overdue status for every month, part payments, part repayment of principal, closing a loan
- **Petty cash:** both directions (I gave / I took), return-by dates, settle with one tap
- **WhatsApp:** one tap opens WhatsApp with a friendly reminder already typed (you can edit it before sending)
- **Reminders for you:** the day before, on, and the day after each due date
- **Yearly interest report:** Indian financial year (April–March), export to Excel
- **Security:** 4-digit PIN (hashed, never stored as is) plus fingerprint / Face ID
- **Backup:** a backup file (share to Google Drive) and automatic Google Sheets sync (free, your own Google account)

## Your data
Your data never goes to GitHub. This repository holds only the app's code. Lending records live in the app's
storage on your phone, and backups go only to your own Google Drive or Google Sheet.

## Publish on GitHub Pages (one time)
1. Create a new **public** repository (a neutral name works, e.g. `notes-app`) and push this folder to it on the `main` branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Open the **Actions** tab and wait for the green tick (about 1 minute).
4. Your app is at `https://<your-username>.github.io/<repository-name>/`.

Every push to `main` re-deploys automatically.

## Install on your phone
- **Android (Chrome):** open the link → ⋮ menu → **Add to Home screen / Install app**.
- **iPhone (Safari):** open the link → Share button → **Add to Home Screen**. Use the app from the home-screen icon, not from Safari.

## Development
```
npm install
npm run dev     # local preview
npm test        # logic tests
npm run build   # production build in dist/
```
Written in TypeScript (strict mode) with Preact. The whole app is about 110 KB.
