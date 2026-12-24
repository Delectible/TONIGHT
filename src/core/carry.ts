// A library as a link, to take it to another address or device. The part after # never reaches a server.
import {entry, known, type Saved} from './store';
import {isCode, type Code} from './where';
import {SERVICES, type Library, type Loves, type Status, type Title} from './types';

const STATUS: Status[] = ['saved', 'watched', 'skip', 'watching'];
export function pack(s: Saved, ours: ReadonlyMap<string, Title>): string {
  const l = Object.entries(s.library).map(([id, e]) => [id.replace(/^tmdb-/, ''), STATUS.indexOf(e.status), Math.round(e.at / 1000), ...(ours.has(id) ? e.season ? [e.season, e.episode ?? 1] : [] : [e.season ?? 0, e.episode ?? 0, [e.name, e.type, e.year, e.poster]])]);
  const short = (l: Loves) => Object.entries(l).map(([id, e]) => [id.replace(/^tmdb-/, ''), Math.round(e.at / 1000), ...(ours.has(id) ? [] : [[e.name, e.type, e.year, e.poster]])]), o = short(s.owns);
  return btoa(JSON.stringify([1, s.services.map(x => SERVICES.indexOf(x)), s.age, l, s.country, short(s.loves), ...(s.rent || o.length ? [s.rent ? 1 : 0] : []), ...(o.length ? [o] : [])])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export interface Brought { country: Code; services: string[]; age: number; library: Library; loves: Loves; owns: Loves; rent?: boolean; unknown: number }
/** A title that isn't in our list brings its own name and cover. */
function own(id: unknown, v: unknown): (Pick<Title, 'id' | 'name' | 'type' | 'year' | 'poster'>) | undefined {
  if (typeof id !== 'string' || !/^(movie|tv)-\d{1,9}$/.test(id) || !Array.isArray(v)) return undefined;
  const [name, , year, poster] = v; if (typeof name !== 'string' || !name || name.length > 200 || !whole(year, 2100) || typeof poster !== 'string' || !/^\/[\w-]+\.(jpg|png)$/.test(poster)) return undefined;
  return {id: 'tmdb-' + id, name, type: id.startsWith('tv') ? 'TV' : 'Movie', year, poster};
}
const whole = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= max;
/** Anyone can write such a link, so nothing in it is trusted: only titles, services and numbers that look right come through. */
export function unpack(text: string, byId: Map<string, Title>): Brought | null {
  try {
    const [v, services, age, list, country, hearts, rent, mine] = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
    if (v !== 1 || !Array.isArray(services) || !Array.isArray(list)) return null;
    const library: Library = {}; let unknown = 0;
    for (const row of list) {
      if (!Array.isArray(row)) return null;
      const [id, st, at, season, episode, extra] = row, t = byId.get('tmdb-' + id) ?? own(id, extra), status = STATUS[st];
      if (!t || !status) { unknown++; continue; }
      library[t.id] = {...entry(t, status), at: whole(at, Date.now() / 1000) ? at * 1000 : Date.now(), ...(t.type === 'TV' && whole(season, 9999) && whole(episode, 9999) ? {season, episode} : {})};
    }
    const read = (rows: unknown) => { const l: Loves = {}; for (const row of Array.isArray(rows) ? rows : []) {
      const [id, at, extra] = Array.isArray(row) ? row : [], t = byId.get('tmdb-' + id) ?? own(id, extra);
      if (t) l[t.id] = {...known(t), at: whole(at, Date.now() / 1000) ? at * 1000 : Date.now()}; else unknown++;
    } return l; };
    const loves = read(hearts), owns = read(mine);
    return {country: isCode(country) ? country : 'US', services: SERVICES.filter((_, i) => services.includes(i)), age: [0, 1, 2].includes(age) ? age : 3, library, loves, owns, ...(rent === 1 ? {rent: true} : {}), unknown};
  } catch { return null; }
}
/** What's here stays; for the same title the later mark counts, and the lower age limit. The country comes along only to a place where nothing was chosen yet. */
export function merge(s: Saved, b: Brought): Saved {
  const library = {...s.library};
  for (const [id, e] of Object.entries(b.library)) if (!library[id] || library[id].at < e.at) library[id] = e;
  const loves = {...b.loves, ...s.loves};
  for (const id of Object.keys(loves)) if (library[id]?.status === 'skip') { if (library[id].at > loves[id].at) delete loves[id]; else delete library[id]; }
  return {...s, loves, owns: {...b.owns, ...s.owns}, ...(!s.services.length && b.rent ? {rent: true} : {}), country: s.services.length ? s.country : b.country, library, services: SERVICES.filter(x => s.services.includes(x) || b.services.includes(x)), age: Math.min(s.age, b.age)};
}
