// In cinemas now: with a made-up answer for what the page does with it, and the server's own for the rest.
import {expect, test as base, type Page} from '@playwright/test';
import {DATA} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/';
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use, info) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error') e.push(m.text()); }); await use(e); if (!info.title.includes('[blocked]')) expect(e).toEqual([]); }, {auto: true}]});
const shot = (page: Page, n: string, whole = true) => page.screenshot({path: `shots/${test.info().project.name}-cinema-${n}.png`, fullPage: whole});
const day = (n: number) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const real = JSON.parse(JSON.stringify(DATA.find(t => t.name === 'Superbad')!));
const film = (n: number, name: string, opens: string, cert = 'PG') => ({...real, id: 'tmdb-movie-90000000' + n, name, opens, cert, on: {US: '|||'}, links: undefined});
const seed = async (page: Page, more: object = {}) => { await page.goto(SITE); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(m => { localStorage.tonight_v1 = JSON.stringify({country: 'US', services: ['Netflix'], library: {}, ...m}); }, more); await page.reload(); await expect(page.getByRole('heading', {level: 1})).toBeVisible(); };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const row = (page: Page) => page.locator('section.cinema');

test('what plays now, then what opens this week; nothing old, nothing turned down; the tapped one is the one you see', async ({page}) => {
  const titles = [film(1, 'Opens Friday', day(3)), film(2, 'Out Now', day(-5)), film(3, 'Long Gone', day(-60)), film(4, 'Too Early', day(20)), film(5, 'Not Mine', day(-2)), film(6, 'For Grown-ups', day(-9), 'R')];
  await page.route('**/api/cinema?in=US', r => r.fulfill({json: {at: 1, shops: [], titles}}));
  await seed(page, {library: {'tmdb-movie-900000005': {status: 'skip', at: 1, name: 'Not Mine', type: 'Movie', year: 2026, poster: real.poster}}}); await expect(row(page).getByRole('heading', {name: 'In theaters now'})).toBeVisible();
  await expect(row(page).locator('b')).toHaveText(['Out Now', 'For Grown-ups', 'Opens Friday']); await expect(row(page).locator('a[data-title$="1"]')).toContainText('From '); await fits(page);
  await row(page).getByRole('link', {name: /For Grown-ups/}).click(); const it = page.locator('.result[data-title="tmdb-movie-900000006"]'); await expect(it).toBeInViewport(); await expect(it).toContainText('Since '); await expect(it).not.toContainText('Not available'); await fits(page);
  const link = it.getByRole('link', {name: /showtimes/}); expect(await link.getAttribute('href')).toBe('https://www.google.com/search?q=For%20Grown-ups%20showtimes'); expect(await link.getAttribute('rel')).toContain('noopener');
  await expect(page.locator('[data-group=soon] .result')).toHaveCount(1); await it.getByRole('button', {name: 'Save'}).click(); await page.goto(SITE + '#/library'); await expect(page.locator('[data-shelf=saved]')).toContainText('For Grown-ups');
  await page.evaluate(() => { const s = JSON.parse(localStorage.tonight_v1); s.age = 1; localStorage.tonight_v1 = JSON.stringify(s); }); await page.goto(SITE + '#/'); await page.reload(); await expect(row(page).locator('b')).toHaveText(['Out Now', 'Opens Friday']);
});
test('no answer: Home goes on without the row, and the page says so [blocked]', async ({page}) => {
  await page.route('**/api/cinema*', r => r.fulfill({status: 502, json: {error: 'x'}})); await seed(page); await expect(page.getByText('Your services in')).toBeVisible(); await expect(row(page)).toHaveCount(0);
  await page.goto(SITE + '#/cinema'); await expect(page.getByText('We can’t see what’s playing right now.')).toBeVisible();
});
test('the real list, in two countries', async ({page, request}) => {
  await seed(page); await expect(row(page).locator('.strip a').first()).toBeVisible({timeout: 25_000}); await expect.poll(() => row(page).locator('img').first().evaluate((e: HTMLImageElement) => e.naturalWidth), {timeout: 15_000}).toBeGreaterThan(100); await page.waitForTimeout(700); await shot(page, 'home');
  await row(page).getByRole('link', {name: 'See all'}).click(); await expect(page.locator('.result').first()).toBeVisible(); await fits(page); await page.waitForTimeout(900); await shot(page, 'page', false);
  await page.goto(SITE + '#/services'); await page.getByLabel('Watching in').selectOption('AU'); await page.goto(SITE + '#/cinema'); await expect(page.getByRole('heading', {name: 'In cinemas now'})).toBeVisible(); await expect(page.locator('.result').first()).toBeVisible({timeout: 25_000});
  for (const c of ['US', 'AU', 'GB', 'CA', 'NZ', 'IE']) { const r = await request.get(SITE + 'api/cinema?in=' + c), a = await r.json(); expect(r.status(), c).toBe(200); expect(a.titles.length, c).toBeGreaterThan(0); for (const t of a.titles) { expect(t.opens).toMatch(/^\d{4}-\d\d-\d\d$/); expect((t.on[c] ?? '|').split('|')[0]).toBe(''); } expect(JSON.stringify(a)).not.toMatch(/Bearer|TMDB_TOKEN|api_key/i); }
  for (const bad of ['api/cinema', 'api/cinema?in=XX', 'api/cinema?in=us']) expect((await request.get(SITE + bad)).status()).toBe(400); expect((await request.post(SITE + 'api/cinema?in=US')).status()).toBe(405);
});
