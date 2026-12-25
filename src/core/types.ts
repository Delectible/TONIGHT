export {SERVICES} from './where';
export const MOODS = ['Funny', 'Relaxed', 'Suspenseful', 'Exciting', 'Clever'] as const;
/** Just Me only, in the place of a mood: closest to the titles with a heart. */
export const FAVORITES = 'Favorites';
export type Mood = (typeof MOODS)[number];
/** Most asked for first, so the big ones are on the screen without scrolling. */
export const GENRES = ['Comedy', 'Action', 'Drama', 'Horror', 'Thriller', 'Romance', 'Crime', 'Sci-Fi', 'Mystery', 'Adventure', 'Fantasy', 'Animation', 'Family', 'Musical', 'History', 'War', 'Western', 'Sports', 'Reality', 'Documentary'] as const;
export const MOST_GENRES = 2;
export type Kind = 'Movie' | 'TV';

export interface Title {
  id: string; legacyId?: string; name: string; type: Kind; year: number;
  genres: string[]; moods: string[]; minutes: number; about: string; cert: string;
  /** Series only: [season, episodes out], and whether it's over for good. */
  seasons?: [number, number][]; ended?: boolean;
  /** On YouTube, checked to play on other pages. */
  trailer?: string;
  score: number; votes: number; poster: string; posterAlt?: string;
  /** What the story is about: numbers into core/story.json. */
  words?: number[];
  /** Other names it goes by. */
  aka?: string[];
  /** In one country, on the catalog's `checked` date: on which services, and where else it's free, to rent or to buy. */
  subs: string[]; free: string[]; rent: string[]; buy: string[];
  /** This title's own page on a service, where one is known. */
  links: Record<string, string>;
  actors: string[]; directors: string[]; producers: string[];
}
/** Something people search for that isn't one title: a film series, a studio, a set of our own. */
export interface Group { name: string; aka: string[]; byVotes: boolean; ids: string[] }
/** Highest age rating to offer. Unrated titles (undefined) are left out as soon as a limit is set. */
export const AGES: [number, string][] = [[3, 'No limit'], [2, 'PG-13 and TV-14'], [1, 'PG and TV-PG'], [0, 'G, TV-G and TV-Y7']];
const AGE: Record<string, number> = {G: 0, 'TV-G': 0, 'TV-Y': 0, 'TV-Y7': 0, PG: 1, 'TV-PG': 1, 'PG-13': 2, 'TV-14': 2, R: 3, 'TV-MA': 3, 'NC-17': 3};
export const ageOk = (t: Pick<Title, 'cert'>, max: number) => max >= 3 || (AGE[t.cert] ?? 9) <= max;

/** What someone asked for. Every part is a rule: mood 'Any' and no genres mean they don't mind; two genres mean both at once. */
export interface Prefs { mood: string; genres: string[]; type: 'Either' | Kind | 'Short'; limit: number; /** Has to be over by then: a moment, in milliseconds. */ by?: number; /** Together: a title they love to start from. Both people see this one. */ like?: string; /** Just Me: only from the watchlist, or favorites to watch again. */ from?: 'saved' | 'loved' }
export const defaultPrefs = (): Prefs => ({mood: 'Any', genres: [], type: 'Either', limit: 180});
/** Answers from before 0.12 had one `genre`, or 'Any'. Rooms and open pages may still hold them. */
export const asPrefs = (v: Prefs & {genre?: unknown}): Prefs => ({mood: v.mood, genres: Array.isArray(v.genres) ? v.genres : typeof v.genre === 'string' && v.genre !== 'Any' ? [v.genre] : [], type: v.type, limit: v.limit, ...(Number.isInteger(v.by) ? {by: v.by} : {}), ...(typeof v.like === 'string' ? {like: v.like} : {}), ...(v.from === 'saved' || v.from === 'loved' ? {from: v.from} : {})});

/** A series that's over, and ten hours or less in all: done in a weekend. */
export const WEEKEND = 600;
export const total = (t: Title) => (t.seasons ?? []).reduce((n, [, e]) => n + e, 0) * t.minutes;
export const isShort = (t: Title) => t.type === 'TV' && !!t.ended && total(t) > 0 && total(t) <= WEEKEND;

export type Status = 'saved' | 'watching' | 'watched' | 'skip';
/** What's remembered about a title: enough to show it even if it later leaves the catalog. */
export interface Entry { status: Status; at: number; name: string; type: Kind; year: number; poster: string; posterAlt?: string; season?: number; episode?: number; /** A series the two of you watch together. */ two?: boolean }
export type Library = Record<string, Entry>;
/** A heart, apart from the library: a favorite can be saved, watched, or neither. */
export type Known = Pick<Entry, 'name' | 'type' | 'year' | 'poster' | 'posterAlt'>;
export type Loves = Record<string, Known & {at: number}>;
