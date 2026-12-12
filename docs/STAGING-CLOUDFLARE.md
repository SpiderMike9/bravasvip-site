# Protected staging on Cloudflare (investigation only; nothing was created or changed)

## Findings (from Cloudflare's current documentation)
- **Free tier:** Pages Free allows 500 builds a month, unlimited sites, unlimited static requests and bandwidth, 20,000 files per site. Our site is about 130 public files, well inside the limit.
- **Private repositories:** Cloudflare's Git integration can connect private repositories. GitHub Pages cannot publish a private repository on a free GitHub account, so Cloudflare would also remove the "go private" blocker.
- **Preview protection:** Cloudflare Access can be put in front of preview deployments and the `*.pages.dev` address, so only named email addresses (Archie, Mike) can open them.
- **Previews:** every branch and pull request gets its own URL; previews are unlimited.
- **Direction of travel:** Cloudflare now recommends Workers with static assets for new projects and publishes a Pages-to-Workers migration guide. Pages still works. Workers preview URLs are opt-in and can also be protected with Access. Either product would host this static site; choose when setting up.
- **Separation from production:** a new Cloudflare project on a `*.pages.dev` address does not touch bravasvip.com, its DNS, or GitHub Pages.

## Dependencies to confirm before any change
- Where bravasvip.com's DNS is hosted today (not inspected). Moving production later means pointing the domain at Cloudflare; that is a separate decision and is not part of staging.
- Firebase: the staging address must be added to Authorized domains of whichever Firebase project staging uses, and the web API key's referrer restriction must allow it. Use the separate `bravas-test` project for staging.
- `_redirects` and `_headers` are Netlify-style files. Cloudflare reads files with the same names and a similar syntax, but redirects (for example the `302!` forced entries) must be re-tested.
- The site must be built with `node scripts/build-site.js` (output `dist/`) so private, demo and compliance folders are not published.

## Proposed staging setup (needs your approval; free)
1. Create a free Cloudflare account (management owns the login).
2. Create a project from the GitHub repo; build command `node scripts/build-site.js`; output directory `dist`; production branch `staging` (never `main`).
3. Add an Access policy for the project and previews: allow only Archie's and Mike's emails.
4. Confirm a signed-out browser is blocked; confirm the preview of the feature branch loads.
5. Do not add a custom domain. Do not touch DNS.

## Cost and migration view
- Staging: $0 on Free (500 builds a month is about 16 a day).
- Later migration of production from GitHub Pages: possible at $0 once DNS is decided; gains private repo, protected previews, build-time exclusion of private folders. Risk: DNS cutover and redirect behavior must be rehearsed on staging first.
