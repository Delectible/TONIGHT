// A list from Letterboxd or IMDb: the files those sites let you download. Read on the phone, nothing is sent anywhere. Pure.
import {plain} from './search';
import {known, entry} from './store';
import type {Library, Loves, Title} from './types';

export type Mark = 'saved' | 'watched' | 'loved';
export interface Row { name: string; year: number; mark: Mark; type?: 'Movie' | 'TV'; at?: number }
/** Commas and line breaks inside quotes belong to the text; two quotes are one. */
export function csv(text: string): string[][] {
  const rows: string[][] = [[]]; let cell = '', quoted = false; const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true; else if (c === ',') { rows.at(-1)!.push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]); } else if (c !== '\r') cell += c; }
  rows.at(-1)!.push(cell); return rows.filter(r => r.length > 1 || r[0]);
}
/** Which of the files in Letterboxd's download are about you and films: not your lists, comments or deleted entries. */
export const wanted = (path: string) => !/^(deleted|orphaned|lists)\//i.test(path) && /^(?:[^/]*\/)?(?:watchlist|watched|ratings|diary|likes\/films)\.csv$/i.test(path);
/** What one file holds, by its headings; Letterboxd's watchlist, watched and likes look the same inside, so there the name decides. Null: not one we know. */
export function rows(path: string, text: string): Row[] | null {
  const [head, ...body] = csv(text), at = (...names: string[]) => names.map(n => head?.findIndex(h => h.trim().toLowerCase() === n) ?? -1).find(i => i >= 0) ?? -1;
  const name = at('name', 'title'), year = at('year'), date = at('watched date', 'date rated', 'date', 'created', 'modified'), kind = at('title type'), rated = at('your rating'); if (name < 0 || year < 0) return null;
  const imdb = at('const') >= 0, file = path.toLowerCase(), mark: Mark = /likes|liked/.test(file) ? 'loved' : at('watched date') >= 0 || at('rating') >= 0 || /watched|diary|rating|review/.test(file) ? 'watched' : 'saved';
  return body.flatMap((r): Row[] => {
    const n = (r[name] ?? '').trim(), y = parseInt(r[year], 10); if (!n || !(y > 1870)) return [];
    const k = kind < 0 ? '' : r[kind].toLowerCase().replace(/[^a-z]/g, ''); if (/episode|game|podcast|musicvideo/.test(k)) return [];
    const when = Date.parse(r[date] ?? '');
    return [{name: n, year: y, mark: imdb ? (r[rated] ?? '').trim() ? 'watched' : 'saved' : mark, ...(k ? {type: /^tv(mini)?series$/.test(k) ? 'TV' as const : 'Movie' as const} : {}), ...(when > 0 ? {at: when} : {})}];
  });
}
/** Matched by name and year, one year off allowed: sites count a first showing differently. What's marked here already stays as it is. */
export function match(list: Row[], titles: Title[], lib: Library, loves: Loves, now = Date.now()) {
  const by = new Map<string, Title[]>(); for (const t of titles) for (const n of new Set([t.name, ...(t.aka ?? [])].map(plain))) { const l = by.get(n); if (l) l.push(t); else by.set(n, [t]); }
  const find = (r: Row) => (by.get(plain(r.name)) ?? []).filter(t => Math.abs(t.year - r.year) <= 1 && (!r.type || t.type === r.type)).sort((a, b) => Math.abs(a.year - r.year) - Math.abs(b.year - r.year) || +(plain(b.name) === plain(r.name)) - +(plain(a.name) === plain(r.name)) || b.votes - a.votes)[0];
  const library: Library = {}, hearts: Loves = {}, missing = new Map<string, Row>(), kept = new Set<string>();
  // An old date, so nothing here counts as seen last night.
  for (const r of [...list].sort((a, b) => +(a.mark === 'saved') - +(b.mark === 'saved'))) {
    const t = find(r), at = Math.min(r.at ?? now, now - 90 * 86_400_000); if (!t) { missing.set(`${plain(r.name)} ${r.year}`, r); continue; }
    if (r.mark === 'loved') { if (!loves[t.id] && lib[t.id]?.status !== 'skip') hearts[t.id] = {...known(t), at}; continue; }
    if (lib[t.id]) kept.add(t.id); else if (!library[t.id]) library[t.id] = {...entry(t, r.mark), at};
  }
  return {library, loves: hearts, missing: [...missing.values()], kept: kept.size};
}
