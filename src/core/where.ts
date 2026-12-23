// Countries, and what each service is called, costs and links to there.
import list from './services.json' with {type: 'json'};

export const COUNTRIES = {
  US: {name: 'United States', the: 'the United States', watch: 'us'}, AU: {name: 'Australia', the: 'Australia', watch: 'au'},
  GB: {name: 'United Kingdom', the: 'the United Kingdom', watch: 'uk'}, CA: {name: 'Canada', the: 'Canada', watch: 'ca'},
  NZ: {name: 'New Zealand', the: 'New Zealand', watch: 'nz'}, IE: {name: 'Ireland', the: 'Ireland', watch: 'ie'},
} as const;
export type Code = keyof typeof COUNTRIES;
export const CODES = Object.keys(COUNTRIES) as Code[];
export const isCode = (v: unknown): v is Code => typeof v === 'string' && Object.hasOwn(COUNTRIES, v);

interface Info { name: string; ids: number[]; in: string[]; free?: string; find?: string }
const INFO = list as Info[], byName = new Map(INFO.map(s => [s.name, s]));
/** Every service in every country. A saved library link holds their numbers, so the order never changes. */
export const SERVICES: readonly string[] = INFO.map(s => s.name);
export const servicesIn = (c: Code) => INFO.filter(s => s.in.includes(c)).map(s => s.name);
/** Nothing to pay: with ads, with a library card, or with a TV licence. */
export const isFree = (s: string) => !!byName.get(s)?.free;
export const freeHow = (s: string) => ({ads: 'With ads', library: 'With a library card', licence: 'With a TV licence', free: 'No ads'})[byName.get(s)?.free ?? ''] ?? '';

/** The title's own page on a service, for the country it's watched in. */
export function pageOn(service: string, url: string | undefined, c: Code): string | undefined {
  if (!url) return undefined;
  if (service === 'Apple TV') return url.replace(/^https:\/\/tv\.apple\.com\/(?:[a-z]{2}\/)?/, `https://tv.apple.com/${c.toLowerCase()}/`);
  // Amazon's page numbers differ from country to country, and ours are the US ones.
  if (service === 'Prime Video' && c !== 'US') return undefined;
  return url;
}
/** Where we don't know the title's own page: the service's search, with the name filled in. Only for services where that was seen to work. */
export const findOn = (service: string, name: string, c: Code) => byName.get(service)?.find?.replace('{cc}', c.toLowerCase()).replace('{q}', encodeURIComponent(name));

const CANADA = /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton|Whitehorse|Yellowknife|Iqaluit|Goose_Bay|Glace_Bay|Thunder_Bay|Dawson|Dawson_Creek|Fort_Nelson|Creston|Inuvik|Cambridge_Bay|Rankin_Inlet|Resolute|Swift_Current|Atikokan|Blanc-Sablon|Nipigon|Rainy_River|Pangnirtung|Coral_Harbour)$/;
/** A first guess from the device's own clock and language; nothing is looked up. */
export function guess(zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '', language = globalThis.navigator?.language ?? ''): Code {
  if (zone.startsWith('Australia/')) return 'AU';
  if (/^Pacific\/(Auckland|Chatham)$/.test(zone)) return 'NZ';
  if (zone === 'Europe/Dublin') return 'IE';
  if (/^Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)$/.test(zone)) return 'GB';
  if (CANADA.test(zone)) return 'CA';
  if (/^(America|US)\//.test(zone)) return 'US';
  const from = language.split('-').pop()!.toUpperCase();
  return isCode(from) ? from : 'US';
}
