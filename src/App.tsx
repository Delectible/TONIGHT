import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'preact/hooks';
import type {ComponentChildren} from 'preact';
import {CHECKED, TITLES, byId} from './data';
import {coupleBatch, couplePool, loosen, soloBatch, soloPool, type Batch, type Pick} from './core/engine';
import {search, type Role} from './core/search';
import {entry, load, loadSession, offer, save, saveSession, tonight, type Saved, type Session} from './core/store';
import {AGES, GENRES, MOODS, SERVICES, ageOk, defaultPrefs, type Prefs, type Status, type Title} from './core/types';
import {Poster} from './Poster';
import {Logo} from './logos';
import {Icon, Mark, type IconName} from './icons';

const go = (path: string) => { location.hash = '#/' + path; };
const route = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); return {path, query: new URLSearchParams(q).get('q') ?? ''}; };
const time = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
const kind = (t: {type: string}) => t.type === 'TV' ? 'series' : 'movie';
/** How deep a page is, so the next one slides in from the right side. */
const depth = (path: string) => !path ? 0 : ['search', 'library', 'services'].indexOf(path) + 1 || (path.endsWith('picks') ? 7 : path === 'together/partner' ? 6 : 5);

export function App() {
  const [at, setAt] = useState(route);
  // Written to storage in the tap itself, never after a redraw: closing the page straight after a tap must not lose it.
  const [saved, redraw] = useState(() => load(TITLES)), latest = useRef(saved);
  const [stored, setStored] = useState(() => save(saved));
  const setSaved = (change: (s: Saved) => Saved) => { latest.current = change(latest.current); setStored(save(latest.current)); redraw(latest.current); };
  const [session, redrawSession] = useState<Session | null>(loadSession);
  const setSession = (s: Session) => { saveSession(s); redrawSession(s); };
  const first = useRef(true);
  const from = useRef(at.path), side = useRef('');
  if (from.current !== at.path) { side.current = depth(at.path) > depth(from.current) ? 'fwd' : 'bwd'; from.current = at.path; }
  const [lit, setLit] = useState<string[]>([]), [spot, setSpot] = useState(0);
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

  // The age limit takes titles out before anything else is decided. Titles from earlier evenings go last.
  const pool = useMemo(() => TITLES.filter(t => ageOk(t, saved.age)), [saved.age]);
  const old = useMemo(() => new Set(Object.keys(tonight(saved.offered).before)), [saved.offered]);
  const batchFor = (s: Session): Batch => s.mode === 'solo' ? soloBatch(pool, services, library, s.a, s.shown, old) : coupleBatch(pool, services, library, s.a, s.b, s.shown, old);
  const start = (mode: Session['mode']) => { setSession({mode, a: defaultPrefs(), b: defaultPrefs(), shown: [], now: []}); go(services.length ? (mode === 'solo' ? 'me' : 'together') : 'services'); };
  const deal = (s: Session) => { const now = batchFor(s).picks.map(({title, ...p}) => ({...p, id: title.id}));
    setSession({...s, now}); setSaved(x => ({...x, offered: offer(x.offered, now.map(p => p.id))})); go(s.mode === 'solo' ? 'me/picks' : 'together/picks'); scrollTo(0, 0); };
  const setPrefs = (who: 'a' | 'b', p: Prefs) => { if (session) setSession({...session, [who]: p, shown: [], now: []}); };

  let page: ComponentChildren;
  const {path} = at;
  if (path === 'services') page = <Services on={services} toggle={toggle} age={saved.age} setAge={age => setSaved(s => ({...s, age}))} next={session && !session.now.length ? () => go(session.mode === 'solo' ? 'me' : 'together') : undefined} />;
  else if (path === 'library') page = <LibraryPage library={library} mark={mark} />;
  else if (path === 'search') page = <SearchPage query={at.query} services={services} library={library} mark={mark} />;
  else if (session && path === 'me') page = <Questions key="me" title="What’s the vibe tonight?" sub="Picks stick to your answers: Sci-Fi means only Sci-Fi." prefs={session.a} set={p => setPrefs('a', p)} button="Find my picks" next={() => deal({...session, shown: []})} />;
  else if (session && path === 'together') page = <Questions key="a" couple title="You first. What’s the mood?" sub="Answer for yourself, then hand over. You don’t have to agree." prefs={session.a} set={p => setPrefs('a', p)} button="Next: hand over" next={() => go('together/partner')} />;
  else if (session && path === 'together/partner') page = <Questions key="b" couple title="Now your partner." sub="Pass the device over. What are they in the mood for?" prefs={session.b} set={p => setPrefs('b', p)} button="Find our match" next={() => deal({...session, shown: []})} />;
  else if (session && (path === 'me/picks' || path === 'together/picks')) page = <Results pool={pool} age={saved.age} light={(p, i) => { setLit(p); setSpot(i); }} spot={spot} session={session} services={services} library={library} mark={mark} batchFor={batchFor} deal={deal} />;
  else page = <Home pool={pool} light={(p, i) => { setLit(p); setSpot(i); }} services={services} start={start} />;

  const TABS: [string, string, IconName][] = [['', 'Home', 'home'], ['search', 'Search', 'search'], ['library', 'Library', 'library'], ['services', 'Services', 'services']];
  const tab = TABS.findIndex(([p]) => p === path), glowing = !path || path.endsWith('picks');
  return <div class="shell">
    <div class="room" aria-hidden="true">{glowing && lit.map((p, i) => <img key={p} src={'https://image.tmdb.org/t/p/w92' + p} alt="" class={i === spot ? 'on' : ''} />)}</div>
    <header class="top"><a class="wordmark" href="#/" aria-label="TONIGHT, home"><Mark />Tonight</a></header>
    <nav class="tabs" aria-label="Main" style={{'--tab': Math.max(tab, 0)}} data-on={tab >= 0 || undefined}>{TABS.map(([p, name, icon]) => <a key={p} href={'#/' + p} aria-current={p === path ? 'page' : undefined}><Icon name={icon} />{name}</a>)}</nav>
    {!stored && <p class="note" role="alert">This browser isn’t letting TONIGHT save, so your library will be gone when you close it. Private browsing does this.</p>}
    <main key={path} class={side.current}>{page}</main>
    <footer>Where to watch: US, checked {CHECKED}, from <a href="https://www.justwatch.com/us" target="_blank" rel="noopener noreferrer">JustWatch</a> through TMDB. Things move, so check before you settle in.<br />
      This product uses the TMDB API but is not endorsed or certified by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. Some series details from <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a>.<br />TONIGHT 0.9, a prototype</footer>
  </div>;
}

function SearchBox({query = ''}: {query?: string}) {
  // Read from the box itself, so Enter right after typing or pasting searches for what's there.
  const box = useRef<HTMLInputElement>(null);
  return <form class="search" role="search" onSubmit={e => { e.preventDefault(); const text = box.current!.value.trim(); if (text) go('search?q=' + encodeURIComponent(text)); }}>
    <input type="search" ref={box} defaultValue={query} aria-label="Search titles and people" placeholder="Title, actor, director or producer" />
    <button class="go" aria-label="Go"><Icon name="search" /></button></form>;
}

type Light = (posters: string[], spot: number) => void;
/** Three well-known titles from your services, a different three each day. */
function hero(pool: Title[], services: string[]) {
  const mine = pool.filter(t => ageOk(t, 2) && t.score >= 7.4 && (!services.length || t.subs.some(s => services.includes(s)))).sort((a, b) => b.votes - a.votes).slice(0, 60);
  const day = Math.floor(Date.now() / 86_400_000);
  return mine.length < 3 ? [] : [0, 1, 2].map(i => mine[(day * 7 + i * Math.floor(mine.length / 3)) % mine.length]);
}
function Home({pool, services, start, light}: {pool: Title[]; services: string[]; start: (m: Session['mode']) => void; light: Light}) {
  const three = useMemo(() => hero(pool, services), [pool, services]);
  useEffect(() => light(three.map(t => t.poster), 1), [three]);
  return <><div class="hero"><div><h1 tabIndex={-1}>Less scrolling. More watching.</h1>
      <p class="lead">Three good picks from the services you already pay for.</p></div>
      <div class="fan" aria-hidden="true">{three.map((t, i) => <div key={t.id} style={{'--i': i - 1}}><Poster title={t} eager /></div>)}</div></div>
    <div class="modes">
      <button class="mode" onClick={() => start('solo')}><span class="ticket"><span class="what"><b>Just Me</b><span>Three picks that fit your mood.</span></span><i>1</i></span></button>
      <button class="mode two" onClick={() => start('couple')}><span class="ticket under" /><span class="ticket"><span class="what"><b>Together</b><span>Something you’ll both want to watch.</span></span><i>2</i></span></button></div>
    <SearchBox />
    <section class="have"><h3>Your services</h3>{services.length
      ? <div class="logos">{services.map(s => <Logo key={s} name={s} />)}<a href="#/services">Change</a></div>
      : <p class="hint">None chosen yet. <a href="#/services">Choose your services</a></p>}</section></>;
}

function Services({on, toggle, age, setAge, next}: {on: string[]; toggle: (s: string) => void; age: number; setAge: (n: number) => void; next?: () => void}) {
  return <><h2 tabIndex={-1}>Which services do you have?</h2><p class="sub">Picks only come from these, and only titles included with the subscription. Never rentals.</p>
    <div class="service-grid">{SERVICES.map(s => <button key={s} class="service" aria-pressed={on.includes(s)} aria-label={s} data-service={s} onClick={() => toggle(s)}><Logo name={s} /><span class="tick">{on.includes(s) ? <><Icon name="watched" />Have it</> : 'Add'}</span></button>)}</div>
    <Choice label="Highest age rating" options={AGES} value={age} set={setAge} />
    <p class="hint under-choice">{age < 3 ? 'Picks stay at or below this, for everyone. Titles without a US rating are left out. Search still finds everything.' : 'Set a limit when kids are watching along.'}</p>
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

function Choice<T extends string | number>({label, options, value, set, icons, slide}: {label: string; options: [T, string][]; value: T; set: (v: T) => void; icons?: boolean; slide?: boolean}) {
  return <fieldset><legend>{label}</legend><div class={slide ? 'slide' : 'chips'} style={slide ? {'--n': options.length, '--at': options.findIndex(([v]) => v === value)} : undefined}>
    {options.map(([v, l]) => <button key={v} type="button" class="chip" aria-pressed={v === value} onClick={() => set(v)}>{icons && <Icon name={v as IconName} />}{l}</button>)}</div></fieldset>;
}
function Questions({couple, title, sub, prefs, set, button, next}: {couple?: boolean; title: string; sub: string; prefs: Prefs; set: (p: Prefs) => void; button: string; next: () => void}) {
  return <div class={'questions' + (couple ? ' blush' : '')}><h2 tabIndex={-1}>{title}</h2><p class="sub">{sub}</p>
    <Choice icons label="Mood" options={MOODS.map(m => [m, m])} value={prefs.mood} set={mood => set({...prefs, mood})} />
    <Choice slide label="Movie or series" options={[['Either', 'Either'], ['Movie', 'Movie'], ['TV', 'Series']]} value={prefs.type} set={type => set({...prefs, type})} />
    <Choice label="Genre" options={GENRES.map(g => [g, g])} value={prefs.genre} set={genre => set({...prefs, genre})} />
    <Choice slide label="Time, for the movie or one episode" options={[[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']]} value={prefs.limit} set={limit => set({...prefs, limit})} />
    <div class="dock"><button class="primary wide" onClick={next}>{button}</button></div></div>;
}

type MarkProps = {library: ReturnType<typeof load>['library']; mark: (t: Title | {id: string}, s: Status) => void};
function Marks({title, library, mark}: {title: Title} & MarkProps) {
  const st = library[title.id]?.status;
  return <div class="marks">{([['saved', 'Save', 'Saved'], ['watched', 'Watched', 'Watched'], ['skip', 'Not for me', 'Not for me']] as const).map(([s, off, on]) =>
    <button key={s} aria-pressed={st === s} data-mark={s} onClick={() => mark(title, s)}><Icon name={s} />{st === s ? on : off}</button>)}</div>;
}
function Where({title, services}: {title: Title; services: string[]}) {
  const mine = title.subs.filter(s => services.includes(s)), others = title.subs.filter(s => !services.includes(s));
  const rows: [string, string[]][] = [['Free', title.free], ['Rent', title.rent], ['Buy', title.buy]];
  const shops = rows.filter(([, l]) => l.length);
  const service = (s: string) => title.links[s]
    ? <a key={s} class="watch" href={title.links[s]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title.name} on ${s}`}><Logo name={s} /><span><Icon name="play" />Open</span></a> : <Logo key={s} name={s} />;
  return <div class="where">
    {mine.length > 0 && <div><h4>Included with your subscription</h4><div class="logos">{mine.map(service)}</div></div>}
    {others.length > 0 && <div><h4>{mine.length ? 'Also included with' : 'Included with a subscription to'}</h4><div class="logos">{others.map(service)}</div></div>}
    {!title.subs.length && <p class="hint">Not included with any of the eight services right now.</p>}
    {shops.length > 0 && <details><summary>{shops.map(r => r[0]).join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, c => c.toUpperCase())}</summary>{shops.map(([n, l]) => <p key={n}><b>{n}</b> {l.join(', ')}</p>)}
      <a href={`https://www.themoviedb.org/${title.type === 'TV' ? 'tv' : 'movie'}/${title.id.split('-').pop()}/watch?locale=US`} target="_blank" rel="noopener noreferrer">See every listing on TMDB</a></details>}</div>;
}
const Meta = ({t}: {t: Title}) => <p class="meta">{t.year} {kind(t)}, {time(t.minutes)}{t.type === 'TV' ? ' an episode' : ''}{t.cert && <> <span class="cert">{t.cert}</span></>}</p>;
const FLAG = {saved: 'Saved', watched: 'Watched', skip: 'Not for me'};
function Card({pick, services, place, spot, ...m}: {pick: Pick; services: string[]; place: number; spot: () => void} & MarkProps) {
  const t = pick.title, st = m.library[t.id]?.status;
  return <article class={'card' + (pick.shared ? ' shared' : '')} data-title={t.id} data-status={st} style={{'--i': place}} onMouseEnter={spot} onFocusCapture={spot}>
    <div class="deal"><Poster title={t} eager />{st && <span key={st} class={'flag ' + st} aria-hidden="true"><Icon name={st} />{st !== 'saved' && FLAG[st]}</span>}</div>
    <div class="head"><p class="label">{pick.label}</p><h3>{t.name}</h3><Meta t={t} /><p class="meta">{t.genres.join(', ')}. TMDB score {t.score}.</p></div>
    <p class="why">{pick.reason}</p><p class="about">{t.about}</p><Where title={t} services={services} /><Marks title={t} {...m} /></article>;
}

function Results({pool, age, light, spot, session, services, library, mark, batchFor, deal}: {pool: Title[]; age: number; light: Light; spot: number; session: Session; services: string[]; batchFor: (s: Session) => Batch; deal: (s: Session) => void} & MarkProps) {
  const couple = session.mode === 'couple', {a, b, shown, now} = session;
  // Dealt once and then held still: saving, turning down or reloading doesn't reshuffle the cards.
  const picks = now.flatMap(({id, ...p}): Pick[] => { const title = byId.get(id); return title ? [{...p, title}] : []; });
  const row = useRef<HTMLDivElement>(null), posters = picks.map(p => p.title.poster);
  useLayoutEffect(() => { light(posters, 0); if (row.current) row.current.scrollLeft = 0; }, [now[0]?.id]);
  // On a phone the card in front lights the room.
  const slid = () => { const el = row.current; if (!el) return; const w = el.scrollWidth - el.clientWidth; if (w > 0 && picks.length) { const i = Math.round(el.scrollLeft / w * (picks.length - 1)); if (i !== spot) light(posters, i); } };
  const after: Session = {...session, shown: [...shown, ...now.map(p => p.id)]};
  const left = useMemo(() => { const n = batchFor(after); return n.picks.length + n.left; }, [session, services, library, pool]);
  const count = (c: Partial<Prefs>) => { const pa = {...a, ...c}, pb = {...b, ...c}; if (!couple) return soloPool(pool, services, library, pa).length; const p = couplePool(pool, services, library, pa, pb); return p.both.length + p.a.length + p.b.length; };
  const compromise = couple && picks.some(p => !p.shared), only = couple && picks.every(p => !p.shared);
  return <div class={'results' + (couple ? ' blush' : '')}>
    <h2 tabIndex={-1}>{!picks.length ? 'Nothing fits those answers.' : couple ? 'Tonight, together.' : picks.length === 3 ? 'Your three picks.' : picks.length === 1 ? 'One title fits.' : 'Two titles fit.'}</h2>
    {!services.length ? <p class="sub">Choose at least one streaming service first. <a href="#/services">Choose services</a></p>
      : <p class="sub">{only ? 'Nothing left covers both wishes at once, so these take turns.' : compromise ? 'Shared matches first, then fair compromises.' : couple ? 'These fit what you both asked for.' : [a.genre === 'Any' ? 'Any genre' : a.genre, a.type === 'TV' ? 'series' : a.type === 'Movie' ? 'movies' : 'movies and series', 'up to ' + time(a.limit)].join(', ')}</p>}
    <div class="cards" ref={row} onScroll={slid}>{picks.map((p, i) => <Card key={p.title.id} place={i} spot={() => { if (matchMedia('(min-width:860px)').matches) light(posters, i); }} pick={p} services={services} library={library} mark={mark} />)}</div>
    {services.length > 0 && left === 0 && <div class="note" role="status"><b>{picks.length ? 'That’s everything that fits.' : 'No titles on your services match.'}</b> Try one of these:
      <div class="chips">{loosen(count, couple ? [a, b] : [a]).map(o => <button key={o.label} class="chip" onClick={() => deal({...session, a: {...a, ...o.change}, b: {...b, ...o.change}, shown: [], now: []})}>{o.label} ({o.total})</button>)}
        {shown.length > 0 && <button class="chip" onClick={() => deal({...session, shown: []})}>Start again from the top</button>}<a class="chip" href="#/services">{age < 3 ? 'Change the age limit or services' : 'Add a service'}</a></div></div>}
    <div class="dock pair"><button class="quiet" onClick={() => go(couple ? 'together' : 'me')}><Icon name="back" />Answers</button>
      {left > 0 && <button class="primary" onClick={() => deal(after)}>{left >= 3 ? 'Three more' : left === 1 ? 'One more' : 'Two more'}</button>}</div></div>;
}
function LibraryPage({library, mark}: MarkProps) {
  const list = (s: Status) => Object.entries(library).filter(([, e]) => e.status === s).sort((x, y) => y[1].at - x[1].at);
  const section = (s: Status, name: string, empty: string) => <section class="shelf" data-shelf={s}><h3>{name}</h3>{list(s).length
    ? <div class="grid">{list(s).map(([id, e]) => <div key={id} class="item" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)}><Poster title={byId.get(id) ?? e} /></a><b>{e.name}</b><span class="meta">{e.year} {kind(e)}</span>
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
