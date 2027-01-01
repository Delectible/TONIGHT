// The picks screen: three covers in view, how to watch the front one without scrolling, and the sheets that deal them.
import {expect, test, type Page} from '@playwright/test';
const APP = process.env.APP ?? 'http://localhost:8799/';
const open = async (page: Page, library: object = {}) => { await page.goto(APP); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(l => { localStorage.tonight_v1 = JSON.stringify({country: 'US', services: ['Netflix', 'Hulu', 'Apple TV', 'HBO Max'], library: l}); }, library); await page.reload(); };
const find = async (page: Page) => { await page.getByRole('button', {name: /Just Me/}).click(); await page.getByRole('button', {name: 'Find my picks'}).click(); };
const settled = async (page: Page) => { await expect(page.locator('.cover')).toHaveCount(3); await expect(page.locator('.sheets')).toHaveCount(0); await page.waitForTimeout(550); };
const front = (page: Page) => page.locator('.cover[aria-selected=true]').getAttribute('data-cover'), ids = (page: Page) => page.locator('.cover').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.cover!));

test('on every screen: three covers, the title and Open in view, none under the button', async ({page}) => {
  test.slow(); const phone = test.info().project.name === 'phone';
  for (const [w, h] of phone ? [[412, 915], [390, 844], [360, 640], [320, 568], [844, 390], [667, 375]] : [[1280, 800], [1920, 1080], [1024, 768], [768, 1024], [1366, 650]]) {
    await page.setViewportSize({width: w, height: h}); await page.goto(APP + '#/'); await open(page); await find(page); await settled(page);
    for (let round = 0; round < 2; round++) { if (round) { await page.getByRole('button', {name: 'Three more'}).click(); await settled(page); }
      const r = await page.evaluate(() => { const b = (s: string) => [...document.querySelectorAll(s)].map(e => { const r = e.getBoundingClientRect(); return {x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width}; }); return {covers: b('.cover'), name: b('.card.front h3')[0], open: b('.card.front .reach .logos>*')[0], title: document.querySelector('.card.front h3')?.textContent, go: b('.picks .dock .primary')[0], bar: getComputedStyle(document.querySelector('.tabs')!).position === 'fixed' ? b('.tabs')[0].y : innerHeight, wide: document.documentElement.scrollWidth - innerWidth}; }), at = `${w}x${h} round ${round}`; expect(r.open, `${at} ${r.title}`).toBeTruthy();
      expect(r.wide, at).toBeLessThanOrEqual(0); for (const c of r.covers) { expect(c.w, at).toBeGreaterThan(43); expect(c.x, at).toBeGreaterThanOrEqual(0); expect(c.r, at).toBeLessThanOrEqual(w); expect(c.y, at).toBeGreaterThanOrEqual(0); expect(c.b, at).toBeLessThanOrEqual(r.bar); }
      expect(r.go.b, at).toBeLessThanOrEqual(r.bar); const under = r.open.x < r.go.r && r.open.r > r.go.x && r.open.b > r.go.y; if (h > 600 || w > h) expect(under, at + ': Open under the button').toBe(false); expect(r.open.y, at).toBeLessThan(r.bar); expect(r.name.y, at).toBeLessThan(r.bar); } }
});
test('the start screen: both tickets in view on every phone, either way up', async ({page}) => {
  test.skip(test.info().project.name !== 'phone'); await page.goto(APP); await page.locator('.mode').nth(1).waitFor();
  for (const [w, h] of [[412, 915], [412, 780], [390, 720], [390, 844], [360, 640], [375, 667], [844, 390], [667, 375]]) { await page.setViewportSize({width: w, height: h}); await page.waitForTimeout(150);
    const r = await page.evaluate(() => ({low: Math.max(...[...document.querySelectorAll('.mode')].map(e => e.getBoundingClientRect().bottom)), bar: getComputedStyle(document.querySelector('.tabs')!).position === 'fixed' ? document.querySelector('.tabs')!.getBoundingClientRect().top : innerHeight, wide: document.documentElement.scrollWidth - innerWidth})); expect(r.low, `${w}x${h}`).toBeLessThanOrEqual(r.bar); expect(r.wide).toBeLessThanOrEqual(0); }
});
test('tap, swipe or arrow: the next one comes forward, and stays there when you come back', async ({page}) => {
  await open(page); await find(page); await settled(page); const all = await ids(page); expect(await front(page)).toBe(all[0]);
  await page.locator('.cover').nth(2).click(); expect(await front(page)).toBe(all[2]); await expect(page.locator('.card').nth(2).locator('h3')).toBeVisible(); await expect(page.locator('.card').nth(0).locator('h3')).toBeHidden();
  await page.keyboard.press('ArrowLeft'); expect(await front(page)).toBe(all[1]); await expect(page.locator('.cover').nth(1)).toBeFocused();
  const swipe = (dx: number, dy = 0) => page.evaluate(([dx, dy]) => { const e = document.querySelector('.card.front h3')!, t = (x: number, y: number) => [new Touch({identifier: 1, target: e, clientX: x, clientY: y})]; e.dispatchEvent(new TouchEvent('touchstart', {bubbles: true, touches: t(200, 400)})); e.dispatchEvent(new TouchEvent('touchend', {bubbles: true, changedTouches: t(200 + dx, 400 + dy)})); }, [dx, dy]);
  await swipe(90); await expect.poll(() => front(page)).toBe(all[0]); await swipe(90); expect(await front(page)).toBe(all[0]); await swipe(-60, 200); expect(await front(page)).toBe(all[0]); await swipe(-90); await expect.poll(() => front(page)).toBe(all[1]);
  await page.locator('.card.front').getByRole('link', {name: /^More like/}).click(); await expect(page.getByRole('heading', {name: /^More like/})).toBeVisible(); await page.goBack(); await expect.poll(() => front(page)).toBe(all[1]); await expect(page.locator('.sheets')).toHaveCount(0);
});
test('the sheets: from the button and back into it, out of the way for who scrolls, not again after a reload', async ({page}) => {
  await open(page); await find(page); await expect(page.locator('.sheets i')).toHaveCount(3); await settled(page); const was = await ids(page), go = page.locator('.picks .dock .primary'); await expect(go).toHaveCSS('opacity', '1');
  await page.getByRole('button', {name: 'Three more'}).click(); await expect(page.locator('.sheets')).toHaveCount(1); await page.evaluate(() => dispatchEvent(new WheelEvent('wheel'))); await expect(page.locator('.sheets')).toHaveCount(0); await expect(go).toHaveCSS('opacity', '1'); const now = await ids(page); expect(now.some(x => was.includes(x))).toBe(false);
  await page.evaluate(() => { (window as any).seen = 0; }); await page.reload(); await page.waitForTimeout(200); await expect(page.locator('.sheets')).toHaveCount(0); expect(await ids(page)).toEqual(now);
  for (let i = 0; i < 3; i++) await page.evaluate(() => document.querySelector<HTMLElement>('.picks .dock .primary')!.click()); await settled(page); expect(await page.locator('.cover').count()).toBe(3); await expect(go).toHaveCSS('opacity', '1');
});
test('changing an answer above: the covers keep their size, without a show', async ({page}) => {
  await open(page); await find(page); await settled(page); const tall = () => page.locator('.line').evaluate(e => e.clientHeight), was = await tall(), first = await ids(page);
  await page.getByRole('group', {name: 'You asked for'}).getByRole('button', {name: 'Any genre'}).click(); await page.getByRole('group', {name: /^Genre/}).getByRole('button', {name: 'Horror'}).click(); await expect.poll(() => ids(page)).not.toEqual(first);
  await expect(page.locator('.sheets')).toHaveCount(0); expect(Math.abs(await tall() - was)).toBeLessThan(45); await page.getByRole('button', {name: 'Done'}).click(); await expect(page.locator('.cover').first()).toBeInViewport();
});
test('two tabs: what one saves, the other keeps', async ({page, context}) => {
  await open(page); const two = await context.newPage(); await two.goto(APP + '#/search?q=Severance'); await page.goto(APP + '#/search?q=Superbad');
  await two.locator('[data-title="tmdb-tv-95396"] [data-mark=saved]').click(); await page.locator('.result [data-mark=saved]').first().click();
  const lib = await page.evaluate(() => Object.keys(JSON.parse(localStorage.tonight_v1).library)); expect(lib).toHaveLength(2); await expect.poll(() => two.evaluate(() => Object.keys(JSON.parse(localStorage.tonight_v1).library).length)).toBe(2);
});
