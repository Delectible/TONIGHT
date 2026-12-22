// Together on two phones: the rules of a room. Pure: no network, no storage, no clock. The server (site/) runs it.
// Neither phone is ever told what the other answered or voted, only whether they're done and how it ended.
import {coupleBatch, coupleSide} from './engine';
import {GENRES, MOODS, SERVICES, ageOk, type Library, type Prefs, type Title} from './types';

export type Vote = 'yes' | 'maybe' | 'no';
export interface Person { key: string; age: number; out: string[]; old: string[]; prefs?: Prefs; votes: Record<string, Vote> }
interface Dealt { id: string; label: string; side: 'both' | 0 | 1 }
export interface Room { v: number; services: string[]; people: Person[]; round: number; shown: string[]; now: Dealt[]; left: number; ended?: boolean }
/** What a person brings along: watched or turned down (never offered), offered on earlier evenings (offered last), age limit. */
export interface Brings { age: number; out: string[]; old: string[] }
export type Result = {id: string; kind: 'yes' | 'close' | 'maybe'} | {kind: 'none'};
/** What one phone gets to see. */
export interface View {
  v: number; host: boolean; joined: boolean; ended: boolean; services: string[]; mine: Prefs | null; theirsIn: boolean;
  round: number; picks: {id: string; label: string; side: 'both' | 'me' | 'them'}[]; left: number; votes: Record<string, Vote>; theyVoted: boolean; result: Result | null;
}
export class Refused extends Error { constructor(public status: number, message: string) { super(message); } }

const list = (v: unknown, known: (s: string) => boolean) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && known(x)))] : [];
/** Nothing from a phone is taken on trust. */
export function brings(v: any, titles: ReadonlyMap<string, Title>): Brings {
  return {age: [0, 1, 2].includes(v?.age) ? v.age : 3, out: list(v?.out, s => titles.has(s)), old: list(v?.old, s => titles.has(s))};
}
export function prefsFrom(v: any): Prefs {
  if (!(MOODS as readonly unknown[]).includes(v?.mood) || !(GENRES as readonly unknown[]).includes(v?.genre) || !['Either', 'Movie', 'TV'].includes(v?.type) || ![30, 60, 120, 180].includes(v?.limit)) throw new Refused(400, 'Those answers don’t look right.');
  return {mood: v.mood, genre: v.genre, type: v.type, limit: v.limit};
}
export function open(key: string, services: unknown, b: Brings): Room {
  const mine = list(services, s => (SERVICES as readonly string[]).includes(s));
  if (!mine.length) throw new Refused(400, 'Choose at least one streaming service first.');
  return {v: 1, services: mine, people: [{key, ...b, votes: {}}], round: 0, shown: [], now: [], left: 0};
}
export function join(r: Room, key: string, b: Brings) {
  if (r.ended) throw new Refused(410, 'This one has ended. Ask for a new link.');
  if (r.people.length > 1) throw new Refused(409, 'Two people are already in this one. Ask for a new link.');
  r.people.push({key, ...b, votes: {}}); r.v++;
}
export const seat = (r: Room, key: string) => { const i = r.people.findIndex(p => p.key === key); if (!key || i < 0) throw new Refused(403, 'You’re not in this one.'); return i; };

function deal(r: Room, titles: Title[]) {
  const [a, b] = r.people, age = Math.min(a.age, b.age), lib: Library = {};
  for (const id of [...a.out, ...b.out]) lib[id] = {status: 'skip', at: 0, name: '', type: 'Movie', year: 0, poster: ''};
  const batch = coupleBatch(titles.filter(t => ageOk(t, age)), r.services, lib, a.prefs!, b.prefs!, r.shown, new Set([...a.old, ...b.old]));
  r.now = batch.picks.map(({title, label}) => { const s = coupleSide(title, a.prefs!, b.prefs!); return {id: title.id, label, side: s === 'a' ? 0 : s === 'b' ? 1 : 'both'}; });
  r.left = batch.left; r.round++; a.votes = {}; b.votes = {};
}
/** Answers, or new answers: with both in, three titles are dealt from the top. */
export function answer(r: Room, who: number, prefs: Prefs, titles: Title[]) {
  if (r.ended) throw new Refused(410, 'This one has ended.');
  r.people[who].prefs = prefs; r.v++;
  if (r.people.length === 2 && r.people.every(p => p.prefs)) { r.shown = []; deal(r, titles); }
}
/** A vote for an earlier round is a late tap: ignored, not an error. */
export function vote(r: Room, who: number, round: number, id: unknown, v: unknown) {
  if (r.ended || round !== r.round || outcome(r)) return;
  if (!r.now.some(d => d.id === id) || (v !== 'yes' && v !== 'maybe' && v !== 'no')) throw new Refused(400, 'That vote doesn’t look right.');
  r.people[who].votes[id as string] = v; r.v++;
}
/** Three more, once this round is decided. Both may tap it: the second tap finds a new round and does nothing. */
export function more(r: Room, round: number, titles: Title[]) {
  if (r.ended || round !== r.round || !outcome(r) || !r.left) return;
  r.shown.push(...r.now.map(d => d.id)); deal(r, titles); r.v++;
}
export function leave(r: Room) { r.ended = true; r.v++; }

const voted = (r: Room, p: Person) => r.now.length > 0 && r.now.every(d => p.votes[d.id]);
/** A shared Yes wins at once. Otherwise, with every vote in: a yes and a maybe, then two maybes. A No always counts. */
export function outcome(r: Room): Result | null {
  if (!r.now.length) return null;
  const [a, b] = r.people, find = (ok: (x?: Vote, y?: Vote) => boolean) => r.now.find(d => ok(a.votes[d.id], b.votes[d.id]))?.id;
  const yes = find((x, y) => x === 'yes' && y === 'yes'); if (yes) return {id: yes, kind: 'yes'};
  if (!voted(r, a) || !voted(r, b)) return null;
  const close = find((x, y) => (x === 'yes' && y === 'maybe') || (x === 'maybe' && y === 'yes')); if (close) return {id: close, kind: 'close'};
  const maybe = find((x, y) => x === 'maybe' && y === 'maybe'); return maybe ? {id: maybe, kind: 'maybe'} : {kind: 'none'};
}
export function view(r: Room, who: number): View {
  const me = r.people[who], them = r.people[1 - who];
  return {v: r.v, host: who === 0, joined: r.people.length > 1, ended: !!r.ended, services: r.services, mine: me.prefs ?? null, theirsIn: !!them?.prefs, round: r.round,
    picks: r.now.map(({id, label, side}) => ({id, label, side: side === 'both' ? 'both' : side === who ? 'me' : 'them'})), left: r.left, votes: me.votes, theyVoted: !!them && voted(r, them), result: outcome(r)};
}
