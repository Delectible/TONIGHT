// Finds titles by any of their names, people by what they did, and groups: film series, studios, "Star Wars Original Trilogy".
// Works on the catalog on the device.
import type {Group, Title} from './types';

export type Role = 'actor' | 'director' | 'producer';
export interface PersonHit { name: string; credits: {title: Title; roles: Role[]}[] }
export interface GroupHit { name: string; titles: Title[] }
export interface Results { /** The group that was asked for, whole. */ group: GroupHit | null; /** Others that match. */ more: GroupHit[]; titles: Title[]; people: PersonHit[]; role: Role | null; /** What we took it to mean, when nothing matched as typed. */ meant: string }

const ROMAN: Record<string, string> = {ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9'};
export const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/ø/g, 'o').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => ROMAN[w] ?? w).join(' ');

export function parse(input: string): {text: string; role: Role | null} {
  const m = input.trim().match(/^(actors?|actress(?:es)?|starring|directors?|directed by|producers?|produced by)\s*(?::|-|\s)\s*(.+)$/i);
  if (!m) return {text: input.trim(), role: null};
  return {text: m[2], role: /^(act|star)/i.test(m[1]) ? 'actor' : /^dir/i.test(m[1]) ? 'director' : 'producer'};
}
/** Every word typed must start a word of the name: "nolan" finds Christopher Nolan, "up" doesn't find Superstore. */
const fits = (words: string[], q: string[]) => q.every(x => words.some(w => w.startsWith(x)));
const near = (n: string, q: string) => n === q || n === 'the ' + q ? 2 : n.startsWith(q + ' ') || n.startsWith('the ' + q + ' ') ? 1 : 0;

const LIST: Record<Role, 'actors' | 'directors' | 'producers'> = {actor: 'actors', director: 'directors', producer: 'producers'};
interface Named { text: string; words: string[] }
interface Index { titles: {t: Title; names: Named[]; short: string; joined: string}[]; groups: {g: Group; names: Named[]; votes: number}[]; from: Group[]; byId: Map<string, Title>; vocabulary: Map<string, number> }
const NONE: Group[] = [];
const built = new WeakMap<Title[], Index>(), people = new Map<string, string[]>();
const named = (s: string): Named => { const text = plain(s); return {text, words: text.split(' ')}; };
const person = (n: string) => { let w = people.get(n); if (!w) people.set(n, w = plain(n).split(' ')); return w; };
/** "Studio Ghibli" is also just Ghibli, "Marvel Studios" just Marvel. */
const bare = (s: string) => s.replace(/\b(studios?|pictures|films?|entertainment|productions?|animation|company)\b/gi, '').trim();
function index(all: Title[], groups: Group[]): Index {
  const old = built.get(all); if (old?.from === groups) return old;
  const byId = new Map(all.map(t => [t.id, t])), vocabulary = new Map<string, number>(), learn = (w: string[], n: number) => { for (const x of w) if (x.length > 3) vocabulary.set(x, (vocabulary.get(x) ?? 0) + n); };
  const made: Index = {from: groups, byId, vocabulary,
    titles: all.map(t => { const names = [t.name, ...(t.aka ?? [])].map(named), w = names[0].words; learn(names[0].words, t.votes); for (const k of ['actors', 'directors'] as const) for (const p of t[k]) learn(person(p), t.votes / 4);
      return {t, names, joined: w.join(''), short: w.map(x => x[0]).join('')}; }),
    groups: groups.map(g => { const votes = g.ids.reduce((n, id) => n + (byId.get(id)?.votes ?? 0), 0), names = [...new Set([g.name, ...g.aka, ...(g.byVotes && bare(g.name).length > 2 ? [bare(g.name)] : [])])].map(named); for (const n of names) learn(n.words, votes / 4); return {g, votes, names}; })};
  built.set(all, made); return made;
}

export function search(all: Title[], input: string, groups: Group[] = NONE): Results {
  const at = index(all, groups), first = look(at, input);
  if (found(first) || !plain(input)) return first;
  // Nothing as typed. "ghibli movies" without the last word, then the nearest spelling of each word.
  const less = plain(input).replace(/( (movies?|films?|series|shows?|collection|franchise|saga|in order))+$/, '');
  const second = look(at, less); if (found(second)) return second;
  const near = less.split(' ').map(w => nearest(at.vocabulary, w)).join(' ');
  if (near !== less) { const third = look(at, near); if (found(third)) return {...third, meant: near}; }
  return first;
}
const found = (r: Results) => r.group || r.titles.length > 0 || r.people.length > 0;

function look(at: Index, input: string): Results {
  const {text, role} = parse(input), q = plain(text), words = q.split(' ').filter(Boolean);
  if (!words.length) return {group: null, more: [], titles: [], people: [], role: null, meant: ''};
  // The whole text can be a title too ("The Producers"), so a role word never hides one.
  const all = plain(input), typed = all.split(' ').filter(Boolean), letters = typed.length === 1 && typed[0].length > 2 && typed[0].length < 7 ? typed[0] : '';
  const rank = (e: Index['titles'][number]) => {
    if (e.names[0].text === all || e.names[0].text === 'the ' + all || e.joined === all.replace(/ /g, '')) return 5;
    if (e.names.some(n => near(n.text, all) === 2)) return 4;
    if (letters && (e.short === letters || e.short === 't' + letters && e.names[0].words[0] === 'the')) return 3;
    const own = fits(e.names[0].words, typed); return own ? 1 + near(e.names[0].text, all) : e.names.some(n => fits(n.words, typed)) ? 1 : 0;
  };
  let titles = at.titles.map(e => ({t: e.t, n: rank(e)})).filter(x => x.n).sort((a, b) => b.n - a.n || b.t.votes - a.t.votes).map(x => x.t);
  const whole = (e: Index['groups'][number]) => e.names.some(n => near(n.text, all) === 2);
  const hits = at.groups.filter(e => whole(e) || (all.length > 2 && e.names.some(n => fits(n.words, typed)))).sort((a, b) => +whole(b) - +whole(a) || b.votes - a.votes);
  const show = ({g}: Index['groups'][number]): GroupHit => ({name: g.name, titles: g.ids.map(id => at.byId.get(id)!).filter(Boolean).sort((a, b) => g.byVotes ? b.votes - a.votes : a.year - b.year)});
  const open = hits[0] && (whole(hits[0]) || !titles.length) ? hits[0] : undefined, group = open ? show(open) : null;
  if (group) titles = titles.filter(t => !group.titles.includes(t));
  const seen = new Map<string, PersonHit>();
  if (q.length >= 3) for (const {t} of at.titles) for (const r of role ? [role] : (['actor', 'director', 'producer'] as Role[])) for (const name of t[LIST[r]]) {
    if (!fits(person(name), words)) continue;
    const p = seen.get(name) ?? {name, credits: []}; seen.set(name, p);
    const c = p.credits.find(c => c.title.id === t.id);
    if (c) c.roles.push(r); else p.credits.push({title: t, roles: [r]});
  }
  const weight = (p: PersonHit) => (plain(p.name) === q ? 1e9 : 0) + p.credits.reduce((n, c) => n + c.title.votes, 0);
  const list = [...seen.values()].sort((a, b) => weight(b) - weight(a)).slice(0, 5);
  for (const p of list) p.credits.sort((a, b) => b.title.votes - a.title.votes);
  return {group, more: hits.filter(h => h !== open).slice(0, 6).map(show), titles: titles.slice(0, 12), people: list, role, meant: ''};
}
/** The best-known word one slip away (two in long words); the word itself if it's known or nothing is close. */
function nearest(vocabulary: Map<string, number>, w: string): string {
  if (w.length < 5 || vocabulary.has(w)) return w;
  const most = w.length > 7 ? 2 : 1; let best = w, score = 0;
  for (const [x, n] of vocabulary) { if (Math.abs(x.length - w.length) > most) continue; const d = slips(w, x, most); if (d <= most) { const s = n / 50 ** d; if (s > score) { score = s; best = x; } } }
  return best;
}
/** Letters added, dropped, changed or swapped. */
function slips(a: string, b: string, most: number): number {
  let older: number[] = [], last = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; for (let j = 1; j <= b.length; j++) { row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + +(a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1); }
    if (Math.min(...row) > most) return most + 1; older = last; last = row;
  }
  return last[b.length];
}
