// "Like my favorites": which favorite a title comes closest to, and what they share. Pure; stays on the device. See docs/NOTES.md, Favorites.
import STORY from './story.json' with {type: 'json'};
import {makers, people} from './taste';
import type {Title} from './types';

/** What a story is about, in words we chose (story.json: ours, then TMDB's). Titles hold their numbers, so only ever add at the end. */
export const WORDS = Object.keys(STORY);
export interface Like { from: Title; score: number; shared: string[]; people: string[]; genres: string[] }
/** Enough in common to say so on a card: a genre alone never is. */
const ENOUGH = 7, LITTLE = 2;

/** How telling each story word is: a rare thing in common says more than a common one. */
function weigh(titles: Title[]) {
  const often = new Map<number, number>(); for (const t of titles) for (const w of t.words ?? []) often.set(w, (often.get(w) ?? 0) + 1);
  return (w: number) => Math.log(titles.length / (often.get(w) ?? 1));
}
/** `loose`, for what lies between two favorites: anything they share counts, a genre too, and Romance says more than Drama. */
export function likeness(titles: Title[], loved: Title[], loose = false) {
  const worth = weigh(titles), all = (t: Title) => Math.sqrt((t.words ?? []).reduce((n, w) => n + worth(w) ** 2, 40));
  const usual = new Map<string, number>(); if (loose) for (const t of titles) for (const g of t.genres) usual.set(g, (usual.get(g) ?? 0) + 1);
  const telling = (g: string) => Math.log(titles.length / (usual.get(g) ?? 1));
  const favorites = loved.map(t => ({t, words: new Set(t.words), people: new Set(people(t)), all: all(t)}));
  const one = (t: Title, f: (typeof favorites)[number], cast: string[], size: number): Like | null => {
    const same = (t.words ?? []).filter(w => f.words.has(w)).sort((a, b) => worth(b) - worth(a)), who = cast.filter(p => f.people.has(p));
    const words = same.reduce((n, w) => n + worth(w) ** 2, 0) / (size * f.all) * 22, names = Math.min(8, who.reduce((n, p) => n + (makers(t).includes(p) && makers(f.t).includes(p) ? 5 : 2.5), 0));
    const both = t.genres.filter(g => f.t.genres.includes(g)).sort((a, b) => telling(b) - telling(a)), genres = both.length / new Set([...t.genres, ...f.t.genres]).size;
    if (loose ? !same.length && !names && !genres : (!same.length && !names) || !genres) return null;
    const score = words + names + (loose ? Math.min(6, both.reduce((n, g) => n + telling(g) * 2, 0)) : genres * 5) + (t.type === f.t.type ? 1 : 0) - Math.min(2, Math.abs(t.year - f.t.year) / 15) - (same.length + who.length < 2 ? 1.5 : 0);
    return score >= (loose ? LITTLE : ENOUGH) ? {from: f.t, score, shared: same.slice(0, 3).map(w => WORDS[w]), people: who.slice(0, 2), genres: both.slice(0, 2)} : null;
  };
  /** The closest favorites, best first. */
  return (t: Title): Like[] => { const cast = people(t), size = all(t); return favorites.flatMap(f => f.t.id === t.id ? [] : one(t, f, cast, size) ?? []).sort((a, b) => b.score - a.score || a.from.id.localeCompare(b.from.id)); };
}

/** One title and everything that shares something with it. */
export interface Near { from: Title; to: Map<string, Like> }
const made = new WeakMap<Title[], Map<string, Near>>();
export function nearTo(titles: Title[], id?: string): Near | undefined {
  const from = id && titles.find(t => t.id === id); if (!from) return undefined;
  const known = made.get(titles) ?? new Map<string, Near>(); made.set(titles, known);
  let near = known.get(from.id);
  if (!near) { const like = likeness(titles, [from], true); near = {from, to: new Map(titles.flatMap(t => { const l = like(t)[0]; return l ? [[t.id, l] as const] : []; }))}; if (known.size > 7) known.delete(known.keys().next().value!); known.set(from.id, near); }
  return near;
}
/** What someone may have liked about a title: its story, the most telling first, and its people. */
export interface Piece { key: string; label: string; in: (t: Title) => boolean }
export function pieces(titles: Title[], t: Title): Piece[] {
  const worth = weigh(titles), has = (x: Title, p: string) => x.actors.includes(p) || x.directors.includes(p) || x.producers.includes(p);
  return [...[...t.words ?? []].sort((a, b) => worth(b) - worth(a)).slice(0, 8).map(w => ({key: 'w' + w, label: WORDS[w], in: (x: Title) => !!x.words?.includes(w)})),
    ...[...new Set([...makers(t), ...t.actors.slice(0, 3)])].map(p => ({key: p, label: p, in: (x: Title) => has(x, p)}))].filter(p => titles.some(x => x.id !== t.id && p.in(x)));
}
