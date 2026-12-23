export const SERVICES = ['Netflix', 'Hulu', 'Disney+', 'Prime Video', 'Apple TV', 'HBO Max', 'Peacock', 'Paramount+'] as const;
export type Service = (typeof SERVICES)[number];
export const MOODS = ['Funny', 'Relaxed', 'Suspenseful', 'Exciting', 'Clever'] as const;
export type Mood = (typeof MOODS)[number];
export const GENRES = ['Any', 'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Musical', 'Mystery', 'Reality', 'Romance', 'Sci-Fi', 'Sports', 'Thriller'] as const;
export type Kind = 'Movie' | 'TV';

export interface Title {
  id: string; legacyId?: string; name: string; type: Kind; year: number;
  genres: string[]; moods: string[]; minutes: number; about: string; cert: string;
  /** Series only: [season, episodes out], and whether it's over for good. */
  seasons?: [number, number][]; ended?: boolean;
  score: number; votes: number; poster: string; posterAlt?: string;
  /** Included with a subscription in the US, on the catalog's `checked` date. */
  subs: string[]; free: string[]; rent: string[]; buy: string[];
  /** This title's own page on a service, where one is known. */
  links: Record<string, string>;
  actors: string[]; directors: string[]; producers: string[];
}
/** Highest age rating to offer. Unrated titles (undefined) are left out as soon as a limit is set. */
export const AGES: [number, string][] = [[3, 'No limit'], [2, 'PG-13 and TV-14'], [1, 'PG and TV-PG'], [0, 'G, TV-G and TV-Y7']];
const AGE: Record<string, number> = {G: 0, 'TV-G': 0, 'TV-Y': 0, 'TV-Y7': 0, PG: 1, 'TV-PG': 1, 'PG-13': 2, 'TV-14': 2, R: 3, 'TV-MA': 3, 'NC-17': 3};
export const ageOk = (t: Pick<Title, 'cert'>, max: number) => max >= 3 || (AGE[t.cert] ?? 9) <= max;

export interface Prefs { mood: string; genre: string; type: 'Either' | Kind; limit: number }
export const defaultPrefs = (): Prefs => ({mood: 'Funny', genre: 'Any', type: 'Either', limit: 180});

export type Status = 'saved' | 'watching' | 'watched' | 'skip';
/** What's remembered about a title: enough to show it even if it later leaves the catalog. */
export interface Entry { status: Status; at: number; name: string; type: Kind; year: number; poster: string; posterAlt?: string; season?: number; episode?: number }
export type Library = Record<string, Entry>;
