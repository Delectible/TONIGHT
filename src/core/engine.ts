// Picks titles. Pure: no screen, no storage. The rules are in docs/NOTES.md.
import {taste, type Taste} from './taste';
import type {Library, Prefs, Title} from './types';

export interface Pick { title: Title; label: string; reason: string; shared: boolean }
/** `split`: Together only, how many titles are left that fit just one of you. */
export interface Batch { picks: Pick[]; left: number; total: number; split?: number }

const genreOk = (t: Title, p: Prefs) => p.genres.every(g => t.genres.includes(g));
const moodOk = (t: Title, p: Prefs) => p.mood === 'Any' || t.moods.includes(p.mood);
const typeOk = (t: Title, p: Prefs) => p.type === 'Either' || p.type === t.type;
const fits = (t: Title, p: Prefs) => genreOk(t, p) && moodOk(t, p) && typeOk(t, p);

/** Hard limits for everyone: on a service you have, not watched or halfway through, not turned down, short enough. */
function allowed(titles: Title[], services: string[], lib: Library, limit: number) {
  return titles.filter(t => t.minutes <= limit && t.subs.some(s => services.includes(s))
    && (lib[t.id]?.status ?? 'saved') === 'saved');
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

export function soloPool(titles: Title[], services: string[], lib: Library, p: Prefs, old = NONE, mine: Taste | null = taste(titles, lib)): Title[] {
  return freshFirst(allowed(titles, services, lib, p.limit).filter(t => fits(t, p)).sort(byScore(t => liking(t) + (mine?.nudge(t) ?? 0))), old);
}

export function soloBatch(titles: Title[], services: string[], lib: Library, p: Prefs, shown: string[], old = NONE): Batch {
  const mine = taste(titles, lib), all = soloPool(titles, services, lib, p, old, mine), pool = all.filter(t => !shown.includes(t.id));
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

type Side = 'both' | 'a' | 'b';
/** Everything both people asked for, or everything one of them did. Titles that match neither are never offered. */
export function coupleSide(t: Title, a: Prefs, b: Prefs): Side | null {
  const x = fits(t, a), y = fits(t, b);
  return x && y ? 'both' : x ? 'a' : y ? 'b' : null;
}
export function couplePool(titles: Title[], services: string[], lib: Library, a: Prefs, b: Prefs, old = NONE) {
  const all = freshFirst(allowed(titles, services, lib, Math.min(a.limit, b.limit)).sort(byScore(liking)), old);
  const of = (s: Side) => all.filter(t => coupleSide(t, a, b) === s);
  return {both: of('both'), a: of('a'), b: of('b')};
}
/** Only titles that fit both, until they run out. After that it stops, unless `turns`: then one for you, one for them. */
export function coupleBatch(titles: Title[], services: string[], lib: Library, a: Prefs, b: Prefs, shown: string[], old = NONE, turns = false): Batch {
  const pool = couplePool(titles, services, lib, a, b, old), open = turns ? [...pool.both, ...pool.a, ...pool.b] : pool.both;
  const seen = titles.filter(t => shown.includes(t.id));
  // Turns so far, so the two sides stay level over several rounds of "Three more".
  const had = {a: seen.filter(t => coupleSide(t, a, b) === 'a').length, b: seen.filter(t => coupleSide(t, a, b) === 'b').length};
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
    ? {title: t, shared: true, label: shared++ || shown.length ? 'Another Shared Match' : 'Best Shared Match', reason: ['Fits what you both asked for.', moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')}
    : {title: t, shared: false, label: compromise++ || shown.length ? 'Another Option' : 'Good Compromise', reason: [side === 'a' ? covers(a, b) : covers(b, a), moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')});
  const fresh = (l: Title[]) => l.filter(t => !shown.includes(t.id) && !chosen.some(c => c.t.id === t.id)).length;
  return {picks, left: fresh(open), total: open.length, split: fresh([...pool.a, ...pool.b])};
}
const wish = (p: Prefs) => `${p.mood === 'Any' ? '' : p.mood.toLowerCase() + ' '}${p.genres.length ? p.genres.join(' and ') + ' ' : ''}${p.type === 'TV' ? 'series' : p.type === 'Movie' ? 'movie' : 'title'}`;
const an = (s: string) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
const covers = (got: Prefs, missed: Prefs) => `Covers the wish for ${an(wish(got))}, not ${an(wish(missed))}.`;
function moodReason(t: Title, a: Prefs, b: Prefs) {
  const m = [...new Set([a.mood, b.mood])].filter(x => t.moods.includes(x)).map(x => x.toLowerCase());
  return !m.length ? '' : a.mood === b.mood ? `Fits your ${m[0]} mood.` : m.length === 2 ? `Both ${m[0]} and ${m[1]}.` : `On the ${m[0]} side.`;
}

/** Ways to get more when the answers leave too little, each with how many titles it would give. */
export function loosen(count: (change: Partial<Prefs>) => number, prefs: Prefs[]) {
  const now = count({}), out: {label: string; change: Partial<Prefs>; total: number}[] = [];
  const add = (use: boolean, label: string, change: Partial<Prefs>) => { if (use) { const total = count(change); if (total > now) out.push({label, change, total}); } };
  add(prefs.some(p => p.limit < 180), 'Allow up to 3 hours', {limit: 180});
  add(prefs.some(p => p.type !== 'Either'), 'Movies and series', {type: 'Either'});
  add(prefs.some(p => p.mood !== 'Any'), 'Any mood', {mood: 'Any'});
  if (prefs.length === 1 && prefs[0].genres.length > 1) for (const g of prefs[0].genres) add(true, `Just ${g}`, {genres: [g]});
  add(prefs.some(p => p.genres.length), 'Any genre', {genres: []});
  return out;
}
