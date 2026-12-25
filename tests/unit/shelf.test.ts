import {deflateRawSync} from 'node:zlib';
import {describe, expect, it} from 'vitest';
import {GROUPS, TITLES, byId} from '../../src/data';
import {soloBatch, soloPool, loosen} from '../../src/core/engine';
import {changes, current, holds, nextFilms, snap} from '../../src/core/shelf';
import {csv, match, rows, wanted} from '../../src/core/bring-list';
import {unzip} from '../../src/core/unzip';
import {entry} from '../../src/core/store';
import {asPrefs, defaultPrefs, type Library, type Status, type Title} from '../../src/core/types';

const named = (n: string, y?: number) => TITLES.find(t => t.name === n && (!y || t.year === y))!, lib = (...l: [Title, Status, number?][]): Library => Object.fromEntries(l.map(([t, s, at]) => [t.id, {...entry(t, s), ...(at ? {at} : {})}])), NOW = Date.now(), DAY = 86_400_000;
const series = GROUPS.filter(g => !g.byVotes).map(g => g.ids);

describe('Picking from what you have', () => {
  const some = TITLES.filter(t => t.subs.includes('Netflix') && t.minutes <= 120).slice(0, 5), l = lib(...some.map((t): [Title, Status] => [t, 'saved']));
  it('the watchlist only gives what’s on it, and still keeps to the other answers', () => {
    const p = {...defaultPrefs(), from: 'saved' as const}, b = soloBatch(TITLES, ['Netflix'], l, p, []); expect(b.picks).toHaveLength(3); expect(b.total).toBe(5);
    for (const x of b.picks) expect(l[x.title.id]).toBeTruthy();
    for (const t of soloPool(TITLES, ['Netflix'], l, {...p, type: 'TV'})) expect(t.type).toBe('TV'); expect(soloPool(TITLES, ['Shudder'], l, p).every(t => t.subs.includes('Shudder'))).toBe(true);
  });
  it('watch again gives favorites, watched or not, and nothing that was turned down', () => {
    const p = {...defaultPrefs(), from: 'loved' as const}, got = soloPool(TITLES, ['Netflix'], lib([some[0], 'watched'], [some[1], 'skip']), p, undefined, some.slice(0, 3)).map(t => t.id);
    expect(got.sort()).toEqual([some[0].id, some[2].id].sort());
  });
  it('is remembered, is the first thing to let go of, and nonsense is dropped', () => {
    expect(asPrefs({...defaultPrefs(), from: 'saved'}).from).toBe('saved'); expect(asPrefs({...defaultPrefs(), from: 'x'} as never)).not.toHaveProperty('from');
    expect(loosen(c => 'from' in c ? 9 : 1, [{...defaultPrefs(), from: 'saved'}])).toEqual([{label: 'Pick from everything', change: {from: undefined}, total: 9}]);
  });
});
describe('The next film', () => {
  const dune = named('Dune', 2021), two = named('Dune: Part Two');
  it('comes after the last one watched, and never one that’s watched, turned down or waved away', () => {
    expect(nextFilms(series, byId, lib([dune, 'watched'])).map(x => [x.from.id, x.t.id])).toEqual([[dune.id, two.id]]);
    expect(nextFilms(series, byId, lib([dune, 'watched'], [two, 'saved']))).toHaveLength(1); expect(nextFilms(series, byId, lib([dune, 'watched'], [two, 'skip']))).toEqual([]);
    expect(nextFilms(series, byId, lib([dune, 'watched']), [two.id])).toEqual([]);
  });
  it('only for what was watched lately: a list from years ago doesn’t fill Home', () => expect(nextFilms(series, byId, lib([dune, 'watched', NOW - 90 * DAY]))).toEqual([]));
  it('goes by the smallest set, two at most', () => {
    const g = named('Knives Out'), many = nextFilms(series, byId, lib([dune, 'watched'], [g, 'watched'], [named('Toy Story'), 'watched'])); expect(many.length).toBe(2);
    const x = nextFilms(series, byId, lib([named('Skyfall'), 'watched']))[0]; expect(x.t.name).toBe('Spectre');
  });
});
describe('News about saved titles', () => {
  const t = TITLES.find(t => t.type === 'Movie' && t.subs.length === 1 && t.subs[0] === 'Netflix')!, tv = TITLES.find(t => t.seasons?.length === 2)!;
  const world = (subs: string[], seasons = tv.seasons) => new Map([[t.id, {...t, subs}], [tv.id, {...tv, seasons}]]), l = lib([t, 'saved'], [tv, 'watched']), at = (m: Map<string, Title>) => snap('US', m, l);
  it('says when it comes to one of your services, or leaves them', () => {
    expect(changes(at(world(['Hulu'])), at(world(['Hulu', 'Netflix'])), ['Netflix'])).toMatchObject([{id: t.id, kind: 'here', on: 'Netflix'}]);
    expect(changes(at(world(['Netflix'])), at(world([])), ['Netflix'])).toMatchObject([{kind: 'gone', on: 'Netflix'}]);
  });
  it('and stays quiet about moves you can’t see, other countries, and titles just saved', () => {
    expect(changes(at(world(['Netflix'])), at(world(['Hulu'])), ['Netflix', 'Hulu'])).toEqual([]); expect(changes(at(world([])), at(world(['Hulu'])), ['Netflix'])).toEqual([]);
    expect(changes({...at(world([])), in: 'GB'}, at(world(['Netflix'])), ['Netflix'])).toEqual([]); expect(changes({in: 'US', on: {}, seasons: {}}, at(world(['Netflix'])), ['Netflix'])).toEqual([]);
  });
  it('a new season of something you finished', () => expect(changes(at(world([])), at(world([], [...tv.seasons!, [9, 3]])), [])).toMatchObject([{id: tv.id, kind: 'season', season: 9}]));
  it('is gone once it’s old, or the title isn’t saved any more', () => {
    const n = {id: t.id, kind: 'here' as const, on: 'Netflix', at: NOW}; expect(current([n, {...n, kind: 'gone', at: NOW - 5}], l)).toEqual([n]); expect(current([{...n, at: NOW - 22 * DAY}], l)).toEqual([]); expect(current([n], {})).toEqual([]);
  });
  it('counts what each service holds, and which missing one would add most', () => {
    const both = TITLES.find(t => t.subs.includes('Netflix') && t.subs.includes('Hulu')), hulu = TITLES.filter(t => t.subs.length === 1 && t.subs[0] === 'Hulu').slice(0, 2), h = holds(byId, lib([t, 'saved'], ...hulu.map((x): [Title, Status] => [x, 'saved']), ...(both ? [[both, 'saved'] as [Title, Status]] : [])), ['Netflix'], ['Netflix', 'Hulu', 'Max']);
    expect(h.of.Netflix.only).toBe(both ? 2 : 1); expect(h.missing).toEqual({name: 'Hulu', only: 2});
  });
});
describe('A list from somewhere else', () => {
  it('reads quotes, commas and line breaks inside them', () => expect(csv('\uFEFFName,Year\r\n"Crazy, Stupid, Love.",2011\r\n"He said ""hi""\nthen left",2000\n')).toEqual([['Name', 'Year'], ['Crazy, Stupid, Love.', '2011'], ['He said "hi"\nthen left', '2000']]));
  it('knows Letterboxd’s files by name and headings, and leaves deleted ones and lists alone', () => {
    const head = 'Date,Name,Year,Letterboxd URI\n2026-01-02,Dune,2021,https://boxd.it/x\n';
    expect(rows('watchlist.csv', head)).toMatchObject([{name: 'Dune', year: 2021, mark: 'saved'}]); expect(rows('watched.csv', head)![0].mark).toBe('watched'); expect(rows('likes/films.csv', head)![0].mark).toBe('loved');
    expect(['watchlist.csv', 'letterboxd-me-2026/ratings.csv', 'likes/films.csv', 'deleted/diary.csv', 'lists/best.csv', 'likes/reviews.csv', 'orphaned/diary.csv'].filter(wanted)).toEqual(['watchlist.csv', 'letterboxd-me-2026/ratings.csv', 'likes/films.csv']);
    expect(rows('profile.csv', 'Username,Email\na,b')).toBeNull();
  });
  it('knows IMDb’s: a rating means watched, episodes and games are left out', () => {
    const r = rows('watchlist.csv', 'Position,Const,Created,Title,Title Type,Year,Your Rating,Date Rated\n1,tt1,2025-01-01,Severance,TV Series,2022,,\n2,tt2,2025-01-01,Heat,Movie,1995,9,2025-02-02\n3,tt3,2025-01-01,Pilot,TV Episode,2001,,\n4,tt4,,Some Game,Video Game,2001,,')!;
    expect(r.map(x => [x.name, x.type, x.mark])).toEqual([['Severance', 'TV', 'saved'], ['Heat', 'Movie', 'watched']]);
  });
  it('matches by name and year, changes nothing that’s marked, and says what it couldn’t find', () => {
    const heat = named('Heat', 1995), dune = named('Dune', 2021), m = match([{name: 'Heat', year: 1996, mark: 'saved'}, {name: 'dune', year: 2021, mark: 'watched'}, {name: 'dune', year: 2021, mark: 'saved'}, {name: 'Dune', year: 2021, mark: 'loved'}, {name: 'No Such Film', year: 2001, mark: 'saved'}], TITLES, lib([heat, 'skip']), {});
    expect(Object.keys(m.library)).toEqual([dune.id]); expect(m.library[dune.id].status).toBe('watched'); expect(m.library[dune.id].at).toBeLessThan(NOW - 80 * DAY); expect(Object.keys(m.loves)).toEqual([dune.id]);
    expect(m.kept).toBe(1); expect(m.missing.map(r => r.name)).toEqual(['No Such Film']);
  });
  it('opens a zip, packed or not, and refuses one that isn’t', async () => {
    const z = zip([['watchlist.csv', 'Name,Year\nDune,2021', true], ['x/ratings.csv', 'a,b', false], ['profile.csv', 'no', true]]);
    expect(await unzip(z, wanted)).toEqual([{path: 'watchlist.csv', text: 'Name,Year\nDune,2021'}, {path: 'x/ratings.csv', text: 'a,b'}]); await expect(unzip(new ArrayBuffer(50), wanted)).rejects.toThrow();
    await expect(unzip(zip([['watched.csv', 'a'.repeat(21_000_000), true]]), wanted)).rejects.toThrow('Too big');
  });
});
export function zip(files: [string, string, boolean][]): ArrayBuffer {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  for (const [name, text, packed] of files) {
    const raw = Buffer.from(text), body = packed ? deflateRawSync(raw) : raw, n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(packed ? 8 : 0, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(packed ? 8 : 0, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, body); dir.push(c, n); at += 30 + n.length + body.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, d, e]); return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}
