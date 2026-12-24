import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {merge, pack, unpack} from '../../src/core/carry';
import {soloBatch, soloPool} from '../../src/core/engine';
import {advance, next, start} from '../../src/core/series';
import {entry, type Saved} from '../../src/core/store';
import {taste} from '../../src/core/taste';
import {SERVICES, defaultPrefs, type Library, type Status} from '../../src/core/types';

const ALL = [...SERVICES] as string[];
const lib = (x: Record<string, Status>): Library => Object.fromEntries(Object.entries(x).map(([id, s]) => [id, entry(byId.get(id)!, s)]));
const named = (n: string) => TITLES.find(t => t.name === n)!;

describe('where you are in a series', () => {
  const on = {seasons: [[1, 2], [2, 3]] as [number, number][]}, over = {...on, ended: true};
  it('goes on to the next season, and never past what is out', () => {
    expect(start(on)).toEqual({season: 1, episode: 1});
    expect(advance(on, {season: 1, episode: 2})).toEqual({at: {season: 2, episode: 1}, finished: false});
    const caught = advance(on, {season: 2, episode: 3}); expect(caught.finished).toBe(false); expect(next(on, caught.at)).toBeNull();
    // Later the catalog knows more: it picks up by itself, in the same season or a new one.
    expect(next({seasons: [[1, 2], [2, 4]]}, caught.at)).toEqual({season: 2, episode: 4});
    expect(next({seasons: [[1, 2], [2, 3], [3, 1]]}, caught.at)).toEqual({season: 3, episode: 1});
    expect(advance(over, {season: 2, episode: 3}).finished).toBe(true);
  });
  it('copes with a series that left the catalog', () => { expect(advance(undefined, {season: 4, episode: 7}).at).toEqual({season: 4, episode: 8}); });
  it('every series has seasons that make sense', () => {
    for (const t of TITLES) if (t.type === 'TV') { expect(t.seasons?.length, t.name).toBeGreaterThan(0); t.seasons!.forEach(([n, c], i) => { expect(c, t.name).toBeGreaterThan(0); if (i) expect(n).toBeGreaterThan(t.seasons![i - 1][0]); }); } else expect(t.seasons).toBeUndefined();
  });
  it('one you are in the middle of is not offered as new', () => { const id = soloPool(TITLES, ALL, {}, defaultPrefs()).find(t => t.type === 'TV')!.id; expect(soloPool(TITLES, ALL, lib({[id]: 'watching'}), defaultPrefs()).some(t => t.id === id)).toBe(false); });
});

describe('your taste', () => {
  const top = (g: string, n: number) => TITLES.filter(t => t.genres.includes(g) && t.type === 'Movie').sort((a, b) => b.votes - a.votes).slice(0, n).map(t => t.id);
  const all = (ids: string[], s: Status) => lib(Object.fromEntries(ids.map(id => [id, s])));
  const p = {...defaultPrefs(), mood: 'Exciting'};
  it('stays out of it until there is something to go on', () => { expect(taste(TITLES, all(top('Horror', 2), 'saved'))).toBeNull(); });
  it('two people get different picks for the same answers', () => {
    const a = soloBatch(TITLES, ALL, all(top('Sci-Fi', 12), 'watched'), p, []), b = soloBatch(TITLES, ALL, all(top('Animation', 12), 'watched'), p, []);
    expect(a.picks.map(x => x.title.id)).not.toEqual(b.picks.map(x => x.title.id));
  });
  it('turning a genre down pushes it back', () => {
    const share = (l: Library) => soloPool(TITLES, ALL, l, p).slice(0, 60).filter(t => t.genres.includes('Sci-Fi')).length, ids = top('Sci-Fi', 12);
    expect(share(all(ids, 'skip'))).toBeLessThan(share({})); expect(share(all(ids, 'saved'))).toBeGreaterThan(share({}));
  });
  it('never beats a filter, and never adds or loses a title', () => {
    const l = all(top('Horror', 12), 'saved'), q = {...p, genres: ['Romance'], type: 'Movie' as const, limit: 120}, ids = (x: Library) => soloPool(TITLES, ALL, x, q).map(t => t.id).sort();
    expect(ids(l)).toEqual(ids({}));
  });
  it('says only what is true', () => {
    const l = lib(Object.fromEntries([...top('Sci-Fi', 6).map(id => [id, 'saved'] as const), ...top('Romance', 6).map(id => [id, 'skip'] as const)])), m = taste(TITLES, l)!;
    let people = 0, genres = 0;
    for (const t of TITLES) { const why = m.why(t, []); if (!why) continue;
      const w = why.match(/^(?:By|From|With) (.+?), as in (.+), which you saved\.$/);
      if (w) { people++; const from = Object.keys(l).map(id => byId.get(id)!).find(x => x.name === w[2])!; expect(l[from.id].status).toBe('saved'); expect(from.id).not.toBe(t.id); for (const x of [t, from]) expect([...x.actors, ...x.directors, ...x.producers]).toContain(w[1]); }
      else { genres++; const g = why.match(/^You often go for (.+)\.$/)![1]; expect(t.genres).toContain(g); expect(Object.entries(l).filter(([id, e]) => e.status !== 'skip' && byId.get(id)!.genres.includes(g)).length).toBeGreaterThanOrEqual(3); } }
    expect(people).toBeGreaterThan(0); expect(genres).toBeGreaterThan(0);
  });
});

describe('taking a library along', () => {
  const none = {night: 0, tonight: [], before: {}}, good = named('The Good Place'), dune = TITLES.find(t => t.type === 'Movie')!;
  const s: Saved = {country: 'US', services: ['Netflix', 'Hulu'], age: 2, offered: none, owns: {}, loves: {}, library: {[good.id]: {...entry(good, 'watching'), season: 2, episode: 5}, ...lib({[dune.id]: 'saved'})}};
  it('comes out as it went in', () => {
    const b = unpack(pack(s, byId), byId)!; expect(pack(s, byId)).toMatch(/^[\w-]+$/);
    expect(b.services).toEqual(s.services); expect(b.age).toBe(2); expect(b.library[good.id]).toMatchObject({status: 'watching', season: 2, episode: 5, name: 'The Good Place'}); expect(b.library[dune.id].status).toBe('saved');
  });
  it('the later mark wins, nothing here is lost', () => {
    const here: Saved = {country: 'US', services: ['Peacock'], age: 3, offered: none, owns: {}, loves: {}, library: {[dune.id]: {...entry(dune, 'watched'), at: Date.now() + 5000}}}, m = merge(here, unpack(pack(s, byId), byId)!);
    expect(m.library[dune.id].status).toBe('watched'); expect(Object.keys(m.library)).toHaveLength(2); expect(m.services).toEqual(['Netflix', 'Hulu', 'Peacock']); expect(m.age).toBe(2);
  });
  it('trusts nothing in a link', () => {
    const link = (x: unknown) => btoa(JSON.stringify(x));
    for (const bad of ['', 'x', 'e30', link({}), link([2, [], 3, []]), link([1, [], 3, ['x']]), pack(s, byId).slice(0, 40)]) expect(unpack(bad, byId), bad).toBeNull();
    const id = good.id.slice(5), b = unpack(link([1, [0, 99, '<b>'], 7, [['__proto__', 0, 1], ['tv-0', 0, 1], [id, 9, 1], [id, 3, 9e12, -4, 'x']]]), byId)!;
    expect(b.unknown).toBe(3); expect(b.services).toEqual(['Netflix']); expect(b.age).toBe(3); expect(b.library[good.id].season).toBeUndefined(); expect(b.library[good.id].at).toBeLessThanOrEqual(Date.now());
  });
});
it('a title we don’t list travels with its own name and cover, and nothing odd gets in that way', () => {
  const e = {status: 'saved' as const, at: Date.now(), name: 'The <b>Lost</b> Room', type: 'TV' as const, year: 2006, poster: '/abc.jpg', season: 1, episode: 2};
  const b = unpack(pack({country: 'AU', services: [], age: 3, offered: {night: 0, tonight: [], before: {}}, owns: {}, loves: {}, library: {'tmdb-tv-3868': e}}, byId), byId)!; expect(b.unknown).toBe(0); expect(b.library['tmdb-tv-3868']).toMatchObject({name: e.name, year: 2006, poster: '/abc.jpg', season: 1, episode: 2, type: 'TV'}); expect(b.country).toBe('AU');
  const odd = (id: unknown, extra: unknown) => unpack(btoa(JSON.stringify([1, [], 3, [[id, 0, 1, 0, 0, extra]]])), byId)!.unknown;
  for (const [id, x] of [['tv-3868', ['A', 'TV', 2006, 'https://evil.example/x.jpg']], ['tv-3868', ['A', 'TV', 2006, '//evil/x.jpg']], ['__proto__', ['A', 'TV', 2006, '/a.jpg']], ['tv-3868', [5, 'TV', 2006, '/a.jpg']], ['tv-3868', 'x']]) expect(odd(id, x)).toBe(1);
});
