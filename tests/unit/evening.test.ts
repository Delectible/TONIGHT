import {describe, expect, it} from 'vitest';
import {TITLES, byId} from '../../src/data';
import {soloPool} from '../../src/core/engine';
import {anew, episodes, finishes, heavy, passes, reasons, rules, tighter, timed} from '../../src/core/evening';
import {ROUNDS, answer, brings, choose, join, more, open, outcome, prefsFrom, rest, view, vote} from '../../src/core/room';
import {FAVORITES, defaultPrefs, isShort, total, type Prefs} from '../../src/core/types';

const P = (x: Partial<Prefs> = {}): Prefs => ({...defaultPrefs(), ...x}), H = 3_600_000, ALL = ['Netflix', 'Hulu'], at = (h: number, m = 0) => new Date(2026, 11, 25, h, m).getTime(), Y = 2026;
const named = (n: string) => TITLES.find(t => t.name === n)!;

describe('Done by', () => {
  it('nothing ends after it, and the shorter of the two limits counts', () => {
    const now = at(21, 7), p = P({by: at(23)}), got = soloPool(TITLES, ALL, {}, timed(p, now)); expect(got.length).toBeGreaterThan(50); for (const t of got) expect(now + t.minutes * 60_000).toBeLessThanOrEqual(p.by!);
    expect(got.some(t => t.minutes > 105)).toBe(true); expect(timed({...p, limit: 60}, now).limit).toBe(60); expect(soloPool(TITLES, ALL, {}, timed(p, at(23, 5)))).toEqual([]); expect(timed(P(), now)).toEqual(P());
  });
  it('offers half hours from half an hour ahead', () => {
    for (const [h, m, first] of [[21, 0, at(21, 30)], [21, 1, at(22)], [21, 40, at(22, 30)], [23, 45, at(24, 30)]]) { const l = finishes(at(h, m)); expect(l[0]).toBe(first); expect(l).toHaveLength(12); expect(l[11] - l[0]).toBe(5.5 * H); }
  });
  it('last time’s answers mean the same clock time tonight, or none', () => {
    const p = P({mood: FAVORITES, by: at(23)}), next = at(21) + 24 * H; expect(anew(p, next, true)).toEqual({...p, by: at(23) + 24 * H}); expect(anew(p, next, false).mood).toBe('Any');
    expect(anew(p, at(22, 50) + 24 * H, true).by).toBeUndefined(); expect(anew(p, at(9) + 24 * H, true).by).toBeUndefined(); expect(anew(P({by: at(24, 30)}), at(23) + 24 * H, true).by).toBe(at(24, 30) + 24 * H);
  });
});
describe('Short series', () => {
  it('are over, and ten hours or less in all', () => {
    const got = soloPool(TITLES, ALL, {}, P({type: 'Short'})); expect(got.length).toBeGreaterThan(20); for (const t of got) { expect(t.type).toBe('TV'); expect(t.ended).toBe(true); expect(total(t)).toBeLessThanOrEqual(600); expect(total(t)).toBe(episodes(t) * t.minutes); }
    expect(isShort(named('Chernobyl'))).toBe(true); expect(isShort(named('Breaking Bad'))).toBe(false); expect(isShort(named('Heat'))).toBe(false);
  });
});
describe('Not tonight', () => {
  it('rules out the title itself, and what’s like it in that way', () => {
    for (const t of TITLES) for (const [w] of reasons(t, [P()], Y)) if (w !== 'seen' && w !== 'no') expect(passes(t, rules(t, w, Y)), `${t.name} ${w}`).toBe(false);
    const heat = named('Heat'), n = rules(heat, 'long', Y); expect(n.long).toBeLessThan(heat.minutes * .86); for (const t of TITLES.filter(t => passes(t, n) && t.type === 'Movie')) expect(t.minutes).toBeLessThanOrEqual(n.long!);
    expect(passes(named('Breaking Bad'), n)).toBe(true); expect(rules(heat, 'no', Y)).toEqual({}); expect(rules(named('Breaking Bad'), 'long', Y)).toEqual({episodes: 37});
  });
  it('only offers reasons that are true, and that don’t undo the answers', () => {
    const of = (n: string, ...p: Prefs[]) => reasons(named(n), p.length ? p : [P()], Y).map(r => r[0]); expect(of('Heat')).toEqual(['long', 'old', 'heavy', 'seen', 'no']); expect(of('Heat', P({genres: ['Crime']}))).not.toContain('heavy'); expect(of('Heat', P(), P({genres: ['Drama']}))).not.toContain('heavy');
    expect(heavy(named('Paddington 2'))).toBe(false); expect(heavy(named('Forrest Gump'))).toBe(false); expect(heavy(named('Chernobyl'))).toBe(true);
  });
  it('the strictest of each counts', () => { expect(tighter({long: 100, since: 2000}, {long: 120, since: 2010, light: true})).toEqual({long: 100, since: 2010, light: true}); expect(tighter({}, {episodes: 5})).toEqual({episodes: 5}); });
});
describe('On two phones', () => {
  const B = (x = {}) => brings(x, byId), room = (a = P(), b = P(), now = 0) => { const r = open('k1', ALL, B()); join(r, 'k2', B()); answer(r, 0, a, TITLES, now); answer(r, 1, b, TITLES, now); return r; };
  const no = (r: ReturnType<typeof room>) => { for (const d of r.now) { vote(r, 0, r.round, d.id, 'no'); vote(r, 1, r.round, d.id, 'yes'); } };
  it('done by counts for both, at every round, and is nobody else’s business', () => {
    const now = at(21), r = room(P({by: at(23)}), P(), now), ok = () => { for (const d of r.now) expect(byId.get(d.id)!.minutes).toBeLessThanOrEqual(left); }; let left = 120; expect(r.now).toHaveLength(3); ok();
    expect(JSON.stringify(view(r, 1))).not.toContain(String(at(23))); no(r); left = 60; more(r, r.round, TITLES, at(22)); expect(r.now).toHaveLength(3); ok();
    expect(prefsFrom({...P(), by: at(23), type: 'Short'})).toEqual(P({by: at(23), type: 'Short'})); for (const by of ['x', -5, 1.5, null]) expect(prefsFrom({...P(), by}).by).toBeUndefined();
  });
  it('chooses one from the third round on, unseen, fitting both; and three more still works after it', () => {
    const r = room(P({genres: ['Comedy']})), seen: string[] = [];
    for (let i = 1; i < ROUNDS; i++) { seen.push(...r.now.map(d => d.id)); no(r); choose(r, r.round, TITLES); expect(r.round).toBe(i); more(r, r.round, TITLES); }
    seen.push(...r.now.map(d => d.id)); choose(r, r.round, TITLES); expect(r.round).toBe(ROUNDS); no(r); const left = r.left; choose(r, r.round, TITLES); choose(r, ROUNDS, TITLES); // both tapped
    expect(r.now).toHaveLength(1); expect(r.round).toBe(ROUNDS + 1); expect(r.left).toBe(left - 1); const id = r.now[0].id; expect(seen).not.toContain(id); expect(byId.get(id)!.genres).toContain('Comedy'); for (const w of [0, 1]) expect(view(r, w).result).toEqual({id, kind: 'chosen'});
    more(r, r.round, TITLES); expect(r.now).toHaveLength(3); expect(outcome(r)).toBeNull(); expect(r.now.map(d => d.id)).not.toContain(id); r.chosen = true; rest(r); expect(r.chosen).toBe(false);
  });
});
