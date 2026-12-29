import {expect, test as base, type Page} from '@playwright/test';
import {DATA} from './data';
const APP = process.env.APP ?? 'file://' + process.cwd() + '/dist/index.html';
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) e.push(m.text()); }); await use(e); expect(e).toEqual([]); }, {auto: true}]});
const film = DATA.find(t => t.name === 'Superbad')!, show = DATA.find(t => t.name === 'Severance')!;
const art = (t: typeof film) => ({name: t.name, type: t.type, year: t.year, poster: t.poster});
const seed = async (page: Page, more: object = {}) => { await page.goto(APP); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(m => { localStorage.tonight_v1 = JSON.stringify({country: 'US', services: ['Netflix', 'Hulu', 'Apple TV', 'HBO Max'], library: {}, ...m}); }, more); await page.reload(); await expect(page.getByRole('navigation', {name: 'Main'})).toBeVisible({timeout: 15_000}); };
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.tonight_v1));
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
// Not the cinema row: its covers load as you scroll to them.
const covers = (page: Page) => expect.poll(() => page.locator('main .poster img').evaluateAll(l => l.filter(i => !i.closest('.cinema')).slice(0, 9).every(i => (i as HTMLImageElement).naturalWidth > 100)), {timeout: 15_000}).toBe(true);
const shot = (page: Page, n: string, whole = true) => page.screenshot({path: `shots/${test.info().project.name}-fav-${n}.png`, fullPage: whole});

test('from nothing to three picks, each from a favorite', async ({page}) => {
  await seed(page); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Like my favorites'}).click();
  await expect(page.getByRole('heading', {name: 'What do you love?'})).toBeVisible(); await expect(page.locator('.fave')).toHaveCount(24); await expect(page.getByRole('button', {name: 'Tap at least one'})).toBeDisabled();
  const chosen: string[] = []; for (const i of [0, 3, 7]) { const b = page.locator('.fave').nth(i); chosen.push((await b.locator('b').textContent())!); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); }
  await covers(page); await fits(page); await page.waitForTimeout(500); await shot(page, 'choose', false); await page.getByRole('button', {name: 'Show more'}).click(); expect(await page.locator('.fave').count()).toBeGreaterThan(24);
  await page.getByRole('button', {name: 'Find more like these'}).click(); await expect(page.getByRole('button', {name: 'Like my favorites'})).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByText('Based on 3 favorites')).toBeVisible(); await fits(page); await shot(page, 'mood');
  await page.getByRole('button', {name: 'Find my picks'}).click(); await expect(page.locator('.card')).toHaveCount(3);
  for (const l of await page.locator('.card .label').allTextContents()) expect(chosen).toContain(l.replace('Because you love ', '')); for (const w of await page.locator('.card .why').allTextContents()) expect(w).toMatch(/^What they share: /);
  await expect(page.locator('.asked').getByRole('button', {name: 'Like my favorites'})).toBeVisible(); await covers(page); await fits(page); await page.waitForTimeout(1300); await shot(page, 'picks');
});
test('a heart anywhere: kept, in the library, apart from Save, gone with Not for me', async ({page}) => {
  await seed(page); await page.goto(APP + '#/search?q=Superbad'); const r = page.locator(`[data-title="${film.id}"]`), h = r.getByRole('button', {name: 'Love Superbad'});
  await h.click(); await expect(h).toHaveAttribute('aria-pressed', 'true'); await r.getByRole('button', {name: 'Watched'}).click(); expect((await stored(page)).loves[film.id].name).toBe('Superbad'); await fits(page); await shot(page, 'search', false);
  await page.reload(); await expect(h).toHaveAttribute('aria-pressed', 'true'); await page.goto(APP + '#/library'); const f = page.locator(`[data-shelf=favorites] [data-title="${film.id}"]`), w = page.locator(`[data-shelf=watched] [data-title="${film.id}"]`);
  await expect(f).toBeVisible(); await expect(w).toBeVisible(); await covers(page); await fits(page); await shot(page, 'library'); await f.getByRole('button', {name: 'Love Superbad'}).click(); await expect(f).toHaveCount(0); await expect(w).toBeVisible();
  await page.goto(APP + '#/search?q=Superbad'); await h.click(); await r.getByRole('button', {name: 'Not for me'}).click(); await expect(h).toHaveAttribute('aria-pressed', 'false');
});
test('opening a title marks nothing; the next evening asks, once', async ({page, context}) => {
  await context.route(/tv\.apple\.com/, r => r.fulfill({contentType: 'text/html', body: 'ok'})); await seed(page); await page.goto(APP + '#/search?q=Severance');
  const [tab] = await Promise.all([context.waitForEvent('page'), page.locator(`[data-title="${show.id}"]`).getByRole('link', {name: 'Open Severance on Apple TV'}).click()]); await tab.close();
  expect(await stored(page)).toMatchObject({library: {}, opened: {id: show.id}}); await page.goto(APP + '#/'); await expect(page.locator('.how')).toHaveCount(0);
  await page.evaluate(() => { const s = JSON.parse(localStorage.tonight_v1); s.opened.night--; localStorage.tonight_v1 = JSON.stringify(s); }); await page.reload();
  await expect(page.locator('.how')).toContainText('You opened Severance.'); await expect(page.locator('.how').getByRole('button', {name: 'Didn’t watch'})).toBeInViewport({ratio: 1}); await covers(page); await fits(page); await page.waitForTimeout(900); await shot(page, 'how', false); await page.getByRole('button', {name: 'Loved it'}).click(); await expect(page.locator('.how')).toHaveCount(0);
  await expect(page.locator(`.going [data-title="${show.id}"]`)).toContainText('Season 1, episode 2'); expect((await stored(page)).loves[show.id]).toBeTruthy(); await page.reload(); await expect(page.locator('.how')).toHaveCount(0);
});
test('a movie: It was fine means watched without a heart; Didn’t watch means nothing', async ({page}) => {
  const opened = {...art(film), id: film.id, night: Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4 - 18e6) / 864e5) - 1};
  await seed(page, {opened}); await page.getByRole('button', {name: 'It was fine'}).click(); const a = await stored(page); expect(a.library[film.id].status).toBe('watched'); expect(a.loves).toEqual({}); expect(a.opened).toBeUndefined();
  await seed(page, {opened}); await page.getByRole('button', {name: 'Didn’t watch'}).click(); const b = await stored(page); expect(b.library).toEqual({}); expect(b.opened).toBeUndefined();
});
test('Together never offers favorites as a mood', async ({page}) => {
  await seed(page, {loves: {[film.id]: {...art(film), at: 1}}}); await page.goto(APP + '#/'); await page.getByRole('button', {name: /Together/}).click(); if (APP.startsWith('http')) await page.getByRole('button', {name: /One phone/}).click();
  await expect(page.getByRole('group', {name: 'Mood'})).toBeVisible(); await expect(page.getByRole('button', {name: 'Like my favorites'})).toHaveCount(0);
});
