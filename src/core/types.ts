export const SERVICES = ['Netflix', 'Hulu', 'Disney+', 'Prime Video', 'Apple TV', 'HBO Max', 'Peacock', 'Paramount+'] as const;
export type Service = (typeof SERVICES)[number];
export const MOODS = ['Funny', 'Relaxed', 'Suspenseful', 'Exciting', 'Clever'] as const;
export type Mood = (typeof MOODS)[number];
export const GENRES = ['Any', 'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Musical', 'Mystery', 'Reality', 'Romance', 'Sci-Fi', 'Sports', 'Thriller'] as const;
export type Kind = 'Movie' | 'TV';

export interface Title {
  id: string; legacyId?: string; name: string; type: Kind; year: number;
  genres: string[]; moods: string[]; minutes: number; about: string; cert: string;
  score: number; votes: number; poster: string; posterAlt?: string;
  /** Included with a subscription in the US, on the catalog's `checked` date. */
  subs: string[]; free: string[]; rent: string[]; buy: string[];
  /** This title's own page on a service, where one is known. */
  links: Record<string, string>;
  actors: string[]; directors: string[]; producers: string[];
}
export interface Prefs { mood: string; genre: string; type: 'Either' | Kind; limit: number }
export const defaultPrefs = (): Prefs => ({mood: 'Funny', genre: 'Any', type: 'Either', limit: 180});

export type Status = 'saved' | 'watched' | 'skip';
/** What's remembered about a title: enough to show it even if it later leaves the catalog. */
export interface Entry { status: Status; at: number; name: string; type: Kind; year: number; poster: string; posterAlt?: string }
export type Library = Record<string, Entry>;
