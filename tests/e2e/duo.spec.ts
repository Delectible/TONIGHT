// Together on two phones: two separate browsers against the hosted version and its real server code.
import {expect, test, type Browser, type BrowserContext, type Page} from '@playwright/test';
import {DATA, region, front} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/';
const get = (id: string) => DATA.find(t => t.id === id)!;
const shot = (page: Page, name: string) => page.screenshot({path: `shots/${test.info().project.name}-duo-${name}.png`});
const ids = (p: Page) => p.locator('.card').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.title!));

// Closed after each test, or they'd keep asking the server and use up its limit for the next one.
const phones: BrowserContext[] = []; test.afterEach(async () => {
  // Seen twice on the live site on 2027-01-01 and never since: no cards after both answered. What did the phones say?
  if (test.info().status !== test.info().expectedStatus) for (const [i, c] of phones.entries()) for (const p of c.pages()) console.log(`phone ${i + 1}, ${p.url()}: ` + (await p.locator('main').innerText().catch(() => 'no page')).slice(0, 400));
  await Promise.all(phones.splice(0).map(c => c.close())); });
/** A phone of its own: nothing shared with the other one. */
async function phone(browser: Browser, errors: string[], library: object = {}, services = ['Netflix', 'Hulu', 'Disney+', 'HBO Max']) {
  const {viewport, isMobile, hasTouch} = test.info().project.use, context = await browser.newContext({viewport, isMobile, hasTouch}), page = await context.newPage(); phones.push(context);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) errors.push(m.text()); });
  await page.goto(SITE); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(([services, library]) => { localStorage.tonight_v1 = JSON.stringify({services, library}); }, [services, library]); await page.reload(); return page;
}
async function start(a: Page) {
  await a.getByRole('button', {name: /Together/}).click(); await a.getByRole('button', {name: /Two phones/}).click();
  const link = await a.getByLabel('Link to join').inputValue(); expect(link).toMatch(/#\/join\/[a-z2-9]{12}$/); return link;
}
async function answer(p: Page, genre: string) { await p.getByRole('button', {name: genre, exact: true}).click(); await p.getByRole('button', {name: 'That’s my mood'}).click(); }
const vote = async (p: Page, i: number, v: string) => (await front(p, i)).locator(`[data-vote=${v}]`).click();
async function both(browser: Browser, errors: string[], lib: object = {}) {
  const a = await phone(browser, errors), b = await phone(browser, errors, lib, []), link = await start(a);
  await b.goto(link); await b.getByRole('button', {name: 'Join'}).click(); await answer(a, 'Comedy'); await answer(b, 'Crime');
  for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3); return {a, b, link};
}

test('two phones: invite, answer privately, same three, a shared Yes wins on both', async ({browser}) => {
  const errors: string[] = [], a = await phone(browser, errors), b = await phone(browser, errors, {}, []), said: string[] = [];
  const link = await start(a); await a.waitForTimeout(500); await shot(a, 'invite'); b.on('response', async r => { if (r.url().includes('/api/rooms')) said.push(await r.text().catch(() => '')); });
  await b.goto(link); await expect(b.getByRole('heading', {name: /invited/})).toBeVisible(); await b.waitForTimeout(500); await shot(b, 'join'); await b.getByRole('button', {name: 'Join'}).click(); await expect(b.getByText('You’re in.')).toBeVisible();
  await expect(a.getByText('They’ve joined')).toBeVisible(); await answer(a, 'Comedy'); await expect(a.getByRole('heading', {name: 'They’re still answering.'})).toBeVisible(); await shot(a, 'wait');
  await expect(b.getByText('They’ve answered. Your turn.')).toBeVisible(); await answer(b, 'Crime');
  for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3); const now = await ids(a); expect(await ids(b)).toEqual(now);
  for (const t of now.map(get)) { expect(t.genres).toContain('Comedy'); expect(t.genres).toContain('Crime'); expect(t.subs.some(s => ['Netflix', 'Hulu', 'Disney+', 'HBO Max'].includes(s))).toBe(true); }
  await vote(a, 0, 'no'); await vote(a, 1, 'yes'); await vote(a, 2, 'maybe'); await expect(a.getByRole('heading', {name: 'Your votes are in.'})).toBeVisible(); await a.waitForTimeout(1200); await shot(a, 'voted');
  // The chosen button stays readable under the finger or mouse that just tapped it.
  await (await front(a, 2)).locator('[data-vote=maybe]').hover(); await expect(a.locator('.card').nth(2).locator('[data-vote=maybe]')).toHaveCSS('background-color', 'rgb(255, 241, 217)');
  await expect(b.getByText('They’re done. Your turn.')).toBeVisible(); expect(await b.locator('[aria-pressed=true]').count()).toBe(0); expect(said.join()).not.toMatch(/Comedy|"yes"|"maybe"/);
  await vote(b, 1, 'yes');
  for (const p of [a, b]) { await expect(p.getByRole('heading', {name: 'You both said yes.'})).toBeVisible(); await expect(p.getByRole('heading', {name: get(now[1]).name, exact: true})).toBeVisible(); expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }
  await expect.poll(() => a.locator('.prize img').evaluate((e: HTMLImageElement) => e.naturalWidth), {timeout: 15000}).toBeGreaterThan(200); await a.waitForTimeout(900); await shot(a, 'won'); expect(errors).toEqual([]);
});

test('two phones: no match, then three others, once, even when both tap', async ({browser}) => {
  const errors: string[] = [], {a, b} = await both(browser, errors), first = await ids(a);
  for (let i = 0; i < 3; i++) { await vote(a, i, 'yes'); await vote(b, i, 'no'); }
  for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'No match in these three.'})).toBeVisible();
  await Promise.all([a, b].map(p => p.getByRole('button', {name: 'Three more'}).click().catch(() => {})));
  for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3); const next = await ids(a); await expect.poll(() => ids(b)).toEqual(next); expect(next.some(x => first.includes(x))).toBe(false); expect(errors).toEqual([]);
});

test('two phones: nothing fits both, so they choose to take turns', async ({browser}) => {
  const errors: string[] = [], a = await phone(browser, errors), b = await phone(browser, errors, {}, []); await b.goto(await start(a)); await b.getByRole('button', {name: 'Join'}).click();
  await answer(a, 'Reality'); await answer(b, 'Western'); for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'Nothing fits you both.'})).toBeVisible(); await expect(a.getByText(/\d+ titles fit one of you/)).toBeVisible(); await a.waitForTimeout(500); await shot(a, 'nothing');
  await Promise.all([a, b].map(p => p.getByRole('button', {name: 'Take turns'}).click().catch(() => {}))); for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3); const now = (await ids(a)).map(get); await expect.poll(() => ids(b)).toEqual(now.map(t => t.id));
  for (const t of now) expect(t.genres.includes('Reality')).toBe(!t.genres.includes('Western')); await expect(a.getByRole('group', {name: 'You asked for'})).toContainText('Reality'); await expect(a.locator('main')).not.toContainText('asked for Western'); await a.waitForTimeout(900); await shot(a, 'turns'); expect(errors).toEqual([]);
});

test('two phones: a reload or a reopened link carries on, a third person can’t get in', async ({browser}) => {
  const errors: string[] = [], {a, b, link} = await both(browser, errors), now = await ids(a); await vote(b, 0, 'maybe');
  await expect(b.locator('.card').first().locator('[data-vote=maybe]')).toHaveAttribute('aria-pressed', 'true'); await b.waitForTimeout(700);
  await b.reload(); await expect(b.locator('.card')).toHaveCount(3); expect(await ids(b)).toEqual(now); await expect(b.locator('.card').first().locator('[data-vote=maybe]')).toHaveAttribute('aria-pressed', 'true');
  await b.goto(SITE + '#/'); await b.getByRole('link', {name: /Go back to it/}).click(); await expect(b.locator('.card')).toHaveCount(3);
  await b.goto(link); await expect(b.locator('.card')).toHaveCount(3);
  const c = await phone(browser, []); await c.goto(link); await c.getByRole('button', {name: 'Join'}).click(); await expect(c.getByRole('alert')).toContainText('Two people are already in this one');
  await a.getByRole('button', {name: 'End this and leave'}).click(); await expect(b.getByRole('heading', {name: 'This one has ended.'})).toBeVisible(); expect(errors).toEqual([]);
});

test('two phones: titles the guest has seen are left out; no connection is said and mends itself', async ({browser}) => {
  const errors: string[] = [], one = await both(browser, errors), seen = await ids(one.a), lib = Object.fromEntries(seen.map(id => [id, {status: 'watched', at: 1, name: 'x', type: 'Movie', year: 2000, poster: '/x.jpg'}]));
  const {a, b} = await both(browser, errors, lib); expect((await ids(a)).some(x => seen.includes(x))).toBe(false); expect(errors).toEqual([]);
  await a.context().setOffline(true); await expect(a.getByRole('alert')).toContainText('No connection'); await a.context().setOffline(false); await expect(a.getByRole('alert')).toHaveCount(0, {timeout: 15000}); await expect(b.locator('.card')).toHaveCount(3);
});

test('two phones: the server turns away strangers and nonsense', async ({request}) => {
  const api = SITE + 'api/rooms', post = (u: string, data: unknown, headers = {}) => request.post(api + u, {data: data as object, headers});
  const room = await (await post('', {services: ['Netflix'], age: 3, out: [], old: []})).json(), key = {Authorization: 'Bearer ' + room.key};
  expect((await request.get(`${api}/${room.code}`)).status()).toBe(403); expect((await request.get(`${api}/${room.code}`, {headers: key})).status()).toBe(200);
  expect((await request.get(`${api}/aaaaaaaaaaaa`, {headers: key})).status()).toBe(404); expect((await post('/' + room.code + '/answer', {prefs: {mood: '<script>'}}, key)).status()).toBe(400);
  expect((await post('/' + room.code + '/run', {}, key)).status()).toBe(404); expect((await post('', {services: []})).status()).toBe(400);
  expect((await request.post(api, {data: 'services=x', headers: {'Content-Type': 'text/plain'}})).status()).toBe(415);
});
test('two phones: the room is about the country of who opened it, on both', async ({browser}) => {
  const errors: string[] = [], a = await phone(browser, errors, {}, ['Stan', 'SBS On Demand']), b = await phone(browser, errors);
  await a.goto(SITE + '#/services'); await a.getByLabel('Watching in').selectOption('AU'); await a.goto(SITE + '#/'); await a.getByRole('button', {name: /Together/}).click(); await a.getByRole('button', {name: /Two phones/}).click();
  const link = await a.getByLabel('Link to join').inputValue(); await b.goto(link); await b.getByRole('button', {name: 'Join'}).click();
  for (const p of [a, b]) await p.getByRole('button', {name: 'That’s my mood'}).click();
  for (const p of [a, b]) { await expect(p.locator('.card')).toHaveCount(3); for (const c of await p.locator('.card').all()) { const id = (await c.getAttribute('data-title'))!; expect((await c.locator('[data-logo]').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.logo!))).sort()).toEqual([...region('AU').byId.get(id)!.subs].sort()); } }
  expect(errors).toEqual([]);
});

test('two phones: one favorite each, seen by both; the rest stays private', async ({browser}) => {
  const errors: string[] = [], a = await phone(browser, errors), b = await phone(browser, errors, {}, []); await b.goto(await start(a)); await b.getByRole('button', {name: 'Join'}).click();
  for (const [p, name] of [[a, 'Superbad'], [b, 'Heat']] as const) { await p.getByLabel('Find a title you love').fill(name); await p.locator('.start').getByRole('button', {name: new RegExp('^' + name)}).first().click(); await p.getByRole('button', {name: 'That’s my mood'}).click(); }
  for (const p of [a, b]) { await expect(p.locator('.card')).toHaveCount(3); for (const w of await p.locator('.card .why').allTextContents()) { expect(w).toContain('Like Superbad: '); expect(w).toContain('Like Heat: '); } await expect(p.getByText('and the title you started from')).toBeVisible(); }
  await a.waitForTimeout(1200); await shot(a, 'each'); expect(errors).toEqual([]);
});
