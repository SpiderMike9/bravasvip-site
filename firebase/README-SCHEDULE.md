# Scheduling dashboard: Firebase setup (not yet done, not yet tested live)

Dashboard: `/staff/schedule/`. It reuses the existing `bravas-host-board` Firebase project and sign-in. No new cost: it uses Auth + Firestore on the current plan. Flyers are stored as small WebP data inside Firestore documents (max 600 KB), so Cloud Storage (which needs the paid Blaze plan) is not used.

Setup (a person with Firebase console access does these, in order):
1. Authentication > Settings > Authorized domains: add `bravasvip.com` (only if the dashboard is to run there).
2. Firestore: create docs `scheduleRoles/<uid>` with field `role` = `editor`, `approver` or `owner` for each person (uid is shown in Authentication > Users).
3. Merge `firebase/schedule.rules.txt` into the existing rules, test in the Rules Playground, then publish. Do not overwrite the host-board rules.
4. Sign in at `/staff/schedule/`. Nothing publishes to the website from the dashboard: approvers download a package; a developer runs `node scripts/import-bundle.js <file>` and opens a pull request.

Local demo (no Firebase, fake data in your browser only): `/staff/schedule/?demo=1`. It is disabled on bravasvip.com.

Rules:
- Tentative bookings and unapproved flyers never enter the package.
- Tuesdays are closed; only an owner can approve a Tuesday opening.
- Editors cannot approve their own items; owners may.
