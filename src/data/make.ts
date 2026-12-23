// Turns the stored list into the list as it is in one country. The page and the server (site/room.js) each bring their own copy.
import {SERVICES, isCode, pageOn, type Code} from '../core/where';
import type {Title} from '../core/types';

/** As stored: where it is per country ("subs|free elsewhere|rent|buy", in numbers), and the pages we know. */
type Stored = Omit<Title, 'subs' | 'free' | 'rent' | 'buy' | 'links'> & {on: Partial<Record<Code, string>>; pages?: Record<string, string>};
const pick = (s: string, names: readonly string[]) => s ? s.split(',').map(i => names[+i]) : [];
function inCountry(t: Stored, c: Code, shops: string[]): Title {
  const [subs = '', free = '', rent = '', buy = ''] = (t.on[c] ?? '').split('|'), mine = pick(subs, SERVICES), links: Record<string, string> = {};
  for (const s of mine) { const url = pageOn(s, t.pages?.[s], c); if (url) links[s] = url; }
  return {...t, subs: mine, free: pick(free, shops), rent: pick(rent, shops), buy: pick(buy === '=' ? rent : buy, shops), links};
}
interface Region { titles: Title[]; byId: Map<string, Title> }
/** The whole list as it is in one country. Worked out once, when first asked for. */
export function regions(raw: {titles: unknown; shops: string[]}) {
  const made: Partial<Record<Code, Region>> = {};
  return (c: Code): Region => made[c] ??= (titles => ({titles, byId: new Map(titles.map(t => [t.id, t]))}))((raw.titles as Stored[]).map(t => inCountry(t, c, raw.shops)));
}
interface List { checked: string; shops: string[]; titles: Stored[] }
export interface News { base: string; checked: string; shops: string[]; on: Record<string, Stored['on']>; added: Stored[] }
/** The list with what changed since the release: where titles are now, and new ones at the end (groups count by place). */
export function freshen<T extends List>(list: T, news: News | null, base = news?.base): T {
  if (!news?.base || news.base !== base) return list;
  return {...list, checked: news.checked, shops: news.shops, titles: [...list.titles.map(t => { const on = news.on[t.id.slice(5)]; return on ? {...t, on} : t; }), ...news.added]};
}
/** A short name for a text, to tell one list from another. */
export function stamp(s: string) { let sum = 2166136261; for (let i = 0; i < s.length; i++) sum = Math.imul(sum ^ s.charCodeAt(i), 16777619); return s.length.toString(36) + (sum >>> 0).toString(36); }
/** The other countries where a title is on one of the services. */
export const elsewhere = (t: Title, c: Code) => Object.entries((t as unknown as Stored).on ?? {}).filter(([k, v]) => k !== c && v[0] !== '|').map(([k]) => k).filter(isCode);
