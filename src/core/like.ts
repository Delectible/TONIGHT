// "Like my favorites": which favorite a title comes closest to, and what they share. Pure; stays on the device. See docs/NOTES.md, Favorites.
import STORY from './story.json' with {type: 'json'};
import {makers, people} from './taste';
import type {Title} from './types';

/** What a story is about, in words we chose (story.json: ours, then TMDB's). Titles hold their numbers, so only ever add at the end. */
export const WORDS = Object.keys(STORY);
export interface Like { from: Title; score: number; shared: string[]; people: string[] }
/** Enough in common to say so on a card: a genre alone never is. */
const ENOUGH = 7;

export function likeness(titles: Title[], loved: Title[]) {
  const often = new Map<number, number>(); for (const t of titles) for (const w of t.words ?? []) often.set(w, (often.get(w) ?? 0) + 1);
  // A rare thing in common says more than a common one.
  const worth = (w: number) => Math.log(titles.length / (often.get(w) ?? 1)), all = (t: Title) => Math.sqrt((t.words ?? []).reduce((n, w) => n + worth(w) ** 2, 40));
  const favorites = loved.map(t => ({t, words: new Set(t.words), people: new Set(people(t)), all: all(t)}));
  const one = (t: Title, f: (typeof favorites)[number], cast: string[], size: number): Like | null => {
    const same = (t.words ?? []).filter(w => f.words.has(w)).sort((a, b) => worth(b) - worth(a)), who = cast.filter(p => f.people.has(p));
    const words = same.reduce((n, w) => n + worth(w) ** 2, 0) / (size * f.all) * 22, names = Math.min(8, who.reduce((n, p) => n + (makers(t).includes(p) && makers(f.t).includes(p) ? 5 : 2.5), 0));
    const genres = t.genres.filter(g => f.t.genres.includes(g)).length / new Set([...t.genres, ...f.t.genres]).size;
    if ((!same.length && !names) || !genres) return null;
    const score = words + names + genres * 5 + (t.type === f.t.type ? 1 : 0) - Math.min(2, Math.abs(t.year - f.t.year) / 15) - (same.length + who.length < 2 ? 1.5 : 0);
    return score >= ENOUGH ? {from: f.t, score, shared: same.slice(0, 3).map(w => WORDS[w]), people: who.slice(0, 2)} : null;
  };
  /** The closest favorites, best first. */
  return (t: Title): Like[] => { const cast = people(t), size = all(t); return favorites.flatMap(f => f.t.id === t.id ? [] : one(t, f, cast, size) ?? []).sort((a, b) => b.score - a.score || a.from.id.localeCompare(b.from.id)); };
}
