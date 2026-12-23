// Where someone is in a series. Pure. `season` and `episode` always name the next one to watch.
import type {Entry, Title} from './types';

export interface At { season: number; episode: number }
type Show = Pick<Title, 'seasons' | 'ended'>;
export const start = (t: Show): At => ({season: t.seasons?.[0]?.[0] ?? 1, episode: 1});
/** The next episode that's out, or null when caught up. A new season picks up by itself once the catalog knows it. */
export function next(t: Show | undefined, e: Partial<At>): At | null {
  const at = {season: e.season ?? 1, episode: e.episode ?? 1}, list = t?.seasons;
  if (!list?.length) return at;
  const here = list.find(([n]) => n === at.season);
  if (here && at.episode <= here[1]) return at;
  const later = list.find(([n]) => n > at.season);
  return later ? {season: later[0], episode: 1} : null;
}
/** After watching the next one. `finished` only when the series has really ended. */
export function advance(t: Show | undefined, e: Partial<At>): {at: At; finished: boolean} {
  const now = next(t, e) ?? {season: e.season ?? 1, episode: e.episode ?? 1}, at = {season: now.season, episode: now.episode + 1}, then = next(t, at);
  return {at: then ?? at, finished: !then && !!t?.ended};
}
export const place = (a: At) => `Season ${a.season}, episode ${a.episode}`;
export const short = (t: Show | undefined, e: Entry) => { const n = next(t, e); return n ? `S${n.season} E${n.episode}` : 'Caught up'; };
