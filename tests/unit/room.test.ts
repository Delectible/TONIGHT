import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {Refused, answer, brings, join, leave, more, open, outcome, prefsFrom, again, keep, paired, part, rest, seat, split, view, vote, type Vote} from '../../src/core/room';
import {defaultPrefs, type Prefs} from '../../src/core/types';

const P = (x: Partial<Prefs> = {}): Prefs => ({...defaultPrefs(), ...x}), B = (x = {}) => brings(x, byId);
const A1 = P({genres: ['Romance'], mood: 'Relaxed'}), A2 = P({genres: ['Horror'], mood: 'Suspenseful'});
function playing(a = A1, b = A2, x = {}, y = {}) { const r = open('k1', ['Netflix', 'Hulu'], B(x)); join(r, 'k2', B(y)); answer(r, 0, a, TITLES); answer(r, 1, b, TITLES); split(r, r.round, TITLES); return r; }
const votes = (a: Vote[], b: Vote[]) => { const r = playing(); r.now.forEach((d, i) => { if (a[i]) vote(r, 0, r.round, d.id, a[i]); if (b[i]) vote(r, 1, r.round, d.id, b[i]); }); return r; };

describe('A room for two phones', () => {
  it('deals only when both have answered, the same three for both', () => {
    const r = open('k1', ['Netflix'], B()); answer(r, 0, A1, TITLES); expect(view(r, 0).picks).toEqual([]);
    join(r, 'k2', B()); expect(view(r, 0)).toMatchObject({joined: true, theirsIn: false}); answer(r, 1, A2, TITLES); split(r, r.round, TITLES);
    expect(view(r, 0).picks.map(p => p.id)).toEqual(view(r, 1).picks.map(p => p.id)); expect(r.now).toHaveLength(3);
    for (const d of r.now) expect(byId.get(d.id)!.subs).toContain('Netflix');
  });
  it('never tells one phone what the other answered or voted', () => {
    const r = playing(); vote(r, 1, r.round, r.now[0].id, 'no'); const seen = JSON.stringify(view(r, 0));
    for (const secret of ['Horror', 'Suspenseful', 'k2', 'k1', '"no"']) expect(seen).not.toContain(secret);
    expect(view(r, 0).votes).toEqual({}); expect(view(r, 0).theyVoted).toBe(false);
  });
  it('says whose side a compromise is on, from each phone’s own view', () => {
    const r = playing(), a = view(r, 0).picks, b = view(r, 1).picks;
    a.forEach((p, i) => { expect(b[i].side).toBe(p.side === 'both' ? 'both' : p.side === 'me' ? 'them' : 'me');
      const g = byId.get(p.id)!.genres; if (p.side !== 'them') expect(g).toContain('Romance'); if (p.side !== 'me') expect(g).toContain('Horror'); });
  });
  it('leaves out what either has watched or turned down, and keeps to the stricter age limit', () => {
    const first = playing().now.map(d => d.id), r = playing(A1, A2, {out: [first[0]], age: 1}, {out: [first[1]]});
    for (let i = 0; i < 6 && r.now.length; i++) { for (const d of r.now) { expect([first[0], first[1]]).not.toContain(d.id); expect(['G', 'PG', 'TV-G', 'TV-PG', 'TV-Y', 'TV-Y7']).toContain(byId.get(d.id)!.cert); }
      r.now.forEach(d => [0, 1].forEach(w => vote(r, w, r.round, d.id, 'no'))); more(r, r.round, TITLES); }
  });
  it('a shared Yes wins at once; then yes and maybe; then two maybes; a No always counts', () => {
    expect(outcome(votes(['maybe', 'yes'], ['maybe', 'yes']))).toMatchObject({kind: 'yes'});
    expect(outcome(votes(['yes', 'maybe', 'no'], ['no', 'maybe', 'yes']))).toMatchObject({kind: 'maybe'});
    const c = votes(['maybe', 'no', 'yes'], ['maybe', 'yes', 'maybe']); expect(outcome(c)).toEqual({kind: 'close', id: c.now[2].id});
    expect(outcome(votes(['yes', 'no', 'maybe'], ['no', 'yes', 'no']))).toEqual({kind: 'none'}); expect(outcome(votes(['yes', 'yes', 'yes'], ['no']))).toBeNull();
  });
  it('Three more: waits for a result, never repeats, and two taps at once deal once', () => {
    const r = votes(['no', 'no', 'no'], ['no', 'no', 'no']), seen = r.now.map(d => d.id), round = r.round;
    more(r, round, TITLES); more(r, round, TITLES); expect(r.round).toBe(round + 1); expect(r.now.some(d => seen.includes(d.id))).toBe(false);
    const now = r.now; more(r, r.round, TITLES); expect(r.now).toBe(now); vote(r, 0, round, seen[0], 'yes'); expect(r.people[0].votes).toEqual({});
  });
  it('holds two, knows its own people, and refuses nonsense', () => {
    const r = playing(); expect(() => join(r, 'k3', B())).toThrow(Refused); expect(() => seat(r, 'k3')).toThrow(Refused); expect(() => seat(r, '')).toThrow(Refused);
    expect(() => prefsFrom({mood: '<b>', genre: 'Any', type: 'TV', limit: 60})).toThrow(Refused); expect(() => open('k', ['Blockbuster'], B())).toThrow(Refused); expect(() => vote(r, 0, r.round, 'nope', 'yes')).toThrow(Refused);
    expect(brings({age: 9, out: ['x', 5, TITLES[0].id, TITLES[0].id], old: 'no'}, byId)).toEqual({age: 3, out: [TITLES[0].id], old: [], services: [], owns: [], saved: []});
    leave(r); expect(view(r, 0).ended).toBe(true); expect(() => answer(r, 0, A1, TITLES)).toThrow(Refused);
  });
  it('stops when nothing fits both, and takes turns only when asked, once', () => {
    const r = open('k1', ['Netflix'], B()); join(r, 'k2', B()); answer(r, 0, P({genres: ['Comedy']}), TITLES); answer(r, 1, P({genres: ['Crime']}), TITLES);
    const no = () => r.now.forEach(d => [0, 1].forEach(w => vote(r, w, r.round, d.id, 'no')));
    for (let i = 0; ; i++) { expect(i).toBeLessThan(99); for (const d of r.now) { const g = byId.get(d.id)!.genres; expect(g).toContain('Comedy'); expect(g).toContain('Crime'); }
      const round = r.round; if (r.left) { split(r, round, TITLES); expect(r.round).toBe(round); } no(); if (!r.left) break; more(r, round, TITLES); }
    const {split: n, round} = view(r, 0); expect(n).toBeGreaterThan(0); split(r, round, TITLES); split(r, round, TITLES); expect(r.round).toBe(round + 1); expect(r.now.map(d => d.side).sort()).not.toContain('both'); expect(r.left + r.now.length).toBe(n);
    answer(r, 0, P({genres: ['Comedy']}), TITLES); expect(r.now[0].side).toBe('both');
  });
  it('understands a phone that still has the page from before two genres', () => {
    const old = (genre: string) => prefsFrom({mood: 'Funny', genre, type: 'Either', limit: 180}); expect(old('Horror').genres).toEqual(['Horror']); expect(old('Any').genres).toEqual([]);
    for (const genres of [['Horror', 'Horror'], ['Comedy', 'Crime', 'War'], ['<b>'], [5]]) expect(() => prefsFrom({mood: 'Any', genres, type: 'TV', limit: 60})).toThrow(Refused);
  });
  it('new answers deal afresh for both', () => { const r = votes(['yes', 'yes', 'yes'], ['yes']); answer(r, 0, P({genres: ['Comedy']}), TITLES); expect(outcome(r)).toBeNull(); expect(view(r, 1).votes).toEqual({}); });
});

describe('The same two again', () => {
  const pair = () => { const r = playing(); keep(r, 0); keep(r, 1); return r; };
  it('takes both, and each sees where it stands', () => {
    const r = playing(); expect(view(r, 0).pair).toBe('none'); keep(r, 0); expect([view(r, 0).pair, view(r, 1).pair, paired(r)]).toEqual(['asked', 'theyAsk', false]);
    keep(r, 1); expect([view(r, 0).pair, view(r, 1).pair, paired(r)]).toEqual(['yes', 'yes', true]);
    expect(() => keep(open('k', ['Netflix'], B()), 0)).toThrow(Refused); expect(() => again(playing(), 0, B(), ['Netflix'])).toThrow(Refused);
  });
  it('keeps nothing of the evening but the two keys', () => {
    const r = pair(), id = r.now[0].id; r.people[0].out = [id]; vote(r, 0, r.round, id, 'yes'); rest(r);
    expect(r.people).toEqual(['k1', 'k2'].map(key => ({key, keep: true, away: true, age: 3, out: [], old: [], votes: {}}))); expect(JSON.stringify(r)).not.toMatch(/tmdb|Netflix|Horror|Romance/); expect(view(r, 0)).toMatchObject({asleep: true, here: false, joined: false, mine: null, round: 0, result: null});
    expect(() => answer(r, 0, A1, TITLES)).toThrow(Refused);
  });
  it('starts from either phone, with that phone’s services, and deals once both are in', () => {
    const r = pair(); rest(r); again(r, 1, B({age: 1}), ['Hulu'], 'US'); expect(seat(r, 'k2')).toBe(0); expect(view(r, 0)).toMatchObject({host: true, joined: false, here: true, services: ['Hulu']}); expect(view(r, 1)).toMatchObject({host: false, here: false, asleep: false});
    answer(r, 0, A1, TITLES); expect(r.now).toEqual([]); expect(() => answer(r, 1, A2, TITLES)).toThrow(Refused);
    again(r, 1, B(), ['Netflix']); expect(r.services).toEqual(['Hulu']); expect(view(r, 0).joined).toBe(true); answer(r, 1, A1, TITLES); expect(r.now).toHaveLength(3); for (const d of r.now) expect(byId.get(d.id)!.subs).toContain('Hulu');
  });
  it('both tapping Start at once is one evening; after a choice it begins afresh; without services it refuses and keeps the pair', () => {
    const r = pair(); rest(r); expect(() => again(r, 0, B(), [])).toThrow(Refused); expect(paired(r) && r.asleep).toBe(true);
    again(r, 0, B(), ['Netflix']); again(r, 1, B(), ['Hulu']); again(r, 0, B(), ['Hulu']); expect(r.services).toEqual(['Netflix']); expect(r.people.some(p => p.away)).toBe(false);
    answer(r, 0, P(), TITLES); answer(r, 1, P(), TITLES); const id = r.now[0].id; vote(r, 0, r.round, id, 'yes'); vote(r, 1, r.round, id, 'yes'); expect(outcome(r)).toBeTruthy(); again(r, 1, B(), ['Hulu']); expect(outcome(r)).toBeNull(); expect(r.services).toEqual(['Hulu']); expect(view(r, 1).here).toBe(false);
  });
  it('leaving ends the evening, not the pair; ending the pair leaves the evening alone', () => {
    const r = pair(); leave(r); expect([r.asleep, paired(r), !!r.ended]).toEqual([true, true, false]); part(r); expect(view(r, 0)).toMatchObject({ended: true, pair: 'none'}); expect(() => again(r, 0, B(), ['Netflix'])).toThrow(Refused);
    const s = pair(); part(s); expect(s.now).toHaveLength(3); expect(view(s, 1)).toMatchObject({ended: false, pair: 'none', here: true}); leave(s); expect(s.ended).toBe(true);
  });
});
