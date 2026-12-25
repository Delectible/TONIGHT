// Picks titles. Pure: no screen, no storage. The rules are in docs/NOTES.md.
import {likeness, type Like, type Near, type Piece} from './like';
import {taste, type Taste} from './taste';
import {FAVORITES, isShort, type Library, type Prefs, type Title} from './types';

export interface Pick { title: Title; label: string; reason: string; shared: boolean }
/** `split`: Together only, how many titles are left that fit just one of you. */
export interface Batch { picks: Pick[]; left: number; total: number; split?: number }

const genreOk = (t: Title, p: Prefs) => p.genres.every(g => t.genres.includes(g));
const moodOk = (t: Title, p: Prefs) => p.mood === 'Any' || p.mood === FAVORITES || t.moods.includes(p.mood);
const typeOk = (t: Title, p: Prefs) => p.type === 'Either' || (p.type === 'Short' ? isShort(t) : p.type === t.type);
const fits = (t: Title, p: Prefs, near?: Near) => genreOk(t, p) && moodOk(t, p) && typeOk(t, p) && (!near || near.to.has(t.id));
/** Your services; or what's only to rent for someone with those; or anywhere. */
export type Shelf = string[] | {rentOnly: string[]} | null;
const onShelf = (t: Title, s: Shelf) => !s || (Array.isArray(s) ? t.subs.some(x => s.includes(x)) : t.rent.length > 0 && !t.subs.some(x => s.rentOnly.includes(x)));

/** Hard limits for everyone: on a service you have, not watched or halfway through, not turned down, short enough. A favorite is known already, unless it's on the watchlist. */
function allowed(titles: Title[], services: Shelf, lib: Library, limit: number, loved: Title[], from?: Prefs['from']) {
  const known = new Set(loved.map(t => t.id));
  // Asked for by name: the watchlist, or a favorite once more, seen or not.
  if (from) return titles.filter(t => t.minutes <= limit && onShelf(t, services) && (from === 'saved' ? lib[t.id]?.status === 'saved' : known.has(t.id) && lib[t.id]?.status !== 'skip'));
  return titles.filter(t => t.minutes <= limit && onShelf(t, services)
    && (lib[t.id]?.status ?? (known.has(t.id) ? 'watched' : 'saved')) === 'saved');
}
/** TMDB's rating, pulled towards average when few people voted. 0 to 10. */
export const quality = (t: Title) => (t.score * t.votes + 6.5 * 500) / (t.votes + 500);
const wellKnown = (t: Title) => Math.log10(t.votes + 1);
const liking = (t: Title) => quality(t) * 6 + wellKnown(t) * 2;
const byScore = (f: (t: Title) => number) => (a: Title, b: Title) => f(b) - f(a) || a.id.localeCompare(b.id);
/** "Harry Potter and the…" and "Star Wars: …" shouldn't fill all three places. */
const series = (t: Title) => t.name.toLowerCase().replace(/^the /, '').split(/[:–]/)[0].split(' ').slice(0, 2).join(' ');

type Seen = ReadonlySet<string>;
const NONE: Seen = new Set();
/** Titles offered on an earlier evening go behind the rest, never away. */
const freshFirst = (list: Title[], old: Seen) => old.size ? [...list.filter(t => !old.has(t.id)), ...list.filter(t => old.has(t.id))] : list;
const again = (t: Title, old: Seen) => old.has(t.id) ? 'You were offered this one lately.' : '';

export function soloPool(titles: Title[], services: Shelf, lib: Library, p: Prefs, old = NONE, loved: Title[] = [], mine: Taste | null = taste(titles, lib, loved)): Title[] {
  return freshFirst(allowed(titles, services, lib, p.limit, loved, p.from).filter(t => fits(t, p)).sort(byScore(t => liking(t) + (mine?.nudge(t) ?? 0))), old);
}

export function soloBatch(titles: Title[], services: Shelf, lib: Library, p: Prefs, shown: string[], old = NONE, loved: Title[] = []): Batch {
  const mine = p.from ? null : taste(titles, lib, loved), all = soloPool(titles, services, lib, p, old, loved, mine), pool = all.filter(t => !shown.includes(t.id));
  if (p.mood === FAVORITES && loved.length) return favoriteBatch(titles, pool, all.length, shown, old, loved);
  const picks: Pick[] = [], first = !shown.length;
  const add = (t: Title | undefined, label: string, extra = '') => {
    if (t) picks.push({title: t, label, shared: false, reason: [mine?.why(t, p.genres), extra, again(t, old)].filter(Boolean).join(' ')});
  };
  const rest = () => {
    const all = pool.filter(t => !picks.some(x => x.title.id === t.id)), unseen = all.filter(t => !old.has(t.id)), free = unseen.length ? unseen : all;
    const fresh = free.filter(t => !picks.some(x => series(x.title) === series(t)));
    return fresh.length ? fresh : free;
  };
  const top = pool[0];
  add(top, first ? "Tonight's Pick" : 'Another Pick', first ? 'The best match for your answers.' : 'The next best match.');
  // The best known of the next strongest matches.
  add(rest().slice(0, 25).sort(byScore(wellKnown))[0], 'Safe Bet', 'One of the best-known titles that fit.');
  // Still inside every filter, but as unlike the first as possible.
  if (top) {
    const common = (t: Title) => t.genres.filter(g => !p.genres.includes(g) && top.genres.includes(g)).length;
    const different = rest().slice(0, 60).sort((a, b) => common(a) - common(b) || liking(b) - liking(a))[0];
    add(different, 'Something Different', different && !common(different) ? `A change from ${top.name}.` : '');
  }
  return {picks, left: pool.length - picks.length, total: all.length};
}

/** Paddington, Paddington 2 and Paddington in Peru; Knives Out and "Glass Onion: A Knives Out Mystery". */
const stem = (t: Title) => t.name.toLowerCase().replace(/^the /, '').split(/[:–]/)[0].replace(/ (part|vol\.?|chapter)? ?(\d+|[ivx]+)$/, '').trim();
function sameStory(a: Title, b: Title) {
  const x = stem(a), y = stem(b), within = (s: string, t: Title) => s.length > 3 && ` ${t.name.toLowerCase().replace(/[:–,!?]/g, ' ')} `.includes(` ${s.replace(/[,!?]/g, ' ').trim()} `);
  return x === y || within(x, b) || within(y, a);
}
/** Each pick comes from one favorite and says so, from three different ones where that's possible. Then the rest, saying that too. */
function favoriteBatch(titles: Title[], pool: Title[], total: number, shown: string[], old: Seen, loved: Title[]): Batch {
  const like = likeness(titles, loved), used = new Map<string, number>(), use = (f: Title) => used.set(f.id, (used.get(f.id) ?? 0) + 1);
  for (const t of titles) if (shown.includes(t.id)) { const l = like(t)[0]; if (l) use(l.from); }
  const near = pool.flatMap(t => { const l = like(t); return l.length ? [{t, l}] : []; }), picks: Pick[] = [];
  while (picks.length < 3) {
    let best: {t: Title; l: Like; score: number} | undefined;
    for (const {t, l} of near) if (!picks.some(p => p.title.id === t.id || series(p.title) === series(t))) for (const x of l) {
      // A sequel to the favorite is the obvious one: it comes after the rest.
      const score = x.score + quality(t) * 1.5 - 4 * (used.get(x.from.id) ?? 0) - (sameStory(t, x.from) ? 15 : 0) - (old.has(t.id) ? 100 : 0);
      if (!best || score > best.score) best = {t, l: x, score};
    }
    if (!best) break;
    const {t, l} = best; use(l.from);
    picks.push({title: t, shared: false, label: `Because you love ${l.from.name}`, reason: [`What they share: ${listed([...l.shared, ...l.people])}.`, again(t, old)].filter(Boolean).join(' ')});
  }
  for (const t of pool) if (picks.length < 3 && !picks.some(p => p.title.id === t.id)) picks.push({title: t, shared: false, label: 'Another Pick', reason: ['Nothing left is close to a favorite, so this is simply a good one that fits your other answers.', again(t, old)].filter(Boolean).join(' ')});
  return {picks, left: pool.length - picks.length, total};
}
const listed = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');

type Side = 'both' | 'a' | 'b';
/** For someone who started from a title: what shares something with it. */
export interface Nears { a?: Near; b?: Near }
const likes = (t: Title, near: Nears) => [near.a, near.b].flatMap(n => n?.to.get(t.id) ?? []);
/** Between two favorites: close to both counts double, and the obvious sequel waits. */
function between(t: Title, near: Nears) { const l = likes(t, near), s = l.map(x => x.score); return liking(t) / 3 + 4 * (s.reduce((n, x) => n + x, 0) + (s.length > 1 ? 2 * Math.min(...s) : 0)) - (l.some(x => sameStory(t, x.from)) ? 60 : 0); }
/** Everything both people asked for, or everything one of them did. Titles that match neither are never offered. */
export function coupleSide(t: Title, a: Prefs, b: Prefs, near: Nears = {}): Side | null {
  const x = fits(t, a, near.a), y = fits(t, b, near.b);
  return x && y ? 'both' : x ? 'a' : y ? 'b' : null;
}
export function couplePool(titles: Title[], services: Shelf, lib: Library, a: Prefs, b: Prefs, old = NONE, loved: Title[] = [], near: Nears = {}, wanted = NONE) {
  const sorted = freshFirst(allowed(titles, services, lib, Math.min(a.limit, b.limit), loved).filter(t => t.id !== near.a?.from.id && t.id !== near.b?.from.id).sort(byScore(near.a || near.b ? t => between(t, near) : liking)), old);
  // On both watchlists: nothing beats that.
  const all = wanted.size ? [...sorted.filter(t => wanted.has(t.id)), ...sorted.filter(t => !wanted.has(t.id))] : sorted;
  const of = (s: Side) => all.filter(t => coupleSide(t, a, b, near) === s);
  return {both: of('both'), a: of('a'), b: of('b')};
}
/** Only titles that fit both, until they run out. After that it stops, unless `turns`: then one for you, one for them. */
export function coupleBatch(titles: Title[], services: Shelf, lib: Library, a: Prefs, b: Prefs, shown: string[], old = NONE, turns = false, loved: Title[] = [], near: Nears = {}, wanted = NONE): Batch {
  const pool = couplePool(titles, services, lib, a, b, old, loved, near, wanted), open = turns ? [...pool.both, ...pool.a, ...pool.b] : pool.both;
  const seen = titles.filter(t => shown.includes(t.id));
  // Turns so far, so the two sides stay level over several rounds of "Three more".
  const had = {a: seen.filter(t => coupleSide(t, a, b, near) === 'a').length, b: seen.filter(t => coupleSide(t, a, b, near) === 'b').length};
  const chosen: {t: Title; side: Side}[] = [];
  const next = (list: Title[]) => {
    const free = list.filter(t => !shown.includes(t.id) && !chosen.some(c => c.t.id === t.id));
    return free.find(t => !chosen.some(c => series(c.t) === series(t))) ?? free[0];
  };
  while (chosen.length < 3) {
    let side: Side = 'both', t = next(pool.both);
    if (!t) {
      if (!turns) break;
      side = had.a <= had.b ? 'a' : 'b'; t = next(pool[side]);
      if (!t) { side = side === 'a' ? 'b' : 'a'; t = next(pool[side]); }
      if (!t) break;
      had[side as 'a' | 'b']++;
    }
    chosen.push({t, side});
  }
  let shared = 0, compromise = 0;
  const picks = chosen.map(({t, side}): Pick => side === 'both'
    ? {title: t, shared: true, label: shared++ || shown.length ? 'Another Shared Match' : 'Best Shared Match', reason: [nearReason(t, near) || 'Fits what you both asked for.', moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')}
    : {title: t, shared: false, label: compromise++ || shown.length ? 'Another Option' : 'Good Compromise', reason: [side === 'a' ? covers(a, b, near.a, near.b) : covers(b, a, near.b, near.a), nearReason(t, near), moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')});
  const fresh = (l: Title[]) => l.filter(t => !shown.includes(t.id) && !chosen.some(c => c.t.id === t.id)).length;
  return {picks, left: fresh(open), total: open.length, split: fresh([...pool.a, ...pool.b])};
}
/** "Like Superbad: high school and outsiders." */
export const nearReason = (t: Title, near: Nears) => likes(t, near).map(l => `Like ${l.from.name}: ${listed([...l.shared, ...l.people, ...l.genres.map(g => g.toLowerCase())].slice(0, 3))}.`).join(' ');
const wish = (p: Prefs, near?: Near) => `${p.mood === 'Any' ? '' : p.mood.toLowerCase() + ' '}${p.genres.length ? p.genres.join(' and ') + ' ' : ''}${p.type === 'Short' ? 'short series' : p.type === 'TV' ? 'series' : p.type === 'Movie' ? 'movie' : 'title'}${near ? ` like ${near.from.name}` : ''}`;
const an = (s: string) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
const covers = (got: Prefs, missed: Prefs, n1?: Near, n2?: Near) => `Covers the wish for ${an(wish(got, n1))}, not ${an(wish(missed, n2))}.`;
function moodReason(t: Title, a: Prefs, b: Prefs) {
  const m = [...new Set([a.mood, b.mood])].filter(x => t.moods.includes(x)).map(x => x.toLowerCase());
  return !m.length ? '' : a.mood === b.mood ? `Fits your ${m[0]} mood.` : m.length === 2 ? `Both ${m[0]} and ${m[1]}.` : `On the ${m[0]} side.`;
}

/** Ways to get more when the answers leave too little, each with how many titles it would give. */
export function loosen(count: (change: Partial<Prefs>) => number, prefs: Prefs[]) {
  const now = count({}), out: {label: string; change: Partial<Prefs>; total: number}[] = [];
  const add = (use: boolean, label: string, change: Partial<Prefs>) => { if (use) { const total = count(change); if (total > now) out.push({label, change, total}); } };
  add(prefs.some(p => p.like), 'Without the titles you started from', {like: undefined});
  add(prefs.some(p => p.from), 'Pick from everything', {from: undefined});
  add(prefs.some(p => p.by), 'No finishing time', {by: undefined});
  add(prefs.some(p => p.limit < 180), 'Allow up to 3 hours', {limit: 180});
  add(prefs.some(p => p.type !== 'Either'), 'Movies and series', {type: 'Either'});
  add(prefs.some(p => p.mood !== 'Any'), 'Any mood', {mood: 'Any'});
  if (prefs.length === 1 && prefs[0].genres.length > 1) for (const g of prefs[0].genres) add(true, `Just ${g}`, {genres: [g]});
  add(prefs.some(p => p.genres.length), 'Any genre', {genres: []});
  return out;
}

/** With rentals on, one of the three may be one, or more once nothing included is left. */
export function withRent(services: string[], rent: boolean, deal: (s: Shelf) => Batch): Batch {
  const a = deal(services); if (!rent) return a;
  const b = deal({rentOnly: services}), extra = b.picks.slice(0, Math.max(1, 3 - a.picks.length)), own = a.picks.slice(0, 3 - extra.length);
  const picks = [...own, ...extra.map(p => ({...p, label: p.shared ? (own.length ? 'Another Shared Match' : p.label) : p.label.startsWith('Because') ? p.label : 'Worth Renting', reason: p.reason.replace(/^The (next )?best match.*/, 'Fits your answers.')}))];
  return {picks, left: a.left + a.picks.length + b.left + b.picks.length - picks.length, total: a.total + b.total, split: (a.split ?? 0) + (b.split ?? 0)};
}

/** More like one title, for the pieces of it someone liked. Every card says which of them it has, and which not. */
export function moreLike(titles: Title[], services: Shelf, lib: Library, near: Near, liked: Piece[], shown: string[], loved: Title[] = []): Batch {
  const {from, to} = near, pool = allowed(titles, services, lib, Infinity, loved).filter(t => t.id !== from.id && !shown.includes(t.id)), got = (t: Title) => liked.filter(p => p.in(t));
  const worth = (t: Title) => got(t).length * 100 + (to.get(t.id)?.score ?? 0) + quality(t) * 1.5 - (sameStory(t, from) ? 40 : 0);
  const close = pool.filter(t => liked.length ? got(t).length : (to.get(t.id)?.score ?? 0) >= 6 && !!(to.get(t.id)!.shared.length + to.get(t.id)!.people.length)).sort(byScore(worth)), near2 = new Set(close.map(t => t.id));
  // Few words to go by: the same kind of title, and the card says that's all it is.
  const same = (t: Title) => t.genres.filter(g => from.genres.includes(g)), kin = pool.filter(t => !near2.has(t.id) && t.type === from.type && same(t).length >= Math.min(2, from.genres.length)).sort(byScore(t => same(t).length * 10 + liking(t)));
  const picks: Pick[] = [];
  for (const t of [...close, ...kin]) {
    if (picks.length === 3) break; if (picks.some(p => series(p.title) === series(t))) continue;
    const have = got(t), miss = liked.filter(p => !have.includes(p)), l = to.get(t.id);
    picks.push(near2.has(t.id) ? {title: t, shared: false, label: !picks.length && !shown.length ? 'Good Match' : 'Another Match', reason: liked.length ? `Shares ${listed(have.map(p => p.label))}${miss.length ? `, but not ${listed(miss.map(p => p.label))}` : ''}.` : `What they share: ${listed([...l!.shared, ...l!.people])}.`}
      : {title: t, shared: false, label: 'Same Kind', reason: `Nothing closer is left, but it’s also ${listed(same(t).slice(0, 3).map(g => g.toLowerCase()))}.`});
  }
  return {picks, left: close.length + kin.length - picks.length, total: close.length};
}
