// The title list on the server: kept fresh between releases, and a way to look beyond it. One Durable Object, because
// reading this much needs more time than a normal request gets. The TMDB key is the Worker's secret TMDB_TOKEN; it never leaves here.
import {DurableObject} from 'cloudflare:workers';
import text from './list.txt';
import ids from './ids.txt';
import {ASK, COUNTRIES, SERVICES, offers, opensIn, seasonsOf, toTitle, trailersOf, uniq} from '../src/core/tmdb.js';
import {freshen, hold, stamp} from '../src/data/make.ts';
import {when} from '../src/core/cinema.ts';

/** Which list this is: phones keep it under this name until a release brings another. */
export const BASE = stamp(text);
let parsed; export const base = () => parsed ??= JSON.parse(text);
const known = k => ids.includes(`,${k.replace('/', '-')},`), DAY = 86_400_000, STEP = 40, MOST = 400;
const has = (t, c, i) => (t.on[c] ?? '|').split('|')[0].split(',').includes(String(i));

export class List extends DurableObject {
  async ask(path, q = {}, tries = 2) {
    for (;;) {
      const r = await fetch(`${this.env.TMDB ?? 'https://api.themoviedb.org/3'}/${path}?${new URLSearchParams({language: 'en-US', ...q})}`, {headers: {Authorization: 'Bearer ' + this.env.TMDB_TOKEN}, signal: AbortSignal.timeout(10_000)}).catch(() => null);
      if (r?.ok) return r.json(); if (r?.status === 404) return null;
      if (!--tries) throw new Error('TMDB ' + (r?.status ?? 'no answer')); await new Promise(f => setTimeout(f, 800));
    }
  }
  /** A whole title, as in the list. The first of its two best trailers that YouTube still lets other pages play. */
  async title(k, shopNo, loose, also) {
    const d = await this.ask(k, {append_to_response: ASK[k.split('/')[0]]}); if (!d || d.adult) return null;
    let trailer; for (const v of trailersOf(d).slice(0, 2)) if (!trailer && (await fetch(`${this.env.YOUTUBE ?? 'https://www.youtube.com'}/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + v)}`, {signal: AbortSignal.timeout(4000)}).catch(() => null))?.ok) trailer = v;
    const t = toTitle(k, d, {shopNo, trailer, loose}); return t && also ? {...t, ...also(d)} : t;
  }

  /** Anything TMDB finds for these words: titles from our list by id, up to eight others whole. */
  async look(q) {
    const found = (await this.ask('search/multi', {query: q, include_adult: 'false'})).results.filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && !x.adult && x.poster_path && (x.release_date || x.first_air_date)).map(x => `${x.media_type}/${x.id}`);
    const shops = [], shopNo = n => { const i = shops.indexOf(n); return i < 0 ? shops.push(n) - 1 : i; };
    const titles = await Promise.all(found.filter(k => !known(k)).slice(0, 8).map(k => this.title(k, shopNo, true).catch(() => null)));
    return JSON.stringify({known: found.filter(known).map(k => 'tmdb-' + k.replace('/', '-')), shops, titles: titles.filter(Boolean)});
  }

  /** One title from outside the list, for a link someone was sent. */
  async one(k) { const shops = [], t = await this.title(k, n => { const i = shops.indexOf(n); return i < 0 ? shops.push(n) - 1 : i; }, true); return t && {shops, titles: [t]}; }

  /** What's in cinemas there. Kept half a day; after that the kept one is given once more while a new one is made. Apart from the list, so a release doesn't empty it. */
  async cinema(c) {
    const kept = await this.ctx.storage.get('cinema:' + c), age = kept ? Date.now() - kept.at : Infinity;
    if (age < DAY / 2) return kept;
    const next = (this.making ??= {})[c] ??= this.playing(c).finally(() => { delete this.making[c]; });
    if (age > 7 * DAY) return next;
    this.ctx.waitUntil(next.catch(() => {})); return kept;
  }
  async playing(c) {
    // Fourteen at most: a free account may ask 50 things per turn, and each takes up to three.
    const now = new Date().toISOString().slice(0, 10), pages = await Promise.all([1, 2].map(page => this.ask('movie/now_playing', {region: c, page})));
    const found = uniq(pages.flatMap(p => p?.results ?? []).filter(x => !x.adult && x.poster_path && when(x.release_date, now)).map(x => 'movie/' + x.id)).slice(0, 14);
    const shops = [], shopNo = n => { const i = shops.indexOf(n); return i < 0 ? shops.push(n) - 1 : i; };
    const all = (await Promise.all(found.map(k => this.title(k, shopNo, true, d => ({opens: opensIn(d, c)})).catch(() => null)))).filter(Boolean);
    if (!all.length) throw new Error('Nothing in cinemas in ' + c);
    // Already on a service there: that's an evening at home, and the picks have it.
    const list = {at: Date.now(), shops, titles: all.filter(t => when(t.opens, now) && !(t.on[c] ?? '|').split('|')[0])};
    await this.ctx.storage.put('cinema:' + c, list); return list;
  }

  /** What changed since the release: where titles are now, and new ones. Null when nothing was refreshed for this list yet. */
  async news() { const p = await this.ctx.storage.get('news'); return p?.base === BASE ? p : null; }
  /** How the last refresh went, and how far a running one is. */
  async state() { const run = await this.ctx.storage.get('run'); return {last: await this.ctx.storage.get('last') ?? null, running: run ? {began: new Date(run.began).toISOString(), at: run.at, added: run.added, failed: run.failed} : null}; }

  async start() {
    const run = await this.ctx.storage.get('run'); if (run?.base === BASE && Date.now() - run.began < DAY / 4) return;
    await this.clear(); await this.ctx.storage.put('run', {base: BASE, began: Date.now(), at: 0, failed: 0, shops: [...(await this.news() ?? base()).shops], add: null, added: 0}); await this.ctx.storage.setAlarm(Date.now());
  }
  async clear() { await this.ctx.storage.delete([...(await this.ctx.storage.list({prefix: 'part:'})).keys()].slice(0, 128)); if ((await this.ctx.storage.list({prefix: 'part:', limit: 1})).size) await this.clear(); }
  /** A little at a time: a free account may ask 50 things per turn. */
  async alarm() {
    const run = await this.ctx.storage.get('run'); if (!run || run.base !== BASE) return;
    const shopNo = n => { const i = run.shops.indexOf(n); return i < 0 ? run.shops.push(n) - 1 : i; }, all = ids.slice(1, -1).split(',');
    try {
      if (run.at < all.length) {
        const part = {}, out = {}; await Promise.all(all.slice(run.at, run.at + STEP).map(async id => { try { const tv = id.startsWith('tv'), d = await this.ask(id.replace('-', '/') + (tv ? '' : '/watch/providers'), tv ? {append_to_response: 'watch/providers'} : {}, 1), p = tv ? d?.['watch/providers'] : d; if (p) part[id] = offers(p.results, shopNo); if (tv && d) out[id] = seasonsOf(d); } catch { run.failed++; } }));
        if (run.failed > all.length / 20) throw new Error('TMDB didn’t answer for ' + run.failed); run.at += STEP; await this.ctx.storage.put({['part:on:' + run.at]: part, ['part:out:' + run.at]: out});
      } else if (!run.add) {
        const lists = COUNTRIES.flatMap(c => ['movie', 'tv'].flatMap(kind => [1, 2].map(page => [kind, {watch_region: c, page, with_watch_monetization_types: 'flatrate', with_watch_providers: SERVICES.filter(s => !s.free && s.in.includes(c)).flatMap(s => s.ids).join('|'), sort_by: 'popularity.desc', 'vote_count.gte': '50', 'vote_average.gte': '6', include_adult: 'false'}])));
        const before = (await this.news())?.added.map(t => t.id.slice(5).replace('-', '/')) ?? [];
        run.add = uniq([...before, ...(await Promise.all(lists.map(async ([kind, q]) => (await this.ask('discover/' + kind, q, 1)).results.map(x => `${kind}/${x.id}`)))).flat()]).filter(k => !known(k)).slice(0, MOST);
      } else if (run.added < run.add.length) {
        const part = (await Promise.all(run.add.slice(run.added, run.added + 12).map(k => this.title(k, shopNo).catch(() => null)))).filter(Boolean); run.added += 12; await this.ctx.storage.put('part:add:' + run.added, part);
      } else { await this.finish(run); return; }
      await this.ctx.storage.put('run', run); await this.ctx.storage.setAlarm(Date.now() + 500);
    } catch (e) { await this.end({ok: false, why: String(e.message)}); }
  }
  async end(result) { await this.clear(); await this.ctx.storage.delete('run'); await this.ctx.storage.put('last', {...result, at: new Date().toISOString()}); }
  async finish(run) {
    const on = {}; for (const p of (await this.ctx.storage.list({prefix: 'part:on:'})).values()) Object.assign(on, p);
    const was = new Map(base().titles.map(t => [t.id.slice(5), JSON.stringify(t.on)])); for (const id of Object.keys(on)) if (JSON.stringify(on[id]) === was.get(id)) delete on[id];
    const out = {}, had = new Map(base().titles.filter(t => t.seasons).map(t => [t.id.slice(5), t]));
    for (const p of (await this.ctx.storage.list({prefix: 'part:out:'})).values()) for (const [id, x] of Object.entries(p)) { const t = had.get(id); if (x.seasons && t && JSON.stringify([x.seasons, !!x.ended]) !== JSON.stringify([t.seasons, !!t.ended])) out[id] = {seasons: x.seasons, ended: !!x.ended}; }
    const added = [...(await this.ctx.storage.list({prefix: 'part:add:'})).values()].flat(), news = {base: BASE, checked: new Date().toISOString().slice(0, 10), shops: run.shops, on, out, added};
    // A bad day at the source must not empty the app: a service that suddenly shrank keeps what it had, and with many of those the last good list stays.
    const past = await this.news(), before = freshen(base(), past).titles, after = freshen(base(), news).titles, count = (l, c, i) => l.filter(t => has(t, c, i)).length;
    const lost = COUNTRIES.flatMap(c => SERVICES.flatMap((s, i) => { if (!s.in.includes(c)) return []; const a = count(before, c, i), b = count(after, c, i); return b < a * (a > 400 ? .9 : .75) && a - b > 3 ? [{key: `${c} ${s.name}`, country: c, service: i, was: a, now: b}] : []; }));
    const held = hold(lost, before, on, new Map(base().titles.map(t => [t.id.slice(5), t.on])), past?.held); if (!held) return this.end({ok: false, why: 'Too many lost: ' + lost.map(l => `${l.key} ${l.was} -> ${l.now}`).join(', ')});
    await this.ctx.storage.put('news', {...news, held}); await this.end({ok: true, moved: Object.keys(on).length, episodes: Object.keys(out).length, added: added.length, held, failed: run.failed});
  }
}

const reply = (status, body, keep) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': keep ? 'public, max-age=' + keep : 'no-store', 'X-Content-Type-Options': 'nosniff'}});
export const theList = env => env.LIST.get(env.LIST.idFromName('list'));
/** GET /list/<name>.json the list; /api/news what changed since; /api/state how the refresh went; /api/cinema?in=US what's in cinemas; /api/look?q= beyond the list. */
export async function lists(request, env, ctx) {
  const {pathname, searchParams, origin} = new URL(request.url); if (request.method !== 'GET') return reply(405, {error: 'Not allowed.'});
  // A page from just before a release may ask for the list before: it gets this one, but doesn't keep it.
  if (pathname.startsWith('/list/')) return new Response(text, {headers: {'Content-Type': 'application/json', 'Cache-Control': pathname === `/list/${BASE}.json` ? 'public, max-age=31536000, immutable' : 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex'}});
  if (pathname === '/api/news') { const n = await theList(env).news(); return reply(200, n ?? {base: ''}, 600); }
  if (pathname === '/api/state') return reply(200, await theList(env).state());
  if (pathname === '/api/cinema') {
    const c = searchParams.get('in'); if (!COUNTRIES.includes(c)) return reply(400, {error: 'We don’t know that country.'});
    try { return reply(200, await theList(env).cinema(c), 3600); } catch { return reply(502, {error: 'TMDB isn’t answering right now.'}); }
  }
  const asked = async (key, ask) => {
    const kept = await caches.default.match(key); if (kept) return kept;
    if (!(await env.LOOKS.limit({key: request.headers.get('CF-Connecting-IP') ?? 'local'})).success) return reply(429, {error: 'That’s a lot of searches. Wait a minute.'});
    try { const a = await ask(); if (!a) return reply(404, {error: 'TMDB doesn’t know this title.'}); const answer = reply(200, a, 21_600); ctx.waitUntil(caches.default.put(key, answer.clone())); return answer; }
    catch { return reply(502, {error: 'TMDB isn’t answering right now.'}); }
  };
  if (pathname === '/api/title') { const id = searchParams.get('id') ?? ''; return /^(movie|tv)-\d{1,9}$/.test(id) ? asked(new Request(origin + '/api/title?id=' + id), () => theList(env).one(id.replace('-', '/'))) : reply(400, {error: 'That isn’t a title.'}); }
  const q = (searchParams.get('q') ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim(); if (q.length < 2 || q.length > 80) return reply(400, {error: 'Type 2 to 80 letters.'});
  return asked(new Request(origin + '/api/look?q=' + encodeURIComponent(q)), () => theList(env).look(q));
}
