# Real Firebase test plan (nothing here touches production)

**Rule:** run everything in order against (1) the local emulator, then (2) a separate free Firebase project named `bravas-test`. Do not point tests at `bravas-host-board` until management signs off. Do not publish rules to production until sections A and B pass.

## A. Emulator (automatic; also runs in GitHub Actions on every push to `firebase/**`)
`cd firebase && npm install && npm test`. Covers: unauthenticated access, no-role users, editor limits (cannot approve, publish, mark flyers approved, or set Tuesday), approver publish and withdraw, public read of released records only, future-dated record refused, unfiltered public scans refused, extra/private fields refused, Tuesday rules (owner plus explicit flag only), role documents not writable from browsers, append-only history and audit, flyer size/type limits.

## B. Isolated test project (manual, about 2 hours, one person plus one phone)
Setup: create Firebase project `bravas-test` (Spark, free). Enable Email/Password sign-in. Create four users: editor, approver, owner, outsider (no role). Create `scheduleRoles/<uid>` docs for the first three. Publish `firebase/firestore.rules`. Add the staging domain to Authorized domains. Point a copy of `staff/js/fb.js` config at the test project (staging build only).

| # | Area | Steps | Expected |
|---|---|---|---|
| 1 | Authentication | Wrong password; right password; sign out; reload | Clear error; sign-in works; session ends on sign-out |
| 2 | Outsider | Sign in as outsider; open dashboard | "Not on the scheduling team"; no data shown |
| 3 | Editor | Create, save draft, submit | Works. Approve button absent; DevTools write of `approval.state=approved` is refused by rules |
| 4 | Approver | Approve editor's item | Public record appears; version history has v1 |
| 5 | Self-approval | Editor-role user cannot; approver approving own submission is refused by the UI | Message shown |
| 6 | Unauthorized publish | Signed-in editor runs `setDoc` on `publicEvents` in the console | `permission-denied` |
| 7 | Private leakage | Signed-out browser: query `scheduleItems`, `publicHistory`, `scheduleAudit` | All denied |
| 8 | Tentative | Create tentative booking; try to submit | Blocked; not in any public query |
| 9 | Artist assignment | Assign DJ Ike; open public events page | Name shows; fallback card until artwork approved |
| 10 | Recurrence | Weekly Friday series with one cancelled date and one substituted artist | Calendar and public page agree |
| 11 | Conflicts | Two events on the same date | Agenda lists it under "Possible double-bookings" |
| 12 | Tuesday | Create event on a Tuesday as editor, approver, owner | Blocked for first two; owner needs the explicit box; rules refuse otherwise |
| 13 | Flyer | Upload on a phone (large photo) | Resized under 600 KB; pending; not public until a second person approves |
| 14 | Flyer replace/rollback | Replace, then restore earlier | Earlier version returns as pending |
| 15 | Scheduled release | Approve with publish date two days out; query as visitor; change nothing; repeat after the time passes | Invisible before, visible after (test with a time a few minutes ahead) |
| 16 | Edit after approval | Edit approved event | Old public version stays live until the new one is approved |
| 17 | Cancel | Cancel an event | Needs approval; public record deleted on approval |
| 18 | Rollback | History > Restore this version | Previous content live again as a new version |
| 19 | Take offline | Take offline | Gone from public query; history kept |
| 20 | Mobile | Phone 390 px wide: sign in, create, upload, approve | No sideways scrolling; buttons reachable; text readable |
| 21 | Quota | Console > Usage after the session | Reads/writes far below 50,000 / 20,000 a day |
| 22 | Failure | Block `firestore.googleapis.com` in the browser | Public site still shows the static schedule |

Record a screenshot or note for each row. Any failure blocks go-live.

## C. Production cutover (only after written approval)
1. Export the current production rules to a file (console > Firestore > Rules, copy all) and keep it.
2. Merge the new blocks into the existing rules, run the Rules Playground, publish.
3. Create role documents; sign in with each role; run rows 1-3 and 7.
4. Create one clearly labelled non-public test (publish date far in the future); confirm a signed-out browser cannot read it; delete it.
5. Only then ask a developer to set `settings.liveFeed.enabled` to `true` in `flyers.json` via a reviewed PR.
Rollback: restore the saved rules text; set the flag back to `false`.
