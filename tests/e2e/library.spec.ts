import {expect, test as base, type Page} from '@playwright/test';
import fs from 'node:fs';
import {DATA} from './data';
const APP = process.env.APP ?? 'file://' + process.cwd() + '/dist/index.html', HTML = fs.readFileSync('dist/index.html', 'utf8');
const T = DATA;
const good = T.find(t => t.name === 'The Good Place')!, sev = T.find(t => t.name === 'Severance')!;
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) e.push(m.text()); }); await use(e); expect(e).toEqual([]); }, {auto: true}]});
const E = (t: typeof good, x: object) => ({name: t.name, type: t.type, year: t.year, poster: t.poster, at: Date.now(), ...x});
const seed = async (page: Page, library: object, url = APP) => { await page.goto(url); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(l => { localStorage.tonight_v1 = JSON.stringify({services: ['Hulu', 'Apple TV'], library: l}); }, library); await page.reload(); };
const stored = (page: Page, id: string) => page.evaluate(i => JSON.parse(localStorage.tonight_v1).library[i], id);
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const shot = (page: Page, n: string) => page.screenshot({path: `shots/${test.info().project.name}-${n}.png`, fullPage: true});

test('a series: start it from search, move on, say where you are, finish it', async ({page}) => {
  await seed(page, {}); await page.goto(APP + '#/search?q=The%20Good%20Place');
  const card = page.locator(`[data-title="${good.id}"]`); await card.getByRole('button', {name: 'Watching'}).click();
  await expect(card.getByRole('button', {name: /season|Watching: S1 E1/})).toHaveText('S1 E1'); await fits(page); await shot(page, 'series-search');
  await page.goto(APP + '#/'); const row = page.locator(`.going [data-title="${good.id}"]`);
  await expect(row).toContainText('Season 1, episode 1'); await row.getByRole('button', {name: 'Watched it'}).click(); await expect(row).toContainText('Season 1, episode 2');
  await expect(row.getByRole('link', {name: /on Hulu/})).toHaveAttribute('href', good.links.Hulu); await fits(page);
  await page.goto(APP + '#/library'); const shelf = page.locator(`[data-shelf=watching] [data-title="${good.id}"]`);
  await shelf.getByLabel('Season').selectOption('4'); await expect(shelf).toContainText('Season 4, episode 1'); await shelf.getByLabel('Next episode').selectOption('13');
  expect(await stored(page, good.id)).toMatchObject({status: 'watching', season: 4, episode: 13}); await page.reload(); await expect(shelf).toContainText('Season 4, episode 13'); await fits(page);
  await shelf.getByRole('button', {name: 'Finished it'}).click(); await expect(shelf).toHaveCount(0); await expect(page.locator(`[data-shelf=watched] [data-title="${good.id}"]`)).toBeVisible();
});
test('a series that still runs: caught up, off the home page, never called finished', async ({page}) => {
  const [s, n] = sev.seasons!.at(-1)!; await seed(page, {[sev.id]: E(sev, {status: 'watching', season: s, episode: n}), [good.id]: E(good, {status: 'watching', season: 2, episode: 5, at: 1})});
  await expect(page.locator('.going .show')).toHaveCount(2); await shot(page, 'series-home'); await page.locator(`.going [data-title="${sev.id}"]`).getByRole('button', {name: 'Watched it'}).click(); await expect(page.locator('.going .show')).toHaveCount(1);
  await page.goto(APP + '#/library'); await expect(page.locator(`[data-shelf=watching] [data-title="${sev.id}"]`)).toContainText('You’re caught up'); await shot(page, 'series-library'); expect((await stored(page, sev.id)).status).toBe('watching');
});
test('picks say when your library had a part in it', async ({page}) => {
  const seen = T.filter(t => t.type === 'Movie' && (t as unknown as {genres: string[]}).genres.includes('Animation')).slice(0, 12);
  await seed(page, Object.fromEntries(seen.map(t => [t.id, E(t, {status: 'watched'})]))); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click();
  await expect(page.locator('.card')).toHaveCount(3); expect((await page.locator('.why').allTextContents()).join(' ')).toMatch(/You often go for|as in .*, which you watched/); await shot(page, 'taste');
});
test('a library travels by link; what’s there stays; a broken link says so', async ({page}) => {
  await seed(page, {[good.id]: E(good, {status: 'watching', season: 2, episode: 5})}); await page.goto(APP + '#/library');
  await page.evaluate(() => { navigator.clipboard.writeText = async t => { (window as unknown as {copied: string}).copied = t; }; }); await page.getByRole('button', {name: 'Copy the link'}).click(); await expect(page.getByText('Link copied')).toBeVisible();
  const hash = new URL(await page.evaluate(() => (window as unknown as {copied: string}).copied)).hash; expect(hash).toMatch(/^#\/bring\/[\w-]+$/);
  await page.evaluate(([id, e]) => { localStorage.tonight_v1 = JSON.stringify({services: ['Netflix'], library: {[id as string]: e}}); }, [sev.id, E(sev, {status: 'saved'})] as const);
  await page.goto('about:blank'); await page.goto(APP + hash); await expect(page.getByRole('heading', {name: 'Bring your library here?'})).toBeVisible(); expect(await stored(page, good.id)).toBeUndefined(); await fits(page); await shot(page, 'bring');
  await page.getByRole('button', {name: 'Bring it here'}).click(); await expect(page.locator(`[data-shelf=watching] [data-title="${good.id}"]`)).toContainText('Season 2, episode 5'); await expect(page.locator(`[data-shelf=saved] [data-title="${sev.id}"]`)).toBeVisible();
  await page.goto(APP + hash.slice(0, 30)); await expect(page.getByRole('heading', {name: 'This link isn’t whole.'})).toBeVisible();
});
test('the old address offers to take the library to the new one', async ({page}) => {
  await page.route('**/api/cinema*', r => r.fulfill({json: {at: 1, shops: [], titles: []}})); // this page is put at the live address, which may be a release behind
  for (const h of ['tonight.darkroomcamera.app', 'tonight.dingodigital.app']) await page.route(`https://${h}/`, r => r.fulfill({contentType: 'text/html', body: HTML}));
  // A phone that already has a library at the new address: one title only there, and a newer mark for one that's in both.
  const film = T.find(t => t.type === 'Movie')!, now = Date.now();
  await seed(page, {[sev.id]: E(sev, {status: 'watching', season: 2, episode: 7, at: now}), [film.id]: E(film, {status: 'saved', at: now})}, 'https://tonight.dingodigital.app/');
  await seed(page, {[good.id]: E(good, {status: 'watching', season: 3, episode: 2}), [sev.id]: E(sev, {status: 'watching', season: 1, episode: 1, at: now - 864e5})}, 'https://tonight.darkroomcamera.app/'); await fits(page); await shot(page, 'moved');
  await page.getByRole('link', {name: 'Take your library there'}).click(); await page.waitForURL(/^https:\/\/tonight\.dingodigital\.app\/#\/bring\//); await page.getByRole('button', {name: 'Bring it here'}).click();
  await expect(page.locator(`[data-shelf=watching] [data-title="${good.id}"]`)).toContainText('Season 3, episode 2');
  await expect(page.locator(`[data-shelf=watching] [data-title="${sev.id}"]`)).toContainText('Season 2, episode 7'); await expect(page.locator(`[data-shelf=saved] [data-title="${film.id}"]`)).toBeVisible();
  await page.goto('https://tonight.dingodigital.app/'); await expect(page.locator('.moved')).toHaveCount(0);
});
