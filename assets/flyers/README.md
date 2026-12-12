# BRAVAS flyers and calendar

Everything on the calendar (`/events/`) and the homepage "On the calendar" flyer
comes from one file: **`assets/flyers/flyers.json`**.

* **Weekly flyers publish themselves.** Each day at the publish time (default
  9:00 AM Eastern, `settings.defaultPublishTime`), that day's flyer becomes
  "Today" on the homepage and calendar. At midnight Eastern it rolls to the next
  day. No uploads, commits or deploys are needed for the regular week.
* **Tuesday is open** (updated Dec 12, 2026). Its theme and hours are shown as "Details Coming Soon" until management confirms them. Any day can still be set to `"closed": true` in `weekly`; that day then needs a dated entry with `"open": true` to open.
* **Operating hours live in one place:** the `hours` block of `flyers.json`. Only fill in times that are confirmed (opens, last entry or closes). Last entry is not a closing time.
* **Never put prices or offers for alcoholic beverages in this file or on a flyer.** The compliance check fails the commit. See `compliance/README.md`.
* Every new flyer image must also be added to `compliance/image-review.json` after a person has looked at it.
* Each dated entry gets its own shareable page at `/events/<slug>/`. After editing `flyers.json`, run `node scripts/build-event-pages.js` and commit the new pages.
* Optional dated fields: `slug`, `category` (live-music, dj, special, food), `performers`, `doorsAt`, `lastEntry`, `performanceStart`, `performanceEnd` (24-hour HH:MM, only if confirmed), `featured`, `additional` (a second event on the same day), `cancelled`, `status`. Leave unknown times out. Ticketing stays `not_available`.
* Times are 24-hour `HH:MM` in Eastern time (`"09:00"`, `"17:30"`).

## Replace one day with a special event

1. **Upload the flyer:** on GitHub open `assets/flyers/` → **Add file → Upload files**.
   Name it like `holiday-party-2026-12-19.webp` (png, jpg or webp; no spaces).
   Commit directly to `main`.
2. **Edit `assets/flyers/flyers.json`:** click the pencil icon and add an entry
   inside the `"flyers": [ ... ]` list (put a comma between entries):

   ```json
   {
     "date": "2026-12-19",
     "title": "Holiday Party with DJ Juice",
     "src": "/assets/flyers/holiday-party-2026-12-19.webp",
     "alt": "Holiday Party with DJ Juice at BRAVAS, December 19, 2026.",
     "publishAt": "09:00",
     "time": "8 PM–1 AM",
     "lead": "Our end-of-year party. Dress to impress.",
     "reserve": "https://tally.so/r/RWdAv4?date=2026-12-19"
   }
   ```

   Only `date` and `title` are required. `src` is the flyer. `publishAt`
   overrides the publish time for that day. `time` is the event hours shown on
   the site. `lead` is the description. `reserve` is the reservation link
   (default: the Tally form with the date filled in). Add `"rows": [["DJ", "DJ Juice"]]`
   for extra detail lines.
3. **Commit to `main`.** GitHub Pages publishes in a minute or two. The
   "Validate event calendar" check on the commit (Actions tab) turns red with
   the exact problem if a date, time, duplicate or flyer file is wrong.

The special event replaces the regular night for that date only; the regular
theme returns the next week.

## Close one date

```json
{ "date": "2026-11-26", "closed": true, "title": "Closed for Thanksgiving" }
```

## Open a Tuesday

Add `"open": true` to the Tuesday entry, e.g.
`{ "date": "2026-12-01", "open": true, "title": "Tuesday Takeover", "src": "/assets/flyers/tuesday-takeover.webp" }`.

## Change a weekly flyer or publish time

* Replace the image in `assets/flyers/weekly/` with a file of the **same name**
  (`members-monday.webp`, `spoken-word-wednesday.webp`, `throwback-thursday.webp`,
  `feel-good-friday.webp`, `vip-saturday.webp`, `sunday-funday-brunch.webp`).
* Change every day's publish time with `settings.defaultPublishTime`, or one
  weekday with `settings.publishTimes`, e.g. `"publishTimes": { "sunday": "08:00" }`.

## Check before committing (optional)

```bash
node scripts/validate-events.js
node scripts/compliance-scan.js
node scripts/build-event-pages.js --check
node --test tests/schedule.test.js tests/compliance.test.js
```
