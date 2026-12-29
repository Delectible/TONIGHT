import {expect, it} from 'vitest';
import {struggling} from '../../src/smooth';
it('knows a struggling phone from a hiccup, a 60 screen, or a page that was away', () => {
  expect(struggling(Array(30).fill(50))).toBe(true); expect(struggling(Array(90).fill(16.7))).toBe(false); expect(struggling(Array(180).fill(8.3))).toBe(false); expect(struggling(Array(45).fill(33.3))).toBe(false);
  expect(struggling([...Array(60).fill(16.7), ...Array(10).fill(80)])).toBe(false); expect(struggling(Array(20).fill(900))).toBe(false); expect(struggling([50, 50, 50])).toBe(false);
});
