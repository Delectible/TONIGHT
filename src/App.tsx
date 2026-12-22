import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'preact/hooks';
import type {ComponentChildren} from 'preact';
import {CHECKED, TITLES, byId} from './data';
import {coupleBatch, couplePool, loosen, soloBatch, soloPool, type Batch, type Pick} from './core/engine';
import {search, type Role} from './core/search';
import {entry, load, loadSession, save, saveSession, type Saved, type Session} from './core/store';
import {GENRES, MOODS, SERVICES, defaultPrefs, type Prefs, type Status, type Title} from './core/types';
import {Poster} from './Poster';
import {Logo} from './logos';

const go = (path: string) => { location.hash = '#/' + path; };
const route = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); return {path, query: new URLSearchParams(q).get('q') ?? ''}; };
const time = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
const kind = (t: {type: string}) => t.type === 'TV' ? 'Series' : 'Movie';

export function App() {
  const [at, setAt] = useState(route);
  // Written to storage in the tap itself, never after a redraw: closing the page straight after a tap must not lose it.
  const [saved, redraw] = useState(() => load(TITLES)), latest = useRef(saved);
  const [stored, setStored] = useState(() => save(saved));
  const setSaved = (change: (s: Saved) => Saved) => { latest.current = change(latest.current); setStored(save(latest.current)); redraw(latest.current); };
  const [session, redrawSession] = useState<Session | null>(loadSession);
  const setSession = (s: Session) => { saveSession(s); redrawSession(s); };
  const first = useRef(true);
  useEffect(() => { const f = () => setAt(route()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  // In the same step as the new page, so it can't pull the cursor out of a box someone already started typing in.
  useLayoutEffect(() => { if (first.current) { first.current = false; return; } scrollTo(0, 0); document.querySelector<HTMLElement>('main h1, main h2')?.focus({preventScroll: true}); }, [at.path]);

  const {services, library} = saved;
  const mark = (t: Title | {id: string}, status: Status) => setSaved(s => {
    const lib = {...s.library};
    if (lib[t.id]?.status === status) delete lib[t.id];
    else if ('genres' in t) lib[t.id] = entry(t, status);
    return {...s, library: lib};
  });
  const toggle = (name: string) => setSaved(s => ({...s, services: s.services.includes(name) ? s.services.filter(x => x !== name) : [...s.services, name]}));

  const batchFor = (s: Session): Batch => s.mode === 'solo' ? soloBatch(TITLES, services, library, s.a, s.shown) : coupleBatch(TITLES, services, library, s.a, s.b, s.shown);
  const start = (mode: Session['mode']) => { setSession({mode, a: defaultPrefs(), b: defaultPrefs(), shown: [], now: []}); go(services.length ? (mode === 'solo' ? 'me' : 'together') : 'services'); };
  const deal = (s: Session) => { setSession({...s, now: batchFor(s).picks.map(({title, ...p}) => ({...p, id: title.id}))}); go(s.mode === 'solo' ? 'me/picks' : 'together/picks'); scrollTo(0, 0); };
  const setPrefs = (who: 'a' | 'b', p: Prefs) => { if (session) setSession({...session, [who]: p, shown: [], now: []}); };

  let page: ComponentChildren;
  const {path} = at;
  if (path === 'services') page = <Services on={services} toggle={toggle} next={session && !session.now.length ? () => go(session.mode === 'solo' ? 'me' : 'together') : undefined} />;
  else if (path === 'library') page = <LibraryPage library={library} mark={mark} />;
  else if (path === 'search') page = <SearchPage query={at.query} services={services} library={library} mark={mark} />;
  else if (session && path === 'me') page = <Questions key="me" eyebrow="Just me" title="What’s the vibe tonight?" sub="Picks stick to your answers: Sci-Fi means only Sci-Fi." prefs={session.a} set={p => setPrefs('a', p)} button="Find my picks" next={() => deal({...session, shown: []})} />;
  else if (session && path === 'together') page = <Questions key="a" eyebrow="Together · first of two" title="What are you in the mood for?" sub="Answer for yourself, then hand over. You don’t have to agree." prefs={session.a} set={p => setPrefs('a', p)} button="Next: hand over" next={() => go('together/partner')} />;
  else if (session && path === 'together/partner') page = <Questions key="b" eyebrow="Together · second of two" title="Now your partner." sub="Pass the device over. What are they in the mood for?" prefs={session.b} set={p => setPrefs('b', p)} button="Find our match" next={() => deal({...session, shown: []})} />;
  else if (session && (path === 'me/picks' || path === 'together/picks')) page = <Results session={session} services={services} library={library} mark={mark} batchFor={batchFor} deal={deal} />;
  else page = <Home services={services} start={start} />;

  return <div class="shell">
    <header class="top"><a class="wordmark" href="#/">TONIGHT<i>.</i></a>
      <nav><a href="#/search">Search</a><a href="#/library">Library</a><a href="#/services">Services</a></nav></header>
    {!stored && <p class="note" role="alert">This browser isn’t letting TONIGHT save, so your library will be gone when you close it. Private browsing does this.</p>}
    <main>{page}</main>
    <footer>Where to watch: US, checked {CHECKED}, from <a href="https://www.justwatch.com/us" target="_blank" rel="noopener noreferrer">JustWatch</a> through TMDB. Things move, so check before you settle in.<br />
      This product uses the TMDB API but is not endorsed or certified by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. Some series details from <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a>.<br />TONIGHT 0.8 · prototype</footer>
  </div>;
}

function SearchBox({query = ''}: {query?: string}) {
  // Read from the box itself, so Enter right after typing or pasting searches for what's there.
  const box = useRef<HTMLInputElement>(null);
  return <form class="search" role="search" onSubmit={e => { e.preventDefault(); const text = box.current!.value.trim(); if (text) go('search?q=' + encodeURIComponent(text)); }}>
    <input type="search" ref={box} defaultValue={query} aria-label="Search titles and people" placeholder="Title, actor, director or producer" />
    <button class="primary">Search</button></form>;
}

function Home({services, start}: {services: string[]; start: (m: Session['mode']) => void}) {
  return <><h1 tabIndex={-1}>Less scrolling.<br /><em>More watching.</em></h1>
    <p class="lead">Three good picks from the services you already pay for.</p>
    <div class="modes">
      <button class="mode" onClick={() => start('solo')}><b>Just Me</b><span>Three picks that fit your mood.</span></button>
      <button class="mode two" onClick={() => start('couple')}><b>Together</b><span>Something you’ll both want to watch.</span></button></div>
    <SearchBox />
    <section class="have"><h3>Your services</h3>{services.length
      ? <div class="logos">{services.map(s => <Logo key={s} name={s} />)}<a href="#/services">Change</a></div>
      : <p class="hint">None chosen yet. <a href="#/services">Choose your services</a></p>}</section></>;
}

function Services({on, toggle, next}: {on: string[]; toggle: (s: string) => void; next?: () => void}) {
  return <><h2 tabIndex={-1}>Which services do you have?</h2><p class="sub">Picks only come from these, and only titles included with the subscription. Never rentals.</p>
    <div class="service-grid">{SERVICES.map(s => <button key={s} class="service" aria-pressed={on.includes(s)} aria-label={s} data-service={s} onClick={() => toggle(s)}><Logo name={s} /><span class="tick">{on.includes(s) ? '✓ Have it' : 'Add'}</span></button>)}</div>
    {next ? <button class="primary wide" disabled={!on.length} onClick={next}>{on.length ? 'Continue' : 'Choose at least one'}</button> : <p class="hint">Saved as you tap.</p>}
    <CoverCheck /></>;
}

/** Says which picture source this device can't reach, so a report of "no covers" can be explained. */
function CoverCheck() {
  const SOURCES: [string, string][] = [['TMDB (all covers)', 'https://image.tmdb.org/t/p/w92/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'], ['TVmaze (spare, series)', 'https://static.tvmaze.com/uploads/images/medium_portrait/548/1371406.jpg']];
  const [result, setResult] = useState<string[] | null>(null);
  const run = async () => { setResult([]); setResult(await Promise.all(SOURCES.map(([n, u]) => new Promise<string>(done => {
    const i = new Image(), t = setTimeout(() => done(`${n}: no answer after 10 seconds`), 10_000), end = (s: string) => { clearTimeout(t); done(`${n}: ${s}`); };
    i.onload = () => end('working'); i.onerror = () => end(navigator.onLine ? 'blocked on this device or network' : 'this device is offline'); i.src = `${u}?check=${Date.now()}`; })))); };
  return <details class="check"><summary>Covers not showing?</summary><button class="quiet" onClick={run}>Test the covers</button>
    {result && <p role="status">{result.length ? result.map(r => <span key={r}>{r}<br /></span>) : 'Testing…'}</p>}</details>;
}

function Choice<T extends string | number>({label, options, value, set}: {label: string; options: [T, string][]; value: T; set: (v: T) => void}) {
  return <fieldset><legend>{label}</legend><div class="chips">{options.map(([v, l]) => <button key={v} type="button" class="chip" aria-pressed={v === value} onClick={() => set(v)}>{l}</button>)}</div></fieldset>;
}
function Questions({eyebrow, title, sub, prefs, set, button, next}: {eyebrow: string; title: string; sub: string; prefs: Prefs; set: (p: Prefs) => void; button: string; next: () => void}) {
  return <><p class="eyebrow">{eyebrow}</p><h2 tabIndex={-1}>{title}</h2><p class="sub">{sub}</p>
    <Choice label="Mood" options={MOODS.map(m => [m, m])} value={prefs.mood} set={mood => set({...prefs, mood})} />
    <Choice label="Movie or series" options={[['Either', 'Either'], ['Movie', 'Movie'], ['TV', 'Series']]} value={prefs.type} set={type => set({...prefs, type})} />
    <Choice label="Genre" options={GENRES.map(g => [g, g])} value={prefs.genre} set={genre => set({...prefs, genre})} />
    <Choice label="Time, for the movie or one episode" options={[[30, 'Up to 30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']]} value={prefs.limit} set={limit => set({...prefs, limit})} />
    <div class="dock"><button class="primary wide" onClick={next}>{button}</button></div></>;
}

type MarkProps = {library: ReturnType<typeof load>['library']; mark: (t: Title | {id: string}, s: Status) => void};
function Marks({title, library, mark}: {title: Title} & MarkProps) {
  const st = library[title.id]?.status;
  return <div class="marks">{([['saved', 'Save', 'Saved'], ['watched', 'Watched', 'Watched'], ['skip', 'Not for me', 'Not for me']] as const).map(([s, off, on]) =>
    <button key={s} aria-pressed={st === s} data-mark={s} onClick={() => mark(title, s)}>{st === s ? '✓ ' + on : off}</button>)}</div>;
}
function Where({title, services}: {title: Title; services: string[]}) {
  const mine = title.subs.filter(s => services.includes(s)), others = title.subs.filter(s => !services.includes(s));
  const rows: [string, string[]][] = [['Free', title.free], ['Rent', title.rent], ['Buy', title.buy]];
  const shops = rows.filter(([, l]) => l.length);
  const service = (s: string) => title.links[s]
    ? <a key={s} class="watch" href={title.links[s]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title.name} on ${s}`}><Logo name={s} /><span>Open</span></a> : <Logo key={s} name={s} />;
  return <div class="where">
    {mine.length > 0 && <div><h4>Included with your subscription</h4><div class="logos">{mine.map(service)}</div></div>}
    {others.length > 0 && <div><h4>{mine.length ? 'Also included with' : 'Included with a subscription to'}</h4><div class="logos">{others.map(service)}</div></div>}
    {!title.subs.length && <p class="hint">Not included with any of the eight services right now.</p>}
    {shops.length > 0 && <details><summary>{shops.map(r => r[0]).join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, c => c.toUpperCase())}</summary>{shops.map(([n, l]) => <p key={n}><b>{n}</b> {l.join(', ')}</p>)}
      <a href={`https://www.themoviedb.org/${title.type === 'TV' ? 'tv' : 'movie'}/${title.id.split('-').pop()}/watch?locale=US`} target="_blank" rel="noopener noreferrer">See every listing on TMDB</a></details>}</div>;
}
const Meta = ({t}: {t: Title}) => <p class="meta">{t.year} · {kind(t)} · {time(t.minutes)}{t.type === 'TV' ? ' an episode' : ''}{t.cert && <> · <span class="cert">{t.cert}</span></>}</p>;
function Card({pick, services, ...m}: {pick: Pick; services: string[]} & MarkProps) {
  const t = pick.title;
  return <article class={'card' + (pick.shared ? ' shared' : '')} data-title={t.id}><Poster title={t} eager />
    <div class="head"><p class="label">{pick.label}</p><h3>{t.name}</h3><Meta t={t} /><p class="meta">{t.genres.join(', ')}</p><p class="meta">TMDB score {t.score}</p></div>
    <div class="body"><p class="why">{pick.reason}</p><p class="about">{t.about}</p><Where title={t} services={services} /><Marks title={t} {...m} /></div></article>;
}

function Results({session, services, library, mark, batchFor, deal}: {session: Session; services: string[]; batchFor: (s: Session) => Batch; deal: (s: Session) => void} & MarkProps) {
  const couple = session.mode === 'couple', {a, b, shown, now} = session;
  // Dealt once and then held still: saving, turning down or reloading doesn't reshuffle the cards.
  const picks = now.flatMap(({id, ...p}): Pick[] => { const title = byId.get(id); return title ? [{...p, title}] : []; });
  const after: Session = {...session, shown: [...shown, ...now.map(p => p.id)]};
  const left = useMemo(() => { const n = batchFor(after); return n.picks.length + n.left; }, [session, services, library]);
  const count = (c: Partial<Prefs>) => { const pa = {...a, ...c}, pb = {...b, ...c}; if (!couple) return soloPool(TITLES, services, library, pa).length; const p = couplePool(TITLES, services, library, pa, pb); return p.both.length + p.a.length + p.b.length; };
  const compromise = couple && picks.some(p => !p.shared), only = couple && picks.every(p => !p.shared);
  return <div class="results"><p class="eyebrow">{couple ? 'Together' : 'Just me'}</p>
    <h2 tabIndex={-1}>{!picks.length ? 'Nothing fits those answers.' : couple ? 'Tonight, together.' : picks.length === 3 ? 'Your three picks.' : picks.length === 1 ? 'One title fits.' : 'Two titles fit.'}</h2>
    {!services.length ? <p class="sub">Choose at least one streaming service first. <a href="#/services">Choose services</a></p>
      : <p class="sub">{only ? 'Nothing left covers both wishes at once, so these take turns.' : compromise ? 'Shared matches first, then fair compromises.' : couple ? 'These fit what you both asked for.' : [a.genre === 'Any' ? 'Any genre' : a.genre, a.type === 'TV' ? 'series' : a.type === 'Movie' ? 'movies' : 'movies and series', 'up to ' + time(a.limit)].join(' · ')}</p>}
    <div class="cards">{picks.map(p => <Card key={p.title.id} pick={p} services={services} library={library} mark={mark} />)}</div>
    {services.length > 0 && left === 0 && <div class="note" role="status"><b>{picks.length ? 'That’s everything that fits.' : 'No titles on your services match.'}</b> Try one of these:
      <div class="chips">{loosen(count, couple ? [a, b] : [a]).map(o => <button key={o.label} class="chip" onClick={() => deal({...session, a: {...a, ...o.change}, b: {...b, ...o.change}, shown: [], now: []})}>{o.label} ({o.total})</button>)}
        {shown.length > 0 && <button class="chip" onClick={() => deal({...session, shown: []})}>Start again from the top</button>}<a class="chip" href="#/services">Add a service</a></div></div>}
    <div class="dock pair"><button class="quiet" onClick={() => go(couple ? 'together' : 'me')}>Change answers</button>
      {left > 0 && <button class="primary" onClick={() => deal(after)}>{left >= 3 ? 'Three more' : left === 1 ? 'One more' : 'Two more'}</button>}</div></div>;
}
function LibraryPage({library, mark}: MarkProps) {
  const list = (s: Status) => Object.entries(library).filter(([, e]) => e.status === s).sort((x, y) => y[1].at - x[1].at);
  const section = (s: Status, name: string, empty: string) => <section class="shelf" data-shelf={s}><h3>{name}</h3>{list(s).length
    ? <div class="grid">{list(s).map(([id, e]) => <div key={id} class="item" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)}><Poster title={byId.get(id) ?? e} /></a><b>{e.name}</b><span class="meta">{e.year} · {kind(e)}</span>
      <div class="marks">{s === 'saved' && byId.get(id) && <button onClick={() => mark(byId.get(id)!, 'watched')}>Watched</button>}<button onClick={() => mark({id}, s)}>Remove</button></div></div>)}</div>
    : <p class="hint">{empty}</p>}</section>;
  return <><h2 tabIndex={-1}>Your library</h2><p class="sub">Kept in this browser. Opening a title never marks it watched; you do that.</p>
    {section('saved', 'Watchlist', 'Tap Save on a title and it waits here.')}{section('watched', 'Watched', 'Titles you mark as watched won’t be picked again.')}{section('skip', 'Not for me', 'Titles you turn down won’t be picked again.')}</>;
}

const DID: Record<Role, string> = {actor: 'Actor', director: 'Director', producer: 'Producer'};
function SearchPage({query, services, ...m}: {query: string; services: string[]} & MarkProps) {
  const r = useMemo(() => search(TITLES, query), [query]);
  const row = (t: Title, roles?: Role[]) => <article key={t.id} class="result" data-title={t.id}><Poster title={t} /><div><h3>{t.name}</h3><Meta t={t} />{roles && <p class="role">{roles.map(x => DID[x]).join(', ')}</p>}
    {!roles && <p class="meta">{t.directors.length > 0 && <>Directed by {t.directors.slice(0, 2).join(', ')}. </>}With {t.actors.slice(0, 3).join(', ')}.</p>}<Where title={t} services={services} /><Marks title={t} {...m} /></div></article>;
  const none = query && !r.titles.length && !r.people.length;
  return <><h2 tabIndex={-1}>Search</h2><SearchBox key={query} query={query} />
    {!query && <p class="hint">Try a title, or a person: <a href="#/search?q=Knives%20Out">Knives Out</a>, <a href="#/search?q=Zendaya">Zendaya</a>, <a href="#/search?q=director%3A%20Christopher%20Nolan">director: Christopher Nolan</a>.</p>}
    {none && <p class="note" role="status">Nothing for “{query}” in the {TITLES.length.toLocaleString('en-US')} titles this version knows. That doesn’t mean it isn’t streaming somewhere.</p>}
    {r.titles.length > 0 && <section><h3 class="group">Titles</h3>{r.titles.map(t => row(t))}</section>}
    {r.people.map(p => <section key={p.name} data-person={p.name}><h3 class="group">{p.name}</h3>{p.credits.slice(0, 12).map(c => row(c.title, c.roles))}</section>)}</>;
}
