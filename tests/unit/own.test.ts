import {expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {soloBatch, soloPool} from '../../src/core/engine';
import {MINE, withOwn} from '../../src/core/own';
import {own, type Saved} from '../../src/core/store';
import {merge, pack, unpack} from '../../src/core/carry';
import {defaultPrefs} from '../../src/core/types';
const blank = (): Saved => ({country: 'US', services: [], library: {}, loves: {}, owns: {}, age: 3, offered: {night: 0, tonight: [], before: {}}});
const t = TITLES.find(t => !t.subs.length && t.minutes <= 180 && t.type === 'Movie')!;

it('a movie you own can be picked, though no service has it; not once watched, and not when it isn’t yours', () => {
  const s = own(blank(), t), all = withOwn(TITLES, s.owns); expect(soloPool(TITLES, ['Netflix'], {}, defaultPrefs()).some(x => x.id === t.id)).toBe(false);
  expect(soloPool(all, ['Netflix', MINE], {}, defaultPrefs()).some(x => x.id === t.id)).toBe(true); expect(soloBatch(all, [MINE], {}, defaultPrefs(), []).picks.map(p => p.title.id)).toEqual([t.id]);
  expect(soloPool(all, [MINE], {[t.id]: {status: 'watched', at: 1, name: '', type: 'Movie', year: 1, poster: ''}}, defaultPrefs())).toEqual([]); expect(own(s, t).owns).toEqual({}); expect(withOwn(TITLES, {})).toBe(TITLES); expect(t.subs).toEqual([]);
});
it('travels with the library, and older links still work', () => {
  const s = own(blank(), t), b = unpack(pack(s, byId), byId)!; expect(Object.keys(b.owns)).toEqual([t.id]); expect(b.rent).toBeUndefined(); expect(Object.keys(merge(blank(), b).owns)).toEqual([t.id]); expect(unpack(pack({...s, rent: true}, byId), byId)!.rent).toBe(true);
  expect(unpack(btoa(JSON.stringify([1, [], 3, [], 'US', [], 1])), byId)).toMatchObject({rent: true, owns: {}}); expect(unpack(pack(blank(), byId), byId)!.owns).toEqual({});
});
