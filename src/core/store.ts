// What this browser remembers. Carries over services and history from the v0.3 to v0.7 prototypes.
import {SERVICES, type Library, type Prefs, type Status, type Title} from './types';

const KEY = 'tonight_v1', SESSION = 'tonight_session';
export interface Saved { services: string[]; library: Library }
/** A card as it was dealt. */
export interface Dealt { id: string; label: string; reason: string; shared: boolean }
export interface Session { mode: 'solo' | 'couple'; a: Prefs; b: Prefs; shown: string[]; now: Dealt[] }

const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
export function read(area: () => Storage, key: string) { try { return parse(area().getItem(key)); } catch { return null; } }
/** False when the browser refuses (private mode, storage full), so the app can say so. */
function write(area: () => Storage, key: string, v: unknown) { try { area().setItem(key, JSON.stringify(v)); return true; } catch { return false; } }
const local = () => localStorage, session = () => sessionStorage;

const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
export function load(titles: Title[]): Saved {
  const v = read(local, KEY);
  if (v) return {services: strings(v.services).filter(s => (SERVICES as readonly string[]).includes(s)), library: v.library && typeof v.library === 'object' ? v.library : {}};
  return migrate(titles, read(local, 'tonight_v03_services') ?? read(local, 'tonight_v02_services'), read(local, 'tonight_v03_history') ?? read(local, 'tonight_v02_history'));
}
export function migrate(titles: Title[], oldServices: unknown, oldHistory: unknown): Saved {
  const renamed: Record<string, string> = {Max: 'HBO Max', 'Apple TV+': 'Apple TV'};
  const services = strings(oldServices).map(s => renamed[s] ?? s).filter(s => (SERVICES as readonly string[]).includes(s));
  const library: Library = {};
  for (const [id, status] of Object.entries((oldHistory ?? {}) as Record<string, unknown>)) {
    const t = titles.find(t => t.legacyId === id || t.id === id);
    if (t && (status === 'saved' || status === 'watched' || status === 'skip')) library[t.id] = entry(t, status);
  }
  return {services, library};
}
export const entry = (t: Pick<Title, 'name' | 'type' | 'year' | 'poster' | 'posterAlt'>, status: Status) => ({status, at: Date.now(), name: t.name, type: t.type, year: t.year, poster: t.poster, ...(t.posterAlt ? {posterAlt: t.posterAlt} : {})});
export const save = (s: Saved) => write(local, KEY, s);
export const loadSession = (): Session | null => { const s = read(session, SESSION); return s && s.a && s.b && Array.isArray(s.shown) && Array.isArray(s.now) ? s : null; };
export const saveSession = (s: Session) => write(session, SESSION, s);
