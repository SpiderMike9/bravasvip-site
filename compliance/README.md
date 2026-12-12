# BRAVAS promotion compliance gate

This folder is the safety net that keeps unapproved alcohol promotions off the public website.
It is **not** legal review. North Carolina ABC rules (G.S. Chapter 18B and 14B NCAC 15B, including
.0223 happy hours and .1002/.1004 advertising) decide what is lawful, and management approval alone does not
make an alcohol promotion lawful.

## What is enforced automatically (CI and `node scripts/compliance-scan.js`)

1. **Wording scan.** Public pages and `assets/flyers/flyers.json` may not contain wording that looks like a
   two-for-one, buy-one-get-one, happy hour, drink price or drink special, free or unlimited drinks, drink
   packages or house-liquor offers. A match fails the commit.
2. **Flyer image review.** Software cannot read a flyer picture. Every flyer image served publicly must be listed in
   `compliance/image-review.json` after a person has looked at it. An unlisted flyer fails the commit.
3. **Blocked flyers.** Flyers with a prohibited or unapproved offer are removed from the repository (the live site is GitHub Pages and serves every file in the repo; its `_redirects` file is not applied). The images are kept privately by management; `compliance/blocked-flyers.json` lists their names and hashes so they can never be restored by mistake.
4. **Publication status.** Each event in `flyers.json` can carry `status`: `DRAFT`, `COMPLIANCE_REVIEW_REQUIRED`,
   `APPROVED`, `BLOCKED`, `PUBLISHED` or `ARCHIVED`. Only `PUBLISHED` (the default) is ever shown. The event can be
   published while a related drink promotion stays blocked: entertainment never waits on drink pricing.

## What stays out of this repository

This repository is **public**. The working ledger for drink promotions (description, proposed wording, dates,
approval status, regulatory references, management approval, compliance notes, review date, approved public
wording) must not be committed here. Keep it in a private place. `promotions.template.json` shows the
fields. Only wording that has been approved for publication ever goes into the website files.

## Adding a new flyer

1. Put the image in `assets/flyers/`.
2. A person looks at it for any drink price, deal, discount, free-drink or package wording.
3. Add it to `compliance/image-review.json` with `"status": "approved"`.
4. Add the event to `assets/flyers/flyers.json` and run `node scripts/build-event-pages.js`.
