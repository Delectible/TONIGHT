// What a library is good for on Home and Services: the next film, news about saved titles, what each service holds. Pure.
import type {Code} from './where';
import type {Library, Title} from './types';

const DAY = 86_400_000;
/** The next film after the one watched last in its series. Only for what was watched lately, at most two, none that was turned down or put off. */
export function nextFilms(series: string[][], byId: ReadonlyMap<string, Title>, lib: Library, later: string[] = [], now = Date.now()): {from: Title; t: Title}[] {
  const out: {from: Title; t: Title}[] = [], done = new Set<string[]>();
  for (const [id] of Object.entries(lib).filter(([, e]) => e.status === 'watched' && e.type === 'Movie' && now - e.at < 60 * DAY).sort((a, b) => b[1].at - a[1].at)) {
    // Iron Man is in Iron Man's own series before it's in a bigger one.
    const mine = series.filter(s => s.includes(id)).sort((a, b) => a.length - b.length)[0]; if (!mine || done.has(mine)) continue; done.add(mine);
    const films = mine.flatMap(x => byId.get(x) ?? []).sort((a, b) => a.year - b.year), last = films.map(t => lib[t.id]?.status === 'watched').lastIndexOf(true), t = films[last + 1], st = t && lib[t.id]?.status;
    if (t && (!st || st === 'saved') && !later.includes(t.id)) out.push({from: films[last], t}); if (out.length === 2) break;
  }
  return out;
}

/** Where saved titles were the last time this browser looked, and how many seasons watched series had. */
export interface Snap { in: Code; on: Record<string, string[]>; seasons: Record<string, number> }
export interface Item { id: string; kind: 'here' | 'gone' | 'season'; /** Which service. */ on?: string; season?: number; at: number }
const lastSeason = (t: Title) => t.seasons?.at(-1)?.[0] ?? 0;
export function snap(c: Code, byId: ReadonlyMap<string, Title>, lib: Library): Snap {
  const s: Snap = {in: c, on: {}, seasons: {}};
  for (const [id, e] of Object.entries(lib)) { const t = byId.get(id); if (!t) continue; if (e.status === 'saved') s.on[id] = t.subs; else if (e.status === 'watched' && t.type === 'TV') s.seasons[id] = lastSeason(t); }
  return s;
}
/** What changed since, as far as it matters to someone with these services. */
export function changes(was: Snap, is: Snap, services: string[], now = Date.now()): Item[] {
  if (was.in !== is.in) return [];
  const here = (l: string[]) => l.find(s => services.includes(s)), out: Item[] = [];
  for (const [id, on] of Object.entries(is.on)) { if (!was.on[id]) continue; const a = here(was.on[id]), b = here(on); if (!a && b) out.push({id, kind: 'here', on: b, at: now}); else if (a && !b) out.push({id, kind: 'gone', on: a, at: now}); }
  for (const [id, n] of Object.entries(is.seasons)) if (was.seasons[id] && n > was.seasons[id]) out.push({id, kind: 'season', season: n, at: now});
  return out;
}
/** News that still means something: the title is still saved or watched, and it's no older than three weeks. The newest about a title counts. */
export function current(news: Item[], lib: Library, now = Date.now()) {
  const seen = new Set<string>(); return [...news].sort((a, b) => b.at - a.at).filter(n => now - n.at < 21 * DAY && lib[n.id]?.status === (n.kind === 'season' ? 'watched' : 'saved') && !seen.has(n.id) && !!seen.add(n.id));
}

/** Per service: how many saved titles it has, and how many none of your other services has. And the one you don't have that would add the most. */
export function holds(byId: ReadonlyMap<string, Title>, lib: Library, mine: string[], all: string[]) {
  const saved = Object.entries(lib).filter(([, e]) => e.status === 'saved').flatMap(([id]) => byId.get(id) ?? []), of: Record<string, {n: number; only: number}> = {};
  for (const s of all) { const l = saved.filter(t => t.subs.includes(s)); of[s] = {n: l.length, only: l.filter(t => !t.subs.some(x => x !== s && mine.includes(x))).length}; }
  const missing = all.filter(s => !mine.includes(s) && of[s].only > 0).sort((a, b) => of[b].only - of[a].only)[0];
  return {saved: saved.length, of, missing: missing ? {name: missing, only: of[missing].only} : null};
}
