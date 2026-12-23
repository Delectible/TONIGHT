# Notes

## Catalog
`npm run catalog` asks TMDB what each of the eight services carries in the US
(best known first, plus more of the thinner genres), adds the 116 titles of the
old prototype (`data/seeds.json`), and reads each title by id. About 1,350
titles, ~80 s; answers are kept in `data/cache` for a day.
- **It's a snapshot.** `checked` is shown in the footer. Refresh it before
  anyone relies on it. TMDB allows keeping its data for six months at most.
- A service counts only through its own subscription. Add-on channels ("HBO Max
  Amazon Channel") don't. Paramount+ includes titles that need the Premium plan.
- TMDB mixes sci-fi with fantasy for series and has no romance or horror there,
  so series also get TVmaze's genres.
- Moods are derived from genres (`moodsFor`), plus hand-set ones on the old
  titles. They're a rough guess.
- `links` are title pages from Wikidata ids and TVmaze. They're only kept when
  the title is on that service now. They haven't all been opened. Prime Video,
  Peacock and Paramount+ have few.

## Covers
`Poster.tsx` loads from TMDB's image server by the title's own poster path:
two sizes, then TVmaze's picture (series), then one late retry. Only then the
name with "Cover didn't load". Services > "Covers not showing?" tests the
sources on the user's device. `node scripts/check-live.mjs` asks for every one.

**Why 0.7 had none:** movie covers came from a live name search at Apple's
iTunes, which now returns no movies, and whose answer the browser refuses to
let the page read. 38 of 39 movies failed; all 77 series worked (TVmaze).

## Logos
Current wordmarks as on Wikimedia Commons, Dec 2026, unchanged, on white tiles:
Netflix 2015 logo, Hulu logo (2018), Disney+ 2024, Prime Video logo (2024),
Apple TV logo, HBO Max May 2025 (Horizontal), NBCUniversal Peacock Logo (2026),
Paramount+ logo. They're trademarks: check each service's rules before going
public.

## Picking (`engine.ts`)
- Hard for everyone: on a service you have, fits the time, not watched, not
  turned down. Then every answer is a rule: type, mood and each genre (up to
  two, and both must fit). "Any" is the default, so nobody narrows by accident.
- Three places: the strongest match, the best known of the next 25, and one as
  unlike the first as possible. Not two from one film series, if avoidable.
- Together: the shorter time counts. Only titles that fit both are dealt.
  When those run out it stops and counts what fits one of them (`split`); only
  after "Take turns" are those dealt, alternating, counted over all rounds.
- Cards are stored as dealt, so saving or reloading doesn't reshuffle them.
- When it runs out it says so and offers looser answers with real counts.

## Storage
`tonight_v1` in localStorage, written in the tap itself (writing after the
redraw lost saves when the page closed at once). Reads the old `tonight_v03_*`
keys once. The current round is in sessionStorage.
`offered` holds what was dealt tonight and on the evenings before (two weeks;
an evening ends at 5 in the morning). Earlier ones go behind the rest.

## Trailers
The catalog keeps one YouTube id per title: the first official English trailer
that YouTube's oEmbed says exists and may play on other pages. It plays in a
dialog from youtube-nocookie.com; nothing is asked of YouTube before a tap. From
a downloaded file YouTube refuses to play inside, so there it's a link.

## Series
`series.ts`. An entry with status `watching` holds the next episode to watch.
The catalog has the episodes that are out per season, so moving on goes to the
next season, stops at "caught up", and picks up again when a refresh knows
more. Only a series that has ended moves to Watched by itself, after its last
episode. A series you're in the middle of isn't offered as a new pick.

## Taste
`taste.ts`, Just Me only: on one phone Together would lean to its owner, and on
two phones the library would have to leave the device.
- Saved and watching count 1, watched 0.5, not for me -1; nothing below three
  titles. Genres count against how common they are. At most 12 points for
  genres and 8 for people; answers are never overridden.
- The card gives a reason only when it's true (tests check every title).

## Taking a library along
`carry.ts`: `#/bring/<library>`; what's after # never reaches a server. Links
are untrusted: known titles, services and whole numbers only, and nothing is
added before a tap. The later mark wins. At tonight.darkroomcamera.app the home
page offers this (Luca keeps that address for now).

## Look
- One idea: cinema tickets. Main buttons have punched edges; Just Me is one
  ticket, Together a pair. Amber (`--bulb`) = chosen or go; blush = Together,
  through `--pick`. Text cream, quiet text lilac. All in `src/style.css`.
- Type: Rakkas (drawn after film-poster lettering) for titles and main buttons,
  Familjen Grotesk for the rest. Both SIL OFL, built into the page.
- Icons: one hand-drawn set in `src/icons.tsx`. Home screen icons:
  `node scripts/build-icons.mjs` writes `site/icon-*.png`.
- Motion answers a tap or shows the reveal; nothing moves by itself. A cover
  stays face down until its picture has loaded. Pages slide the way you go.
  "Reduce motion" turns all of it off.
- Focus: our own cream mark, for the keyboard only.
- On phones `.shell` clips sideways: without it a sliding page widens the
  layout and the tab bar jumps off screen.
- Exception to "nothing moves by itself": the three card backs breathe while you
  wait for the other phone.

## Together on two phones
- Rules: `src/core/room.ts` (pure, tested). Server: `site/room.js`, one
  Cloudflare Durable Object per room, wiped after a day. Screens: `src/Duo.tsx`.
  Only the hosted version has it; the downloaded file goes straight to one phone.
- The server deals, so a phone never holds the other's answers or votes: `view()`
  is everything a phone gets. Compromises say whose turn it is, not
  which genre.
- Services: those of whoever started it (that's usually the TV they'll use).
  Watched and turned-down titles of both are left out; the lower age limit counts.
- Votes: the first shared Yes ends it. Otherwise, once all votes are in: yes and
  maybe, then two maybes; a No rules a title out. "Three more" carries the round
  number, so two taps deal once.
- Phones ask every 2 seconds while the screen is on (10 seconds after ten quiet
  minutes). Two phones for ten minutes is about 600 requests; Cloudflare's free
  plan has 100,000 a day.
- A phone's key is in localStorage (`tonight_room`), the link holds only the room
  code. An app on an iPhone's home screen keeps its own storage: a link opens in
  Safari instead.
