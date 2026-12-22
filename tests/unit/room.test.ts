import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {Refused, answer, brings, join, leave, more, open, outcome, prefsFrom, seat, view, vote, type Vote} from '../../src/core/room';
import {defaultPrefs, type Prefs} from '../../src/core/types';

const P = (x: Partial<Prefs> = {}): Prefs => ({...defaultPrefs(), ...x}), B = (x = {}) => brings(x, byId);
const A1 = P({genre: 'Romance', mood: 'Relaxed'}), A2 = P({genre: 'Horror', mood: 'Suspenseful'});
function playing(a = A1, b = A2, x = {}, y = {}) { const r = open('k1', ['Netflix', 'Hulu'], B(x)); join(r, 'k2', B(y)); answer(r, 0, a, TITLES); answer(r, 1, b, TITLES); return r; }
const votes = (a: Vote[], b: Vote[]) => { const r = playing(); r.now.forEach((d, i) => { if (a[i]) vote(r, 0, r.round, d.id, a[i]); if (b[i]) vote(r, 1, r.round, d.id, b[i]); }); return r; };

describe('A room for two phones', () => {
  it('deals only when both have answered, the same three for both', () => {
    const r = open('k1', ['Netflix'], B()); answer(r, 0, A1, TITLES); expect(view(r, 0).picks).toEqual([]);
    join(r, 'k2', B()); expect(view(r, 0)).toMatchObject({joined: true, theirsIn: false}); answer(r, 1, A2, TITLES);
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
    expect(brings({age: 9, out: ['x', 5, TITLES[0].id, TITLES[0].id], old: 'no'}, byId)).toEqual({age: 3, out: [TITLES[0].id], old: []});
    leave(r); expect(view(r, 0).ended).toBe(true); expect(() => answer(r, 0, A1, TITLES)).toThrow(Refused);
  });
  it('new answers deal afresh for both', () => { const r = votes(['yes', 'yes', 'yes'], ['yes']); answer(r, 0, P({genre: 'Comedy'}), TITLES); expect(outcome(r)).toBeNull(); expect(view(r, 1).votes).toEqual({}); });
});
