import {expect, it} from 'vitest';
import {TITLES} from '../../src/data';
import {migrate} from '../../src/core/store';
import {GENRES, MOODS, SERVICES} from '../../src/core/types';

it('every title is complete and unique', () => {
  expect(new Set(TITLES.map(t => t.id)).size).toBe(TITLES.length);
  for (const t of TITLES) {
    expect(t.poster, t.name).toMatch(/^\/[\w.-]+\.(jpg|png)$/);
    expect(t.minutes, t.name).toBeGreaterThan(0);
    for (const g of t.genres) expect(GENRES as readonly string[], t.name).toContain(g);
    for (const m of t.moods) expect(MOODS as readonly string[], t.name).toContain(m);
    for (const s of t.subs) expect(SERVICES as readonly string[], t.name).toContain(s);
    for (const [s, u] of Object.entries(t.links)) { expect(t.subs).toContain(s); expect(u, t.name).toMatch(/^https:\/\//); }
  }
});
it('no two titles share a poster', () => expect(new Set(TITLES.map(t => t.poster)).size).toBe(TITLES.length));
it('carries over what the old prototype saved', () => {
  const v = migrate(TITLES, ['Netflix', 'Max', 'Apple TV+', 'Nonsense'], {interstellar: 'saved', office: 'watched', up: null, gone: 'saved'});
  expect(v.services).toEqual(['Netflix', 'HBO Max', 'Apple TV']);
  expect(Object.values(v.library).map(e => [e.name, e.status])).toEqual([['Interstellar', 'saved'], ['The Office', 'watched']]);
  expect(migrate(TITLES, null, null)).toMatchObject({services: [], library: {}, age: 3});
});

it('trailers are YouTube ids, and most titles have one', () => {
  for (const t of TITLES) if (t.trailer !== undefined) expect(t.trailer).toMatch(/^[\w-]{11}$/); expect(TITLES.filter(t => t.trailer).length / TITLES.length).toBeGreaterThan(.85);
});
it('every genre has something to offer', () => { for (const g of GENRES) expect(TITLES.filter(t => t.subs.length && t.genres.includes(g)).length, g).toBeGreaterThan(20); });
