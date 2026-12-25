import {expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {again, answer, brings, join, keep, near, open, rest, shelf, view, vote, type Room} from '../../src/core/room';
import {defaultPrefs} from '../../src/core/types';
const B = (x = {}) => brings(x, byId), P = defaultPrefs(), only = (s: string) => TITLES.filter(t => t.subs.length === 1 && t.subs[0] === s && t.minutes <= 180);
const both = (x = {}, y = {}, apart = false, mine = ['Netflix']) => { const r = open('k1', mine, B(x), 'US', false, apart); join(r, 'k2', B(y)); answer(r, 0, P, TITLES); answer(r, 1, P, TITLES); return r; };
const on = (r: Room) => r.now.map(d => byId.get(d.id)!.subs);

it('in one place, both people’s services count', () => {
  const r = both({}, {services: ['Hulu']}); expect(shelf(r).sort()).toEqual(['Hulu', 'Netflix']); expect(view(r, 0)).toMatchObject({yours: ['Netflix'], apart: false}); expect(view(r, 1).yours).toEqual(['Hulu']);
  const saved = only('Hulu')[0].id; expect(both({saved: [saved]}, {services: ['Hulu'], saved: [saved]}).now[0].id).toBe(saved);
});
it('apart, only what both have; none in common deals nothing until they say they’re together', () => {
  const r = both({}, {services: ['Netflix', 'Hulu']}, true); expect(view(r, 0).services).toEqual(['Netflix']); for (const s of on(r)) expect(s).toContain('Netflix');
  const no = both({}, {services: ['Hulu']}, true); expect(no.now).toEqual([]); expect(view(no, 0).services).toEqual([]); near(no, TITLES); expect(no.now).toHaveLength(3); expect(view(no, 1).apart).toBe(false);
});
it('someone without services, or from before 0.19, goes by the other’s; services from elsewhere don’t count', () => {
  expect(shelf(both({}, {}, true))).toEqual(['Netflix']); const r = both({}, {}); delete r.people[1].services; delete r.people[1].owns; expect(view(r, 0).services).toEqual(['Netflix']); expect(() => answer(r, 0, P, TITLES)).not.toThrow();
  expect(shelf(both({}, {services: ['Stan', 'nonsense']}))).toEqual(['Netflix']);
});
it('one copy will do in one place; apart, you each need one', () => {
  const t = TITLES.find(t => !t.subs.length && t.minutes <= 180 && t.type === 'Movie')!, x = {owns: [t.id], saved: [t.id]}, y = {services: ['Netflix'], saved: [t.id]};
  const r = both(x, y); expect(r.now[0].id).toBe(t.id); expect(view(r, 0).picks[0].own).toBe('me'); expect(view(r, 1).picks[0].own).toBe('them');
  expect(both(x, y, true).now.some(d => d.id === t.id)).toBe(false); expect(both(x, {...y, owns: [t.id]}, true).now[0]).toMatchObject({id: t.id, own: 'both'});
});
it('what they both saved comes first, and is only said once both said yes', () => {
  const t = only('Netflix')[7], r = both({saved: [t.id]}, {saved: [t.id]}); expect(r.now[0].id).toBe(t.id); expect(view(r, 0).bothSaved).toBe(false); expect(JSON.stringify(view(r, 0).picks)).not.toContain('saved');
  vote(r, 0, r.round, t.id, 'yes'); expect(view(r, 1).bothSaved).toBe(false); vote(r, 1, r.round, t.id, 'yes'); expect(view(r, 1).bothSaved).toBe(true);
  const one = both({saved: [t.id]}, {}); vote(one, 0, one.round, one.now[0].id, 'yes'); vote(one, 1, one.round, one.now[0].id, 'yes'); expect(view(one, 1).bothSaved).toBe(false);
});
it('between evenings nothing about services or titles stays', () => {
  const r = both({services: ['Netflix'], owns: ['tmdb-movie-949'], saved: ['tmdb-movie-949']}, {services: ['Hulu']}, true); keep(r, 0); keep(r, 1); rest(r); const kept = JSON.stringify(r); for (const x of ['Netflix', 'Hulu', '949', 'apart']) expect(kept).not.toContain(x);
  again(r, 1, B({services: ['Hulu']}), ['Hulu'], 'US', false, true); expect(r).toMatchObject({apart: true, services: ['Hulu']});
});
it('takes no more than 300 saved titles, and only ones it knows', () => expect(B({saved: ['x', ...TITLES.slice(0, 400).map(t => t.id)]}).saved).toHaveLength(300));
