// What YouTube's player and our buttons say to each other: the messages its own iframe script sends, without loading that script. Pure.
export interface Track { languageCode: string }
export interface Heard { ready?: boolean; /** -1 not begun, 0 over, 1 playing, 2 paused, 3 loading, 5 waiting for a tap. */ state?: number; now?: number; long?: number; mute?: boolean; tracks?: Track[]; wrong?: boolean }
export const say = (func: string, args: unknown[] = []) => JSON.stringify({event: 'command', func, args, id: 1, channel: 'widget'});
const num = (v: unknown) => typeof v === 'number' && isFinite(v) && v >= -1 ? v : undefined;
/** Anything it doesn't know is nothing at all. */
export function hear(data: unknown): Heard {
  let m: any; try { m = typeof data === 'string' ? JSON.parse(data) : null; } catch { return {}; } if (!m || typeof m !== 'object') return {};
  if (m.event === 'onError') return {wrong: true};
  const i = m.info && typeof m.info === 'object' ? m.info : {}, h: Heard = {}, list = (i.captions ?? m.info?.captions)?.tracklist;
  if (m.event === 'onReady' || m.event === 'initialDelivery' || m.event === 'alreadyInitialized') h.ready = true;
  const state = m.event === 'onStateChange' ? num(m.info) : num(i.playerState); if (state !== undefined) h.state = state;
  if (num(i.currentTime) !== undefined) h.now = Math.max(0, i.currentTime); if (num(i.duration)) h.long = i.duration; if (typeof i.muted === 'boolean') h.mute = i.muted;
  if (Array.isArray(list)) { const l = list.filter((t: any) => typeof t?.languageCode === 'string'); if (l.length) h.tracks = l; }
  return h;
}
/** Subtitles in English, as the trailers are; else the first there is. */
export const spoken = (l: Track[]) => (l.find(t => /^en\b/.test(t.languageCode)) ?? l[0])?.languageCode ?? 'en';
/** 75 is 1:15. */
export const mark = (s: number) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
