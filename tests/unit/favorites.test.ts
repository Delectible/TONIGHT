import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {merge, pack, unpack} from '../../src/core/carry';
import {coupleBatch, soloBatch, soloPool} from '../../src/core/engine';
import {WORDS, likeness} from '../../src/core/like';
import STORY from '../../src/core/story.json';
import {prefsFrom} from '../../src/core/room';
import {askAbout, entry, heart, type Saved} from '../../src/core/store';
import {taste} from '../../src/core/taste';
import {FAVORITES, SERVICES, defaultPrefs, type Library, type Title} from '../../src/core/types';

const ALL = [...SERVICES] as string[], named = (n: string) => TITLES.find(t => t.name === n)!, some = (...n: string[]) => n.map(named);
const p = {...defaultPrefs(), mood: FAVORITES}, loved = some('Knives Out', 'Superbad', 'Spirited Away', 'The Bear');
const none = {night: 0, tonight: [], before: {}}, blank = (): Saved => ({country: 'US', services: [], library: {}, loves: {}, owns: {}, age: 3, offered: none});
const has = (t: Title, w: string) => t.words!.includes(WORDS.indexOf(w));

describe('like my favorites', () => {
  it('every story word belongs to one of ours, and the list only holds known ones', () => {
    const all = Object.values(STORY).flat(); expect(new Set(all).size).toBe(all.length);
    for (const t of TITLES) for (const w of t.words ?? []) expect(WORDS[w], t.name).toBeTruthy();
    expect(TITLES.filter(t => t.words?.length).length / TITLES.length).toBeGreaterThan(0.85);
  });
  it('says only what is true, and never just a genre', () => {
    const like = likeness(TITLES, loved); let n = 0;
    for (const t of TITLES) for (const l of like(t)) { n++; expect(l.shared.length + l.people.length).toBeGreaterThan(0); expect(l.from.id).not.toBe(t.id);
      for (const w of l.shared) expect(has(t, w) && has(l.from, w), `${t.name} ${w}`).toBe(true); for (const who of l.people) for (const x of [t, l.from]) expect([...x.actors, ...x.directors, ...x.producers]).toContain(who); }
    expect(n).toBeGreaterThan(100);
  });
  it('finds the ones people would name', () => {
    const top = (n: string) => { const like = likeness(TITLES, some(n)); return TITLES.filter(t => like(t).length).sort((a, b) => like(b)[0].score - like(a)[0].score).slice(0, 8).map(t => t.name); };
    expect(top('Superbad')).toContain('Booksmart'); expect(top('Spirited Away')).toContain("Howl's Moving Castle"); expect(top("Ocean's Eleven")).toContain('Now You See Me');
  });
  it('three picks from three favorites, none of them offered back, the next rounds too', () => {
    const shown: string[] = [];
    for (let i = 0; i < 5; i++) { const b = soloBatch(TITLES, ALL, {}, p, shown, undefined, loved); expect(b.picks).toHaveLength(3);
      if (!i) expect(new Set(b.picks.map(x => x.label)).size).toBe(3);
      for (const x of b.picks) { expect(x.label).toMatch(/^Because you love (Knives Out|Superbad|Spirited Away|The Bear)$/); expect(x.reason).toMatch(/^What they share: .+\.$/); expect(loved).not.toContain(x.title); expect(shown).not.toContain(x.title.id); shown.push(x.title.id); } }
  });
  it('a sequel to the favorite waits: everybody knows that one', () => { const b = soloBatch(TITLES, ALL, {}, p, [], undefined, some('Deadpool', 'Paddington 2')); expect(b.picks.map(x => x.title.name).join()).not.toMatch(/Deadpool|Paddington/); });
  it('only changes the order: the other answers stay rules', () => {
    const q = {...p, genres: ['Horror'], type: 'Movie' as const, limit: 120}, any = {...q, mood: 'Any'}, ids = (l: Title[]) => l.map(t => t.id).sort();
    expect(ids(soloPool(TITLES, ['Netflix'], {}, q, undefined, loved))).toEqual(ids(soloPool(TITLES, ['Netflix'], {}, any, undefined, loved)));
    const shown: string[] = []; let filler = 0;
    for (;;) { const b = soloBatch(TITLES, ['Netflix'], {}, q, shown, undefined, loved); for (const x of b.picks) { expect(x.title.genres).toContain('Horror'); expect(x.title.type).toBe('Movie'); expect(x.title.subs).toContain('Netflix'); expect(x.title.minutes).toBeLessThanOrEqual(120); if (x.label === 'Another Pick') { filler++; expect(x.reason).toContain('Nothing left is close to a favorite'); } shown.push(x.title.id); } if (!b.left) break; }
    expect(shown.length).toBe(soloPool(TITLES, ['Netflix'], {}, any, undefined, loved).length); expect(filler).toBeGreaterThan(0);
  });
  it('a favorite comes back only from the watchlist, alone and together', () => {
    const t = named('Superbad'), lib: Library = {[t.id]: entry(t, 'saved')}, any = defaultPrefs(), solo = (l: Library) => soloPool(TITLES, ALL, l, any, undefined, loved).includes(t);
    expect(solo({})).toBe(false); expect(solo(lib)).toBe(true); expect(solo({[t.id]: entry(t, 'watched')})).toBe(false);
    expect(coupleBatch(TITLES.filter(x => loved.includes(x)), ALL, {}, any, any, [], undefined, false, loved).total).toBe(0);
  });
  it('without favorites it is like any mood; with many it is still quick', () => {
    expect(soloBatch(TITLES, ALL, {}, p, []).picks.map(x => x.title.id)).toEqual(soloBatch(TITLES, ALL, {}, {...p, mood: 'Any'}, []).picks.map(x => x.title.id));
    const many = [...TITLES].sort((a, b) => b.votes - a.votes).slice(0, 100), t = performance.now(); soloBatch(TITLES, ALL, {}, p, [], undefined, many); expect(performance.now() - t).toBeLessThan(2500);
  });
  it('a room takes no favorites as a mood, so they can’t show on the other phone', () => { expect(() => prefsFrom(p)).toThrow(); });
  it('hearts weigh most in taste, and the card says love', () => {
    const m = taste(TITLES, {}, loved)!, said = TITLES.map(t => m.why(t, [])).filter(w => w.includes('as in')); expect(said.length).toBeGreaterThan(0); for (const w of said) expect(w).toMatch(/, which you love\.$/);
  });
});

describe('hearts', () => {
  const t = named('Superbad'), saved = {...blank(), library: {[t.id]: entry(t, 'saved')}}, skip = {...blank(), library: {[t.id]: entry(t, 'skip')}};
  it('come and go apart from the library, but not next to Not for me', () => {
    const a = heart(saved, t); expect(a.loves[t.id].name).toBe('Superbad'); expect(a.library[t.id].status).toBe('saved'); expect(heart(a, t).loves).toEqual({}); expect(heart(a, t).library[t.id].status).toBe('saved'); expect(heart(skip, t).library).toEqual({});
  });
  it('travel by link, also for a title we don’t list; an old link still works; nothing odd gets in', () => {
    const far = {name: 'The <b>Lost</b> Room', type: 'TV' as const, year: 2006, poster: '/abc.jpg', id: 'tmdb-tv-3868'}, s = heart(heart(blank(), t), far), b = unpack(pack(s, byId), byId)!;
    expect(b.unknown).toBe(0); expect(b.loves[t.id].name).toBe('Superbad'); expect(b.loves[far.id]).toMatchObject({name: far.name, year: 2006}); expect(b.library).toEqual({});
    expect(unpack(btoa(JSON.stringify([1, [], 3, []])), byId)!.loves).toEqual({});
    for (const row of [['tv-3868', 1, ['A', 'TV', 2006, 'https://evil.example/x.jpg']], ['__proto__', 1, ['A', 'TV', 2006, '/a.jpg']], 5, null]) { const o = unpack(btoa(JSON.stringify([1, [], 3, [], 'US', [row]])), byId)!; expect(o.unknown).toBe(1); expect(o.loves).toEqual({}); }
  });
  it('bringing a library: both keep their hearts; against a Not for me, the later tap counts', () => {
    const b = unpack(pack(heart(blank(), t), byId), byId)!; expect(Object.keys(merge(heart(blank(), named('The Bear')), b).loves)).toHaveLength(2);
    const later = {...skip, library: {[t.id]: {...skip.library[t.id], at: Date.now() + 9e6}}}, before = {...skip, library: {[t.id]: {...skip.library[t.id], at: 5}}};
    expect(merge(later, b)).toMatchObject({loves: {}, library: {[t.id]: {status: 'skip'}}}); expect(merge(before, b).library).toEqual({}); expect(merge(before, b).loves[t.id]).toBeTruthy();
  });
  it('asks about what you opened on a later evening, for a week, unless you said something already', () => {
    const o = {...saved, opened: {id: t.id, name: t.name, type: t.type, year: t.year, poster: t.poster, night: 100}};
    expect(askAbout(o, 100)).toBeNull(); expect(askAbout(o, 101)?.id).toBe(t.id); expect(askAbout(o, 107)?.id).toBe(t.id); expect(askAbout(o, 108)).toBeNull(); expect(askAbout(blank(), 101)).toBeNull();
    expect(askAbout({...o, library: {[t.id]: entry(t, 'watched')}}, 101)).toBeNull(); expect(askAbout(heart(o, t), 101)).toBeNull();
  });
});
