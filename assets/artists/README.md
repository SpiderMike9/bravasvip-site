# BRAVAS artist library

Register an artist once in `artists.json`, then reference the id from any event (`"artists": ["dj-ike"]`) or recurring rule. The evergreen flyer and landscape thumbnail follow the artist everywhere.

- Likeness media is only shown when `media.approval` is `approved` (management decision) and the image is approved in `compliance/image-review.json`.
- Do not add bios, social links or portraits that were not supplied and approved.
- Media priority on every surface: official event flyer, evergreen artist flyer, approved category artwork, branded BRAVAS text card. A confirmed event is never hidden for lack of artwork.
- Keep originals. Generate an optimized WebP (about 1122 px wide) plus a landscape thumbnail, then add both to the image review file.

## Scheduling workflow (internal)
Tentative bookings live in a private, git-ignored file. See `node scripts/schedule.js` for commands: add, agenda (with conflict warnings), confirm, cancel, reschedule, substitute, attach-flyer, approve-flyer, withdraw-flyer, rollback-flyer, archive, publish. `publish` copies only confirmed entries into the public feed after validation.
