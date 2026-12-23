import {describe, expect, it} from 'vitest';
import {said, when, word} from '../../src/core/cinema';
// @ts-expect-error plain JavaScript, shared with the scripts
import {opensIn} from '../../src/core/tmdb.js';
const at = (type: number, day: string) => ({type, release_date: day + 'T00:00:00.000Z'}), film = (...l: object[]) => ({release_dates: {results: [{iso_3166_1: 'US', release_dates: l}]}});

describe('In cinemas now', () => {
  it('counts from the day itself: six weeks back, one week ahead', () => {
    const t = '2026-12-23'; expect(when('2026-12-23', t)).toBe('now'); expect(when('2026-11-11', t)).toBe('now'); expect(when('2026-11-10', t)).toBeNull(); expect(when('2026-12-24', t)).toBe('soon'); expect(when('2026-12-30', t)).toBe('soon'); expect(when('2026-12-31', t)).toBeNull();
    for (const bad of [undefined, '', 'soon', '2026-1-1']) expect(when(bad, t)).toBeNull();
    expect(said('2026-12-18', t)).toBe('Since December 18'); expect(said('2026-12-25', t)).toBe('From December 25'); expect([word('US'), word('CA'), word('AU')]).toEqual(['theaters', 'theatres', 'cinemas']);
  });
  it('takes the first day in cinemas: not a premiere, not at home, not a re-release', () => {
    expect(opensIn(film(at(1, '2026-12-01'), at(4, '2026-12-05'), at(3, '2026-12-18')), 'US')).toBe('2026-12-18');
    expect(opensIn(film(at(3, '2026-12-10'), at(3, '2006-12-08')), 'US')).toBe('2006-12-08'); expect(opensIn(film(at(2, '2026-11-20'), at(3, '2026-12-18')), 'US')).toBe('2026-12-18'); expect(opensIn(film(at(2, '2026-12-11')), 'US')).toBe('2026-12-11');
    expect(opensIn(film(at(4, '2026-12-05')), 'US')).toBeUndefined(); expect(opensIn(film(at(3, '2026-12-18')), 'AU')).toBeUndefined(); expect(opensIn({}, 'US')).toBeUndefined();
  });
});
