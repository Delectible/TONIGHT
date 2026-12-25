// Titles someone owns, on disc or bought. For picks that's one more service, that only they have.
import type {Title} from './types';
export const MINE = 'Yours';
export const withOwn = (titles: Title[], owns: Record<string, unknown>) => Object.keys(owns).length ? titles.map(t => owns[t.id] ? {...t, subs: [...t.subs, MINE]} : t) : titles;
