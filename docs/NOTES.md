# Notes

## Catalog
`npm run catalog` asks TMDB what each service (`src/core/services.json`) carries
in six countries (US, AU, GB, CA, NZ, IE), adds what's best known anywhere, whole
film series, a few studios and our own sets (`data/sets.json`), and reads each
title by id. About 4,700 titles; 1 to 3 minutes, more when TVmaze is slow. Answers
are kept in `data/cache` for a day.
- **Countries.** `on` holds, per country, "subs|free elsewhere|rent|buy" as
  numbers (services, shops). `src/data/make.ts` turns the list into one country's;
  everything else just gets that list. A new country: `where.ts`, the services'
  `in`, `COUNTRIES` in the script. Resolve ids with `region(country).byId`, never
  the US `byId`, or a card shows American services.
- Services are only ever added at the end: library links hold their numbers.
- **Two pages from one source.** `dist/index.html` has the list inside and opens
  with a double click. `dist/hosted/index.html` (the site) asks for
  `/list/<name>.json`; the name changes with the list, so phones keep it for good.
  Cloudflare takes the ETag off our web pages, strong or weak (seen 2026-12-23).
- **Size.** The Worker may be 3 MB zipped and is 2.0; the list is most of it.
- **It's a snapshot.** `checked` is shown in the footer. Refresh it before
  anyone relies on it. TMDB allows keeping its data for six months at most.
- A service counts only through its own subscription. Add-on channels ("HBO Max
  Amazon Channel") don't. Paramount+ includes titles that need the Premium plan.
- TMDB mixes sci-fi with fantasy for series and has no romance or horror there,
  so series also get TVmaze's genres.
- Moods are derived from genres (`moodsFor`), plus hand-set ones on the old
  titles. They're a rough guess.
- `pages` are title pages from Wikidata ids and TVmaze. Netflix, Disney+ and HBO Max
  use one id everywhere; Apple TV gets the country in the address; Amazon's ids
  are US only. They haven't all been opened.
- **Find** instead of Open: the service's own search with the name filled in, only
  where that was seen to work (2026-12-23). Not for Stan, BINGE, NOW, Channel 4,
  Crave, Disney+ and others: no such page, or it can't be tested from here.
- Age ratings are the US ones in every country.
- The country is guessed from the clock, then the language. Anyone with services
  from before 0.13 is in the US.

## Between releases, and beyond the list (`site/list.js`)
One Durable Object, `List`, asks TMDB with the Worker's secret `TMDB_TOKEN` (Luca
set it in the dashboard; never a plain variable of that name, it would replace it).
- **Weekly refresh:** Wednesdays 09:23 UTC (`triggers` in `wrangler.jsonc`), in
  steps of 40 titles, because a free account may ask 50 things per turn; about
  three minutes. It keeps only what changed since the release plus up to 400 new
  titles, and refuses a result that loses too many. The page gets that from
  `/api/news`. It belongs to one list: after a release it starts over at the next
  Wednesday. `/api/state` says how the last run
  went. To run it now on the site: add a cron a few minutes ahead (the API's
  `/schedules`; it can take 15 minutes to count); a deploy puts the real one back.
- **`/api/look?q=`:** titles from our list by id, up to eight others whole, kept
  six hours; 40 searches a minute per address. Our own results never wait for it.
- `src/core/tmdb.js` turns TMDB's answer into a title, for this and the script.
- A title outside the list carries its own name and cover in a library link.
- Together leaves new titles out: both phones must know every title.
- **Locally** the server can't use the saved key: `scripts/dev-tmdb.mjs` passes its
  questions on (Playwright starts both). Start the refresh by hand with
  `curl 'localhost:8799/__scheduled?cron=x'`.

A service that suddenly shrinks in one country keeps what it had, and is believed
when it's still that small a week later (`hold()`, `news.held`). More than three at
once: the last good list stays. (25 Dec 2026: AMC+ in Canada went from 175 to 80 at
the source within a day; before 0.19 that would have stopped the whole refresh.)

## In cinemas now (`/api/cinema?in=US`, `Cinema.tsx`, `cinema.ts`)
- Asked per country when someone looks, kept half a day by the server, apart from
  the list: a release doesn't empty it. An older one (up to a week) is shown once
  more while a new one is made. No schedule.
- TMDB's "now playing" mixes in re-releases, streaming premieres and next week's
  movies. We go by a movie's first day in cinemas in that country (everywhere
  before a few), six weeks back and one ahead. On a service there: left out.
- Fourteen movies at most, because of the 50 questions per turn.
- No showtimes at the source: a link that says it searches Google.
- They aren't in the list, so never in the picks. The age limit counts (US
  ratings; unrated is left out). The downloaded file has no row.
- **After every build, start `wrangler dev` again:** it keeps serving the old page.

## Inside the Dingo Digital app
dingodigital.app may show the site in a frame (`frame-ancestors` in
`site/worker.js`), nobody else. When framed, `index.html` posts
`{type:'page-colour'}` for the strips behind the phone's bars. A link out must
have `target="_blank"`, or it loads inside the frame. Copy, Share and trailers
need the frame's `allow` to pass them on.

## Search (`search.ts`)
Titles by name, other names (TMDB, `data/nicknames.json`), initials (HIMYM) and
numbers (Rocky 2). Groups: film series, studios with five titles or more, our sets.
Asked for by its whole name a group opens; otherwise it's a button. Only when
nothing matches: without "movies" at the end, then the nearest spelling, and says so.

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
Paramount+ logo. The other services: their app icon from TMDB with the name beside
it (`scripts/get-logos.mjs`). They're trademarks: check each service's rules before going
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
that YouTube's oEmbed says exists and may play on other pages. Nothing is asked
of YouTube before a tap. From a downloaded file YouTube refuses to play inside,
so there it's a link.

The theater (`Trailer.tsx`, `core/player.ts`):
- The picture is YouTube's (youtube-nocookie.com, `controls=0`), the buttons are
  ours. YouTube's rules: nothing in front of the picture, its links and end
  screen stay, at least 200 x 200, no playing on in the background (we pause when
  the page is hidden). So the buttons are beside or under it, never over it.
- We speak YouTube's own messages (`listening`, `command`, `infoDelivery`)
  without loading its script. That language isn't documented. If it doesn't
  answer in 6 seconds, YouTube's own buttons come back; if nothing loads, it says so.
- Subtitles: YouTube may begin with them on, so ours says off or on at the start.
  From a cloud session YouTube answers 429 for the subtitle text: hand it a made-up
  `timedtext` (`json3`) to see them. Long jumps stall there too, also in YouTube's
  own player.
- A browser that won't start with sound (iPhones, probably) starts muted, with
  "Tap the speaker for sound"; if even that fails, "Tap the picture".
- Four layouts: a phone upright (edge to edge), small phones, on its side (buttons
  next to the picture, from 304 px high), and the rest. `trailer.spec.ts` checks
  twelve sizes. iPhones have no full screen for pages, so no button there.
- A `dialog` can't go full screen itself; `.house` inside it does.

## Series
`series.ts`. An entry with status `watching` holds the next episode to watch.
The catalog has the episodes that are out per season, so moving on goes to the
next season, stops at "caught up", and picks up again when a refresh knows
more. Only a series that has ended moves to Watched by itself, after its last
episode. A series you're in the middle of isn't offered as a new pick.

## Taste
`taste.ts`, Just Me only: on one phone Together would lean to its owner, and on
two phones the library would have to leave the device.
- A heart counts 2, saved and watching 1, watched 0.5, not for me -1; nothing below three
  titles. Genres count against how common they are. At most 12 points for
  genres and 8 for people; answers are never overridden.
- The card gives a reason only when it's true (tests check every title).

## Favorites (`like.ts`, `story.json`)
A heart is apart from the library (`loves` in storage): a favorite can be saved,
watched or neither. It isn't offered again unless it's on the watchlist, alone or
Together. A heart and Not for me exclude each other; the last tap counts.
- **Like my favorites** takes the place of a mood, in Just Me only: in Together the
  cards would show the other person what you love. The other answers stay rules;
  it changes the order and adds the reason.
- **Matching:** story words in common (rare ones count more), makers and leads, a
  little for genre and years. A genre alone is never a reason. Three picks come
  from three favorites where possible; sequels wait. When nothing close is left
  the card says it's simply a good pick.
- **Story words** are TMDB's keywords, reduced to about 250 of our own in
  `story.json` (ours, then theirs). Theirs hold moods and grim things that don't
  belong on a card. Titles keep the numbers: only add at the end, then refresh the
  list. A title from beyond the list can have a heart, but nothing is matched to it.
- **How was it?** Opening a service link keeps that one title with the evening.
  Another evening, up to a week later, Home asks once. A series then counts as
  started at episode 1. Nothing is marked before an answer.

## More like this, one favorite each, rentals
- **More like this** (`#/like/<id>`, `moreLike`): a title's eight most telling
  story words, its makers and three leads; up to three can be tapped. A card says
  which it has and which not. Nothing close left: same kind of title, and it says so.
- **One favorite each** (`Prefs.like`, `nearTo`, `between`): optional in Together, a
  rule like the other answers. Being close to both counts double. Here a shared
  genre does count, or most pairs would have nothing between them. In a room the
  starting title is the one answer the other phone sees, through the reasons
  (`why`), and the page says so before and after. The server takes known ids only.
- **Rentals** (`rent`, `withRent`): off by default. One of the three, more once the
  included ones run out. Only titles not included with your services; the card
  says so. TMDB has no prices. In a room, whoever opened it decides.

## The same two again
- After a choice either can ask to stay paired; it takes both. It's the same room
  with the same two keys, so nothing new to guess: `keep`, `part`, `again`, `rest`
  in `room.ts`. The phone keeps code and key in `tonight_pair`, one pair at a time.
- Between evenings the room is `asleep`: only the keys are left, no answers,
  titles or services. A day after an evening began, or when someone leaves. Two
  months unused: gone.
- `again` starts an evening or joins the one that's on, so both tapping Start at
  once is one evening. Whoever starts brings services, country and rentals.
- No notification: Home asks when it's opened or looked at, and every 15 seconds.
- A state's name must never be a vote's ("no"): a test looks for those.

## A quicker evening (`evening.ts`)
- **Same as last time:** `Saved.last` holds the answers of the last deal. The same
  evening it goes back to the cards; later it deals. A time to be done by means the
  same time on the clock, and falls away if that's nearly now or half a day off.
- **Done by** (`Prefs.by`) is a moment, not a length, and turned into one with
  `timed()` at every deal. In a room the server's clock counts.
- **Not tonight** swaps one card. What it rules out (`Session.nots`) is clearly
  shorter or newer, never by a minute or a year, and ends with the evening. Not on
  two phones: it would tell the other one your vote.
- **Just choose one**, from the third three on. Just Me: what you saved on the way,
  else the first of the last three. Two phones: by then every title has a No from
  someone (or it would have won), so it's the next best, unseen (`choose`).
- **Short series:** ended, and ten hours or less in all (`isShort`).
- One `role=status` per page is what older tests expect; use `aria-live` for more.

## Done by (`DoneBy.tsx`)
- The moon and its path are drawn; on top lies the browser's own
  `<input type=range>`, invisible and as big as the sky. So fingers, mouse,
  arrow keys and screen readers work everywhere, and nothing here handles a
  pointer itself. The far right is "No set time".
- `--p` (0 to 1) says where everything is; CSS puts it there at once, and
  `glide` (Smooth, below) moves the moon along the curve.
- While sliding only the words change (`draft`); the answer is set on `change`,
  because on the picks page every new answer deals again. The half hours don't
  move on while a finger is on them.
- Chrome on Android moves a slider at the first touch, also when that touch goes on
  to scroll the page. `pointercancel` says it did, and puts the answer back.
- Hours under the sky are buttons: old iPhones don't jump when you tap a slider's
  track. They follow the device's clock (11 or 23).
- Checked in Chromium, Firefox 162 and WebKitGTK 2.52 (Safari's engine, not
  Safari itself). `apt-get install webkit2gtk-driver` and Firefox's own download
  work in a cloud session; drive them with WebDriver and puppeteer-core.

## Picks (`Lineup.tsx`, `deal.ts`)
- All three covers are always in view, one in front; its words are below it, or beside
  it on a wide screen or a phone on its side. Tap, swipe or arrow keys. Used by Just
  Me, Together on one phone, voting on two, and More like.
- The covers are as big as leaves the title and Open above the button (`measure`).
  `.reach` marks the last thing that must stay in view. Not remeasured when an
  address bar folds away or an answer is being changed.
- The button is three tickets standing in a slot: they come up from behind its lower
  edge (a clip path with its rounded corners), carry its lettering, cover the old
  covers, wait for the new ones to load (1.3 s at most) and go back down to become
  the next button. About a second, every time (Luca, 2027-01-01). No button pressed: they come from below the screen.
- Not for a reload, a way back, a swap after Not tonight, or who asked for less motion.
  Scrolling ends it at once. `tonight_dealt` in this tab remembers what was dealt.
- There's no Answers button any more: the answers above the covers do that.
- To check: step it picture by picture in slow motion (setPlaybackRate and slower timers).

## Smooth (`smooth.ts`)

- Chrome on Android draws a page 60 times a second at most, on any screen
  (`kThrottleMainFrameTo60Hz`). Motion of `transform` and `opacity` runs on the
  graphics layer, outside the page's own frames, so by design it isn't held.
- Duel and Pawn Takes King get past it with a worker that shows Flutter's
  canvas (`web/frames.js`, still a trial there). TONIGHT has no canvas, so that
  script has nothing to hold on to here: the same goal, done with `glide`.
- So: new motion moves `transform` or `opacity`, never a registered number,
  `left`, `clip-path`. `evening.spec.ts` asks Chrome whether the moon runs there.
- Fallbacks: no `animate`, or reduced motion: things are simply in place. A
  phone later than 30 a second for most frames, twice in one visit: the blurred
  light behind the page goes off until the next visit (`data-calm`).
- Not yet measured on a real 120 Hz phone.

## Better together (`room.ts`, `Duo.tsx`)
- Each phone brings its services, what it owns and what it saved (300 newest at
  most). In one place the services add up and one copy of a movie will do. Apart,
  both need the service, or a copy each. Someone who chose no services goes by
  the other's; services that aren't in the host's country don't count.
- The page to join says beforehand that the other one sees your services, and
  when a pick is one you own. Answers and votes stay secret as before.
- Titles both saved are dealt first, and look like any other pick. "You'd both
  saved this one" comes only after two yeses, or a card would give away a list.
- Between two evenings of a pair only the two keys stay, as before.
- "We're starting this one" marks a series as being watched, with `two`, on the
  phone that taps it. Nothing is marked by itself.
- `#/title/movie-949` is a title's own page and what Send sends. Outside the list
  the server looks it up (`/api/title?id=`, same limit as searching). An evening
  can start from it when it's in the list.

## A library that does more (`shelf.ts`, `bring-list.ts`, `unzip.ts`, `Shelf.tsx`)
- `Prefs.from`: only the watchlist, or favorites to watch again (which are never
  picked otherwise). Just Me only.
- The next film: after the one watched last in a series, by year, for two months
  after you marked it; at most two. The smallest set a film is in counts (Skyfall:
  Daniel Craig's Bond, not all 26). Studios and Disney Renaissance aren't stories.
- News: `Saved.snap` holds where saved titles were at the last look. A title just
  saved, another country, or a move between two of your services is no news. Three
  lines at most, gone after three weeks.
- New seasons: the weekly refresh now asks for a series and where it is in one
  question (still one request each), and keeps new episodes in `news.out`.
- Lists: read on the device, nothing is sent. Only Letterboxd's watchlist, watched,
  ratings, diary and liked films; not `deleted/`, `orphaned/` or `lists/`. Matched
  by name or other name, and year, one off allowed. What's marked here stays. They
  come in as marked at least 90 days ago, so they don't count as seen last night.
  Written from the published formats; never tried with someone's real file.
- Services: how many saved titles each has, how many only it has, and the one
  you're missing that has most. Counts, no advice.

## Inside the Dingo Digital app, apart from other sites
dingodigital.app wants to be cross-origin isolated in Chromium. For that the page
sends `Cross-Origin-Embedder-Policy: credentialless`, but only in a frame and only
to Chromium (it sends `Sec-CH-UA`), and the trailer's iframe is `credentialless`,
set before its address: without that Chromium refuses YouTube's player. Firefox
doesn't know that attribute, so it must never get the header.

## Movies you own
`owns` in storage. For picks on this phone it's one more service, `MINE`, only on
those titles (`withOwn`). The lists from the server and rooms don't know it: on two
phones it doesn't count. Travels in the library link, last place.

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

## After a deploy
For some seconds the old page may still be served. Check the version in the footer
before starting the live tests, or they test the old one.
