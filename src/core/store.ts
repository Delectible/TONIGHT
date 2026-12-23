// What this browser remembers. Carries over services and history from the v0.3 to v0.7 prototypes.
import {guess, isCode, type Code} from './where';
import {SERVICES, asPrefs, type Library, type Prefs, type Status, type Title} from './types';

const KEY = 'tonight_v1', SESSION = 'tonight_session';
/** `services` holds every one ever chosen; what counts are the ones in `country`. */
export interface Saved { country: Code; services: string[]; library: Library; age: number; offered: Offered }
/** What was offered: tonight, and on the evenings before (title id to evening). */
export interface Offered { night: number; tonight: string[]; before: Record<string, number> }
/** A card as it was dealt. */
export interface Dealt { id: string; label: string; reason: string; shared: boolean }
export interface Session { mode: 'solo' | 'couple'; a: Prefs; b: Prefs; shown: string[]; now: Dealt[]; /** Together: once nothing fits both, titles for one of you, in turns. Only after you say so. */ turns?: boolean }

const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
export function read(area: () => Storage, key: string) { try { return parse(area().getItem(key)); } catch { return null; } }
/** False when the browser refuses (private mode, storage full), so the app can say so. */
function write(area: () => Storage, key: string, v: unknown) { try { area().setItem(key, JSON.stringify(v)); return true; } catch { return false; } }
const local = () => localStorage, session = () => sessionStorage;

const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
export function load(titles: Title[]): Saved {
  const v = read(local, KEY);
  // Before 0.13 everything was about the US.
  if (v) return {country: isCode(v.country) ? v.country : strings(v.services).length ? 'US' : guess(), services: strings(v.services).filter(s => SERVICES.includes(s)), library: v.library && typeof v.library === 'object' ? v.library : {},
    age: [0, 1, 2].includes(v.age) ? v.age : 3, offered: v.offered && Array.isArray(v.offered.tonight) && v.offered.before ? v.offered : none()};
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
  return {country: services.length ? 'US' : guess(), services, library, age: 3, offered: none()};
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
export const entry = (t: Pick<Title, 'name' | 'type' | 'year' | 'poster' | 'posterAlt'>, status: Status) => ({status, at: Date.now(), name: t.name, type: t.type, year: t.year, poster: t.poster, ...(t.posterAlt ? {posterAlt: t.posterAlt} : {})});
export const save = (s: Saved) => write(local, KEY, s);
export const loadSession = (): Session | null => { const s = read(session, SESSION); return s && s.a && s.b && Array.isArray(s.shown) && Array.isArray(s.now) ? {...s, a: asPrefs(s.a), b: asPrefs(s.b)} : null; };
export const saveSession = (s: Session) => write(session, SESSION, s);
