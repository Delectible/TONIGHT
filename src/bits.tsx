// Pieces more than one page uses.
import {useLayoutEffect, useRef, useState} from 'preact/hooks';
import type {load} from './core/store';
import {short, start, type At} from './core/series';
import {GENRES, MOODS, MOST_GENRES, type Prefs, type Status, type Title} from './core/types';
import {Icon, type IconName} from './icons';
import {Logo} from './logos';

export const go = (path: string) => { location.hash = '#/' + path; };
export const time = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
export const kind = (t: {type: string}) => t.type === 'TV' ? 'series' : 'movie';
export type Light = (posters: string[], spot: number) => void;
export function Choice<T extends string | number>({label, options, value, set, icons, slide, even}: {even?: boolean; label: string; options: [T, string][]; value: T; set: (v: T) => void; icons?: boolean; slide?: boolean}) {
  return <fieldset><legend>{label}</legend><div class={slide ? 'slide' : even ? 'chips even' : 'chips'} style={slide ? {'--n': options.length, '--at': options.findIndex(([v]) => v === value)} : undefined}>
    {options.map(([v, l]) => <button key={v} type="button" class="chip" aria-pressed={v === value} onClick={() => set(v)}>{icons && v !== 'Any' && <Icon name={v as IconName} />}{l}</button>)}</div></fieldset>;
}
const KINDS: [Prefs['type'], string][] = [['Either', 'Either'], ['Movie', 'Movie'], ['TV', 'Series']];
const TIMES: [number, string][] = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']];
type Part = {prefs: Prefs; set: (p: Prefs) => void};
const Mood = ({prefs, set}: Part) => <Choice icons even label="Mood" options={[['Any', 'Any mood'], ...MOODS.map((m): [string, string] => [m, m])]} value={prefs.mood} set={mood => set({...prefs, mood})} />;
/** Up to two, and both must fit. A third takes the place of the first. */
const Genre = ({prefs, set}: Part) => <fieldset aria-label="Genre"><legend>Genre <small>{prefs.genres.length === MOST_GENRES ? 'Both must fit' : 'Up to two, or none for any'}</small></legend><div class="chips even">
  {GENRES.map(g => { const on = prefs.genres.includes(g); return <button key={g} type="button" class="chip" aria-pressed={on} onClick={() => set({...prefs, genres: on ? prefs.genres.filter(x => x !== g) : [...prefs.genres, g].slice(-MOST_GENRES)})}>{g}</button>; })}</div></fieldset>;
const Kinds = ({prefs, set}: Part) => <Choice slide label="Movie or series" options={KINDS} value={prefs.type} set={type => set({...prefs, type})} />;
const Time = ({prefs, set}: Part) => <Choice slide label="Time, for the movie or one episode" options={TIMES} value={prefs.limit} set={limit => set({...prefs, limit})} />;

/** What someone asked for, in their own words. Tap one to change it. */
const PARTS = {mood: Mood, genres: Genre, type: Kinds, limit: Time};
export function Asked({name, prefs, tap, on, brief}: {brief?: boolean; name?: string; prefs: Prefs; tap: (part: keyof typeof PARTS) => void; on?: string}) {
  const says: [keyof typeof PARTS, string, boolean][] = [['mood', prefs.mood === 'Any' ? 'Any mood' : prefs.mood, prefs.mood !== 'Any'], ['genres', prefs.genres.join(' and ') || 'Any genre', prefs.genres.length > 0],
    ['type', {Either: 'Movies and series', Movie: 'Movies', TV: 'Series'}[prefs.type], prefs.type !== 'Either'], ['limit', prefs.limit === 180 ? 'Up to 3 hours' : 'Up to ' + time(prefs.limit), prefs.limit < 180]];
  if (brief && !says.some(s => s[2])) return null;
  return <div class="asked" role="group" aria-label={name ? `${name} asked for` : 'You asked for'}>{name && <b>{name}</b>}{says.filter(s => !brief || s[2]).map(([k, l, chosen]) => <button key={k} class={chosen ? 'chosen' : ''} aria-expanded={on === undefined ? undefined : on === k} onClick={() => tap(k)}>{k === 'mood' && chosen && <Icon name={prefs.mood as IconName} />}{l}</button>)}</div>;
}
export function Answers({name, prefs, set}: {name?: string} & Part) {
  const [on, setOn] = useState<keyof typeof PARTS | ''>(''), Part = on && PARTS[on];
  return <><Asked name={name} prefs={prefs} on={on} tap={k => setOn(on === k ? '' : k)} />{Part && <div class="change"><Part prefs={prefs} set={set} /><button class="plain" onClick={() => setOn('')}>Done</button></div>}</>;
}

/** Nothing is asked of YouTube before a tap. The downloaded file can't play it inside, so there it's a link. */
export function Trailer({t}: {t: Title}) {
  const [open, setOpen] = useState(false), url = 'https://www.youtube.com/watch?v=' + t.trailer;
  if (!t.trailer) return null;
  const inside = <><Icon name="trailer" />Trailer</>, label = `Trailer for ${t.name}`;
  return location.protocol.startsWith('http') ? <><button class="chip trailer" aria-label={label} onClick={() => setOpen(true)}>{inside}</button>{open && <Screen t={t} url={url} close={() => setOpen(false)} />}</>
    : <a class="chip trailer" aria-label={label} href={url} target="_blank" rel="noopener noreferrer">{inside}</a>;
}
function Screen({t, url, close}: {t: Title; url: string; close: () => void}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { const b = box.current!, from = document.activeElement as HTMLElement | null, away = () => b.close(); b.showModal(); addEventListener('hashchange', away); return () => { removeEventListener('hashchange', away); from?.focus?.({preventScroll: true}); }; }, []);
  return <dialog ref={box} class="screen" aria-label={`Trailer for ${t.name}`} onClose={close} onClick={e => { if (e.target === box.current) box.current!.close(); }}>
    <div class="film"><iframe src={`https://www.youtube-nocookie.com/embed/${t.trailer}?autoplay=1&playsinline=1&rel=0`} title={`Trailer for ${t.name}`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerpolicy="strict-origin-when-cross-origin" /></div>
    <div class="row"><b>{t.name}</b><a href={url} target="_blank" rel="noopener noreferrer">Open on YouTube</a><button class="quiet flat" autoFocus onClick={() => box.current!.close()}><Icon name="close" />Close</button></div></dialog>;
}
export function Questions({couple, title, sub, prefs, set, button, busy, next}: {busy?: boolean; couple?: boolean; title: string; sub: string; prefs: Prefs; set: (p: Prefs) => void; button: string; next: () => void}) {
  return <div class={'questions' + (couple ? ' blush' : '')}><h2 tabIndex={-1}>{title}</h2><p class="sub">{sub}</p>
    {[Mood, Genre, Kinds, Time].map((Part, i) => <Part key={i} prefs={prefs} set={set} />)}
    <div class="dock"><button class="primary wide" disabled={busy} onClick={next}>{button}</button></div></div>;
}

export type MarkProps = {library: ReturnType<typeof load>['library']; mark: (t: Title | {id: string}, s: Status, at?: At) => void};
export function Marks({title, library, mark}: {title: Title} & MarkProps) {
  const e = library[title.id], st = e?.status, tv = title.type === 'TV';
  return <div class={'marks' + (tv ? ' four' : '')}>{([['saved', 'Save', 'Saved'], ...(tv ? [['watching', 'Watching', '']] as const : []), ['watched', 'Watched', 'Watched'], ['skip', 'Not for me', 'Not for me']] as const).map(([s, off, on]) =>
    <button key={s} aria-pressed={st === s} data-mark={s} onClick={() => s !== 'watching' ? mark(title, s) : st === s ? go('library') : mark(title, s, start(title))}
      aria-label={s === 'watching' && st === s ? `Watching: ${short(title, e)}. Change it in your library` : undefined}><Icon name={s} />{st !== s ? off : on || short(title, e)}</button>)}</div>;
}
export function Where({title, services, shared}: {title: Title; services: string[]; shared?: boolean}) {
  const mine = title.subs.filter(s => services.includes(s)), others = title.subs.filter(s => !services.includes(s));
  const rows: [string, string[]][] = [['Free', title.free], ['Rent', title.rent], ['Buy', title.buy]];
  const shops = rows.filter(([, l]) => l.length);
  const service = (s: string) => title.links[s]
    ? <a key={s} class="watch" href={title.links[s]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title.name} on ${s}`}><Logo name={s} /><span><Icon name="play" />Open</span></a> : <Logo key={s} name={s} />;
  return <div class="where"><Trailer t={title} />
    {mine.length > 0 && <div><h4>{shared ? 'Included tonight with' : 'Included with your subscription'}</h4><div class="logos">{mine.map(service)}</div></div>}
    {others.length > 0 && <div><h4>{mine.length ? 'Also included with' : 'Included with a subscription to'}</h4><div class="logos">{others.map(service)}</div></div>}
    {!title.subs.length && <p class="hint">Not included with any of the eight services right now.</p>}
    {shops.length > 0 && <details><summary>{shops.map(r => r[0]).join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, c => c.toUpperCase())}</summary>{shops.map(([n, l]) => <p key={n}><b>{n}</b> {l.join(', ')}</p>)}
      <a href={`https://www.themoviedb.org/${title.type === 'TV' ? 'tv' : 'movie'}/${title.id.split('-').pop()}/watch?locale=US`} target="_blank" rel="noopener noreferrer">See every listing on TMDB</a></details>}</div>;
}
export const Meta = ({t}: {t: Title}) => <p class="meta">{t.year} {kind(t)}, {time(t.minutes)}{t.type === 'TV' ? ' an episode' : ''}{t.cert && <> <span class="cert">{t.cert}</span></>}</p>;
