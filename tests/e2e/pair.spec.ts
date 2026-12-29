// The same two again, without a link; and movies you own.
import {expect, test, type Browser, type BrowserContext, type Page} from '@playwright/test';
import {DATA} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/';
const shot = (page: Page, name: string, whole = false) => page.screenshot({path: `shots/${test.info().project.name}-pair-${name}.png`, fullPage: whole});
const phones: BrowserContext[] = []; test.afterEach(async () => { await Promise.all(phones.splice(0).map(c => c.close())); });
async function phone(browser: Browser, errors: string[], services = ['Netflix', 'Hulu'], more: object = {}) {
  const {viewport, isMobile, hasTouch} = test.info().project.use, context = await browser.newContext({viewport, isMobile, hasTouch}), page = await context.newPage(); phones.push(context);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) errors.push(m.text()); });
  await page.goto(SITE); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); /* a new page's own first save */ await page.evaluate(s => { localStorage.tonight_v1 = JSON.stringify(s); }, {country: 'US', services, library: {}, ...more}); await page.reload(); await expect(page.getByRole('heading', {level: 1})).toBeVisible(); return page;
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const same = (p: Page) => p.locator('section.same'), home = async (p: Page) => { await p.goto(SITE + '#/'); await p.reload(); await expect(p.getByRole('heading', {level: 1})).toBeVisible(); };
const mood = (p: Page) => p.getByRole('button', {name: 'That’s my mood'}).click();
async function choose(a: Page, b: Page) {
  await mood(a); await mood(b); for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3);
  for (const p of [a, b]) await p.locator('.card').first().locator('[data-vote=yes]').click(); for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'You both said yes.'})).toBeVisible();
}
test('paired after a choice; the next evening starts from Home on either phone; one tap ends it', async ({browser}) => {
  test.setTimeout(90_000); const errors: string[] = [], a = await phone(browser, errors), b = await phone(browser, errors, []);
  await a.getByRole('button', {name: /Together/}).click(); await a.getByRole('button', {name: /Two phones/}).click(); await b.goto(await a.getByLabel('Link to join').inputValue()); await b.getByRole('button', {name: 'Join'}).click(); await choose(a, b);
  await a.getByRole('button', {name: 'Keep us paired'}).click(); await expect(a.getByText('Asked.')).toBeVisible(); await expect(b.getByText('They’d like to stay paired.')).toBeVisible(); await fits(b); await b.locator('.keep').scrollIntoViewIfNeeded(); await b.waitForTimeout(700); await shot(b, 'ask');
  await b.getByRole('button', {name: 'Yes, keep us paired'}).click(); for (const p of [a, b]) await expect(p.getByText('You’re paired.')).toBeVisible();
  // Another evening. The one without services joins, so that's no obstacle.
  await home(a); await home(b); await expect(same(a)).toContainText('The same two again?'); await a.waitForTimeout(700); await shot(a, 'home'); await same(a).getByRole('button', {name: 'Start'}).click();
  await expect(a.getByRole('heading', {name: 'Tell them you’ve started'})).toBeVisible(); await expect(a.getByLabel('Link to join')).toHaveCount(0); await fits(a); await shot(a, 'started');
  await home(b); await expect(same(b)).toContainText('They’ve started picking.'); await expect(same(b).getByRole('button', {name: 'Join in'})).toBeInViewport({ratio: 1}); await fits(b); await b.waitForTimeout(700); await shot(b, 'joinin'); await same(b).getByRole('button', {name: 'Join in'}).click(); await expect(a.getByText('They’ve joined')).toBeVisible(); await choose(a, b);
  // Again at once: the phone still showing the last choice is told.
  await home(a); await same(a).getByRole('button', {name: 'Start'}).click(); await expect(b.getByRole('heading', {name: 'They’ve started again.'})).toBeVisible(); await b.getByRole('button', {name: 'Join in'}).click(); await expect(b.getByText('You’re in.').or(b.getByText('They’ve answered'))).toBeVisible();
  await b.getByRole('button', {name: 'End this and leave'}).click(); await expect(a.getByRole('heading', {name: 'That’s it for tonight.'})).toBeVisible(); await a.getByRole('button', {name: 'Go to the start'}).click(); await expect(same(a)).toBeVisible();
  await a.getByRole('button', {name: /Together/}).click(); await a.waitForTimeout(500); await fits(a); await shot(a, 'how'); await a.getByRole('button', {name: 'Stop being paired'}).click(); await expect(same(a)).toHaveCount(0); expect(await a.evaluate(() => localStorage.tonight_pair ?? null)).toBeNull();
  await home(b); await expect(b.getByText('You’re not paired any more.')).toBeVisible(); await home(b); await expect(same(b)).toHaveCount(0); await expect(b.getByText('You’re not paired')).toHaveCount(0); expect(errors).toEqual([]);
});
test('a movie you own: marked, picked, and shown as yours', async ({browser}) => {
  const errors: string[] = [], t = DATA.filter(t => !t.subs.length && t.type === 'Movie' && t.minutes <= 180 && t.rent.length && DATA.filter(x => x.name === t.name).length === 1).sort((a, b) => b.votes - a.votes)[0], p = await phone(browser, errors, []);
  await p.goto(SITE + '#/search?q=' + encodeURIComponent(t.name)); const r = p.locator(`[data-title="${t.id}"]`).first(); await r.locator('summary').click(); await r.getByRole('button', {name: `I own ${t.name}`}).click(); await expect(r).toContainText('You own it'); await fits(p); await p.waitForTimeout(500); await shot(p, 'own');
  await p.goto(SITE + '#/library'); await expect(p.locator('[data-shelf=owned]')).toContainText(t.name);
  await p.evaluate(() => { const s = JSON.parse(localStorage.tonight_v1); s.services = ['Hoopla']; localStorage.tonight_v1 = JSON.stringify(s); }); await p.reload();
  await p.goto(SITE + '#/'); await p.getByRole('button', {name: /Just Me/}).click(); await p.getByRole('button', {name: 'Find my picks'}).click(); await expect(p.locator('.card')).toHaveCount(3);
  const mine = p.locator(`.card[data-title="${t.id}"]`); for (let i = 0; i < 6 && !await mine.count(); i++) { await p.getByRole('button', {name: 'Three more'}).click(); await p.waitForTimeout(300); } await expect(mine).toContainText('You own it'); await expect(mine.locator('[data-logo="Yours"]')).toHaveCount(0);
  await p.goto(SITE + '#/library'); await p.locator('[data-shelf=owned]').getByRole('button', {name: 'Remove'}).click(); await expect(p.locator('[data-shelf=owned]')).toHaveCount(0); expect(errors).toEqual([]);
});
