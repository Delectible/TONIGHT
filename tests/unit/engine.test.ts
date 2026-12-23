import {describe, expect, it} from 'vitest';
import {TITLES} from '../../src/data';
import {coupleBatch, coupleSide, loosen, soloBatch, soloPool} from '../../src/core/engine';
import {nightOf, offer, tonight} from '../../src/core/store';
import {GENRES, MOODS, SERVICES, ageOk, defaultPrefs, type Library, type Prefs, type Title} from '../../src/core/types';

const P = (x: Partial<Prefs> = {}): Prefs => ({...defaultPrefs(), ...x});
const ALL = [...SERVICES] as string[];
const ids = (b: {picks: {title: Title}[]}) => b.picks.map(p => p.title.id);
function runOut(deal: (shown: string[]) => ReturnType<typeof soloBatch>) {
  const shown: string[] = [], rounds: ReturnType<typeof soloBatch>[] = [];
  for (;;) { const b = deal(shown); if (!b.picks.length) return {shown, rounds}; rounds.push(b); shown.push(...ids(b)); if (rounds.length > 600) throw new Error('never ends'); }
}

describe('Just Me', () => {
  it('keeps every filter, for every genre, type and time', () => {
    for (const genres of [[], ...GENRES.map(g => [g]), ['Comedy', 'Crime'], ['Sci-Fi', 'Horror']]) for (const type of ['Either', 'Movie', 'TV'] as const) for (const limit of [30, 60, 120, 180]) {
      const p = P({genres, type, limit}), services = ['Netflix', 'Peacock'];
      for (const t of soloPool(TITLES, services, {}, p)) {
        for (const g of genres) expect(t.genres).toContain(g);
        if (type !== 'Either') expect(t.type).toBe(type);
        expect(t.minutes).toBeLessThanOrEqual(limit);
        expect(t.subs.some(s => services.includes(s))).toBe(true);
      }
    }
  });
  it.each(['Sci-Fi', 'Romance'])('%s: Three more never repeats, never leaves the genre, and ends having shown everything', genre => {
    const p = P({genres: [genre]}), {shown, rounds} = runOut(s => soloBatch(TITLES, ALL, {}, p, s));
    expect(new Set(shown).size).toBe(shown.length);
    expect(shown.length).toBe(soloPool(TITLES, ALL, {}, p).length);
    expect(rounds.slice(0, -1).every(r => r.picks.length === 3)).toBe(true);
    expect(rounds.flatMap(r => r.picks).every(x => x.title.genres.includes(genre))).toBe(true);
    expect(rounds.at(-1)!.left).toBe(0);
  });
  it('leaves out watched and turned-down titles, keeps saved ones', () => {
    const p = P(), [a, b, c] = soloPool(TITLES, ALL, {}, p);
    const e = (t: Title, status: 'watched' | 'skip' | 'saved') => ({status, at: 0, name: t.name, type: t.type, year: t.year, poster: t.poster});
    const lib: Library = {[a.id]: e(a, 'watched'), [b.id]: e(b, 'skip'), [c.id]: e(c, 'saved')};
    const pool = soloPool(TITLES, ALL, lib, p).map(t => t.id);
    expect(pool).not.toContain(a.id); expect(pool).not.toContain(b.id); expect(pool).toContain(c.id);
  });
  it('gives nothing rather than something wrong', () => {
    expect(soloBatch(TITLES, [], {}, P(), []).picks).toEqual([]);
    expect(soloBatch(TITLES.slice(0, 0), ALL, {}, P(), []).picks).toEqual([]);
  });
  it('comedy and crime is both, to the last title, and a mood is a rule too', () => {
    const both = runOut(s => soloBatch(TITLES, ALL, {}, P({genres: ['Comedy', 'Crime']}), s)).rounds.flatMap(r => r.picks); expect(both.length).toBeGreaterThan(38);
    for (const x of both) { expect(x.title.genres).toContain('Comedy'); expect(x.title.genres).toContain('Crime'); }
    for (const mood of MOODS) for (const t of soloPool(TITLES, ALL, {}, P({mood}))) { expect(t.moods).toContain(mood); if (mood === 'Funny') expect(t.genres, t.name).toContain('Comedy'); }
  });
});

describe('Together', () => {
  const romance = P({genres: ['Romance']}), horror = P({genres: ['Horror']});
  it('never offers a title that matches neither, and labels each one truthfully', () => {
    const {shown, rounds} = runOut(s => coupleBatch(TITLES, ALL, {}, romance, horror, s, undefined, true));
    expect(new Set(shown).size).toBe(shown.length);
    for (const x of rounds.flatMap(r => r.picks)) {
      const r = x.title.genres.includes('Romance'), h = x.title.genres.includes('Horror');
      expect(r || h).toBe(true); expect(x.shared).toBe(r && h);
      expect(x.label).toMatch(x.shared ? /Shared Match/ : /Compromise|Option/);
    }
  });
  it('one says comedy, one says crime: only titles that are both, then it stops and counts what’s left', () => {
    for (const services of [ALL, ['Netflix']]) for (const mood of ['Any', 'Funny']) {
      const a = P({genres: ['Comedy'], mood}), b = P({genres: ['Crime']}), {rounds} = runOut(s => coupleBatch(TITLES, services, {}, a, b, s)); expect(rounds.length).toBeGreaterThan(1);
      for (const x of rounds.flatMap(r => r.picks)) { expect(x.shared).toBe(true); expect(x.title.genres).toContain('Comedy'); expect(x.title.genres).toContain('Crime'); }
      const last = rounds.at(-1)!, shown = rounds.flatMap(r => r.picks.map(x => x.title.id)); expect(last.left).toBe(0); expect(last.split).toBeGreaterThan(0);
      const on = coupleBatch(TITLES, services, {}, a, b, shown, undefined, true); expect(on.picks.every(x => !x.shared)).toBe(true); expect(on.left + on.picks.length).toBe(last.split);
    }
  });
  it('takes turns when wishes differ', () => {
    const {rounds} = runOut(s => coupleBatch(TITLES, ALL, {}, romance, horror, s, undefined, true));
    let a = 0, b = 0;
    for (const x of rounds.slice(0, 8).flatMap(r => r.picks)) { const s = coupleSide(x.title, romance, horror); if (s === 'a') a++; if (s === 'b') b++; expect(Math.abs(a - b)).toBeLessThanOrEqual(1); }
    expect(a + b).toBeGreaterThan(6);
  });
  it('gives the same titles whoever answers first', () => {
    const x = P({genres: ['Comedy']}), y = P({genres: ['Drama'], mood: 'Clever'});
    expect(ids(coupleBatch(TITLES, ALL, {}, x, y, []))).toEqual(ids(coupleBatch(TITLES, ALL, {}, y, x, [])));
  });
  it('holds to the shorter time and handles movie against series', () => {
    const {rounds} = runOut(s => coupleBatch(TITLES, ALL, {}, P({type: 'Movie', limit: 120}), P({type: 'TV', limit: 60}), s, undefined, true));
    expect(rounds.flatMap(r => r.picks).every(x => x.title.minutes <= 60 && !x.shared)).toBe(true);
  });
  it('never mentions a person by number', () => {
    const {rounds} = runOut(s => coupleBatch(TITLES, ALL, {}, romance, horror, s, undefined, true));
    for (const x of rounds.flatMap(r => r.picks)) expect(x.label + x.reason).not.toMatch(/person|partner|\b[12]\b/i);
  });
});

it('only suggests loosening that really gives more', () => {
  const p = P({genres: ['Sports'], type: 'Movie', limit: 60}), n = (c: Partial<Prefs>) => soloPool(TITLES, ['Peacock'], {}, {...p, ...c}).length;
  for (const o of loosen(n, [p])) expect(o.total).toBeGreaterThan(n({}));
});

describe('Another evening', () => {
  it('puts what was offered before behind everything else, but never loses it', () => {
    const p = P({genres: ['Sci-Fi']}), first = runOut(s => soloBatch(TITLES, ALL, {}, p, s)).shown, old = new Set(first.slice(0, 30));
    const {shown, rounds} = runOut(s => soloBatch(TITLES, ALL, {}, p, s, old));
    expect(new Set(shown)).toEqual(new Set(first)); expect(shown.slice(0, first.length - 30).some(t => old.has(t))).toBe(false);
    for (const x of rounds.flatMap(r => r.picks)) expect(x.reason.includes('offered this one lately')).toBe(old.has(x.title.id));
  });
  it('Together too', () => {
    const a = P({genres: ['Comedy']}), b = P({genres: ['Drama']}), one = ids(coupleBatch(TITLES, ALL, {}, a, b, []));
    expect(ids(coupleBatch(TITLES, ALL, {}, a, b, [], new Set(one))).some(t => one.includes(t))).toBe(false);
  });
  it('an evening runs past midnight, and is forgotten after two weeks', () => {
    expect(nightOf(new Date(2026, 11, 23, 1))).toBe(nightOf(new Date(2026, 11, 22, 20))); expect(nightOf(new Date(2026, 11, 23, 20))).toBe(nightOf(new Date(2026, 11, 22, 20)) + 1);
    const o = offer({night: 0, tonight: [], before: {}}, ['x'], 100); expect(tonight(o, 100).before).toEqual({}); expect(tonight(o, 101).before).toEqual({x: 100}); expect(tonight(tonight(o, 101), 115).before).toEqual({});
  });
});
describe('Age limit', () => {
  it('knows every rating in the catalog, and leaves unrated titles out', () => {
    for (const t of TITLES) { expect(ageOk(t, 3)).toBe(true); if (!t.cert || t.cert === 'NR') expect(ageOk(t, 2)).toBe(false); }
    expect(ageOk({cert: 'R'}, 2)).toBe(false); expect(ageOk({cert: 'TV-14'}, 2)).toBe(true); expect(ageOk({cert: 'PG-13'}, 1)).toBe(false); expect(ageOk({cert: 'TV-Y7'}, 0)).toBe(true);
  });
});
