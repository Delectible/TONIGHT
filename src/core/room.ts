// Together on two phones: the rules of a room. Pure: no network, no storage, no clock. The server (site/) runs it.
// Neither phone is ever told what the other answered or voted, only whether they're done and how it ended.
import {coupleBatch, coupleSide, nearReason, withRent} from './engine';
import {nearTo} from './like';
import {timed} from './evening';
import {SERVICES, isCode, servicesIn, type Code} from './where';
import {MINE, withOwn} from './own';
import {GENRES, MOODS, MOST_GENRES, ageOk, asPrefs, type Library, type Prefs, type Title} from './types';

export type Vote = 'yes' | 'maybe' | 'no';
export interface Person { key: string; /** Wants to stay paired after tonight. */ keep?: boolean; /** Paired, and not in this evening yet. */ away?: boolean; age: number; out: string[]; old: string[]; /** What they have themselves. Missing in rooms from before 0.19. */ services?: string[]; owns?: string[]; saved?: string[]; prefs?: Prefs; votes: Record<string, Vote> }
interface Dealt { id: string; label: string; /** Who owns it: one of them, or both. */ own?: 'both' | 0 | 1; /** Only about titles they started from, which both may see. */ why?: string; side: 'both' | 0 | 1 }
export interface Room { v: number; /** Where they're watching: the country of who opened it. */ country?: Code; /** Rentals too, if who opened it wants that. */ rent?: boolean; /** Each at their own home: only what both can play. */ apart?: boolean; /** Of who opened it. */ services: string[]; people: Person[]; round: number; shown: string[]; now: Dealt[]; left: number; /** Titles left that fit only one, and whether they've agreed to take turns with them. */ split?: number; turns?: boolean; ended?: boolean; /** Paired, between two evenings: only the two keys are left. */ asleep?: boolean; /** One title, chosen for them because three rounds didn't. */ chosen?: boolean }
/** What a person brings along: watched or turned down (never offered), offered on earlier evenings (offered last), age limit. */
export interface Brings { age: number; out: string[]; old: string[]; services?: string[]; /** Newest first, and not more than MOST. */ owns?: string[]; saved?: string[] }
export const MOST = 300;
export type Result = {id: string; kind: 'yes' | 'close' | 'maybe' | 'chosen'} | {kind: 'none'};
/** What one phone gets to see. */
export interface View {
  v: number; host: boolean; joined: boolean; ended: boolean; country: Code; /** Where tonight's picks come from. */ services: string[]; /** Which of those this phone brought. */ yours: string[]; apart: boolean; mine: Prefs | null; theirsIn: boolean;
  round: number; picks: {id: string; label: string; why?: string; side: 'both' | 'me' | 'them'; own?: 'both' | 'me' | 'them'}[]; left: number; split: number; votes: Record<string, Vote>; theyVoted: boolean; result: Result | null; /** Said only once you both said yes. */ bothSaved: boolean;
  /** Staying paired: nobody asked, I did, they did, or both. */ pair: 'none' | 'asked' | 'theyAsk' | 'yes'; asleep: boolean; here: boolean;
}
export class Refused extends Error { constructor(public status: number, message: string) { super(message); } }

const list = (v: unknown, known: (s: string) => boolean) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && known(x)))] : [];
/** Nothing from a phone is taken on trust. */
export function brings(v: any, titles: ReadonlyMap<string, Title>): Brings {
  return {age: [0, 1, 2].includes(v?.age) ? v.age : 3, out: list(v?.out, s => titles.has(s)), old: list(v?.old, s => titles.has(s)), services: list(v?.services, s => SERVICES.includes(s)), owns: list(v?.owns, s => titles.has(s)).slice(0, MOST), saved: list(v?.saved, s => titles.has(s)).slice(0, MOST)};
}
export function prefsFrom(v: any, titles?: ReadonlyMap<string, Title>): Prefs {
  const genres = v && typeof v === 'object' ? asPrefs(v).genres : [];
  if (![...MOODS, 'Any'].includes(v?.mood) || genres.length > MOST_GENRES || new Set(genres).size < genres.length || !genres.every(g => (GENRES as readonly unknown[]).includes(g)) || !['Either', 'Movie', 'TV', 'Short'].includes(v?.type) || ![30, 60, 120, 180].includes(v?.limit)) throw new Refused(400, 'Those answers don’t look right.');
  return {mood: v.mood, genres, type: v.type, limit: v.limit, ...(Number.isInteger(v.by) && v.by > 0 && v.by < 1e14 ? {by: v.by} : {}), ...(typeof v.like === 'string' && titles?.has(v.like) ? {like: v.like} : {})};
}
const shop = (services: unknown, where: unknown) => {
  const country = isCode(where) ? where : 'US', here = servicesIn(country), mine = list(services, s => here.includes(s));
  if (!mine.length) throw new Refused(400, 'Choose at least one streaming service first.');
  return {country, services: mine};
};
export function open(key: string, services: unknown, b: Brings, where?: unknown, rent?: unknown, apart?: unknown): Room {
  return {v: 1, ...shop(services, where), ...(rent === true ? {rent} : {}), ...(apart === true ? {apart} : {}), people: [{key, ...b, votes: {}}], round: 0, shown: [], now: [], left: 0};
}
export function join(r: Room, key: string, b: Brings) {
  if (r.ended) throw new Refused(410, 'This one has ended. Ask for a new link.');
  if (r.people.length > 1) throw new Refused(409, 'Two people are already in this one. Ask for a new link.');
  r.people.push({key, ...b, votes: {}}); r.v++;
}
export const seat = (r: Room, key: string) => { const i = r.people.findIndex(p => p.key === key); if (!key || i < 0) throw new Refused(403, 'You’re not in this one.'); return i; };

/** In one place, whatever either of them has plays. Apart, it has to play at both ends. Someone who chose no services goes by the other's. */
export function shelf(r: Room): string[] {
  const them = r.people[1], here = servicesIn(r.country ?? 'US'), theirs = here.filter(s => them?.services?.includes(s)); if (!theirs.length) return r.services;
  return here.filter(s => r.apart ? r.services.includes(s) && theirs.includes(s) : r.services.includes(s) || theirs.includes(s));
}
const owner = (r: Room, id: string) => { const [a, b] = r.people.map(p => !!p.owns?.includes(id)); return a && b ? 'both' as const : a ? 0 as const : b ? 1 as const : undefined; };
/** On disc or bought: one copy will do in one place; apart, you each need one. */
const playable = (r: Room, id: string) => { const o = owner(r, id); return r.apart ? o === 'both' : o !== undefined; };

function deal(r: Room, all: Title[], now: number) {
  const [a, b] = r.people, age = Math.min(a.age, b.age), lib: Library = {};
  for (const id of [...a.out, ...b.out]) lib[id] = {status: 'skip', at: 0, name: '', type: 'Movie', year: 0, poster: ''};
  const mine = Object.fromEntries([...new Set(r.people.flatMap(p => p.owns ?? []))].filter(id => playable(r, id)).map(id => [id, 1])), titles = withOwn(all, mine), on = [...shelf(r), ...(Object.keys(mine).length ? [MINE] : [])], wanted = new Set(a.saved?.filter(id => b.saved?.includes(id)));
  const pa = timed(asPrefs(a.prefs!), now), pb = timed(asPrefs(b.prefs!), now), near = {a: nearTo(titles, pa.like), b: nearTo(titles, pb.like)}, ok = titles.filter(t => ageOk(t, age)), old = new Set([...a.old, ...b.old]);
  const batch = withRent(on, !!r.rent, s => coupleBatch(ok, s, lib, pa, pb, r.shown, old, r.turns, [], near, wanted));
  r.now = batch.picks.map(({title, label}) => { const s = coupleSide(title, pa, pb, near), why = nearReason(title, near), own = owner(r, title.id); return {id: title.id, label, ...(own === undefined ? {} : {own}), ...(why ? {why} : {}), side: s === 'a' ? 0 : s === 'b' ? 1 : 'both'}; });
  r.left = batch.left; r.split = batch.split; r.round++; r.chosen = false; a.votes = {}; b.votes = {};
}
/** Answers, or new answers: with both in, three titles are dealt from the top. */
export function answer(r: Room, who: number, prefs: Prefs, titles: Title[], now = 0) {
  if (r.ended) throw new Refused(410, 'This one has ended.');
  if (r.asleep || r.people[who].away) throw new Refused(409, 'This evening is over. Start again from Home.');
  r.people[who].prefs = prefs; r.v++;
  if (r.people.length === 2 && r.people.every(p => p.prefs)) { r.shown = []; r.turns = false; deal(r, titles, now); }
}
/** A vote for an earlier round is a late tap: ignored, not an error. */
export function vote(r: Room, who: number, round: number, id: unknown, v: unknown) {
  if (r.ended || round !== r.round || outcome(r)) return;
  if (!r.now.some(d => d.id === id) || (v !== 'yes' && v !== 'maybe' && v !== 'no')) throw new Refused(400, 'That vote doesn’t look right.');
  r.people[who].votes[id as string] = v; r.v++;
}
/** Three more, once this round is decided. Both may tap it: the second tap finds a new round and does nothing. */
export function more(r: Room, round: number, titles: Title[], now = 0) {
  if (r.ended || round !== r.round || !outcome(r) || !r.left) return;
  r.shown.push(...r.now.map(d => d.id)); deal(r, titles, now); r.v++;
}
/** Can't settle: from the third round on, either may ask for one title, the next best that fits. Every title they've seen has a No by then. */
export const ROUNDS = 3;
export function choose(r: Room, round: number, titles: Title[], now = 0) {
  const o = outcome(r); if (r.ended || round !== r.round || round < ROUNDS || !o || 'id' in o || !r.left) return;
  r.shown.push(...r.now.map(d => d.id)); deal(r, titles, now); r.v++; if (!r.now.length) return;
  r.left += r.now.length - 1; r.now = r.now.slice(0, 1); r.chosen = true;
}
/** Nothing left that fits both: titles for one of them, in turns. Either may say so, once the round is decided. */
export function split(r: Room, round: number, titles: Title[], now = 0) {
  if (r.ended || round !== r.round || r.turns || r.left || !r.split || (r.now.length && !outcome(r))) return;
  r.turns = true; r.shown.push(...r.now.map(d => d.id)); deal(r, titles, now); r.v++;
}
/** Not apart after all. Either may say so; with both answers in, it deals again. */
export function near(r: Room, titles: Title[], now = 0) {
  if (r.ended || r.asleep || !r.apart) return;
  delete r.apart; r.v++; if (r.people.length === 2 && r.people.every(p => p.prefs)) { r.shown = []; r.turns = false; deal(r, titles, now); }
}
/** Paired: the evening is over for both, the pair stays. Otherwise it's gone. */
export function leave(r: Room) { if (paired(r)) rest(r); else { r.ended = true; r.v++; } }

export const paired = (r: Room) => !r.ended && r.people.length === 2 && r.people.every(p => p.keep);
/** It takes both. */
export function keep(r: Room, who: number) {
  if (r.ended || r.people.length < 2) throw new Refused(409, 'There’s nobody to stay paired with yet.');
  if (!r.people[who].keep) { r.people[who].keep = true; r.v++; }
}
/** Either one may end it. An evening that's going on just goes on. */
export function part(r: Room) { for (const p of r.people) delete p.keep; if (r.asleep) r.ended = true; r.v++; }
/** Between evenings nothing is kept but the two keys. */
export function rest(r: Room) {
  r.people = r.people.map(p => ({key: p.key, keep: true, away: true, age: 3, out: [], old: [], votes: {}}));
  Object.assign(r, {services: [], round: 0, shown: [], now: [], left: 0, split: 0, turns: false, chosen: false, asleep: true}); delete r.rent; delete r.apart; r.v++;
}
/** Another evening for the same two. Whoever taps first starts it, with their services; the other comes in with the same tap. */
export function again(r: Room, who: number, b: Brings, services: unknown, where?: unknown, rent?: unknown, apart?: unknown) {
  if (!paired(r)) throw new Refused(410, 'You’re not paired any more. Send a new link.');
  if (r.asleep || outcome(r)) {
    const s = shop(services, where); rest(r); Object.assign(r, s, {asleep: false}, rent === true ? {rent} : {}, apart === true ? {apart} : {});
    r.people = [r.people[who], r.people[1 - who]]; who = 0;
  }
  const p = r.people[who]; if (!p.away) return;
  Object.assign(p, b); delete p.away; r.v++;
}

const voted = (r: Room, p: Person) => r.now.length > 0 && r.now.every(d => p.votes[d.id]);
/** A shared Yes wins at once. Otherwise, with every vote in: a yes and a maybe, then two maybes. A No always counts. */
export function outcome(r: Room): Result | null {
  if (!r.now.length) return null;
  if (r.chosen) return {id: r.now[0].id, kind: 'chosen'};
  const [a, b] = r.people, find = (ok: (x?: Vote, y?: Vote) => boolean) => r.now.find(d => ok(a.votes[d.id], b.votes[d.id]))?.id;
  const yes = find((x, y) => x === 'yes' && y === 'yes'); if (yes) return {id: yes, kind: 'yes'};
  if (!voted(r, a) || !voted(r, b)) return null;
  const close = find((x, y) => (x === 'yes' && y === 'maybe') || (x === 'maybe' && y === 'yes')); if (close) return {id: close, kind: 'close'};
  const maybe = find((x, y) => x === 'maybe' && y === 'maybe'); return maybe ? {id: maybe, kind: 'maybe'} : {kind: 'none'};
}
export function view(r: Room, who: number): View {
  const me = r.people[who], them = r.people[1 - who], end = outcome(r), here = servicesIn(r.country ?? 'US'), sided = (s: 'both' | 0 | 1) => s === 'both' ? 'both' as const : s === who ? 'me' as const : 'them' as const;
  return {v: r.v, host: who === 0, joined: r.people.length > 1 && !them.away, ended: !!r.ended, country: r.country ?? 'US', services: r.round ? shelf(r) : r.services, yours: who ? here.filter(s => me.services?.includes(s)) : r.services, apart: !!r.apart, mine: me.prefs ? asPrefs(me.prefs) : null, theirsIn: !!them?.prefs, round: r.round,
    picks: r.now.map(({id, label, why, side, own}) => ({id, label, ...(why ? {why} : {}), side: sided(side), ...(own === undefined ? {} : {own: sided(own)})})), left: r.left, split: r.turns ? 0 : r.split ?? 0, votes: me.votes, theyVoted: !!them && voted(r, them), result: end, bothSaved: end?.kind === 'yes' && r.people.every(p => p.saved?.includes(end.id)),
    pair: me.keep ? them?.keep ? 'yes' : 'asked' : them?.keep ? 'theyAsk' : 'none', asleep: !!r.asleep, here: !me.away};
}
