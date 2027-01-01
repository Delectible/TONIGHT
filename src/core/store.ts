// What this browser remembers. Carries over services and history from the v0.3 to v0.7 prototypes.
import {guess, isCode, type Code} from './where';
import type {Nots} from './evening';
import type {Item, Snap} from './shelf';
import {SERVICES, asPrefs, type Known, type Library, type Loves, type Prefs, type Status, type Title} from './types';

const KEY = 'tonight_v1', SESSION = 'tonight_session';
/** `services` holds every one ever chosen; what counts are the ones in `country`. */
export interface Saved { country: Code; services: string[]; library: Library; loves: Loves; /** On disc, or bought. */ owns: Loves; age: number; /** Offer some titles to rent as well. */ rent?: boolean; offered: Offered; opened?: Opened; /** The answers picks were last asked for with. */ last?: Last; /** Together on two phones: each at their own home. */ apart?: boolean; /** Next films that were waved away. */ later?: string[]; /** Where saved titles were at the last look, and what changed. */ snap?: Snap; news?: Item[] }
export interface Last { mode: 'solo' | 'couple'; a: Prefs; b: Prefs }
/** The last title opened on a service, to ask about on another evening. */
export type Opened = Known & {id: string; night: number};
/** What was offered: tonight, and on the evenings before (title id to evening). */
export interface Offered { night: number; tonight: string[]; before: Record<string, number> }
/** A card as it was dealt. */
export interface Dealt { id: string; label: string; reason: string; shared: boolean }
export interface Session { mode: 'solo' | 'couple'; a: Prefs; b: Prefs; shown: string[]; now: Dealt[]; /** Together: once nothing fits both, titles for one of you, in turns. Only after you say so. */ turns?: boolean; /** The evening of the last deal, and what was turned down in it. */ night?: number; nots?: Nots; /** Turned down tonight, by name. */ no?: string[]; /** When this one began. */ since?: number; /** One title, because choosing didn't work. */ one?: string }

const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
export function read(area: () => Storage, key: string) { try { return parse(area().getItem(key)); } catch { return null; } }
/** False when the browser refuses (private mode, storage full), so the app can say so. */
function write(area: () => Storage, key: string, v: unknown) { try { area().setItem(key, JSON.stringify(v)); return true; } catch { return false; } }
const local = () => localStorage, session = () => sessionStorage;
/** Small things for this tab only, until it closes. */
export const remembered = (k: string): string | null => read(session, 'tonight_' + k), remember = (k: string, v: string) => { write(session, 'tonight_' + k, v); };

const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
export function load(titles: Title[]): Saved {
  const v = read(local, KEY);
  // Before 0.13 everything was about the US.
  if (v) return {country: isCode(v.country) ? v.country : strings(v.services).length ? 'US' : guess(), services: strings(v.services).filter(s => SERVICES.includes(s)), library: v.library && typeof v.library === 'object' ? v.library : {}, loves: v.loves && typeof v.loves === 'object' ? v.loves : {}, owns: v.owns && typeof v.owns === 'object' ? v.owns : {}, ...(typeof v.opened?.id === 'string' && Number.isInteger(v.opened.night) ? {opened: v.opened} : {}),
    ...((v.last?.mode === 'solo' || v.last?.mode === 'couple') && v.last.a && v.last.b ? {last: {mode: v.last.mode, a: asPrefs(v.last.a), b: asPrefs(v.last.b)}} : {}),
    ...(v.rent === true ? {rent: true} : {}), ...(v.apart === true ? {apart: true} : {}), ...(Array.isArray(v.later) ? {later: strings(v.later)} : {}), ...(isCode(v.snap?.in) && v.snap.on && v.snap.seasons ? {snap: v.snap} : {}), ...(Array.isArray(v.news) ? {news: v.news.filter((n: any) => typeof n?.id === 'string' && ['here', 'gone', 'season'].includes(n.kind) && n.at > 0)} : {}), age: [0, 1, 2].includes(v.age) ? v.age : 3, offered: v.offered && Array.isArray(v.offered.tonight) && v.offered.before ? v.offered : none()};
  return migrate(titles, read(local, 'tonight_v03_services') ?? read(local, 'tonight_v02_services'), read(local, 'tonight_v03_history') ?? read(local, 'tonight_v02_history'));
}
export function migrate(titles: Title[], oldServices: unknown, oldHistory: unknown): Saved {
  const renamed: Record<string, string> = {Max: 'HBO Max', 'Apple TV+': 'Apple TV'};
  const services = strings(oldServices).map(s => renamed[s] ?? s).filter(s => SERVICES.includes(s));
  const library: Library = {};
  for (const [id, status] of Object.entries((oldHistory ?? {}) as Record<string, unknown>)) {
    const t = titles.find(t => t.legacyId === id || t.id === id);
    if (t && (status === 'saved' || status === 'watched' || status === 'skip')) library[t.id] = entry(t, status);
  }
  return {country: services.length ? 'US' : guess(), services, library, loves: {}, owns: {}, age: 3, offered: none()};
}
const none = (): Offered => ({night: 0, tonight: [], before: {}});
/** An evening runs until 5 in the morning, local time. */
export const nightOf = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000 - 5 * 3_600_000) / 86_400_000);
/** Turns the page when a new evening starts; forgets after two weeks. */
export function tonight(o: Offered, night = nightOf()): Offered {
  if (o.night === night) return o;
  const before = Object.fromEntries(Object.entries({...o.before, ...Object.fromEntries(o.tonight.map(id => [id, o.night]))}).filter(([, n]) => night - n <= 14));
  return {night, tonight: [], before};
}
export const offer = (o: Offered, ids: string[], night?: number): Offered => { const n = tonight(o, night); return {...n, tonight: [...new Set([...n.tonight, ...ids])]}; };
export const known = (t: Known): Known => ({name: t.name, type: t.type, year: t.year, poster: t.poster, ...(t.posterAlt ? {posterAlt: t.posterAlt} : {})});
export const entry = (t: Known, status: Status) => ({status, at: Date.now(), ...known(t)});
/** A heart, or no heart. You can't love what you turned down: the last tap counts. */
export function heart(s: Saved, t: Known & {id: string}): Saved {
  const loves = {...s.loves}, library = {...s.library};
  if (loves[t.id]) delete loves[t.id]; else { loves[t.id] = {...known(t), at: Date.now()}; if (library[t.id]?.status === 'skip') delete library[t.id]; }
  return {...s, loves, library};
}
export function own(s: Saved, t: Known & {id: string}): Saved {
  const owns = {...s.owns}; if (owns[t.id]) delete owns[t.id]; else owns[t.id] = {...known(t), at: Date.now()};
  return {...s, owns};
}
/** What to ask about on Home: opened on an earlier evening this week, and nothing said about it since. */
export function askAbout(s: Saved, night = nightOf()): Opened | null {
  const o = s.opened, st = o && s.library[o.id]?.status;
  return o && o.night < night && night - o.night <= 7 && !s.loves[o.id] && (!st || st === 'saved') ? o : null;
}
export const save = (s: Saved) => write(local, KEY, s);
export const loadSession = (): Session | null => { const s = read(session, SESSION); return s && s.a && s.b && Array.isArray(s.shown) && Array.isArray(s.now) ? {...s, a: asPrefs(s.a), b: asPrefs(s.b), ...(s.night === nightOf() ? {} : {nots: undefined})} : null; };
export const saveSession = (s: Session) => write(session, SESSION, s);
