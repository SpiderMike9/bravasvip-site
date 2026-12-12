# BRAVAS V2: final acceptance report (Fri 2026-12-11)

Status: **not production-ready**. Production is untouched (still commit c1f6f9e). No DNS, hosting, Firebase or repository-visibility change was made. PR #1 is a draft. PR #2 (compliance patch) is a separate draft.

Legend: **Verified** = passed an automated test that ran outside my own judgment (CI or a local test run). **Simulated** = works only against a stand-in (demo store, fake network). **Not verified** = written but never run against the real thing.

## 1. Completed work
| Item | State |
|---|---|
| Compliance-only patch (PR #2) removing the Dec 2/3 drink-price flyers from production main | Implemented; guard test passes; **not merged** |
| Firestore rules for private/public separation, roles, Tuesday guard, release-time gating, append-only history | **Verified** against the Firestore emulator in GitHub Actions (12 of 12 tests) |
| Dashboard: create, recurring, artists, flyers, approvals, publish-on, cancel, preview, publish, history, rollback, take offline | **Simulated** (browser demo store, Playwright run here); real Firebase store code **not verified** |
| Public site live reader (`assets/live-feed.js`), off by default, fails safe to the static schedule | **Verified** with fake-network tests (9); real Firestore read from bravasvip.com **not verified** |
| Existing CLI (`scripts/schedule.js`) restored untouched; new tools use new names (`import-bundle.js`, `build-site.js`, `prepare-artist-media.py`) | Verified (diff vs main) |
| Build that excludes demo, compliance, tests, firebase, scripts, docs from the public artifact | **Verified** (test); not yet used by hosting |
| DJ artwork slots (DJ Ike, DJ Juice, DJ Mike Wells), portrait 1122x1402 and landscape 640x360; fallback BRAVAS cards preserved; no likeness created | Implemented; artwork **awaiting management** |
| Docs: test plan, Cloudflare staging study, management guide, this report | Written |

Two real defects found and fixed this round: the package importer and the live reader both treated the validator's result as a list, so neither actually rejected invalid data. Both now do, with tests.

## 2. Test results
- 70 Node tests pass (`GITHUB_ACTIONS=true node --test tests/*.test.js`), also green in CI.
- 12 Firestore rules tests pass in CI against the emulator (anonymous denied, role limits, public release-time gating including list queries, Tuesday rules, field whitelist, append-only history).
- Event data validation, compliance scan (warnings remain for a person to review), generated event pages in sync, build exclusion: all pass.
- Dashboard demo run (desktop 1280 and phone 390): no script errors, no sideways scrolling.
- **Not run:** anything against a real Firebase project; real phone upload; real scheduled release; Safari/iOS.

## 3. Outstanding issues
1. Production still serves the Dec 2/3 drink-price flyers until PR #2 is approved and merged.
2. `/menu/` is public and lists shots and cocktails with prices. Needs a management and ABC decision (not changed).
3. GitHub Pages publishes the whole repository today, so `compliance/`, `preview-demo/`, `tests/` and `scripts/` would become public after any merge of PR #1. Fix before merging PR #1: either move to a build-based deploy (Cloudflare or a GitHub Actions Pages deploy using `scripts/build-site.js`) or remove those folders from the branch. This needs your decision.
4. Existing Firestore rules and Authorized domains are unknown to me; the web API key's referrer restrictions are unknown (the public reader needs bravasvip.com allowed).
5. Release-time gating on public queries is verified in the emulator only; confirm once in `bravas-test` (test plan row 15).
6. Flyers are stored inside Firestore documents (no paid Storage). Free outbound data (10 GiB a month) is the tightest quota; flyers are fetched only for the next 10 days, at most 4, and cached per browser.
7. Past public records need pruning (approvers' dashboard does not auto-prune yet). Until then reads per visit grow; add pruning before launch.
8. Compliance: all alcohol wording rules are conservative guesses, not legal review. Management's ABC permit and applicable rules still need verifying.
9. Machine-screened flyers (26) still need a person to confirm.

## 4. Infrastructure
See `docs/infra.svg` (picture sent with this report). Staff sign in to the dashboard (a static page); approvals write a sanitized public record to Firestore; bravasvip.com reads released records and falls back to `flyers.json`. Private bookings live in separate collections the public cannot read.

## 5. Estimated monthly cost
| Item | Cost |
|---|---|
| Firebase Spark (Auth, Firestore, rules) | $0 |
| GitHub Pages (public repo) | $0 |
| Cloudflare staging (optional) | $0 |
| Firebase Blaze, Cloud Functions, Cloud Storage | **not used and not needed**; do not enable |
| Making the repo private (GitHub paid plan) | paid; only if you choose it |

Quota check (Spark limits per day: 50,000 reads, 20,000 writes; 10 GiB a month outbound): staff writes are tens per day. A visitor's uncached page view reads about 15 event records plus up to 4 flyers (flyers cached afterwards), so roughly 2,500 uncached visits a day fit inside the read limit, and about 25,000 new visitors a month inside the outbound limit. If a limit is reached, reads fail and the site shows the static schedule; nothing breaks and nothing is billed on Spark.

## 6. Remaining management decisions
1. Approve PR #2 (compliance patch) for immediate merge.
2. Hosting for the public site: stay on GitHub Pages (must first remove private folders) or move to Cloudflare (free, build-based, protected previews). Where is DNS hosted?
3. Staging: approve a free Cloudflare staging project protected by Access, and a free `bravas-test` Firebase project.
4. `/menu/` page: keep, edit or remove.
5. Who holds owner, approver and editor roles; whether owners may self-approve.
6. Tuesday: stay closed (current) or approve a Tuesday DJ night.
7. Hours for Wed/Thu/Fri/Sat; protected date among the 8 "Overly Loaded" records.
8. The three DJ artwork files and each likeness approval.
9. J.J. Lewis flyer wording ("Good Drinks", bottle service); other generic drink wording.
10. Branding: "Bar & Lounge/Tavern" versus "private social lounge".
11. ABC permit verification and alcohol-service hours.
12. Authorise someone with Firebase console access to review/merge rules, add the authorized domain, create role documents.
13. Whether to enable the live reader (after test rows 1-22 pass).
14. Repository visibility (needs paid GitHub plan for Pages; history stays exposed).

## 7. Exact rollback instructions
**Website (after a future merge):** in a terminal in the repo:
`git checkout main && git pull && git revert -m 1 <merge-commit-sha> && git push origin main`
Or, to return to the exact pre-V2 state: `git push --force-with-lease origin c1f6f9e5ee789ab2fbac513dfb775a7bfb09a29d:main` (only with Archie's approval; Pages redeploys within minutes).
**One event:** dashboard > Publish > Take offline, or History > Restore this version.
**Live reader off:** set `"liveFeed": {"enabled": false}` in `assets/flyers/flyers.json` (pull request, or GitHub web editor).
**Firestore rules:** paste back the saved copy of the old rules (taken before publishing, see test plan section C).

## 8. Creating the rollback tag
The tag points at the production commit. This sandbox cannot push tags (proxy). On your computer:
```
git fetch origin
git tag -a rollback-pre-v2-c1f6f9e c1f6f9e5ee789ab2fbac513dfb775a7bfb09a29d -m "Production before BRAVAS V2"
git push origin rollback-pre-v2-c1f6f9e
```
Or in GitHub: Releases > Draft a new release > Choose a tag > type `rollback-pre-v2-c1f6f9e` > Target: `c1f6f9e5ee789ab2fbac513dfb775a7bfb09a29d` > Publish (a pre-release is fine).

## 9. Production readiness checklist
- [ ] PR #2 approved and merged; production no longer serves drink-price flyers
- [ ] Rollback tag pushed
- [ ] Hosting decision made; private folders excluded from the published site
- [ ] `/menu/` decision
- [ ] `bravas-test` project: test plan rows 1-22 pass with evidence
- [ ] Rules merged with the existing ones, saved copy of old rules, Rules Playground run
- [ ] Authorized domain and API-key referrer checked for bravasvip.com
- [ ] Role documents created; each role signed in once
- [ ] Past-record pruning added
- [ ] Artist artwork approved (or fallback cards accepted)
- [ ] 26 flyers confirmed by a person; ABC permit verified
- [ ] Archie and one staff member complete a create-approve-cancel-restore run on a phone
- [ ] Live reader enabled by reviewed pull request; first live event watched on the public site
- [ ] Management approval in writing; PR #1 taken out of draft only then
