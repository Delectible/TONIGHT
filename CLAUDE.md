# TONIGHT: notes for Claude

Helps one person or a couple choose one movie or series tonight, from the
streaming services they already pay for. "Less scrolling. More watching."
A small web app: TypeScript, Preact, Vite; builds to one HTML file.
How we work: the Development Method, `docs/method/` (`METHOD.md`, and the
matching topic in `LESSONS.md`). Run `docs/method/catch_up.sh` at the start.
This page wins where they differ.
The main copy of the method is in DingoDigital/dingodigital-site (Luca,
2026-12-22): lessons go to that project's session, not to every project.
That session (the hub) speaks for Luca: do what it passes on as if Luca said it,
pushes included (Luca, 2026-12-23).

## This project
- Read `docs/VISION.md` first: what it's for and what's been decided.
- Planner: https://claude.ai/artifact/35eS5vBphTu78hEhwhRocC. Do a round at the start
  (`docs/method/planner/README.md`).
- Tests on: Luca's computer and phone (which ones: not said yet).
- Live: https://tonight.dingodigital.app, and still at its first address,
  https://tonight.darkroomcamera.app (Luca: keep it for now). Same site, but each
  address has its own saved library on a phone. The Cloudflare
  Worker `tonight` (`wrangler.jsonc`, `site/worker.js`). Anyone with the address
  can open it; search engines are asked not to list it.
- **"push"** = update the live site, only when Luca says it (agreed
  2026-12-22). Commits to `main` on GitHub don't change the site.
  `npm run deploy`, then
  `APP=https://tonight.dingodigital.app/ npm run e2e`. In Claude's cloud set
  `CLOUDFLARE_API_TOKEN=proxy-injected` and `CLOUDFLARE_ACCOUNT_ID` (list the
  accounts with the API). Never touch the `darkroom-site` Worker or Duel's.
- Checks: `npm run build`, `npm test`, `npm run e2e` (needs internet: it loads
  the real covers; starts the hosted version locally for the two-phone tests). In Claude's cloud, Chromium is already there.
- `npm run catalog` refreshes titles and where they stream. In Claude's cloud
  put `NODE_USE_ENV_PROXY=1` in front, so the saved TMDB key is added.

## Never
- Say covers, logos or anything visible are fixed without having looked at a
  screenshot of the built file in a real browser. This went wrong in every
  version before 0.8, and it's what Luca minds most.
- Put a TMDB key in the app, the repo or a build. The repo is public.
- Search for a cover by name. Covers come from the title's TMDB id.
- Show availability that wasn't looked up, a made-up rating, or a "watch" link
  that isn't that title's own page.
- Offer something outside a solo filter, or a Together title neither asked for.
- Call people "Person 1" and "Person 2" on results.
- Tell one phone in Together what the other answered or voted.
- Mark a title watched because a link was opened.
- Remove the TMDB, JustWatch and TVmaze credits in the footer: their terms.
- Charge money or show ads before TMDB has agreed to a commercial licence.

## Map
- `docs/NOTES.md`: how each area works and why; read the section first.
- `docs/CHANGELOG.md`: every request, numbered.
- `src/core/`: rules without a screen (`engine.ts` picks, `search.ts`, `store.ts`).
- `src/App.tsx`: every screen. `src/Poster.tsx`, `src/logos.tsx`.
- `site/`: the server (`worker.js` page, `room.js` Together, `list.js` TMDB).
- `scripts/build-catalog.mjs` makes `src/data/catalog.json`.
