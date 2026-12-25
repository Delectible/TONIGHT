// A quicker evening: same as last time, not tonight, done by, and one title when choosing doesn't work.
import {expect, test as base, type Browser, type BrowserContext, type Page} from '@playwright/test';
import {DATA} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/', get = (id: string) => DATA.find(t => t.id === id)!;
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) e.push(m.text()); }); await use(e); expect(e).toEqual([]); }, {auto: true}]});
const shot = (page: Page, name: string, whole = false) => page.screenshot({path: `shots/${test.info().project.name}-evening-${name}.png`, fullPage: whole});
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const cards = (p: Page) => p.locator('.card').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.title!)), stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.tonight_v1));
async function open(p: Page, more: object = {}) { await p.goto(SITE); await p.evaluate(s => { localStorage.tonight_v1 = JSON.stringify(s); }, {country: 'US', services: ['Netflix', 'Hulu', 'Disney+', 'HBO Max'], library: {}, ...more}); await p.reload(); await expect(p.getByRole('heading', {level: 1})).toBeVisible(); }
const pick = (p: Page, group: string, option: string) => p.getByRole('group', {name: group}).getByRole('button', {name: option, exact: true}).click();
const find = async (p: Page) => { await p.getByRole('button', {name: 'Find my picks'}).click(); await expect(p.locator('.card')).toHaveCount(3); };
async function no(p: Page, id: string, why: string) { const c = p.locator(`.card[data-title="${id}"]`); await c.locator('.nope summary').click(); await c.getByRole('button', {name: why, exact: true}).click(); await expect(p.locator(`.card[data-title="${id}"]`)).toHaveCount(0); }

test('same as last time: one tap from Home to three picks', async ({page}) => {
  await open(page); await expect(page.locator('.last')).toHaveCount(0); await page.getByRole('button', {name: /Just Me/}).click(); await pick(page, 'Mood', 'Funny'); await pick(page, 'Movie or series', 'Movie'); await find(page); const first = await cards(page); await page.getByRole('button', {name: 'Three more'}).click(); await expect.poll(async () => (await cards(page)).filter(x => !first.includes(x)).length).toBe(3); const on = await cards(page);
  // Still this evening: back to the same cards.
  await page.getByRole('link', {name: 'TONIGHT, home'}).click(); const last = page.locator('.last'); await expect(last).toContainText('Funny, movies'); await expect(last).toBeInViewport({ratio: 1}); await expect(page.getByRole('button', {name: /Together/})).toBeInViewport({ratio: .9}); await fits(page); await page.waitForTimeout(700); await shot(page, 'home'); await last.click(); await expect.poll(() => cards(page)).toEqual(on);
  // Another evening, another tab: new picks for the same answers.
  await page.evaluate(() => sessionStorage.clear()); await page.goto(SITE + '#/'); await page.reload(); await page.locator('.last').click(); await expect(page.locator('.card')).toHaveCount(3); for (const id of await cards(page)) { expect(get(id).moods).toContain('Funny'); expect(get(id).type).toBe('Movie'); }
});
test('not tonight: a reason swaps one card, holds for the next ones, and can be taken back', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await pick(page, 'Movie or series', 'Movie'); await find(page); const was = await cards(page), t = was.map(get).sort((a, b) => b.minutes - a.minutes)[0], i = was.indexOf(t.id);
  await page.locator(`.card[data-title="${t.id}"] .nope summary`).click(); await page.waitForTimeout(700); await fits(page); await shot(page, 'why', true); await page.locator(`.card[data-title="${t.id}"]`).getByRole('button', {name: 'Too long', exact: true}).click(); await expect(page.locator(`.card[data-title="${t.id}"]`)).toHaveCount(0);
  const now = await cards(page), most = Math.floor(t.minutes * .85 / 5) * 5; expect(now).toHaveLength(3); expect(now.filter((_, j) => j !== i)).toEqual(was.filter((_, j) => j !== i)); expect(get(now[i]).minutes).toBeLessThanOrEqual(most); await expect(page.locator('.card').nth(i).locator('.nope summary')).toBeFocused();
  const ruled = page.getByRole('group', {name: 'Not tonight'}); await expect(ruled).toContainText('Movies up to'); expect((await stored(page)).library).toEqual({});
  const seen = now[(i + 1) % 3]; await no(page, seen, 'Seen it'); expect((await stored(page)).library[seen].status).toBe('watched'); await page.waitForTimeout(900); await fits(page); await shot(page, 'ruled', true);
  for (let r = 0; r < 3; r++) { await page.getByRole('button', {name: 'Three more'}).click(); await page.waitForTimeout(150); for (const id of await cards(page)) { expect(get(id).minutes).toBeLessThanOrEqual(most); expect(id).not.toBe(t.id); } }
  await page.reload(); await expect(ruled).toBeVisible(); await ruled.getByRole('button').first().click(); await expect(ruled).toHaveCount(0);
});
test('done by a time, and what it says on the cards', async ({page}) => {
  await page.clock.install({time: new Date('2026-12-25T21:07:00')}); await open(page); await page.getByRole('button', {name: /Just Me/}).click(); const by = page.getByLabel('Done by'); await by.selectOption({label: '11:00 PM'}); await by.scrollIntoViewIfNeeded(); await fits(page); await shot(page, 'by'); await find(page);
  await expect(page.getByRole('group', {name: 'You asked for'})).toContainText('Done by 11:00 PM'); for (const id of await cards(page)) expect(get(id).minutes).toBeLessThanOrEqual(113);
  const t = get((await cards(page))[0]), end = new Date(new Date('2026-12-25T21:07:00').getTime() + t.minutes * 6e4).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}); await expect(page.locator('.card').first().locator('.ends')).toContainText(end.replace(/\s/g, ' ').split(' ')[0]);
  await page.clock.setSystemTime(new Date('2026-12-25T22:50:00')); await page.clock.runFor(21_000); await expect(page.locator('.ends', {hasText: 'later than your 11:00 PM'}).first()).toBeVisible();
});
test('a short series: over, and how long it is in all', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await pick(page, 'Movie or series', 'Short series'); await page.waitForTimeout(400); await page.getByRole('group', {name: 'Movie or series'}).scrollIntoViewIfNeeded(); await fits(page); await shot(page, 'short'); await find(page);
  for (const id of await cards(page)) { const t = get(id), n = t.seasons!.reduce((x, [, e]) => x + e, 0); expect(t.ended).toBe(true); expect(n * t.minutes).toBeLessThanOrEqual(600); await expect(page.locator(`.card[data-title="${id}"] .meta`).first()).toContainText('in all'); }
});
test('just choose one: after the third three, or what you saved on the way', async ({page}) => {
  await open(page); await page.getByRole('button', {name: /Just Me/}).click(); await find(page); const one = page.getByRole('button', {name: 'Just choose one for me'}); await expect(one).toHaveCount(0); await page.getByRole('button', {name: 'Three more'}).click(); await expect(one).toHaveCount(0); await page.getByRole('button', {name: 'Three more'}).click();
  await expect(one).toBeVisible(); const ids = await cards(page); await one.click(); await expect(page.getByRole('heading', {name: 'This one, tonight.'})).toBeVisible(); await expect(page.locator('.tell h3')).toHaveText(get(ids[0]).name); await expect(page.locator('.tell .watch').first()).toBeVisible(); await page.waitForTimeout(900); await fits(page); await shot(page, 'one', true);
  await page.getByRole('button', {name: 'Back to the three'}).click(); await expect.poll(() => cards(page)).toEqual(ids); await page.locator('.card').nth(2).locator('[data-mark=saved]').click(); await page.getByRole('button', {name: 'Three more'}).click(); await one.click(); await expect(page.locator('.tell h3')).toHaveText(get(ids[2]).name);
});
const phones: BrowserContext[] = []; test.afterEach(async () => { await Promise.all(phones.splice(0).map(c => c.close())); });
test('two phones that can’t settle get one title, the same on both', async ({browser}: {browser: Browser}) => {
  test.setTimeout(90_000); const {viewport, isMobile, hasTouch} = test.info().project.use, [a, b] = await Promise.all([0, 1].map(async () => { const c = await browser.newContext({viewport, isMobile, hasTouch}); phones.push(c); const p = await c.newPage(); await open(p); return p; }));
  await a.getByRole('button', {name: /Together/}).click(); await a.getByRole('button', {name: /Two phones/}).click(); await b.goto(await a.getByLabel('Link to join').inputValue()); await b.getByRole('button', {name: 'Join'}).click(); for (const p of [a, b]) await p.getByRole('button', {name: 'That’s my mood'}).click();
  const seen: string[] = []; for (let r = 1; r <= 3; r++) { for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'Yes, maybe or no?'})).toBeVisible(); const ids = await cards(a); seen.push(...ids); expect(await a.locator('.nope').count()).toBe(0); await expect(a.locator('.card .ends').first()).toBeVisible();
    for (const p of [a, b]) for (let i = 0; i < 3; i++) await p.locator('.card').nth(i).locator('[data-vote=no]').click(); for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'No match in these three.'})).toBeVisible(); if (r < 3) { await expect(a.getByRole('button', {name: 'Just choose one for us'})).toHaveCount(0); await a.getByRole('button', {name: 'Three more'}).click(); } }
  await fits(b); await shot(b, 'stuck'); await b.getByRole('button', {name: 'Just choose one for us'}).click(); for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'This one, tonight.'})).toBeVisible(); const n = await a.locator('.tell h3').textContent(); await expect(b.locator('.tell h3')).toHaveText(n!); expect(seen.map(i => get(i).name)).not.toContain(n);
});
