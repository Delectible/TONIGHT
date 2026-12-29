// Better together, and a library that does more.
import {deflateRawSync} from 'node:zlib';
import {expect, test, type Browser, type BrowserContext, type Page} from '@playwright/test';
import {DATA} from './data';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/', named = (n: string, y?: number) => DATA.find(t => t.name === n && (!y || t.year === y))!, get = (id: string) => DATA.find(t => t.id === id)!;
const shot = (page: Page, name: string, whole = false) => page.waitForTimeout(700).then(() => page.screenshot({path: `shots/${test.info().project.name}-better-${name}.png`, fullPage: whole}));
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const mark = (n: ReturnType<typeof get>, status: string, at = Date.now()) => ({[n.id]: {status, at, name: n.name, type: n.type, year: n.year, poster: n.poster}});
const phones: BrowserContext[] = [], errors: string[] = []; test.afterEach(async () => { await Promise.all(phones.splice(0).map(c => c.close())); expect(errors.splice(0)).toEqual([]); });
async function phone(browser: Browser, services = ['Netflix'], more: object = {}) {
  const {viewport, isMobile, hasTouch} = test.info().project.use, context = await browser.newContext({viewport, isMobile, hasTouch}), page = await context.newPage(); phones.push(context);
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL/.test(m.text())) errors.push(m.text()); });
  await page.goto(SITE); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); /* a new page's own first save */ await page.evaluate(s => { localStorage.tonight_v1 = JSON.stringify(s); }, {country: 'US', services, library: {}, ...more}); await page.reload(); await expect(page.getByRole('heading', {level: 1})).toBeVisible(); return page;
}
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.tonight_v1)), cards = (p: Page) => p.locator('.card').evaluateAll(e => e.map(x => (x as HTMLElement).dataset.title!));
async function pair(a: Page, b: Page, apart = false) { await a.getByRole('button', {name: /Together/}).click(); if (apart) await a.getByRole('button', {name: 'Apart', exact: true}).click(); await fits(a); await shot(a, 'how' + (apart ? '-apart' : '')); await a.getByRole('button', {name: /Two phones/}).click(); await b.goto(await a.getByLabel('Link to join').inputValue()); }
const answer = async (...l: Page[]) => { for (const p of l) await p.getByRole('button', {name: 'That’s my mood'}).click(); };

test('two phones in one place: both people’s services, both saved it, and a series for the two of you', async ({browser}) => {
  const tv = DATA.find(t => t.type === 'TV' && t.subs.length === 1 && t.subs[0] === 'Hulu' && t.minutes && t.minutes <= 60)!, a = await phone(browser, ['Netflix'], {library: mark(tv, 'saved')}), b = await phone(browser, ['Hulu'], {library: mark(tv, 'saved')});
  await pair(a, b); await expect(b.getByText('Your services count too: Hulu.')).toBeVisible(); await fits(b); await shot(b, 'join'); await b.getByRole('button', {name: 'Join'}).click(); await answer(a, b);
  const first = (p: Page) => p.locator('.card').first(); await expect(first(a)).toHaveAttribute('data-title', tv.id); await expect(first(a)).toContainText('Included with theirs'); await expect(first(b)).toContainText('Included with your services'); await expect(a.locator('body')).not.toContainText('saved'); await fits(a); await shot(a, 'vote');
  for (const p of [a, b]) await first(p).locator('[data-vote=yes]').click(); for (const p of [a, b]) await expect(p.getByText('You’d both saved this one.')).toBeVisible();
  await a.getByRole('button', {name: 'We’re starting this one'}).click(); await expect(a.getByText('In Carry on, for the two of you.')).toBeVisible(); await fits(a); await shot(a, 'won', true); expect((await stored(a)).library[tv.id]).toMatchObject({status: 'watching', two: true, episode: 1});
  await a.goto(SITE + '#/'); await expect(a.locator('.going', {hasText: 'Carry on'})).toContainText('Together'); await a.locator('.going', {hasText: 'Carry on'}).scrollIntoViewIfNeeded(); await shot(a, 'carry-two');
});
test('two phones apart: only what both have, and a way out when that’s nothing', async ({browser}) => {
  const a = await phone(browser, ['Netflix']), b = await phone(browser, ['Hulu']); await pair(a, b, true); await b.getByRole('button', {name: 'Join'}).click(); await answer(a, b);
  for (const p of [a, b]) await expect(p.getByRole('heading', {name: 'You don’t share a service.'})).toBeVisible(); await fits(b); await shot(b, 'none'); await b.getByRole('button', {name: 'We’re in the same place'}).click(); for (const p of [a, b]) await expect(p.locator('.card')).toHaveCount(3);
});
test('a title’s own page: sent, opened, and an evening from it', async ({browser}) => {
  const a = await phone(browser), t = named('Heat', 1995); await a.goto(SITE + '#/title/movie-949'); await expect(a.getByRole('heading', {name: 'Heat', exact: true})).toBeVisible(); await fits(a); await shot(a, 'title', true);
  await phones[0].grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {}); await a.evaluate(() => { delete (Navigator.prototype as any).share; }); await a.getByRole('button', {name: 'Send Heat to someone'}).click(); await expect(a.getByText('Link copied.')).toBeVisible(); expect(await a.evaluate(() => navigator.clipboard.readText())).toBe(SITE + '#/title/movie-949');
  await a.getByRole('button', {name: 'Save', exact: true}).click(); expect((await stored(a)).library[t.id].status).toBe('saved');
  await a.getByRole('button', {name: 'Find something like it, together'}).click(); await a.getByRole('button', {name: /Two phones/}).click(); await expect(a.getByRole('group', {name: 'Start from a title you love'})).toContainText('Heat');
});
test('a title from outside the list, and one that doesn’t exist', async ({browser}) => {
  const a = await phone(browser); await a.goto(SITE + '#/title/tv-1'); await expect(a.getByRole('heading', {name: 'Pride', exact: true})).toBeVisible({timeout: 20_000}); await fits(a); await shot(a, 'outside'); await a.getByRole('button', {name: 'Save', exact: true}).click(); expect((await stored(a)).library['tmdb-tv-1'].name).toBe('Pride');
  await a.goto(SITE + '#/title/movie-999999999'); await expect(a.getByText('TMDB doesn’t know this title.')).toBeVisible({timeout: 20_000}); errors.splice(0, 9, ...errors.filter(e => !e.includes('404')));
  await a.goto(SITE + '#/title/what'); await expect(a.getByRole('heading', {name: 'We don’t have this title.'})).toBeVisible();
});
test('picking from the watchlist only, or something to watch again', async ({browser}) => {
  const mine = DATA.filter(t => t.subs.includes('Netflix') && t.minutes <= 180).slice(0, 5), out = DATA.find(t => t.subs.length === 1 && t.subs[0] === 'Hulu')!, seen = DATA.filter(t => t.subs.includes('Netflix') && t.type === 'Movie').slice(6, 7)[0];
  const a = await phone(browser, ['Netflix'], {library: Object.assign({}, ...[...mine, out].map(t => mark(t, 'saved')), mark(seen, 'watched')), loves: {[seen.id]: {at: 1, name: seen.name, type: seen.type, year: seen.year, poster: seen.poster}}});
  await a.getByRole('button', {name: /Just Me/}).click(); await a.getByRole('button', {name: 'My watchlist'}).click(); await expect(a.getByText('6 saved, 5 on your services.')).toBeVisible(); await fits(a); await shot(a, 'from'); await a.getByRole('button', {name: 'Find my picks'}).click();
  await expect(a.locator('.card')).toHaveCount(3); for (const id of await cards(a)) expect(mine.map(t => t.id)).toContain(id); await expect(a.getByRole('group', {name: 'You asked for'})).toContainText('My watchlist'); await a.getByRole('button', {name: 'Two more'}).click(); await expect(a.locator('.card')).toHaveCount(2); await a.getByRole('button', {name: /Pick from everything/}).click(); await expect(a.locator('.card')).toHaveCount(3);
  await a.goto(SITE + '#/me'); await a.getByRole('button', {name: 'Watch again'}).click(); await a.getByRole('button', {name: 'Find my picks'}).click(); await expect.poll(() => cards(a)).toEqual([seen.id]);
});
test('Home: the next film of a series, news about saved titles, and both can be waved away', async ({browser}) => {
  const dune = named('Dune', 2021), two = named('Dune: Part Two'), t = DATA.find(t => t.type === 'Movie' && t.subs.length === 1 && t.subs[0] === 'Netflix')!, gone = DATA.find(t => t.type === 'Movie' && !t.subs.length)!;
  const a = await phone(browser, ['Netflix'], {library: {...mark(dune, 'watched'), ...mark(t, 'saved'), ...mark(gone, 'saved')}, snap: {in: 'US', on: {[t.id]: [], [gone.id]: ['Netflix']}, seasons: {}}});
  const next = a.locator('.film-next'), news = a.locator('.news'); await expect(next).toContainText('Dune: Part Two'); await expect(next).toContainText('Comes after Dune'); await expect(news).toContainText('Now on Netflix'); await expect(news).toContainText('Left Netflix'); await fits(a); await shot(a, 'home', true);
  await a.reload(); await expect(news.locator('.show')).toHaveCount(2); await a.getByRole('button', {name: `Dismiss the news about ${t.name}`}).click(); await expect(news.locator('.show')).toHaveCount(1); await next.getByRole('button', {name: 'Not now'}).click(); await expect(next).toHaveCount(0); await a.reload(); await expect(news.locator('.show')).toHaveCount(1); await expect(next).toHaveCount(0);
  expect((await stored(a)).library[two.id]).toBeUndefined();
});
test('Services: what each one holds of your watchlist', async ({browser}) => {
  const n = DATA.filter(t => t.subs.length === 1 && t.subs[0] === 'Netflix').slice(0, 2), h = DATA.filter(t => t.subs.length === 1 && t.subs[0] === 'Hulu').slice(0, 3), a = await phone(browser, ['Netflix'], {library: Object.assign({}, ...[...n, ...h].map(t => mark(t, 'saved')))});
  await a.goto(SITE + '#/services'); await expect(a.locator('[data-service=Netflix]')).toContainText('2 saved, 2 only here'); await expect(a.locator('[data-service=Hulu]')).toContainText('3 saved'); await expect(a.getByText('Of what you saved, 3 titles are on Hulu and on none of yours.')).toBeVisible(); await fits(a); await shot(a, 'services', true);
});
function zip(files: [string, string][]) {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, text] of files) { const raw = Buffer.from(text), body = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length; }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, d, e]);
}
test('a list from Letterboxd: looked at first, added after a yes, nothing overwritten', async ({browser}) => {
  const heat = named('Heat', 1995), a = await phone(browser, ['Netflix'], {library: mark(heat, 'skip')}); await a.goto(SITE + '#/library'); await a.getByRole('link', {name: 'Bring a list along'}).click(); const file = a.locator('input[type=file]'), top = 'Date,Name,Year,Letterboxd URI\n';
  await file.setInputFiles({name: 'photo.csv', mimeType: 'text/csv', buffer: Buffer.from('nothing,here')}); await expect(a.getByRole('alert')).toContainText('can’t read that file');
  await file.setInputFiles({name: 'letterboxd-me.zip', mimeType: 'application/zip', buffer: zip([['watchlist.csv', top + '2026-01-01,Heat,1995,x\n2026-01-01,Arrival,2016,x\n2026-01-01,Made Up Film,2003,x\n'], ['ratings.csv', 'Date,Name,Year,Letterboxd URI,Rating\n2025-01-01,Dune,2021,x,4.5\n'], ['likes/films.csv', top + '2025-01-01,Dune,2021,x\n'], ['deleted/watched.csv', top + '2025-01-01,Superbad,2007,x\n']])});
  await expect(a.getByRole('heading', {name: '3 titles to add'})).toBeVisible(); await expect(a.getByText('1 for your watchlist, 1 watched, 1 favorite.')).toBeVisible(); await expect(a.getByText('One is in your library already')).toBeVisible(); expect(Object.keys((await stored(a)).library)).toEqual([heat.id]); await a.getByText('One title isn’t in our list').click(); await expect(a.getByText('Made Up Film (2003)')).toBeVisible(); await fits(a); await shot(a, 'import', true);
  await a.getByRole('button', {name: 'Add them'}).click(); await expect(a.getByText('3 titles added.')).toBeVisible(); const s = await stored(a); expect(s.library[heat.id].status).toBe('skip'); expect(s.library[named('Arrival', 2016).id].status).toBe('saved'); expect(s.library[named('Dune', 2021).id].status).toBe('watched'); expect(s.loves[named('Dune', 2021).id]).toBeTruthy();
  await a.goto(SITE + '#/'); await a.waitForTimeout(300); await expect(a.locator('.film-next')).toHaveCount(0);
});
