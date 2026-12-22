import {expect, it} from 'vitest';
import {TITLES} from '../../src/data';
import {search} from '../../src/core/search';
const s = (q: string) => search(TITLES, q);
const names = (q: string, who: string) => s(q).people.find(p => p.name === who)?.credits.map(c => c.title.name) ?? [];

it('finds titles, best match first', () => {
  expect(s('Knives Out').titles[0].name).toBe('Knives Out');
  expect(s('severance').titles[0].name).toBe('Severance');
  expect(s('walle').titles.concat(s('wall-e').titles).map(t => t.name)).toContain('WALL·E');
  expect(s('up').titles[0].name).toBe('Up');
  expect(s('up').titles.map(t => t.name)).not.toContain('Superstore');
});
it('finds actors, directors and producers in the right role', () => {
  expect(names('Adam Scott', 'Adam Scott')).toContain('Severance');
  expect(names('zendaya', 'Zendaya')).toContain('Dune: Part Two');
  expect(names('director: Christopher Nolan', 'Christopher Nolan')).toContain('Interstellar');
  expect(names('denis villeneuve', 'Denis Villeneuve')).toContain('Arrival');
  expect(names('producer: Emma Thomas', 'Emma Thomas')).toContain('Interstellar');
  expect(names('directed by Emma Thomas', 'Emma Thomas')).toEqual([]);
  expect(names('Ben Stiller', 'Ben Stiller')).toContain('Severance');
});
it('ignores accents, and copes with nonsense', () => {
  expect(names('stellan skarsgard', 'Stellan Skarsgård').length).toBeGreaterThan(0);
  for (const q of ['', '   ', '<script>', '***', 'director:']) expect(() => s(q)).not.toThrow();
  expect(s('zzzzqq')).toMatchObject({titles: [], people: []});
});
