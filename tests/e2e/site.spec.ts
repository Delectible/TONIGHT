// What only the site has: the title list as its own file, what changed since, and searching beyond the list.
import {expect, test as base, type Page} from '@playwright/test';
import {DATA} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/';
const test = base.extend<{errors: string[]}>({errors: [async ({page}, use, info) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error') e.push(m.text()); }); await use(e); if (!info.title.includes('[blocked]')) expect(e).toEqual([]); }, {auto: true}]});
const find = async (page: Page, q: string) => { const box = page.getByRole('searchbox'); await box.fill(q); await box.press('Enter'); };
const shot = (page: Page, n: string) => page.screenshot({path: `shots/${test.info().project.name}-site-${n}.png`, fullPage: true});
const LOST = 'tmdb-tv-3868'; // The Lost Room (2006): real, and too little known for our list

test('a title outside our list: found, whole, saved, and kept in the library', async ({page}) => {
  expect(DATA.some(t => t.id === LOST)).toBe(false);
  await page.goto(SITE + '#/search'); await find(page, 'The Lost Room'); const r = page.locator(`[data-title="${LOST}"]`); await expect(r).toBeVisible({timeout: 15_000});
  await expect(r).toContainText('2006 series'); await expect.poll(() => r.locator('.poster img').evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth), {timeout: 15_000}).toBeGreaterThan(100); await shot(page, 'beyond');
  await r.getByRole('button', {name: 'Save'}).click(); await page.goto(SITE + '#/library'); const saved = page.locator(`[data-shelf=saved] [data-title="${LOST}"]`); await expect(saved).toContainText('The Lost Room');
  await page.reload(); await expect(saved).toBeVisible();
  // And along with the library to another device.
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', {value: {writeText: (t: string) => { (window as any).link = t; return Promise.resolve(); }}}); }); await page.getByRole('button', {name: 'Copy the link'}).click();
  const link = await page.evaluate(() => (window as any).link as string); await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(SITE + link.slice(link.indexOf('#'))); await page.getByRole('button', {name: 'Bring it here'}).click(); await expect(saved).toContainText('The Lost Room');
  await saved.getByRole('button', {name: 'Watched'}).click(); await expect(page.locator(`[data-shelf=watched] [data-title="${LOST}"]`)).toBeVisible();
});
test('another language finds our own title; nonsense finds nothing, and says so', async ({page}) => {
  await page.goto(SITE + '#/search'); await find(page, '千と千尋の神隠し'); await expect(page.locator('[data-title="tmdb-movie-129"]')).toContainText('Spirited Away', {timeout: 15_000});
  await find(page, 'qqzzxxkkjj'); await expect(page.getByText('not even on TMDB')).toBeVisible({timeout: 15_000});
});
test('the list is asked for once; the next visit has it already', async ({page}) => {
  await page.goto(SITE); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await page.goto('about:blank'); await page.goto(SITE); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  const [list] = await page.evaluate(() => performance.getEntriesByType('resource').filter(e => e.name.includes('/list/')).map(e => (e as PerformanceResourceTiming).transferSize)); expect(list).toBe(0);
});
test('what changed since the release counts: a move to another service, and a new title', async ({page}) => {
  const t = DATA.find(t => t.name === 'The Bear')!; let base = ''; page.on('request', r => { base ||= r.url().match(/list\/(\w+)\.json/)?.[1] ?? ''; }); await page.goto(SITE); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  const fresh = {...JSON.parse(JSON.stringify(t)), id: 'tmdb-tv-999999999', name: 'Brand New Series', on: {US: '0|||'}}; delete fresh.links;
  await page.route('**/api/news', r => r.fulfill({json: {base, checked: '2030-01-02', shops: ['Shop'], on: {[t.id.slice(5)]: {US: '6||0|='}}, added: [fresh]}}));
  await page.reload(); await expect(page.locator('footer')).toContainText('January 2, 2030'); await page.goto(SITE + '#/search?q=The%20Bear'); const r = page.locator(`[data-title="${t.id}"]`).first();
  await expect(r.locator('[data-logo="Peacock"]')).toBeVisible(); await expect(r.locator('[data-logo="Hulu"]')).toHaveCount(0); await find(page, 'Brand New Series'); await expect(page.locator('[data-title="tmdb-tv-999999999"]')).toBeVisible();
});
test('news for another release is ignored, and slow or broken news holds nothing up [blocked]', async ({page}) => {
  await page.route('**/api/news', r => r.fulfill({json: {base: 'other', checked: '2030-01-02', shops: [], on: {}, added: []}})); await page.goto(SITE); await expect(page.locator('footer')).not.toContainText('2030');
  await page.unroute('**/api/news'); await page.route('**/api/news', r => r.fulfill({status: 500, body: 'x'})); await page.reload(); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
});
test('no list: says so and offers to try again; no TMDB: our own titles still show [blocked]', async ({page}) => {
  await page.route('**/list/*', r => r.abort()); await page.goto(SITE); await expect(page.getByText('The titles didn’t load')).toBeVisible(); await shot(page, 'nolist'); await page.unroute('**/list/*'); await page.getByRole('link', {name: 'Try again'}).click(); await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await page.route('**/api/look*', r => r.fulfill({status: 502, json: {error: 'TMDB isn’t answering right now.'}})); await page.goto(SITE + '#/search?q=Severance'); await expect(page.locator('[data-title="tmdb-tv-95396"]')).toBeVisible(); await expect(page.getByText('TMDB isn’t answering right now.')).toBeVisible();
});
test('the server keeps the key to itself and refuses nonsense', async ({request}) => {
  const get = (p: string) => request.get(SITE + p); expect((await get('api/look?q=a')).status()).toBe(400); expect((await get('api/look?q=' + 'a'.repeat(81))).status()).toBe(400); expect((await get('api/look')).status()).toBe(400); expect((await request.post(SITE + 'api/look?q=abc')).status()).toBe(405);
  const old = await get('list/old.json'); expect(old.status()).toBe(200); expect(old.headers()['cache-control']).toContain('no-store'); expect(Object.keys(await (await get('api/state')).json())).toEqual(['last', 'running']); for (const p of ['api/news', 'api/state', 'api/look?q=lost+room']) expect(await (await get(p)).text()).not.toMatch(/Bearer|TMDB_TOKEN|api_key/i);
});
test('another screen asked for the instant the page appears is the one you get', async ({page}) => {
  await page.addInitScript(() => { new MutationObserver((_, o) => { if (document.querySelector('nav')) { o.disconnect(); location.hash = '#/services'; } }).observe(document, {childList: true, subtree: true}); });
  await page.goto(SITE); await expect(page.getByLabel('Watching in')).toBeVisible({timeout: 10_000});
});
// A page at another address with ours in a frame. The browser itself decides whether that's allowed.
async function framed(page: Page, home: string) {
  if (SITE.startsWith('http://localhost')) await page.context().grantPermissions(['local-network-access'], {origin: home}); // or the browser keeps a local page out of a public one
  await page.route(home + '/', r => r.fulfill({contentType: 'text/html', body: `<body style="margin:0"><script>window.said=[];addEventListener('message',e=>said.push([e.origin,e.data]))</script><iframe allow="clipboard-write; web-share; autoplay; fullscreen; encrypted-media; picture-in-picture" style="border:0;width:100vw;height:100vh" src="${SITE}"></iframe>`}));
  await page.goto(home + '/'); return page.frameLocator('iframe');
}
test('inside the Dingo Digital app: it opens, tells its colour, and Back, picks, Together and links out work', async ({page, context}) => {
  const f = await framed(page, 'https://dingodigital.app'); await expect(f.getByRole('heading', {level: 1})).toBeVisible({timeout: 15_000});
  expect(await page.evaluate(() => (window as any).said)).toEqual([[new URL(SITE).origin, {type: 'page-colour', colour: '#1b1130'}]]);
  await f.getByRole('link', {name: 'Services', exact: true}).click(); await f.locator('[data-service="Netflix"]').click(); await expect(f.locator('[data-service="Netflix"]')).toHaveAttribute('aria-pressed', 'true');
  await f.getByRole('link', {name: 'Home', exact: true}).click(); await f.getByRole('button', {name: /Just Me/}).click(); await f.getByRole('button', {name: 'Find my picks'}).click(); await expect(f.locator('.card')).toHaveCount(3);
  await page.evaluate(() => history.back()); await expect(f.getByRole('button', {name: 'Find my picks'})).toBeVisible(); await page.evaluate(() => history.back()); await expect(f.getByRole('heading', {level: 1})).toBeVisible(); expect(page.url()).toBe('https://dingodigital.app/');
  await f.getByRole('button', {name: /Together/}).click(); await f.getByRole('button', {name: /Two phones/}).click(); expect(await f.getByLabel('Link to join').inputValue()).toMatch(new RegExp('^' + new URL(SITE).origin + '/#/join/[a-z2-9]{12}$'));
  for (const q of ['#/search', '#/library', '#/services', '#/']) { await f.locator('html').evaluate((_, h) => { location.hash = h; }, q); await expect(f.locator('footer')).toBeVisible(); expect(await f.locator('a[href^="http"]:not([target=_blank])').evaluateAll(l => l.filter(a => (a as HTMLAnchorElement).origin !== location.origin).length)).toBe(0); }
  await context.route(/themoviedb\.org/, r => r.fulfill({contentType: 'text/html', body: 'ok'})); const [tab] = await Promise.all([context.waitForEvent('page'), f.locator('footer').getByRole('link', {name: 'TMDB'}).click()]); await tab.close(); await expect(f.getByRole('heading', {level: 1})).toBeVisible();
});
test('inside any other page it does not open [blocked]', async ({page}) => {
  const why: string[] = []; page.on('console', m => why.push(m.text())); const f = await framed(page, 'https://example.com'); await page.waitForTimeout(3000); await expect(f.getByRole('navigation', {name: 'Main'})).toHaveCount(0); expect(await page.evaluate(() => (window as any).said)).toEqual([]); expect(why.join()).toContain('frame-ancestors');
});

test('the page asks to be kept apart only in a frame, in Chromium', async ({request}) => {
  const ask = async (headers: Record<string, string>) => (await request.get(SITE, {headers})).headers(), ua = {'Sec-CH-UA': '"Chromium";v="140"'}, coep = 'cross-origin-embedder-policy';
  const inside = await ask({'Sec-Fetch-Dest': 'iframe', ...ua}); expect(inside[coep]).toBe('credentialless'); expect(inside['cross-origin-resource-policy']).toBe('same-site'); expect(inside.vary).toContain('Sec-Fetch-Dest'); expect(inside.vary).toContain('Sec-CH-UA');
  for (const h of [{'Sec-Fetch-Dest': 'iframe'}, {'Sec-Fetch-Dest': 'document', ...ua}, {'Sec-Fetch-Dest': 'document'}, {}] as Record<string, string>[]) expect((await ask(h))[coep]).toBeUndefined();
});
test('a trailer opens inside the Dingo Digital app', async ({page, errors}) => {
  test.skip(test.info().project.name !== 'phone', 'once is enough'); await page.context().grantPermissions(['local-network-access'], {origin: 'https://dingodigital.app'});
  await page.route('https://www.youtube-nocookie.com/embed/**', r => r.fulfill({contentType: 'text/html', body: '<p>The player</p>'}));
  const got = page.waitForResponse(r => r.url() === SITE && r.request().frame() !== page.mainFrame()), f = await framed(page, 'https://dingodigital.app'); expect(await (await got).headerValue('cross-origin-embedder-policy')).toBe('credentialless');
  await f.getByRole('searchbox').first().fill('Severance'); await f.getByRole('searchbox').first().press('Enter'); await f.locator('[data-title="tmdb-tv-95396"]').getByRole('button', {name: /Trailer/}).click(); await expect(f.frameLocator('.film iframe').getByText('The player')).toBeVisible({timeout: 15_000});
  // The browser won't move focus by itself inside another site's frame. Fine.
  const i = errors.findIndex(e => e.startsWith('Blocked autofocusing')); if (i >= 0) errors.splice(i, 1);
});
