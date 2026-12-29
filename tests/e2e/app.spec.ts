import fs from 'node:fs';
// Runs the built single file (npm run build first) the way it's really opened, with live covers.
import {expect, test as base, type Page} from '@playwright/test';
import {DATA, elsewhere, region} from './data';
// APP=https://… runs the same tests on the live site.
const APP = process.env.APP ?? 'file://' + process.cwd() + '/dist/index.html';
const get = (id: string) => DATA.find(t => t.id === id)!;
const ALL = ['Netflix', 'Hulu', 'Disney+', 'Prime Video', 'Apple TV', 'HBO Max', 'Peacock', 'Paramount+'];

// Every test also fails on any script error or console error, unless it blocks the network itself.
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use, info) => {
  const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error') e.push(m.text()); });
  await use(e); if (!info.title.includes('[blocked]')) expect(e).toEqual([]);
}, {auto: true}]});

/** The whole logo inside its tile, not cut off. */
async function logosWhole(page: Page) {
  const cut = await page.locator('.logo-tile').evaluateAll(a => a.filter(t => { const o = t.getBoundingClientRect(), i = t.querySelector('img')!.getBoundingClientRect(); return i.top < o.top || i.bottom > o.bottom || i.left < o.left || i.right > o.right || i.height < 15; }).map(t => t.querySelector('img')!.alt));
  expect(cut).toEqual([]);
}
async function open(page: Page, services = ALL) {
  // Set once, then reload: a script that runs on every load can overwrite what the app saved.
  await page.goto(APP); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(s => { localStorage.tonight_v1 = JSON.stringify({services: s, library: {}}); }, services); await page.reload(); await expect(page.getByRole('navigation', {name: 'Main'})).toBeVisible({timeout: 15_000});
}
const pick = (page: Page, group: string, option: string) => page.getByRole('group', {name: group}).getByRole('button', {name: option, exact: true}).click();
const cards = (page: Page) => page.locator('.card').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.title!));
/** Real pixels, and the picture belongs to that title's id. */
async function coversReal(page: Page, scope = 'main', max = 99) {
  const items = page.locator(`${scope} [data-title]`); await items.first().waitFor(); const n = Math.min(await items.count(), max); expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) { const it = items.nth(i), img = it.locator('.poster img'), t = get((await it.getAttribute('data-title'))!);
    await it.scrollIntoViewIfNeeded(); await expect(img, t.name).toBeVisible();
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth), {message: t.name, timeout: 15000}).toBeGreaterThan(200);
    expect(await img.getAttribute('src')).toContain(t.poster); expect(await img.getAttribute('alt')).toBe(t.name + ' poster'); }
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const shot = (page: Page, name: string) => page.screenshot({path: `shots/${test.info().project.name}-${name}.png`, fullPage: true});

test('first run: choose services, then three real covers', async ({page}) => {
  await page.goto(APP); await noSideScroll(page); await shot(page, 'home');
  await page.getByRole('button', {name: /Just Me/}).click();
  await expect(page.getByRole('button', {name: 'Choose at least one'})).toBeDisabled();
  for (const s of ALL) { await page.getByRole('button', {name: s, exact: true}).click();
    const logo = page.locator(`.service [data-logo="${s}"]`); await expect(logo).toBeVisible();
    expect(await logo.evaluate((e: HTMLImageElement) => e.naturalWidth > 0 && e.src.startsWith('data:image/svg'))).toBe(true); }
  await logosWhole(page); await shot(page, 'services'); await noSideScroll(page);
  await page.getByRole('button', {name: 'Continue'}).click(); await noSideScroll(page); await shot(page, 'questions');
  await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.card')).toHaveCount(3); await coversReal(page); await logosWhole(page); await noSideScroll(page); await shot(page, 'solo');
});

for (const genre of ['Sci-Fi', 'Romance']) test(`${genre} movies stay ${genre} through five rounds, no repeats, real covers`, async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click();
  await pick(page, 'Genre', genre); await pick(page, 'Movie or series', 'Movie'); await pick(page, 'Time, for the movie or one episode', '2 hours');
  await page.getByRole('button', {name: 'Find my picks'}).click();
  const seen: string[] = [];
  for (let i = 0; i < 5; i++) { if (i) await page.getByRole('button', {name: 'Three more'}).click();
    await expect.poll(async () => (await cards(page)).some(x => seen.includes(x))).toBe(false);
    const now = await cards(page); expect(now).toHaveLength(3);
    for (const t of now.map(get)) { expect(t.genres).toContain(genre); expect(t.type).toBe('Movie'); expect(t.minutes).toBeLessThanOrEqual(120); }
    await coversReal(page); seen.push(...now); }
  expect(new Set(seen).size).toBe(15);
});

test('runs out honestly and offers ways on', async ({page}) => {
  await open(page, ['Peacock']); await page.getByRole('button', {name: /Just Me/}).click();
  await pick(page, 'Genre', 'Sports'); await pick(page, 'Movie or series', 'Movie'); await page.getByRole('button', {name: 'Find my picks'}).click();
  for (let i = 0; i < 20; i++) { const more = page.getByRole('button', {name: /(Three|Two|One) more/}); if (!await more.count()) break; await more.click(); }
  await expect(page.getByRole('status')).toContainText(/everything that fits|No titles/); await shot(page, 'runout');
  await page.getByRole('button', {name: /Any genre \(\d+\)/}).click(); await expect(page.locator('.card')).toHaveCount(3);
});

test('Together, Romance and Horror: says nothing fits both, then takes turns, fair, labelled, real covers', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Together/}).click(); if (APP.startsWith('http')) await page.getByRole('button', {name: /One phone/}).click();
  await pick(page, 'Genre', 'Romance'); await pick(page, 'Mood', 'Relaxed'); await page.getByRole('button', {name: /hand over/}).click();
  await expect(page.getByRole('heading', {name: 'Now your partner.'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Romance'})).toHaveAttribute('aria-pressed', 'false');
  await pick(page, 'Genre', 'Horror'); await pick(page, 'Mood', 'Suspenseful'); await page.getByRole('button', {name: 'Find our match'}).click();
  await expect(page.getByRole('heading', {name: 'Nothing fits you both.'})).toBeVisible(); await shot(page, 'nothing-shared'); await page.getByRole('button', {name: /Take turns, one for each of you \(\d+\)/}).click(); await expect(page.locator('.card')).toHaveCount(3);
  const all: string[] = [];
  for (let i = 0; i < 4; i++) { if (i) { const b = (await cards(page))[0]; await page.getByRole('button', {name: 'Three more'}).click(); await expect.poll(async () => (await cards(page))[0]).not.toBe(b); }
    const now = await cards(page); expect(now).toHaveLength(3); all.push(...now); await coversReal(page); await shot(page, 'together' + i);
    expect(await page.locator('main').innerText()).not.toMatch(/person [12]/i); }
  const g = all.map(x => get(x).genres); expect(g.every(x => x.includes('Romance') || x.includes('Horror'))).toBe(true);
  expect(g.some(x => x.includes('Romance'))).toBe(true); expect(g.some(x => x.includes('Horror'))).toBe(true);
});

test('comedy and crime: both, to the end, then says so; Horror is on screen without scrolling', async ({page}) => {
  await open(page, ['Netflix']); await page.getByRole('button', {name: /Just Me/}).click(); await page.waitForTimeout(500);
  const horror = (await page.getByRole('button', {name: 'Horror', exact: true}).boundingBox())!, dock = (await page.locator('.dock .primary').boundingBox())!; expect(horror.y + horror.height).toBeLessThan(dock.y);
  await pick(page, 'Genre', 'War'); await pick(page, 'Genre', 'Comedy'); await pick(page, 'Genre', 'Crime'); await expect(page.getByRole('button', {name: 'War', exact: true})).toHaveAttribute('aria-pressed', 'false'); await noSideScroll(page); await shot(page, 'two-genres');
  await page.getByRole('button', {name: 'Find my picks'}).click(); const all: string[] = [];
  for (let i = 0; i < 40; i++) { await expect.poll(async () => (await cards(page)).some(x => all.includes(x))).toBe(false); all.push(...await cards(page)); const more = page.getByRole('button', {name: /(Three|Two|One) more/}); if (!await more.count()) break; await more.click(); }
  for (const t of all.map(get)) { expect(t.genres, t.name).toContain('Comedy'); expect(t.genres, t.name).toContain('Crime'); }
  expect(all.length).toBeGreaterThan(8); await expect(page.getByRole('status')).toContainText('That’s everything that fits.'); await expect(page.getByRole('button', {name: /Just Comedy \(\d+\)/})).toBeVisible();
});
test('your answers sit above the picks, and changing one there deals again', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await pick(page, 'Mood', 'Funny'); await pick(page, 'Genre', 'Crime'); await page.getByRole('button', {name: 'Find my picks'}).click();
  const said = page.getByRole('group', {name: 'You asked for'}); await expect(said).toContainText('Funny'); await expect(said).toContainText('Crime'); await page.waitForTimeout(900); await shot(page, 'answers');
  await said.getByRole('button', {name: 'Crime'}).click(); await pick(page, 'Genre', 'Action'); await expect(said).toContainText('Crime and Action'); await shot(page, 'answers-change'); await noSideScroll(page);
  for (const t of (await cards(page)).map(get)) for (const g of ['Comedy', 'Crime', 'Action']) expect(t.genres).toContain(g);
  await page.getByRole('button', {name: 'Done'}).click(); await said.getByRole('button', {name: 'Movies and series'}).click(); await pick(page, 'Movie or series', 'Series'); for (const t of (await cards(page)).map(get)) expect(t.type).toBe('TV');
  await page.getByRole('button', {name: 'Answers'}).click(); await expect(page.getByRole('button', {name: 'Action', exact: true})).toHaveAttribute('aria-pressed', 'true');
});
test('trailers: a link in the downloaded file; on the site it plays over the page and stops when closed', async ({page}) => {
  if (!APP.startsWith('http')) { await open(page); await page.goto(APP + '#/search?q=Severance'); await expect(page.locator('[data-title="tmdb-tv-95396"] a.trailer')).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/); }
  const asked: string[] = [], at = 'https://tonight.dingodigital.app/'; if (!APP.startsWith('http')) await page.route(at, r => r.fulfill({contentType: 'text/html', body: fs.readFileSync('dist/index.html', 'utf8')}));
  await page.route(/youtube/, r => { asked.push(r.request().url()); return r.fulfill({contentType: 'text/html', body: '<body style="background:#345">'}); });
  await page.goto(at + '#/search?q=Severance'); const card = page.locator('[data-title="tmdb-tv-95396"]'); await expect(card).toBeVisible(); expect(asked).toEqual([]);
  await card.getByRole('button', {name: 'Trailer for Severance'}).click(); const box = page.getByRole('dialog', {name: 'Trailer for Severance'}); await expect(box).toBeVisible(); await expect.poll(() => asked.length).toBeGreaterThan(0); expect(asked[0]).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);
  await noSideScroll(page); const b = (await box.boundingBox())!, v = page.viewportSize()!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(v.width); expect(b.y + b.height).toBeLessThanOrEqual(v.height); await page.screenshot({path: `shots/${test.info().project.name}-trailer.png`});
  await box.getByRole('button', {name: 'Close'}).click(); await expect(page.locator('iframe')).toHaveCount(0); await expect(card.getByRole('button', {name: 'Trailer for Severance'})).toBeFocused();
  await card.getByRole('button', {name: 'Trailer for Severance'}).click(); await page.keyboard.press('Escape'); await expect(page.locator('iframe')).toHaveCount(0);
});

test('save, watched and not-for-me: cards hold still, survive reload, leave the picks', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  const before = await cards(page); await page.getByRole('button', {name: 'Three more'}).click(); await expect.poll(async () => (await cards(page))[0]).not.toBe(before[0]); const now = await cards(page);
  const mark = (i: number, m: string) => page.locator('.card').nth(i).locator(`[data-mark=${m}]`).click();
  await mark(0, 'saved'); await mark(1, 'watched'); await mark(2, 'skip'); expect(await cards(page)).toEqual(now);
  await page.reload(); await expect.poll(() => cards(page)).toEqual(now); await coversReal(page);
  await page.getByRole('link', {name: 'Library'}).click();
  for (const [i, s] of ['saved', 'watched', 'skip'].entries()) await expect(page.locator(`[data-shelf=${s}] [data-title="${now[i]}"]`)).toBeVisible();
  await coversReal(page); await noSideScroll(page); await shot(page, 'library');
  await page.locator('[data-shelf=watched]').getByRole('button', {name: 'Remove'}).click(); await expect(page.locator('[data-shelf=watched] [data-title]')).toHaveCount(0);
});

test('search: titles, actors, directors, producers, with real covers', async ({page}) => {
  await open(page); await page.getByRole('link', {name: 'Search'}).click();await expect(page.getByRole('heading', {name: 'Search'})).toBeVisible();
  for (const [q, person, title] of [['Knives Out', '', 'Knives Out'], ['Severance', '', 'Severance'], ['Adam Scott', 'Adam Scott', 'Severance'], ['Zendaya', 'Zendaya', 'Dune: Part Two'], ['director: Christopher Nolan', 'Christopher Nolan', 'Interstellar'], ['Denis Villeneuve', 'Denis Villeneuve', 'Arrival'], ['producer: Emma Thomas', 'Emma Thomas', 'Interstellar']]) {
    await page.getByRole('searchbox').fill(q); await page.keyboard.press('Enter');
    const scope = person ? page.locator(`[data-person="${person}"]`) : page.locator('main');
    await expect(scope.getByRole('heading', {name: title, exact: true}).first()).toBeVisible(); await coversReal(page, person ? `[data-person="${person}"]` : 'main', 4);
    if (q === 'Knives Out' || q === 'Adam Scott') { await shot(page, 'search-' + q.split(' ')[0]); await noSideScroll(page); } }
  await page.getByRole('searchbox').fill('<img src=x onerror=alert(1)>'); await page.keyboard.press('Enter'); await expect(page.getByRole('status')).toContainText('Nothing for');
});

test('age limit: nothing above it is offered, search still finds everything', async ({page}) => {
  await open(page); await page.getByRole('link', {name: 'Services', exact: true}).click(); await pick(page, 'Highest age rating', 'PG and TV-PG');
  await page.getByRole('link', {name: 'Home', exact: true}).click(); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  for (let i = 0; i < 4; i++) { if (i) { const b = (await cards(page))[0]; await page.getByRole('button', {name: 'Three more'}).click(); await expect.poll(async () => (await cards(page))[0]).not.toBe(b); }
    for (const t of (await cards(page)).map(get)) expect(['G', 'PG', 'TV-G', 'TV-PG', 'TV-Y', 'TV-Y7']).toContain(t.cert); }
  await page.goto(APP + '#/search?q=Pulp%20Fiction'); await expect(page.getByRole('heading', {name: 'Pulp Fiction', exact: true})).toBeVisible();
});

test('the next evening starts with three others', async ({page}) => {
  await page.clock.install({time: new Date('2026-12-22T20:00:00')}); await open(page);
  const evening = async () => { await page.goto(APP + '#/'); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click(); await expect(page.locator('.card')).toHaveCount(3); return cards(page); };
  const one = await evening(); expect(await evening()).toEqual(one);
  await page.clock.setSystemTime(new Date('2026-12-23T20:00:00')); await page.reload(); const two = await evening(); expect(two.some(x => one.includes(x))).toBe(false);
});

test('look: own fonts, no browser outline after a tap, a mark on the keyboard, covers turned face up', async ({page}) => {
  await open(page); expect(await page.evaluate(async () => { await document.fonts.ready; return ['Rakkas', 'Familjen'].map(f => [...document.fonts].some(x => x.family === f && x.status === 'loaded')); })).toEqual([true, true]);
  await page.getByRole('button', {name: /Just Me/}).click(); const chip = page.getByRole('button', {name: 'Drama'}); await chip.click();
  expect(await chip.evaluate(e => [getComputedStyle(e).outlineStyle, getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color')])).toEqual(['none', 'rgba(0, 0, 0, 0)']);
  await page.keyboard.press('Tab'); expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).toBe('solid');
  await page.getByRole('button', {name: 'Find my picks'}).click(); await coversReal(page);
  await expect.poll(() => page.locator('.card .poster').evaluateAll(a => a.map(e => getComputedStyle(e).transform))).toEqual(['none', 'none', 'none']);
  expect(await page.locator('.card .back').evaluateAll(x => x.map(e => getComputedStyle(e).opacity)), 'the card back stays while it turns').toEqual(['1', '1', '1']);
  await expect(page.locator('.room img.on')).toHaveCount(1); const mark = page.locator('.card').first().locator('[data-mark=watched]'); await mark.click(); await expect(page.locator('.card').first().locator('.flag.watched')).toBeVisible();
});

test('leaving while the picks still swipe gives no error', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click(); await expect(page.locator('.card')).toHaveCount(3);
  await page.evaluate(async () => { const c = document.querySelector('.cards')!; for (let i = 1; i < 12; i++) { c.scrollLeft = i * 40; c.dispatchEvent(new Event('scroll')); if (i === 6) location.hash = '#/library'; await new Promise(requestAnimationFrame); } c.dispatchEvent(new Event('scroll')); });
  await expect(page.getByRole('heading', {name: 'Your library'})).toBeVisible();
});

test('the page never gets wider while it slides, so the tab bar stays put', async ({page}) => {
  await open(page); const wide = await page.evaluate(async () => { const start = innerWidth; let most = 0;
    for (const b of ['.mode', '.primary']) { document.querySelector<HTMLElement>(b)!.click(); const t = performance.now(); while (performance.now() - t < 900) { most = Math.max(most, innerWidth - start); await new Promise(requestAnimationFrame); } } return most; });
  expect(wide).toBe(0);
});

test('less motion asked for: nothing animates, covers still show', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'}); await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.card')).toHaveCount(3); expect(await page.evaluate(() => document.getAnimations().length)).toBe(0); await coversReal(page);
});

test('a tap is stored at once, even if the page closes in the same instant', async ({page}) => {
  await open(page); await page.goto(APP + '#/search?q=Severance'); await expect(page.locator('[data-title="tmdb-tv-95396"]')).toBeVisible();
  expect(await page.evaluate(() => { document.querySelector<HTMLElement>('[data-title="tmdb-tv-95396"] [data-mark=saved]')!.click(); return JSON.parse(localStorage.tonight_v1).library['tmdb-tv-95396']?.status; })).toBe('saved');
});

test('opening a title on its service is a safe link and marks nothing', async ({page}) => {
  await open(page); await page.goto(APP + '#/search?q=Severance'); const a = page.locator('[data-title="tmdb-tv-95396"] a.watch').first();
  expect(await a.getAttribute('href')).toMatch(/^https:\/\/tv\.apple\.com\/us\/show\/.+/); expect(await a.getAttribute('rel')).toContain('noopener');
  await a.evaluate(e => e.addEventListener('click', x => x.preventDefault())); await a.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.tonight_v1).library)).toEqual({});
});

test('back goes up a step, not out of the app', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await pick(page, 'Genre', 'Drama'); await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.card')).toHaveCount(3); await page.goBack(); await expect(page.getByRole('button', {name: 'Drama'})).toHaveAttribute('aria-pressed', 'true');
  await page.goBack(); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
});

test('main cover address down: a spare one shows [blocked]', async ({page}) => {
  await page.route(/image\.tmdb\.org\/t\/p\/w500\/[^?]*$/, r => r.abort()); await open(page); await page.goto(APP + '#/search?q=Severance');
  const img = page.locator('[data-title="tmdb-tv-95396"] .poster img'); await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth), {timeout: 15000}).toBeGreaterThan(200); expect(await img.getAttribute('src')).toContain('w342');
});
test('no internet: says so, layout and buttons still work [blocked]', async ({page}) => {
  await page.route(u => /^http/.test(u.protocol) && !u.href.startsWith(APP), r => r.abort()); await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.poster.missing')).toHaveCount(3, {timeout: 15000}); await noSideScroll(page); await shot(page, 'offline');
  await page.getByRole('button', {name: 'Three more'}).click(); await expect(page.locator('.card')).toHaveCount(3);
  await page.getByRole('link', {name: 'Services'}).click(); await page.getByText('Covers not showing?').click(); await page.getByRole('button', {name: 'Test the covers'}).click(); await expect(page.getByRole('status')).toContainText(/TMDB.*(blocked|offline)/);
});

test('country: Australia has its own services, links and answers; going back keeps the old ones', async ({page}) => {
  await open(page, ['Hulu', 'Netflix']); await page.goto(APP + '#/services');
  const country = page.getByLabel('Watching in'); await expect(country).toHaveValue('US'); await expect(page.locator('[data-service="Stan"]')).toHaveCount(0);
  await country.selectOption('AU'); await expect(page.locator('[data-service="Hulu"]')).toHaveCount(0); await expect(page.locator('[data-service="Netflix"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-service="Stan"]').click(); await logosWhole(page); await noSideScroll(page); await shot(page, 'services-au');
  await page.goto(APP + '#/search?q=The%20Bear'); const bear = page.locator('.result').filter({has: page.getByRole('heading', {name: 'The Bear', exact: true})}).first();
  await expect(bear.getByRole('link', {name: 'Open The Bear on Disney+'})).toHaveAttribute('href', /disneyplus\.com/); await expect(bear.locator('[data-logo="Hulu"]')).toHaveCount(0); await expect(bear.getByText('Every listing in Australia')).toHaveAttribute('href', /locale=AU/);
  await page.reload(); await expect(page.locator('footer')).toContainText('in Australia');
  await page.goto(APP + '#/services'); await country.selectOption('US'); await expect(page.locator('[data-service="Hulu"]')).toHaveAttribute('aria-pressed', 'true');
});
test('picks change with the country, and a title that isn’t there says so', async ({page}) => {
  const none = region('AU').titles.filter(t => !t.subs.length && !t.rent.length && !t.buy.length && !t.free.length && elsewhere(t, 'AU').includes('US')).sort((a, b) => b.votes - a.votes)[0];
  await open(page, ['Stan', 'SBS On Demand']); await page.goto(APP + '#/services'); await page.getByLabel('Watching in').selectOption('AU');
  await page.goto(APP + '#/'); await expect(page.getByText('Your services in Australia')).toBeVisible(); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.card')).toHaveCount(3); for (const id of await page.locator('.card').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.title!))) expect(region('AU').byId.get(id)!.subs.some(s => ['Stan', 'SBS On Demand'].includes(s))).toBe(true);
  for (const c of await page.locator('.card').all()) { await expect(c.getByText(/on your services|with your services/)).toBeVisible(); const id = (await c.getAttribute('data-title'))!;
    expect((await c.locator('[data-logo]').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.logo!))).sort()).toEqual([...region('AU').byId.get(id)!.subs].sort()); }
  await page.waitForTimeout(1200); await shot(page, 'picks-au');
  await page.goto(APP + '#/search?q=' + encodeURIComponent(none.name)); const r = page.locator(`[data-title="${none.id}"]`).first(); await expect(r).toContainText('Not available in Australia right now'); await expect(r).toContainText('the United States'); await shot(page, 'nowhere');
});
test('search: a studio, a trilogy, a slip of the finger', async ({page}) => {
  await open(page); const box = page.getByRole('searchbox'); await page.goto(APP + '#/search');
  await box.fill('Studio Ghibli'); await box.press('Enter'); const g = page.locator('[data-group="Studio Ghibli"]'); await expect(g.locator('.result')).toHaveCount(12); await expect(g).toContainText('Spirited Away'); await shot(page, 'ghibli'); await noSideScroll(page);
  await g.getByRole('button', {name: /Show all/}).click(); expect(await g.locator('.result').count()).toBeGreaterThan(20);
  await box.fill('star wars trilogy'); await box.press('Enter'); await page.getByRole('link', {name: /Star Wars Original Trilogy/}).click(); await expect(page.locator('[data-group] .result')).toHaveCount(3); await shot(page, 'trilogy');
  await box.fill('stuido gibli'); await box.press('Enter'); await expect(page.getByText('so this is for “studio ghibli”')).toBeVisible();
});

