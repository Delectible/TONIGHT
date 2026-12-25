// About this one evening: when it has to end, what was turned down tonight, and starting as last time. Pure: the time comes in from outside.
import {FAVORITES, type Prefs, type Title} from './types';

const MIN = 60_000;
/** The answers as they count right now: with a time to be done by, only what still ends before it. */
export const timed = (p: Prefs, now: number): Prefs => p.by ? {...p, limit: Math.min(p.limit, Math.floor((p.by - now) / MIN))} : p;
/** Whole and half hours to be done by, from half an hour ahead, for six hours. */
export function finishes(now: number) { const first = new Date(now + 30 * MIN); first.setMinutes(first.getMinutes() > 30 ? 60 : first.getMinutes() > 0 ? 30 : 0, 0, 0); return Array.from({length: 12}, (_, i) => first.getTime() + i * 30 * MIN); }
export const clock = (at: number) => new Date(at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
/** Last time's answers for tonight. The same time on the clock, unless that's nearly now or half a day away. */
export function anew(p: Prefs, now: number, loves: boolean): Prefs {
  const {by, ...q} = p; if (q.mood === FAVORITES && !loves) q.mood = 'Any'; if (q.from === 'loved' && !loves) delete q.from;
  if (!by) return q;
  const was = new Date(by), d = new Date(now); d.setHours(was.getHours(), was.getMinutes(), 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  const left = d.getTime() - now; return left >= 30 * MIN && left <= 480 * MIN ? {...q, by: d.getTime()} : q;
}

/** Turned down tonight, and what that rules out until tomorrow. */
export interface Nots { /** Movies up to this many minutes. */ long?: number; /** Series up to this many episodes. */ episodes?: number; /** Not older than this. */ since?: number; light?: boolean }
export type Why = 'long' | 'old' | 'heavy' | 'seen' | 'no';
export const episodes = (t: Title) => t.seasons?.reduce((n, [, e]) => n + e, 0) ?? 0;
const DARK = ['Horror', 'War', 'Thriller', 'Crime', 'History'], SOFT = ['Comedy', 'Family', 'Animation', 'Musical'];
/** Guessed from the genres. A drama is only light if it's a comedy or for the family too. */
export const heavy = (t: Title) => t.genres.some(g => DARK.includes(g)) || (t.genres.includes('Drama') && !t.genres.some(g => SOFT.includes(g)));
/** What saying this about a title rules out. Clearly shorter or newer, not by a minute or a year. */
export function rules(t: Title, why: Why, year: number): Nots {
  if (why === 'long') return t.type === 'Movie' ? {long: Math.floor(t.minutes * .85 / 5) * 5} : {episodes: Math.max(1, Math.floor(episodes(t) * .6))};
  return why === 'old' ? {since: Math.min(t.year + 10, year - 2)} : why === 'heavy' ? {light: true} : {};
}
/** Only reasons that are true of this title, and don't go against what was asked for. */
export function reasons(t: Title, asked: Prefs[], year: number): [Why, string][] {
  const genres = asked.flatMap(p => p.genres), all: [Why, string, boolean][] = [
    ['long', t.type === 'Movie' ? 'Too long' : 'Too many episodes', t.type === 'Movie' ? t.minutes > 75 : episodes(t) > 1],
    ['old', 'Too old', t.year < year - 4], ['heavy', 'Too heavy', heavy(t) && !genres.some(g => DARK.includes(g) || g === 'Drama')], ['seen', 'Seen it', true], ['no', 'Just not tonight', true]];
  return all.filter(r => r[2]).map(([w, l]) => [w, l]);
}
export const tighter = (a: Nots, b: Nots): Nots => ({...a, ...b, ...(a.long && b.long ? {long: Math.min(a.long, b.long)} : {}), ...(a.episodes && b.episodes ? {episodes: Math.min(a.episodes, b.episodes)} : {}), ...(a.since && b.since ? {since: Math.max(a.since, b.since)} : {})});
export const passes = (t: Title, n: Nots = {}) => (!n.long || t.type !== 'Movie' || t.minutes <= n.long) && (!n.episodes || t.type !== 'TV' || (episodes(t) > 0 && episodes(t) <= n.episodes)) && (!n.since || t.year >= n.since) && (!n.light || !heavy(t));
