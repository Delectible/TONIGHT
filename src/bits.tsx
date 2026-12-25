// Pieces more than one page uses.
import {createContext, type ComponentChildren} from 'preact';
import {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'preact/hooks';
import {byId, elsewhere, region} from './data';
import {search, type Role} from './core/search';
import {word} from './core/cinema';
import {Poster} from './Poster';
import {COUNTRIES, findOn, isFree, type Code} from './core/where';
import {MINE} from './core/own';
import type {load} from './core/store';
import {DoneBy} from './DoneBy';
import {clock, episodes, reasons, type Why} from './core/evening';
import {short, start, type At} from './core/series';
import {FAVORITES, GENRES, MOODS, MOST_GENRES, isShort, total, type Known, type Loves, type Prefs, type Status, type Title} from './core/types';
import {Icon, type IconName} from './icons';
import {Logo} from './logos';

/** The country everything on screen is about. */
export const Country = createContext<Code>('US');
/** The hearts, for every page that shows a title; and what was opened on a service, to ask about it another evening. */
export const Hearts = createContext<{loves: Loves; love: (t: Known & {id: string}) => void; owns: Loves; own: (t: Known & {id: string}) => void; opened: (t: Title) => void; /** What there is to pick from, on these services. */ stock: {saved: [number, number]; loved: [number, number]}}>({loves: {}, love: () => {}, owns: {}, own: () => {}, opened: () => {}, stock: {saved: [0, 0], loved: [0, 0]}});
export function Heart({t}: {t: Known & {id: string}}) {
  const {loves, love} = useContext(Hearts);
  return <button type="button" class="heart" aria-pressed={!!loves[t.id]} aria-label={`Love ${t.name}`} title={loves[t.id] ? 'A favorite' : 'Love it'} onClick={() => love(t)}><Icon name="heart" /></button>;
}
export const go = (path: string) => { location.hash = '#/' + path; };
export const time = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
export const kind = (t: {type: string}) => t.type === 'TV' ? 'series' : 'movie';
export type Light = (posters: string[], spot: number) => void;
export function Choice<T extends string | number>({label, options, value, set, icons, slide, even, extra}: {extra?: ComponentChildren; even?: boolean; label: string; options: [T, string][]; value: T; set: (v: T) => void; icons?: boolean; slide?: boolean}) {
  return <fieldset><legend>{label}</legend><div class={slide ? 'slide' : even ? 'chips even' : 'chips'} style={slide ? {'--n': options.length, '--at': options.findIndex(([v]) => v === value)} : undefined}>
    {options.map(([v, l]) => <button key={v} type="button" class="chip" aria-pressed={v === value} onClick={() => set(v)}>{icons && v !== 'Any' && <Icon name={v as IconName} />}{l}</button>)}{!slide && extra}</div>{slide && extra}</fieldset>;
}
const KINDS: [Prefs['type'], string][] = [['Either', 'Either'], ['Movie', 'Movie'], ['TV', 'Series'], ['Short', 'Short series']];
const TIMES: [number, string][] = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']];
type Part = {prefs: Prefs; set: (p: Prefs) => void; /** Just Me: favorites can take the place of a mood. In Together they'd tell the other person what you love. */ solo?: boolean; hearts?: boolean};
const Mood = ({prefs, set, solo}: Part) => { const n = Object.keys(useContext(Hearts).loves).length, on = prefs.mood === FAVORITES; return <Choice icons even label="Mood" options={[['Any', 'Any mood'], ...MOODS.map((m): [string, string] => [m, m])]} value={prefs.mood} set={mood => set({...prefs, mood})}
  extra={solo && <><button type="button" class="chip likes" aria-pressed={on} onClick={() => n ? set({...prefs, mood: FAVORITES, ...(prefs.from === 'loved' ? {from: undefined} : {})}) : go('favorites')}><Icon name="heart" />Like my favorites</button>{on && <a class="based" href="#/favorites">{n === 1 ? 'Based on 1 favorite' : `Based on ${n} favorites`}. Add more</a>}</>} />; };
/** Up to two, and both must fit. A third takes the place of the first. */
const Genre = ({prefs, set}: Part) => <fieldset aria-label="Genre"><legend>Genre <small>{prefs.genres.length === MOST_GENRES ? 'Both must fit' : 'Up to two, or none for any'}</small></legend><div class="chips even">
  {GENRES.map(g => { const on = prefs.genres.includes(g); return <button key={g} type="button" class="chip" aria-pressed={on} onClick={() => set({...prefs, genres: on ? prefs.genres.filter(x => x !== g) : [...prefs.genres, g].slice(-MOST_GENRES)})}>{g}</button>; })}</div></fieldset>;
const Kinds = ({prefs, set}: Part) => <Choice slide label="Movie or series" options={KINDS} value={prefs.type} set={type => set({...prefs, type})} extra={prefs.type === 'Short' && <p class="hint">Finished, and ten hours or less in all. Done in a weekend.</p>} />;
/** Only from what you saved, or loved before. With nothing saved or loved there's nothing to ask. */
function From({prefs, set}: Part) {
  const {stock} = useContext(Hearts), {saved, loved} = stock, on = prefs.from; if (!saved[0] && !loved[0] && !on) return null;
  const all: [string, string][] = [['', 'Everything'], ...(saved[0] || on === 'saved' ? [['saved', 'My watchlist'] as [string, string]] : []), ...(loved[0] || on === 'loved' ? [['loved', 'Watch again'] as [string, string]] : [])], n = on && stock[on];
  return <Choice slide label="Pick from" options={all} value={on ?? ''} set={v => set({...prefs, from: (v || undefined) as Prefs['from'], ...(v === 'loved' && prefs.mood === FAVORITES ? {mood: 'Any'} : {})})}
    extra={n && <p class="hint">{on === 'saved' ? `${n[0]} saved, ${n[1]} on your services.` : `${n[0]} you love, ${n[1]} on your services.`}</p>} />;
}
const Time = ({prefs, set}: Part) => <div class="time"><Choice slide label="Time, for the movie or one episode" options={TIMES} value={prefs.limit} set={limit => set({...prefs, limit})} /><DoneBy by={prefs.by} set={by => set({...prefs, by})} /></div>;

/** Together: begin with a title you love. `hearts`: only when it's your own phone, or the other person would see them. */
function Start({prefs, set, hearts}: Part) {
  const {loves} = useContext(Hearts), {titles} = region(useContext(Country)), [q, setQ] = useState(''), on = prefs.like ? byId.get(prefs.like) ?? titles.find(t => t.id === prefs.like) : undefined;
  const found = useMemo(() => q.trim().length > 1 ? search(titles, q).titles.slice(0, 5) : [], [q, titles]), mine = hearts && !q.trim() ? titles.filter(t => loves[t.id]).slice(0, 6) : [];
  return <fieldset class="start" aria-label="Start from a title you love"><legend>A title you love <small>Optional, you both see it</small></legend>
    {on ? <div class="from"><Poster title={on} /><div><b>{on.name}</b><span class="meta">{on.year} {kind(on)}</span></div><button type="button" class="quiet flat" onClick={() => set({...prefs, like: undefined})}>Remove</button></div>
      : <><input type="search" value={q} aria-label="Find a title you love" placeholder="Type its name" onInput={e => setQ(e.currentTarget.value)} />
        <div class="chips" role="status">{(q.trim() ? found : mine).map(t => <button key={t.id} type="button" class="chip" onClick={() => { setQ(''); set({...prefs, like: t.id}); }}>{!q.trim() && <Icon name="heart" />}{t.name}<small>{t.year}</small></button>)}{q.trim().length > 1 && !found.length && <span class="hint">Not in our list. Try another.</span>}</div></>}</fieldset>;
}
/** What someone asked for, in their own words. Tap one to change it. */
const PARTS = {from: From, like: Start, mood: Mood, genres: Genre, type: Kinds, limit: Time};
type Said = [keyof typeof PARTS, string, boolean];
/** The answers, each in a few words, and whether it was a choice at all. */
const says = (prefs: Prefs): Said[] => [...(prefs.from ? [['from', prefs.from === 'saved' ? 'My watchlist' : 'Watch again', true] as Said] : []), ...(prefs.like ? [['like', `Like ${byId.get(prefs.like)?.name ?? 'your title'}`, true] as Said] : []), ['mood', prefs.mood === 'Any' ? 'Any mood' : prefs.mood === FAVORITES ? 'Like my favorites' : prefs.mood, prefs.mood !== 'Any'], ['genres', prefs.genres.join(' and ') || 'Any genre', prefs.genres.length > 0],
  ['type', {Either: 'Movies and series', Movie: 'Movies', TV: 'Series', Short: 'Short series'}[prefs.type], prefs.type !== 'Either'], ['limit', [prefs.limit < 180 || !prefs.by ? 'Up to ' + (prefs.limit === 180 ? '3 hours' : time(prefs.limit)) : '', prefs.by ? `Done by ${clock(prefs.by)}` : ''].filter(Boolean).join(', '), prefs.limit < 180 || !!prefs.by]];
export const summed = (p: Prefs) => says(p).filter(s => s[2]).map((s, i) => i && (s[0] === 'type' || s[0] === 'limit') ? s[1].replace(/^./, c => c.toLowerCase()) : s[1]).join(', ') || 'Any mood, movies and series';
export function Asked({name, prefs, tap, on, brief}: {brief?: boolean; name?: string; prefs: Prefs; tap: (part: keyof typeof PARTS) => void; on?: string}) {
  const said = says(prefs);
  if (brief && !said.some(s => s[2])) return null;
  return <div class="asked" role="group" aria-label={name ? `${name} asked for` : 'You asked for'}>{name && <b>{name}</b>}{said.filter(s => !brief || s[2]).map(([k, l, chosen]) => <button key={k} class={chosen ? 'chosen' : ''} aria-expanded={on === undefined ? undefined : on === k} onClick={() => tap(k)}>{k === 'mood' && chosen && <Icon name={prefs.mood as IconName} />}{l}</button>)}</div>;
}
export function Answers({name, prefs, set}: {name?: string} & Part) {
  const [on, setOn] = useState<keyof typeof PARTS | ''>(''), Part = on && PARTS[on];
  return <><Asked name={name} prefs={prefs} on={on} tap={k => setOn(on === k ? '' : k)} />{Part && <div class="change"><Part prefs={prefs} set={set} solo={!name} hearts={name === 'You'} /><button class="plain" onClick={() => setOn('')}>Done</button></div>}</>;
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
    <div class="film"><iframe {...{credentialless: true}} src={`https://www.youtube-nocookie.com/embed/${t.trailer}?autoplay=1&playsinline=1&rel=0`} title={`Trailer for ${t.name}`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerpolicy="strict-origin-when-cross-origin" /></div>
    <div class="row"><b>{t.name}</b><a href={url} target="_blank" rel="noopener noreferrer">Open on YouTube</a><button class="quiet flat" autoFocus onClick={() => box.current!.close()}><Icon name="close" />Close</button></div></dialog>;
}
export function Questions({couple, title, sub, prefs, set, button, busy, next, hearts}: {hearts?: boolean; busy?: boolean; couple?: boolean; title: string; sub: string; prefs: Prefs; set: (p: Prefs) => void; button: string; next: () => void}) {
  return <div class={'questions' + (couple ? ' blush' : '')}><h2 tabIndex={-1}>{title}</h2><p class="sub">{sub}</p>
    {[[couple ? Start : From, Mood, Genre], [Kinds, Time]].map((side, n) => <div key={n} class="side">{side.map((Part, i) => <Part key={i} prefs={prefs} set={set} solo={!couple} hearts={hearts} />)}</div>)}
    <div class="dock"><button class="primary wide" disabled={busy} onClick={next}>{button}</button></div></div>;
}

export type MarkProps = {library: ReturnType<typeof load>['library']; mark: (t: (Known & {id: string}) | {id: string}, s: Status, at?: At & {two?: boolean}) => void};
export function Marks({title, library, mark}: {title: Title} & MarkProps) {
  const e = library[title.id], st = e?.status, tv = title.type === 'TV';
  return <div class={'marks' + (tv ? ' four' : '')}>{([['saved', 'Save', 'Saved'], ...(tv ? [['watching', 'Watching', '']] as const : []), ['watched', 'Watched', 'Watched'], ['skip', 'Not for me', 'Not for me']] as const).map(([s, off, on]) =>
    <button key={s} aria-pressed={st === s} data-mark={s} onClick={() => s !== 'watching' ? mark(title, s) : st === s ? go('library') : mark(title, s, start(title))}
      aria-label={s === 'watching' && st === s ? `Watching: ${short(title, e)}. Change it in your library` : undefined}><Icon name={s} />{st !== s ? off : on || short(title, e)}</button>)}</div>;
}
export const listed = (l: string[]) => l.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** Where TONIGHT lives. A link from the downloaded file has to go there too. */
export const HOME = 'https://tonight.dingodigital.app/';
/** A title's own page, to send to someone. */
export function Send({t}: {t: Title}) {
  const [said, setSaid] = useState(''), url = (location.protocol.startsWith('http') ? location.origin + location.pathname : HOME) + '#/title/' + t.id.replace('tmdb-', '');
  const copy = async () => { try { await navigator.clipboard.writeText(url); setSaid('Link copied. Paste it in a message.'); } catch { setSaid('Couldn’t copy. Hold this link instead:'); } };
  const send = async () => { if (!('share' in navigator)) return copy(); try { await navigator.share({title: t.name, text: `${t.name} (${t.year})`, url}); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); } };
  return <><button class="chip alike-link" aria-label={`Send ${t.name} to someone`} onClick={send}><Icon name="send" />Send</button>{said && <span class="hint sent" role="status">{said}{said.endsWith(':') && <> <a href={url}>{t.name}</a></>}</span>}</>;
}
export function Where({title: t, services, shared, cinema, yours: ours, apart, has}: {title: Title; services: string[]; shared?: boolean; cinema?: string; /** Two phones: which of the services this one brought, and who owns the title. */ yours?: string[]; apart?: boolean; has?: 'both' | 'me' | 'them'}) {
  const {opened, owns, own} = useContext(Hearts), yours = !shared && !!owns[t.id], subs = t.subs.filter(s => s !== MINE), c = useContext(Country), {the} = COUNTRIES[c];
  const mine = subs.filter(s => services.includes(s)), rest = subs.filter(s => !services.includes(s)), paid = rest.filter(s => !isFree(s)), free = rest.filter(isFree);
  const shops = ([['Free', t.free], ['Rent', t.rent], ['Buy', t.buy]] as [string, string[]][]).filter(([, l]) => l.length), others = subs.length ? [] : elsewhere(t, c).map(k => COUNTRIES[k].the);
  const service = (s: string) => { const page = t.links[s], find = page ? undefined : findOn(s, t.name, c); return page || find
    ? <a key={s} class="watch" href={page ?? find} target="_blank" rel="noopener noreferrer" onClick={() => opened(t)} aria-label={page ? `Open ${t.name} on ${s}` : `Look for ${t.name} on ${s}`}><Logo name={s} /><span><Icon name={page ? 'play' : 'search'} />{page ? 'Open' : 'Find'}</span></a> : <Logo key={s} name={s} />; };
  const row = (title: string, l: string[]) => l.length > 0 && <div><h4>{title}</h4><div class="logos">{l.map(service)}</div></div>;
  return <div class="where"><div class="ways-in"><Trailer t={t} />{!shared && byId.has(t.id) && <a class="chip alike-link" href={'#/like/' + t.id.replace('tmdb-', '')} aria-label={`More like ${t.name}`}><Icon name="like" />More like this</a>}{!shared && <Send t={t} />}</div>
    {yours && <div class="yours"><h4>You own it</h4><p><Icon name="watched" />On disc, or bought. <button class="plain" onClick={() => own(t)}>Not mine after all</button></p></div>}
    {has && <div class="yours"><h4>{has === 'both' ? 'You both own it' : has === 'me' ? 'You own it' : 'They own it'}</h4><p><Icon name="watched" />On disc, or bought.</p></div>}
    {ours && ours.length > 0 && !apart ? <>{row('Included with your services', mine.filter(s => ours.includes(s)))}{row('Included with theirs', mine.filter(s => !ours.includes(s)))}</> : row(ours && apart ? 'You both have it on' : shared ? 'Included tonight with' : mine.every(isFree) ? 'Free on your services' : 'Included with your services', mine)}
    {row(mine.length ? 'Also included with' : 'Included with a subscription to', paid)}{row(mine.length ? 'Also free on' : 'Free on', free)}
    {cinema && <div class="playing"><h4>In {word(c)}</h4><p><b>{cinema}</b> <a href={'https://www.google.com/search?q=' + encodeURIComponent(`${t.name} showtimes`)} target="_blank" rel="noopener noreferrer" aria-label={`Search Google for showtimes of ${t.name}`}>Search Google for showtimes</a></p></div>}
    {!subs.length && !cinema && !yours && !has && <p class="hint nowhere">{shops.length ? `Not on a streaming service we follow in ${the}.` : `Not available in ${the} right now, to stream, rent or buy.`}{others.length > 0 && ` You can stream it in ${listed(others)}.`}</p>}
    {(shops.length > 0 || subs.length > 0 || (!shared && !yours && !cinema)) && <details><summary>{shops.length ? shops.map(r => r[0]).join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, c => c.toUpperCase()) : 'More'}</summary>{shops.map(([n, l]) => <p key={n}><b>{n}</b> {l.join(', ')}</p>)}
      {!shared && !yours && <button class="quiet flat" aria-label={`I own ${t.name}`} onClick={() => own(t)}>I own this one</button>}
      <a href={`https://www.themoviedb.org/${t.type === 'TV' ? 'tv' : 'movie'}/${t.id.split('-').pop()}/watch?locale=${c}`} target="_blank" rel="noopener noreferrer">Every listing in {the}</a></details>}</div>;
}
/** A pick you'd have to rent has to say so. */
export const Rental = ({t, services}: {t: Title; services: string[]}) => services.length > 0 && t.rent.length > 0 && !t.subs.some(s => services.includes(s)) ? <p class="rental"><b>To rent, for an extra cost.</b> Not included with your services. On {listed(t.rent.slice(0, 3))}.</p> : null;
export const Meta = ({t}: {t: Title}) => <p class="meta">{t.year} {kind(t)}{t.minutes > 0 && <>, {time(t.minutes)}{t.type === 'TV' ? ' an episode' : ''}</>}{isShort(t) && <>, {episodes(t) === 1 ? '1 episode' : `${episodes(t)} episodes`}, {time(total(t))} in all</>}{t.cert && <> <span class="cert">{t.cert}</span></>}</p>;
const DID: Record<Role, string> = {actor: 'Actor', director: 'Director', producer: 'Producer'};
/** One title in a list, with everything about it. `cinema`: since when, for one that's playing. */
export function Found({t, roles, services, cinema, ...m}: {t: Title; roles?: Role[]; services: string[]; cinema?: string} & MarkProps) {
  return <article class="result" data-title={t.id}><Poster title={t} /><div><div class="name"><h3>{t.name}</h3><Heart t={t} /></div><Meta t={t} />{roles && <p class="role">{roles.map(x => DID[x]).join(', ')}</p>}
    {!roles && <p class="meta">{t.directors.length > 0 && <>Directed by {t.directors.slice(0, 2).join(', ')}. </>}{t.actors.length > 0 && `With ${t.actors.slice(0, 3).join(', ')}.`}</p>}{cinema && t.about && <p class="about">{t.about}</p>}<Where title={t} services={services} cinema={cinema} /><Marks title={t} {...m} /></div></article>;
}
/** When it's over if you start now. It moves on while the page is open. */
export function Ends({t, by}: {t: Title; by?: number}) {
  const [now, tick] = useState(Date.now());
  useEffect(() => { const f = () => { if (!document.hidden) tick(Date.now()); }, i = setInterval(f, 20_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); }; }, []);
  if (!t.minutes) return null;
  const end = now + t.minutes * 60_000;
  return <p class="ends"><Icon name="clock" /><span>{t.type === 'TV' ? 'One episode ends' : 'Ends'} at <b>{clock(end)}</b> if you start now{by && end > by ? <>, later than your {clock(by)}</> : ''}.</span></p>;
}
/** Not this one, tonight. Why is optional, but it helps the rest. */
export function NotTonight({t, asked, swap}: {t: Title; asked: Prefs[]; swap: (why: Why) => void}) {
  return <details class="nope"><summary>Not tonight</summary><p class="hint">Why? The next picks listen, until tomorrow.</p><div class="chips" role="group" aria-label={`Why not ${t.name}`}>{reasons(t, asked, new Date().getFullYear()).map(([w, l]) => <button key={w} class="chip" onClick={() => swap(w)}>{l}</button>)}</div></details>;
}
