import {describe, expect, it} from 'vitest';
import {GROUPS, TITLES, elsewhere, region} from '../../src/data';
import {soloBatch, soloPool} from '../../src/core/engine';
import {CODES, SERVICES, findOn, guess, isFree, servicesIn} from '../../src/core/where';
import {defaultPrefs} from '../../src/core/types';
import {freshen, regions, stamp} from '../../src/data/make';
import * as room from '../../src/core/room';
import {search} from '../../src/core/search';

const on = (c: (typeof CODES)[number], name: string, year?: number) => region(c).titles.find(t => t.name === name && (!year || t.year === year))!;
describe('countries', () => {
  it('every title is only on services that exist there, and every link goes to one of them', () => {
    for (const c of CODES) for (const t of region(c).titles) {
      for (const s of t.subs) expect(servicesIn(c), `${t.name} ${c}`).toContain(s);
      for (const [s, u] of Object.entries(t.links)) { expect(t.subs).toContain(s); expect(u).toMatch(/^https:\/\//); if (s === 'Apple TV') expect(u).toContain(`tv.apple.com/${c.toLowerCase()}/`); if (s === 'Prime Video') expect(c).toBe('US'); }
      for (const n of [...t.free, ...t.rent, ...t.buy]) expect(typeof n).toBe('string');
    }
  });
  it('every service has something in every country it is offered in', () => { for (const c of CODES) for (const s of servicesIn(c)) expect(region(c).titles.filter(t => t.subs.includes(s)).length, `${s} ${c}`).toBeGreaterThan(20); });
  it('the same series is on Hulu in one place and Disney+ in the other, linked to each', () => {
    expect(on('US', 'The Bear').subs).toContain('Hulu'); expect(on('US', 'The Bear').links.Hulu).toContain('hulu.com');
    expect(on('AU', 'The Bear').subs).toEqual(['Disney+']); expect(on('AU', 'The Bear').links['Disney+']).toContain('disneyplus.com');
    expect(on('US', 'Spirited Away').subs).not.toContain('Netflix'); expect(on('AU', 'Spirited Away').links.Netflix).toContain('netflix.com/title/');
  });
  it('picks come from the country asked about', () => {
    const au = soloPool(region('AU').titles, ['Stan'], {}, defaultPrefs()); expect(au.length).toBeGreaterThan(100); expect(soloPool(TITLES, ['Stan'], {}, defaultPrefs())).toEqual([]);
    expect(soloBatch(region('AU').titles, ['Stan'], {}, defaultPrefs(), []).picks).toHaveLength(3);
  });
  it('knows where else a title is', () => { const t = region('AU').titles.find(t => !t.subs.length && elsewhere(t, 'AU').length)!; for (const c of elsewhere(t, 'AU')) expect(region(c).byId.get(t.id)!.subs.length).toBeGreaterThan(0); expect(elsewhere(t, 'AU')).not.toContain('AU'); });
  it('guesses from the clock first, then the language', () => {
    expect(guess('Australia/Sydney', 'en-US')).toBe('AU'); expect(guess('Europe/London', 'en-US')).toBe('GB'); expect(guess('America/Toronto', 'en-US')).toBe('CA'); expect(guess('America/New_York', 'en-AU')).toBe('US');
    expect(guess('Pacific/Auckland', '')).toBe('NZ'); expect(guess('Europe/Dublin', 'en-GB')).toBe('IE'); expect(guess('Europe/Berlin', 'de-DE')).toBe('US'); expect(guess('UTC', 'en-AU')).toBe('AU');
  });
  it('search links carry the name safely; no link where none is known to work', () => {
    expect(findOn('SBS On Demand', 'Tom & Jerry?', 'AU')).toBe('https://www.sbs.com.au/ondemand/search?query=Tom%20%26%20Jerry%3F'); expect(findOn('Apple TV', 'x', 'NZ')).toContain('/nz/'); expect(findOn('Stan', 'x', 'AU')).toBeUndefined();
  });
  it('the first eight services keep their numbers: old library links hold them', () => { expect(SERVICES.slice(0, 8)).toEqual(['Netflix', 'Hulu', 'Disney+', 'Prime Video', 'Apple TV', 'HBO Max', 'Peacock', 'Paramount+']); expect(isFree('Tubi')).toBe(true); expect(isFree('Netflix')).toBe(false); });
  it('a room is about one country, and knows only its services', () => {
    const b = {age: 3, out: [], old: []}, r = room.open('k', ['Stan', 'Hulu'], b, 'AU'); expect(r.services).toEqual(['Stan']); expect(room.view(r, 0).country).toBe('AU');
    expect(() => room.open('k', ['Stan'], b)).toThrow(); expect(room.open('k', ['Hulu'], b, 'nowhere').country).toBe('US'); expect(room.view({...r, country: undefined}, 0).country).toBe('US');
  });
});

describe('searching for more than a title', () => {
  const s = (q: string) => search(TITLES, q, GROUPS), group = (q: string) => s(q).group?.titles.map(t => t.name) ?? [];
  it('studios', () => { for (const q of ['Studio Ghibli', 'ghibli', 'ghibli movies']) expect(group(q)).toEqual(expect.arrayContaining(['Spirited Away', 'My Neighbor Totoro', "Kiki's Delivery Service", 'Ponyo', 'Porco Rosso'])); expect(group('pixar').length).toBeGreaterThan(20); });
  it('sets, by any name', () => {
    expect(group('Star Wars Original Trilogy')).toEqual(['Star Wars', 'The Empire Strikes Back', 'Return of the Jedi']); expect(group('star wars prequels')).toHaveLength(3);
    expect(s('star wars trilogy').more.map(g => g.name)).toEqual(expect.arrayContaining(['Star Wars Original Trilogy', 'Star Wars Prequel Trilogy', 'Star Wars Sequel Trilogy']));
    expect(group('lotr')).toHaveLength(6); expect(group('007').length).toBeGreaterThan(20); expect(group('mcu').length).toBeGreaterThan(40); expect(group('anime').length).toBeGreaterThan(20);
  });
  it('nicknames, initials and numbers', () => { for (const [q, n] of [['svu', 'Law & Order: Special Victims Unit'], ['himym', 'How I Met Your Mother'], ['tlou', 'The Last of Us'], ['got', 'Game of Thrones'], ['rocky 2', 'Rocky II'], ['t2', 'Terminator 2: Judgment Day'], ['spiderman', 'Spider-Man']]) expect(s(q).titles[0]?.name, q).toBe(n); });
  it('forgives a slip, and says what it took it for', () => { expect(s('stuido gibli')).toMatchObject({meant: 'studio ghibli', group: {name: 'Studio Ghibli'}}); expect(s('shutter iland').titles[0].name).toBe('Shutter Island'); expect(s('christoper nolan').people[0].name).toBe('Christopher Nolan'); expect(s('Up').meant).toBe(''); });
  it('no title twice, and groups are real', () => { const r = s('star wars'); for (const t of r.titles) expect(r.group!.titles).not.toContain(t); for (const g of GROUPS) { expect(g.ids.length).toBeGreaterThan(1); expect(new Set(g.ids).size, g.name).toBe(g.ids.length); } });
});
it('news since the release: moves and new titles count, for this list only', () => {
  const list = {checked: 'a', shops: ['S'], groups: [{of: [0]}], titles: [{id: 'tmdb-movie-1', on: {US: '0|||'}}, {id: 'tmdb-movie-2', on: {US: '1|||'}}]} as any, news = {base: 'x', checked: 'b', shops: ['S', 'T'], on: {'movie-2': {AU: '16||1|='}}, added: [{id: 'tmdb-tv-3', on: {}}]} as any;
  const f = freshen(list, news, 'x'); expect(f.titles.map((t: any) => t.id)).toEqual(['tmdb-movie-1', 'tmdb-movie-2', 'tmdb-tv-3']); expect(f.checked).toBe('b'); expect(regions(f)('AU').titles[1]).toMatchObject({subs: ['Stan'], rent: ['T'], buy: ['T']}); expect(regions(f)('US').titles[1].subs).toEqual([]);
  expect(freshen(list, news, 'y')).toBe(list); expect(freshen(list, null)).toBe(list); expect(stamp('a')).not.toBe(stamp('b'));
});
