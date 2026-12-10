# CART3R Happymod starter

A responsive web-based mod catalogue with an Express API and an admin dashboard.

## Included
- Public mod catalogue and downloads
- Admin sign-in using environment variables
- Upload mods as drafts, publish, disable and delete
- Admin user creation, suspension and reactivation
- Password hashing for created users and signed admin/user sessions
- Basic security headers, API rate limiting and upload size/type limits

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set a long random `JWT_SECRET`, and change `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Deploy on Railway
1. Push this folder's contents to your GitHub repository.
2. In Railway, create a project and deploy from that GitHub repository.
3. Add the environment variables from `.env.example` in Railway. Use a strong random `JWT_SECRET` and a unique admin password.
4. Add a Railway Volume mounted at `/app/data` and another at `/app/uploads` (or configure one persistent volume and set `UPLOAD_DIR` inside it). The JSON database and uploaded files need persistent storage.
5. Generate a public domain in Railway.

## Important iPhone / iOS limitation
This is a web app. iOS users can browse the catalogue and download files that iOS permits, but a normal website cannot silently install arbitrary game mods or modify other installed games. App Store app installation and game modification are subject to Apple's signing, platform restrictions and each game's rules. The `.ipa` upload option is only file hosting; it does not install an IPA.

## Before public launch
This is a starter, not a fully audited production service. Add email verification, password reset, stronger admin account management, audit logs, malware scanning, moderation and proper database/object storage before accepting public uploads. Only distribute files you own or are authorized to share. Do not commit `.env`, `data/` or `uploads/` to GitHub.
