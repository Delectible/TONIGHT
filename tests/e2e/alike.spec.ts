// More like this, one favorite each (one phone), and rentals.
import {expect, test as base, type Page} from '@playwright/test';
import {DATA} from './data';
const APP = process.env.APP ?? 'file://' + process.cwd() + '/dist/index.html', MINE = ['Netflix', 'Hulu', 'Disney+', 'HBO Max'];
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) e.push(m.text()); }); await use(e); expect(e).toEqual([]); }, {auto: true}]});
const film = DATA.find(t => t.name === 'Superbad')!;
const seed = async (page: Page, more: object = {}) => { await page.goto(APP); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(m => { localStorage.tonight_v1 = JSON.stringify({country: 'US', services: ['Netflix', 'Hulu', 'Disney+', 'HBO Max'], library: {}, ...m}); }, more); await page.reload(); await expect(page.getByRole('navigation', {name: 'Main'})).toBeVisible({timeout: 15_000}); };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const covers = (page: Page) => expect.poll(() => page.locator('.cards .poster img').evaluateAll(l => l.length > 0 && l.every(i => (i as HTMLImageElement).naturalWidth > 100)), {timeout: 15_000}).toBe(true);
const shot = (page: Page, n: string, whole = true) => page.screenshot({path: `shots/${test.info().project.name}-alike-${n}.png`, fullPage: whole});
const ids = (page: Page) => page.locator('.card').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.title!));

test('more like this: from a title, by what you liked, then three more', async ({page}) => {
  await seed(page); await page.goto(APP + '#/search?q=Superbad'); await page.getByRole('link', {name: 'More like Superbad', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'More like Superbad'})).toBeVisible(); await expect(page.locator('.card')).toHaveCount(3);
  const chip = page.getByRole('group', {name: 'What you liked'}).getByRole('button', {name: 'High school'}); await chip.click(); await expect(chip).toHaveAttribute('aria-pressed', 'true');
  for (const w of await page.locator('.card .why').allTextContents()) expect(w).toContain('Shares high school'); await covers(page); await fits(page); await page.waitForTimeout(1200); await shot(page, 'more');
  const first = await ids(page); await page.getByRole('button', {name: 'Three more'}).click(); await expect.poll(async () => (await ids(page)).some(x => first.includes(x))).toBe(false);
  await page.getByRole('button', {name: 'Back', exact: true}).click(); await expect(page.locator(`[data-title="${film.id}"]`)).toBeVisible();
  await page.goto(APP + '#/like/movie-0'); await expect(page.getByRole('heading', {name: 'We don’t have this title.'})).toBeVisible();
});
test('one favorite each, on one phone', async ({page}) => {
  await seed(page, {loves: {[film.id]: {name: film.name, type: film.type, year: film.year, poster: film.poster, at: 1}}}); await page.getByRole('button', {name: /Together/}).click(); if (APP.startsWith('http')) await page.getByRole('button', {name: /One phone/}).click();
  const start = page.getByRole('group', {name: 'Start from a title you love'}); await start.getByRole('button', {name: /Superbad/}).click(); await expect(start.locator('.from')).toContainText('Superbad'); await fits(page); await page.waitForTimeout(500); await shot(page, 'start', false);
  await page.getByRole('button', {name: 'Next: hand over'}).click(); const ready = page.getByRole('button', {name: /ready/i}); if (await ready.count()) await ready.click();
  await expect(start).toBeVisible(); await expect(start.getByRole('button', {name: /Superbad/})).toHaveCount(0); await start.getByLabel('Find a title you love').fill('Heat'); await start.getByRole('button', {name: /^Heat/}).first().click();
  await page.locator('.dock button.primary, button.primary').last().click(); await expect(page.locator('.card')).toHaveCount(3);
  for (const w of await page.locator('.card .why').allTextContents()) { expect(w).toContain('Like Superbad: '); expect(w).toContain('Like Heat: '); } await covers(page); await fits(page); await page.waitForTimeout(1200); await shot(page, 'each');
});
test('rentals: off until asked for, then one of three, and it says so', async ({page}) => {
  await seed(page); await page.goto(APP + '#/services'); await expect(page.getByText('never rentals')).toBeVisible(); await page.getByRole('button', {name: 'Offer some'}).or(page.getByRole('radio', {name: 'Offer some'})).first().click(); await expect(page.getByText('plus some titles to rent')).toBeVisible(); await fits(page); await shot(page, 'services');
  await page.goto(APP + '#/'); await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click(); await expect(page.locator('.card')).toHaveCount(3);
  const rent = page.locator('.card').filter({has: page.locator('.rental')}); await expect(rent).toHaveCount(1); await expect(rent.locator('.rental')).toContainText('To rent, for an extra cost.');
  const id = await rent.getAttribute('data-title'), got = DATA.find(x => x.id === id)!; expect(got.subs.some(s => MINE.includes(s))).toBe(false); await covers(page); await fits(page); await page.waitForTimeout(1200); await shot(page, 'rent'); await rent.scrollIntoViewIfNeeded(); await rent.locator('.rental').evaluate(e => e.scrollIntoView({block: 'center'})); await page.waitForTimeout(500); await shot(page, 'rental', false);
});
