import {expect, it} from 'vitest';
import {hear, mark, say, spoken} from '../../src/core/player';
it('understands the player, and nothing else', () => {
  expect(hear('{"event":"onReady","info":null}')).toEqual({ready: true}); expect(hear('{"event":"onStateChange","info":0}')).toEqual({state: 0}); expect(hear('{"event":"onError","info":150}')).toEqual({wrong: true});
  expect(hear(JSON.stringify({event: 'infoDelivery', info: {playerState: 1, currentTime: 12.5, duration: 176, muted: false}}))).toEqual({state: 1, now: 12.5, long: 176, mute: false});
  expect(hear(JSON.stringify({event: 'apiInfoDelivery', info: {captions: {tracklist: [{languageCode: 'de'}, {}]}}}))).toEqual({tracks: [{languageCode: 'de'}]}); expect(hear(JSON.stringify({event: 'apiInfoDelivery', info: {captions: {tracklist: []}}}))).toEqual({});
  for (const x of [null, 7, {}, 'x', 'null', '"a"', '{"event":"infoDelivery","info":{"currentTime":"<b>","duration":null}}']) expect(hear(x)).toEqual({});
});
it('says it, and writes the time', () => { expect(JSON.parse(say('seekTo', [5, true]))).toMatchObject({event: 'command', func: 'seekTo', args: [5, true]}); expect(spoken([{languageCode: 'es'}, {languageCode: 'en-GB'}])).toBe('en-GB'); expect(spoken([{languageCode: 'es'}])).toBe('es'); expect([0, 75.9, 600].map(mark)).toEqual(['0:00', '1:15', '10:00']); });
