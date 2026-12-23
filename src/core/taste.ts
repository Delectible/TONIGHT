// What someone's library says about their taste. Pure; stays on the device. It only nudges the order in Just Me:
// a mood match (36) and the filters always weigh more. See docs/NOTES.md, Taste.
import type {Library, Status, Title} from './types';

const WEIGHT: Record<Status, number> = {saved: 1, watching: 1, watched: 0.5, skip: -1};
const DID: Partial<Record<Status, string>> = {saved: 'which you saved', watching: 'which you’re watching', watched: 'which you watched'};
export interface Taste { nudge: (t: Title) => number; why: (t: Title, asked: string[]) => string }
const clamp = (n: number, m: number) => Math.max(-m, Math.min(m, n));
/** The names that make a title what it is: who made it, and the leads. */
export const makers = (t: Title) => t.type === 'TV' ? t.producers.slice(0, 2) : t.directors.slice(0, 2);
export const people = (t: Title) => [...new Set([...makers(t), ...t.actors.slice(0, 4)])];

export function taste(titles: Title[], lib: Library, loved: Title[] = []): Taste | null {
  const hearts = new Set(loved.map(t => t.id)), marked = [...loved, ...titles.filter(t => !hearts.has(t.id) && lib[t.id] && lib[t.id].status in WEIGHT)], w = (t: Title) => hearts.has(t.id) ? 2 : WEIGHT[lib[t.id].status];
  if (marked.length < 3) return null; // too little to go on
  const sum = marked.reduce((n, t) => n + Math.abs(w(t)), 5), genres = new Map<string, number>(), often = new Map<string, number>();
  for (const g of new Set(marked.flatMap(t => t.genres))) {
    // Against how common the genre is anyway, or everyone would seem to love drama.
    const usual = titles.filter(t => t.genres.includes(g)).length / titles.length;
    genres.set(g, marked.reduce((n, t) => n + w(t) * ((t.genres.includes(g) ? 1 : 0) - usual), 0) / sum);
    often.set(g, marked.filter(t => w(t) > 0 && t.genres.includes(g)).length);
  }
  const known = new Map<string, Title[]>();
  for (const t of marked) for (const p of people(t)) known.set(p, [...known.get(p) ?? [], t]);
  // A title says nothing about itself.
  const others = (p: string, t: Title) => (known.get(p) ?? []).filter(x => x.id !== t.id), pull = (p: string, t: Title) => clamp(others(p, t).reduce((n, x) => n + w(x), 0), 1);
  return {
    nudge: t => clamp(t.genres.reduce((n, g) => n + (genres.get(g) ?? 0), 0) * 24, 12) + clamp(people(t).reduce((n, p) => n + pull(p, t), 0) * 5, 8),
    why: (t, asked) => {
      for (const p of people(t)) if (pull(p, t) > 0) {
        const from = others(p, t).find(x => w(x) > 0)!;
        return `${makers(t).includes(p) ? (t.type === 'TV' ? 'From' : 'By') : 'With'} ${p}, as in ${from.name}, ${hearts.has(from.id) ? 'which you love' : DID[lib[from.id].status]}.`;
      }
      const g = t.genres.filter(g => !asked.includes(g) && (genres.get(g) ?? 0) >= 0.15 && often.get(g)! >= 3).sort((a, b) => genres.get(b)! - genres.get(a)!)[0];
      return g ? `You often go for ${g}.` : '';
    },
  };
}
