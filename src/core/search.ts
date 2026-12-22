// Finds titles by name and people by what they did. Works on the catalog on the device.
import type {Title} from './types';

export type Role = 'actor' | 'director' | 'producer';
export interface PersonHit { name: string; credits: {title: Title; roles: Role[]}[] }
export interface Results { titles: Title[]; people: PersonHit[]; role: Role | null }

export const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/ø/g, 'o').replace(/[^a-z0-9]+/g, ' ').trim();

export function parse(input: string): {text: string; role: Role | null} {
  const m = input.trim().match(/^(actors?|actress(?:es)?|starring|directors?|directed by|producers?|produced by)\s*(?::|-|\s)\s*(.+)$/i);
  if (!m) return {text: input.trim(), role: null};
  return {text: m[2], role: /^(act|star)/i.test(m[1]) ? 'actor' : /^dir/i.test(m[1]) ? 'director' : 'producer'};
}
/** Every word typed must start a word of the name: "nolan" finds Christopher Nolan, "up" doesn't find Superstore. */
function hit(name: string, words: string[]) { const w = plain(name).split(' '); return words.every(q => w.some(x => x.startsWith(q))); }

const LIST: Record<Role, 'actors' | 'directors' | 'producers'> = {actor: 'actors', director: 'directors', producer: 'producers'};

export function search(all: Title[], input: string): Results {
  const {text, role} = parse(input), q = plain(text), words = q.split(' ').filter(Boolean);
  if (!words.length) return {titles: [], people: [], role: null};
  const near = (t: Title) => { const n = plain(t.name); return n === q || n === 'the ' + q ? 2 : n.startsWith(q) || n.startsWith('the ' + q) ? 1 : 0; };
  // The whole text can be a title too ("The Producers"), so a role word never hides one.
  const typed = plain(input).split(' ').filter(Boolean);
  const titles = all.filter(t => hit(t.name, typed)).sort((a, b) => near(b) - near(a) || b.votes - a.votes).slice(0, 12);
  const people = new Map<string, PersonHit>();
  if (q.length >= 3) for (const t of all) for (const r of role ? [role] : (['actor', 'director', 'producer'] as Role[])) for (const name of t[LIST[r]]) {
    if (!hit(name, words)) continue;
    const p = people.get(name) ?? {name, credits: []}; people.set(name, p);
    const c = p.credits.find(c => c.title.id === t.id);
    if (c) c.roles.push(r); else p.credits.push({title: t, roles: [r]});
  }
  const weight = (p: PersonHit) => (plain(p.name) === q ? 1e9 : 0) + p.credits.reduce((n, c) => n + c.title.votes, 0);
  const list = [...people.values()].sort((a, b) => weight(b) - weight(a)).slice(0, 5);
  for (const p of list) p.credits.sort((a, b) => b.title.votes - a.title.votes);
  return {titles, people: list, role};
}
