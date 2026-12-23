// Pieces more than one page uses.
import type {load} from './core/store';
import {short, start, type At} from './core/series';
import {GENRES, MOODS, type Prefs, type Status, type Title} from './core/types';
import {Icon, type IconName} from './icons';
import {Logo} from './logos';

export const go = (path: string) => { location.hash = '#/' + path; };
export const time = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
export const kind = (t: {type: string}) => t.type === 'TV' ? 'series' : 'movie';
export type Light = (posters: string[], spot: number) => void;
export function Choice<T extends string | number>({label, options, value, set, icons, slide}: {label: string; options: [T, string][]; value: T; set: (v: T) => void; icons?: boolean; slide?: boolean}) {
  return <fieldset><legend>{label}</legend><div class={slide ? 'slide' : 'chips'} style={slide ? {'--n': options.length, '--at': options.findIndex(([v]) => v === value)} : undefined}>
    {options.map(([v, l]) => <button key={v} type="button" class="chip" aria-pressed={v === value} onClick={() => set(v)}>{icons && <Icon name={v as IconName} />}{l}</button>)}</div></fieldset>;
}
export function Questions({couple, title, sub, prefs, set, button, busy, next}: {busy?: boolean; couple?: boolean; title: string; sub: string; prefs: Prefs; set: (p: Prefs) => void; button: string; next: () => void}) {
  return <div class={'questions' + (couple ? ' blush' : '')}><h2 tabIndex={-1}>{title}</h2><p class="sub">{sub}</p>
    <Choice icons label="Mood" options={MOODS.map(m => [m, m])} value={prefs.mood} set={mood => set({...prefs, mood})} />
    <Choice slide label="Movie or series" options={[['Either', 'Either'], ['Movie', 'Movie'], ['TV', 'Series']]} value={prefs.type} set={type => set({...prefs, type})} />
    <Choice label="Genre" options={GENRES.map(g => [g, g])} value={prefs.genre} set={genre => set({...prefs, genre})} />
    <Choice slide label="Time, for the movie or one episode" options={[[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']]} value={prefs.limit} set={limit => set({...prefs, limit})} />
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
  return <div class="where">
    {mine.length > 0 && <div><h4>{shared ? 'Included tonight with' : 'Included with your subscription'}</h4><div class="logos">{mine.map(service)}</div></div>}
    {others.length > 0 && <div><h4>{mine.length ? 'Also included with' : 'Included with a subscription to'}</h4><div class="logos">{others.map(service)}</div></div>}
    {!title.subs.length && <p class="hint">Not included with any of the eight services right now.</p>}
    {shops.length > 0 && <details><summary>{shops.map(r => r[0]).join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, c => c.toUpperCase())}</summary>{shops.map(([n, l]) => <p key={n}><b>{n}</b> {l.join(', ')}</p>)}
      <a href={`https://www.themoviedb.org/${title.type === 'TV' ? 'tv' : 'movie'}/${title.id.split('-').pop()}/watch?locale=US`} target="_blank" rel="noopener noreferrer">See every listing on TMDB</a></details>}</div>;
}
export const Meta = ({t}: {t: Title}) => <p class="meta">{t.year} {kind(t)}, {time(t.minutes)}{t.type === 'TV' ? ' an episode' : ''}{t.cert && <> <span class="cert">{t.cert}</span></>}</p>;
