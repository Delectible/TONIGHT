import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {coupleBatch, moreLike, soloBatch, withRent} from '../../src/core/engine';
import {nearTo, pieces} from '../../src/core/like';
import {answer, brings, join, open, prefsFrom, view} from '../../src/core/room';
import {defaultPrefs, type Prefs} from '../../src/core/types';
const S = ['Netflix', 'Hulu', 'HBO Max', 'Disney+'], N = (n: string) => TITLES.find(t => t.name === n)!, P = (x: Partial<Prefs> = {}): Prefs => ({...defaultPrefs(), ...x});
const included = (t: {subs: string[]}) => t.subs.some(s => S.includes(s));

describe('More like this', () => {
  it('only claims what a title really shares, and says what is missing', () => {
    for (const name of ['Ocean\'s Eleven', 'Severance', 'Paddington 2', 'Superbad']) {
      const near = nearTo(TITLES, N(name).id)!, all = pieces(TITLES, near.from), liked = [all[0], all.at(-1)!], shown: string[] = [];
      for (let i = 0; i < 4; i++) { const b = moreLike(TITLES, S, {}, near, liked, shown); if (!b.picks.length) break;
        for (const p of b.picks) { expect(shown).not.toContain(p.title.id); shown.push(p.title.id); expect(p.title.id).not.toBe(near.from.id); expect(included(p.title)).toBe(true);
          if (p.label === 'Same Kind') continue; const [has, not = ''] = p.reason.split(', but not ');
          for (const x of liked) expect((x.in(p.title) ? has : not).includes(x.label)).toBe(true); } }
    }
  });
  it('leaves out what you watched, and works without any services', () => {
    const near = nearTo(TITLES, N('Superbad').id)!, first = moreLike(TITLES, S, {}, near, [], []).picks[0].title;
    const lib = {[first.id]: {status: 'watched' as const, at: 1, name: '', type: first.type, year: 0, poster: ''}};
    expect(moreLike(TITLES, S, lib, near, [], []).picks.map(p => p.title.id)).not.toContain(first.id);
    expect(moreLike(TITLES, null, {}, near, [], []).picks).toHaveLength(3); expect(nearTo(TITLES, 'nope')).toBeUndefined();
  });
});

describe('One favorite each', () => {
  const a = N('Superbad'), b = N('Heat'), near = {a: nearTo(TITLES, a.id), b: nearTo(TITLES, b.id)};
  it('finds titles that share something with both, never the two themselves', () => {
    const got = coupleBatch(TITLES, S, {}, P(), P(), [], undefined, false, [], near); expect(got.picks).toHaveLength(3);
    for (const p of got.picks) { expect([a.id, b.id]).not.toContain(p.title.id); expect(near.a!.to.has(p.title.id) && near.b!.to.has(p.title.id)).toBe(true); expect(p.reason).toContain('Like Superbad: '); expect(p.reason).toContain('Like Heat: '); }
  });
  it('keeps to the other answers, and works when only one of them starts from a title', () => {
    const got = coupleBatch(TITLES, S, {}, P({type: 'Movie'}), P({limit: 120}), [], undefined, false, [], {a: near.a}); expect(got.picks).toHaveLength(3);
    for (const p of got.picks) { expect(p.title.type).toBe('Movie'); expect(p.title.minutes).toBeLessThanOrEqual(120); expect(p.reason).toContain('Like Superbad: '); }
  });
  it('works in a room, tells both why, and still keeps the other answers private', () => {
    const r = open('k1', S, brings({}, byId)); join(r, 'k2', brings({}, byId)); answer(r, 0, P({like: a.id}), TITLES); expect(JSON.stringify(view(r, 1))).not.toContain(a.id);
    answer(r, 1, P({genres: ['Comedy']}), TITLES); const seen = view(r, 1);
    expect(seen.picks).toHaveLength(3); for (const p of seen.picks) expect(p.why).toContain('Like Superbad: '); expect(JSON.stringify(view(r, 0))).not.toContain('"Comedy"');
  });
  it('takes only titles we know from the other phone', () => {
    const raw = {...P(), like: '<b>x</b>'}; expect(prefsFrom(raw, byId).like).toBeUndefined(); expect(prefsFrom({...raw, like: a.id}, byId).like).toBe(a.id); expect(prefsFrom({...raw, like: 7}, byId).like).toBeUndefined();
  });
});

describe('Rentals', () => {
  const deal = (rent: boolean, shown: string[] = [], p = P()) => withRent(S, rent, s => soloBatch(TITLES, s, {}, p, shown));
  it('are never offered unless asked for', () => { for (const p of deal(false).picks) expect(included(p.title)).toBe(true); });
  it('are one of the three, to rent and not included', () => {
    const shown: string[] = []; for (let i = 0; i < 5; i++) { const b = deal(true, shown), out = b.picks.filter(p => !included(p.title)); expect(b.picks).toHaveLength(3); expect(out).toHaveLength(1); expect(out[0].label).toBe('Worth Renting'); expect(out[0].reason).not.toContain('best match'); expect(out[0].title.rent.length).toBeGreaterThan(0); expect(new Set([...shown, ...b.picks.map(p => p.title.id)]).size).toBe(shown.length + 3); shown.push(...b.picks.map(p => p.title.id)); }
  });
  it('count what is left right down to the last one', () => {
    const p = P({genres: ['Western'], type: 'Movie'}), shown: string[] = []; let left = deal(true, [], p).total;
    for (let i = 0; i < 300 && left; i++) { const b = deal(true, shown, p); expect(b.picks.length).toBeGreaterThan(0); left -= b.picks.length; expect(b.left).toBe(left); shown.push(...b.picks.map(x => x.title.id)); }
    expect(left).toBe(0);
  });
});
