// What's in cinemas in one country. The server collects it (site/list.js); the dates decide here, on the day itself.
import type {Code} from './where';
/** Six weeks back, and what opens in the coming week. */
export const BACK = 42, AHEAD = 7;
export const word = (c: Code) => c === 'US' ? 'theaters' : c === 'CA' ? 'theatres' : 'cinemas';
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** Already there, still to come, or neither. */
export function when(opens: string | undefined, today: string): 'now' | 'soon' | null {
  if (!opens || !/^\d{4}-\d\d-\d\d$/.test(opens)) return null;
  const since = days(opens, today); return since >= 0 ? since <= BACK ? 'now' : null : -since <= AHEAD ? 'soon' : null;
}
export const said = (opens: string, today: string) => `${when(opens, today) === 'soon' ? 'From' : 'Since'} ${new Date(opens + 'T12:00:00').toLocaleDateString('en-US', {month: 'long', day: 'numeric'})}`;
