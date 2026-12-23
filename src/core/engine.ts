// Picks titles. Pure: no screen, no storage. The rules are in docs/NOTES.md.
import {taste, type Taste} from './taste';
import type {Library, Prefs, Title} from './types';

export interface Pick { title: Title; label: string; reason: string; shared: boolean }
export interface Batch { picks: Pick[]; left: number; total: number }

const genreOk = (t: Title, p: Prefs) => p.genre === 'Any' || t.genres.includes(p.genre);
const typeOk = (t: Title, p: Prefs) => p.type === 'Either' || p.type === t.type;

/** Hard limits for everyone: on a service you have, not watched or halfway through, not turned down, short enough. */
function allowed(titles: Title[], services: string[], lib: Library, limit: number) {
  return titles.filter(t => t.minutes <= limit && t.subs.some(s => services.includes(s))
    && (lib[t.id]?.status ?? 'saved') === 'saved');
}
/** TMDB's rating, pulled towards average when few people voted. 0 to 10. */
export const quality = (t: Title) => (t.score * t.votes + 6.5 * 500) / (t.votes + 500);
const wellKnown = (t: Title) => Math.log10(t.votes + 1);
const liking = (t: Title, p: Prefs) => (t.moods.includes(p.mood) ? 36 : 0) + quality(t) * 6 + wellKnown(t) * 2;
const byScore = (f: (t: Title) => number) => (a: Title, b: Title) => f(b) - f(a) || a.id.localeCompare(b.id);
/** "Harry Potter and the…" and "Star Wars: …" shouldn't fill all three places. */
const series = (t: Title) => t.name.toLowerCase().replace(/^the /, '').split(/[:–]/)[0].split(' ').slice(0, 2).join(' ');

type Seen = ReadonlySet<string>;
const NONE: Seen = new Set();
/** Titles offered on an earlier evening go behind the rest, never away. */
const freshFirst = (list: Title[], old: Seen) => old.size ? [...list.filter(t => !old.has(t.id)), ...list.filter(t => old.has(t.id))] : list;
const again = (t: Title, old: Seen) => old.has(t.id) ? 'You were offered this one lately.' : '';

export function soloPool(titles: Title[], services: string[], lib: Library, p: Prefs, old = NONE, mine: Taste | null = taste(titles, lib)): Title[] {
  return freshFirst(allowed(titles, services, lib, p.limit).filter(t => genreOk(t, p) && typeOk(t, p)).sort(byScore(t => liking(t, p) + (mine?.nudge(t) ?? 0))), old);
}

export function soloBatch(titles: Title[], services: string[], lib: Library, p: Prefs, shown: string[], old = NONE): Batch {
  const mine = taste(titles, lib), all = soloPool(titles, services, lib, p, old, mine), pool = all.filter(t => !shown.includes(t.id));
  const picks: Pick[] = [], first = !shown.length;
  const add = (t: Title | undefined, label: string, extra = '') => {
    if (t) picks.push({title: t, label, shared: false, reason: [soloReason(t, p), mine?.why(t, p.genre), extra, again(t, old)].filter(Boolean).join(' ')});
  };
  const rest = () => {
    const all = pool.filter(t => !picks.some(x => x.title.id === t.id)), unseen = all.filter(t => !old.has(t.id)), free = unseen.length ? unseen : all;
    const fresh = free.filter(t => !picks.some(x => series(x.title) === series(t)));
    return fresh.length ? fresh : free;
  };
  const top = pool[0];
  add(top, first ? "Tonight's Pick" : 'Another Pick');
  // The best known of the next strongest matches.
  add(rest().slice(0, 25).sort(byScore(wellKnown))[0], 'Safe Bet', 'One of the best-known titles that fit.');
  // Still inside every filter, but as unlike the first as possible.
  if (top) {
    const common = (t: Title) => t.genres.filter(g => g !== p.genre && top.genres.includes(g)).length;
    const different = rest().slice(0, 60).sort((a, b) => common(a) - common(b) || liking(b, p) - liking(a, p))[0];
    add(different, 'Something Different', different && !common(different) ? `A change from ${top.name}.` : '');
  }
  return {picks, left: pool.length - picks.length, total: all.length};
}
function soloReason(t: Title, p: Prefs) {
  const fits = [p.genre !== 'Any' ? p.genre : '', t.moods.includes(p.mood) ? `${an(p.mood.toLowerCase())} mood` : ''].filter(Boolean);
  return fits.length ? `Fits ${fits.join(' and ')}.` : `Not especially ${p.mood.toLowerCase()}, but highly rated.`;
}

type Side = 'both' | 'a' | 'b';
/** Matches both people, or one of them. Titles that match neither are never offered. */
export function coupleSide(t: Title, a: Prefs, b: Prefs): Side | null {
  const x = genreOk(t, a) && typeOk(t, a), y = genreOk(t, b) && typeOk(t, b);
  return x && y ? 'both' : x ? 'a' : y ? 'b' : null;
}
export function couplePool(titles: Title[], services: string[], lib: Library, a: Prefs, b: Prefs, old = NONE) {
  const fair = (t: Title) => Math.min(liking(t, a), liking(t, b)) + (liking(t, a) + liking(t, b)) * 0.1;
  const all = freshFirst(allowed(titles, services, lib, Math.min(a.limit, b.limit)).sort(byScore(fair)), old);
  const of = (s: Side) => all.filter(t => coupleSide(t, a, b) === s);
  return {both: of('both'), a: of('a'), b: of('b')};
}
export function coupleBatch(titles: Title[], services: string[], lib: Library, a: Prefs, b: Prefs, shown: string[], old = NONE): Batch {
  const pool = couplePool(titles, services, lib, a, b, old), total = pool.both.length + pool.a.length + pool.b.length;
  const seen = titles.filter(t => shown.includes(t.id));
  // Turns so far, so the two sides stay level over several rounds of "Three more".
  const turns = {a: seen.filter(t => coupleSide(t, a, b) === 'a').length, b: seen.filter(t => coupleSide(t, a, b) === 'b').length};
  const chosen: {t: Title; side: Side}[] = [];
  const next = (list: Title[]) => {
    const free = list.filter(t => !shown.includes(t.id) && !chosen.some(c => c.t.id === t.id));
    return free.find(t => !chosen.some(c => series(c.t) === series(t))) ?? free[0];
  };
  while (chosen.length < 3) {
    let side: Side = 'both', t = next(pool.both);
    if (!t) {
      side = turns.a <= turns.b ? 'a' : 'b'; t = next(pool[side]);
      if (!t) { side = side === 'a' ? 'b' : 'a'; t = next(pool[side]); }
      if (!t) break;
      turns[side as 'a' | 'b']++;
    }
    chosen.push({t, side});
  }
  let shared = 0, compromise = 0;
  const picks = chosen.map(({t, side}): Pick => side === 'both'
    ? {title: t, shared: true, label: shared++ || shown.length ? 'Another Shared Match' : 'Best Shared Match', reason: ['Fits what you both asked for.', moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')}
    : {title: t, shared: false, label: compromise++ || shown.length ? 'Another Option' : 'Good Compromise', reason: [side === 'a' ? covers(a, b) : covers(b, a), moodReason(t, a, b), again(t, old)].filter(Boolean).join(' ')});
  return {picks, left: total - pool.both.concat(pool.a, pool.b).filter(t => shown.includes(t.id)).length - picks.length, total};
}
const wish = (p: Prefs) => `${p.genre === 'Any' ? '' : p.genre + ' '}${p.type === 'TV' ? 'series' : p.type === 'Movie' ? 'movie' : 'title'}`;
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
  add(prefs.some(p => p.genre !== 'Any'), 'Any genre', {genre: 'Any'});
  return out;
}
