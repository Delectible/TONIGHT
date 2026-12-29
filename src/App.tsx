import {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'preact/hooks';
import type {ComponentChildren} from 'preact';
import {CHECKED, GROUPS, TITLES, byId, region} from './data';
import {CODES, COUNTRIES, freeHow, isFree, servicesIn, type Code} from './core/where';
import {coupleBatch, couplePool, loosen, moreLike, soloBatch, soloPool, withRent, type Batch, type Pick} from './core/engine';
import {regions} from './data/make';
import {nearTo, pieces} from './core/like';
import {plain, search, type Role} from './core/search';
import {merge, pack, unpack} from './core/carry';
import {anew, passes, rules, tighter, timed, type Nots, type Why} from './core/evening';
import {advance, next, place, start as begin} from './core/series';
import {MINE, withOwn} from './core/own';
import {changes, holds, snap} from './core/shelf';
import {askAbout, entry, heart, known, load, loadSession, nightOf, offer, own, save, saveSession, tonight, type Opened, type Saved, type Session} from './core/store';
import {MOST, type Brings} from './core/room';
import {AGES, FAVORITES, GENRES, ageOk, defaultPrefs, type Entry, type Known, type Prefs, type Status, type Title} from './core/types';
import {Poster} from './Poster';
import {HOME, Answers, Choice, Country, Ends, NotTonight, summed, time, Heart, Hearts, Marks, Found, Meta, Questions, Rental, Where, go, kind, type Light, type MarkProps} from './bits';
import {CinemaPage, CinemaRow} from './Cinema';
import {Duo, How, HOSTED, Join, Paired, myPair, myRoom} from './Duo';
import {ImportPage, Lib, News, NextFilm, TitlePage, useNext} from './Shelf';
import {watch} from './smooth';
import {Logo} from './logos';
import {Icon, Mark, type IconName} from './icons';

/** Where TONIGHT lives now. Its first address still works, with a library of its own. */
const MOVED = location.hostname === 'tonight.darkroomcamera.app';
const bringLink = (s: Saved) => (HOSTED && !MOVED ? location.origin + location.pathname : HOME) + '#/bring/' + pack(s, byId);

const route = () => { const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?'); return {path, query: new URLSearchParams(q).get('q') ?? ''}; };
/** How deep a page is, so the next one slides in from the right side. */
const depth = (path: string) => !path ? 0 : ['search', 'library', 'services'].indexOf(path) + 1 || (path.startsWith('like/') || path.startsWith('title/') ? 8 : path.endsWith('picks') ? 7 : path === 'favorites' || path === 'together/partner' || path === 'duo' ? 6 : path === 'together/how' || path.startsWith('join') ? 4 : 5);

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
  useEffect(() => { const f = () => setAt(route()); addEventListener('hashchange', f); f(); /* it may have changed since the first drawing */ return () => removeEventListener('hashchange', f); }, []);
  // In the same step as the new page, so it can't pull the cursor out of a box someone already started typing in.
  useLayoutEffect(() => { if (first.current) { first.current = false; return; } scrollTo(0, 0); document.querySelector<HTMLElement>('main h1, main h2')?.focus({preventScroll: true}); }, [at.path]);

  // Services from another country are kept for when you're back, but don't count here.
  const {library, loves, owns, country} = saved, titles = useMemo(() => withOwn(region(country).titles, owns), [country, owns]), services = useMemo(() => servicesIn(country).filter(s => saved.services.includes(s)), [country, saved.services]);
  const move = (c: Code) => { setSaved(s => ({...s, country: c})); if (session) setSession({...session, shown: [], now: [], turns: false}); };
  // With a place in the series: move there. Without: the same mark again takes it away.
  const mark: MarkProps['mark'] = (t, status, at) => setSaved(s => {
    const lib = {...s.library}, was = lib[t.id];
    if (at && was) lib[t.id] = {...was, status, at: Date.now(), ...(at.two ? {two: true} : {}), ...(was.season && (was.status === 'saved' || was.status === 'skip') ? {} : at)};
    else if (was?.status === status) delete lib[t.id];
    else if (was) lib[t.id] = {...was, status, at: Date.now()};
    else if ('name' in t) lib[t.id] = {...entry(t, status), ...at};
    const loves = {...s.loves}; if (lib[t.id]?.status === 'skip') delete loves[t.id];
    return {...s, library: lib, loves};
  });
  const love = (t: Known & {id: string}) => setSaved(s => heart(s, t)), opened = (t: Title) => setSaved(s => ({...s, opened: {...known(t), id: t.id, night: nightOf()}}));
  // What you own counts as one more service, for picks on this phone.
  const shelf = useMemo(() => Object.keys(owns).length ? [...services, MINE] : services, [services, owns]);
  const loved = useMemo(() => titles.filter(t => loves[t.id]), [titles, loves]);
  /** An evening later: how was it? A series counts as started, not as seen. */
  const how = (o: Opened, was: 'loved' | 'fine' | 'no') => {
    if (was !== 'no') { if (o.type === 'TV') { const t = region(country).byId.get(o.id); mark(o, 'watching', advance(t, begin(t ?? {})).at); } else mark(o, 'watched'); }
    if (was === 'loved') love(o);
    setSaved(({opened: _, ...s}) => s);
  };
  // Where saved titles were at the last look, so Home can say what moved. New ones just join in.
  useEffect(() => {
    const is = snap(country, region(country).byId, library), was = latest.current.snap; if (was && JSON.stringify(was) === JSON.stringify(is)) return;
    const found = was ? changes(was, is, services) : []; setSaved(s => ({...s, snap: is, news: [...found, ...(s.news ?? []).filter(n => !found.some(f => f.id === n.id))].slice(0, 20)}));
  }, [country, library]);
  const stock = useMemo(() => { const n = (l: Title[]): [number, number] => [l.length, l.filter(t => t.subs.some(s => shelf.includes(s))).length]; return {saved: n(titles.filter(t => library[t.id]?.status === 'saved')), loved: n(loved)}; }, [titles, library, loved, shelf]);
  const toggle = (name: string) => setSaved(s => ({...s, services: s.services.includes(name) ? s.services.filter(x => x !== name) : [...s.services, name]}));

  // The age limit takes titles out before anything else is decided. Titles from earlier evenings go last.
  const pool = useMemo(() => titles.filter(t => ageOk(t, saved.age)), [titles, saved.age]);
  const old = useMemo(() => new Set(Object.keys(tonight(saved.offered).before)), [saved.offered]);
  const batchFor = (s: Session): Batch => { const open = pool.filter(t => passes(t, s.nots)), a = timed(s.a, Date.now()), b = timed(s.b, Date.now()); return withRent(shelf, !!saved.rent, on => s.mode === 'solo' ? soloBatch(open, on, library, a, s.shown, old, loved) : coupleBatch(open, on, library, a, b, s.shown, old, s.turns, loved, {a: nearTo(titles, s.a.like), b: nearTo(titles, s.b.like)})); };
  const start = (mode: Session['mode']) => { setSession({mode, a: defaultPrefs(), b: defaultPrefs(), shown: [], now: []}); go(services.length ? (mode === 'solo' ? 'me' : HOSTED ? 'together/how' : 'together') : 'services'); };
  const deal = (s: Session) => { const now = batchFor(s).picks.map(({title, ...p}) => ({...p, id: title.id}));
    setSession({...s, now, one: undefined, night: nightOf(), since: s.now.length || s.shown.length ? s.since ?? Date.now() : Date.now()}); setSaved(x => ({...x, last: {mode: s.mode, a: s.a, b: s.b}, offered: offer(x.offered, now.map(p => p.id))})); go(s.mode === 'solo' ? 'me/picks' : 'together/picks'); scrollTo(0, 0); };
  // Last time's answers again, in one tap. Still tonight's? Then back to those cards.
  const last = saved.last && services.length > 0 ? {...saved.last, a: anew(saved.last.a, Date.now(), loved.length > 0), b: anew(saved.last.b, Date.now(), false)} : null;
  const same = () => { if (!last) return; const on = session && session.now.length > 0 && session.night === nightOf() && session.mode === last.mode && JSON.stringify([session.a, session.b]) === JSON.stringify([saved.last!.a, saved.last!.b]);
    if (on) go(last.mode === 'solo' ? 'me/picks' : 'together/picks'); else deal({...last, shown: [], now: []}); };
  /** Another one in its place; the other two stay where they are. */
  const swap = (t: Title, why: Why) => { if (!session) return;
    if (why === 'seen' && library[t.id]?.status !== 'watched') mark(t, 'watched');
    const s = {...session, shown: [...session.shown, t.id], no: [...session.no ?? [], t.id], nots: tighter(session.nots ?? {}, rules(t, why, new Date().getFullYear()))}, rest = session.now.filter(p => p.id !== t.id).map(p => p.id);
    const p = batchFor({...s, shown: [...s.shown, ...rest]}).picks[0], now = session.now.flatMap(x => x.id !== t.id ? [x] : p ? [{id: p.title.id, label: p.label, reason: p.reason, shared: p.shared}] : []);
    setSession({...s, now}); if (p) setSaved(x => ({...x, offered: offer(x.offered, [p.title.id])})); };
  const setPrefs = (who: 'a' | 'b', p: Prefs) => { if (session) setSession({...session, [who]: p, shown: [], now: [], turns: false}); };

  const shine: Light = (p, i) => { setLit(p); setSpot(i); };
  // What this phone adds to a room: never offer these, offer these last, stay below this rating.
  const newest = (l: Record<string, {at: number}>) => Object.entries(l).sort((x, y) => y[1].at - x[1].at).slice(0, MOST).map(([id]) => id);
  const bring = () => ({age: saved.age, rent: !!saved.rent, apart: !!saved.apart, services: saved.services, owns: newest(owns), saved: newest(Object.fromEntries(Object.entries(library).filter(([, e]) => e.status === 'saved'))), out: [...Object.entries(library).filter(([, e]) => e.status !== 'saved').map(([id]) => id), ...Object.keys(loves).filter(id => !library[id])], old: [...old]});

  let page: ComponentChildren;
  const {path} = at;
  if (path === 'services') page = <Services library={library} country={country} move={move} on={services} toggle={toggle} age={saved.age} setAge={age => setSaved(s => ({...s, age}))} rent={!!saved.rent} setRent={rent => setSaved(s => ({...s, rent}))} next={session && !session.now.length ? () => go(session.mode === 'solo' ? 'me' : HOSTED ? 'together/how' : 'together') : undefined} />;
  else if (path === 'library') page = <LibraryPage services={services} library={library} mark={mark} link={bringLink(saved)} />;
  else if (path.startsWith('title/')) page = <TitlePage id={'tmdb-' + path.slice(6)} services={services} light={shine} together={t => { setSession({mode: 'couple', a: {...defaultPrefs(), like: t.id}, b: defaultPrefs(), shown: [], now: []}); go(services.length ? HOSTED ? 'together/how' : 'together' : 'services'); }} />;
  else if (path === 'import') page = <ImportPage titles={titles} library={library} loves={loves} add={(l, h) => setSaved(s => ({...s, library: {...l, ...s.library}, loves: {...h, ...s.loves}}))} />;
  else if (path.startsWith('like/')) page = <MoreLike id={'tmdb-' + path.slice(5)} titles={titles} pool={pool} loved={loved} rent={!!saved.rent} services={shelf} light={shine} spot={spot} library={library} mark={mark} />;
  else if (path === 'cinema' || path.startsWith('cinema/')) page = <CinemaPage age={saved.age} at={path.slice(7)} services={services} library={library} mark={mark} />;
  else if (path === 'favorites') page = <Favorites pool={pool} library={library} use={() => { setSession(session?.mode === 'solo' ? {...session, a: {...session.a, mood: FAVORITES}, shown: [], now: []} : {mode: 'solo', a: {...defaultPrefs(), mood: FAVORITES}, b: defaultPrefs(), shown: [], now: []}); go(services.length ? 'me' : 'services'); }} />;
  else if (path.startsWith('bring/')) page = <Bring text={path.slice(6)} take={b => setSaved(s => merge(s, b))} />;
  else if (path === 'search') page = <SearchPage titles={titles} query={at.query} services={services} library={library} mark={mark} />;
  else if (session && path === 'me') page = <Questions key="me" title="What’s the vibe?" sub="Picks stick to your answers. Skip what you don’t mind." prefs={session.a} set={p => setPrefs('a', p)} button="Find my picks" next={() => deal({...session, shown: [], turns: false})} />;
  else if (session && path === 'together/how') page = <How apart={!!saved.apart} setApart={apart => setSaved(s => ({...s, apart}))} bring={bring} services={services} country={country} />;
  else if (path.startsWith('join/')) page = <Join services={services} code={path.slice(5)} bring={bring} />;
  else if (path === 'duo') page = <Duo like={session?.mode === 'couple' && !session.now.length ? session.a.like : undefined} bring={bring} services={services} country={country} light={shine} spot={spot} library={library} mark={mark} offered={ids => setSaved(x => ({...x, offered: offer(x.offered, ids)}))} />;
  else if (session && path === 'together') page = <Questions key="a" couple title="You first. What’s the mood?" sub="Answer for yourself, then hand over. You don’t have to agree." prefs={session.a} set={p => setPrefs('a', p)} hearts button="Next: hand over" next={() => go('together/partner')} />;
  else if (session && path === 'together/partner') page = <Questions key="b" couple title="Now your partner." sub="Pass the device over. What are they in the mood for?" prefs={session.b} set={p => setPrefs('b', p)} button="Find our match" next={() => deal({...session, shown: [], turns: false})} />;
  else if (session && (path === 'me/picks' || path === 'together/picks')) page = <Results titles={titles} rent={!!saved.rent} pool={pool} loved={loved} age={saved.age} light={shine} spot={spot} session={session} services={shelf} library={library} mark={mark} batchFor={batchFor} deal={deal} swap={swap} set={setSession} />;
  else page = <Home news={saved.news ?? []} dismiss={id => setSaved(s => ({...s, news: s.news?.filter(n => n.id !== id)}))} later={saved.later ?? []} put={id => setSaved(s => ({...s, later: [...s.later ?? [], id].slice(-100)}))} last={last} same={same} bring={bring} country={country} age={saved.age} pool={pool} light={shine} services={services} start={start} library={library} mark={mark} ask={askAbout(saved)} how={how} moved={MOVED ? (services.length || Object.keys({...library, ...loves, ...owns}).length ? bringLink(saved) : HOME) : ''} />;

  const TABS: [string, string, IconName][] = [['', 'Home', 'home'], ['search', 'Search', 'search'], ['library', 'Library', 'library'], ['services', 'Services', 'services']];
  const tab = TABS.findIndex(([p]) => p === path), glowing = !path || path.endsWith('picks') || path === 'duo' || path.startsWith('like/') || path.startsWith('title/');
  useEffect(() => glowing ? watch() : undefined, [path]);
  return <div class="shell">
    <div class="room" aria-hidden="true">{glowing && lit.map((p, i) => <img key={p} src={'https://image.tmdb.org/t/p/w92' + p} alt="" class={i === spot ? 'on' : ''} />)}</div>
    <header class="top"><a class="wordmark" href="#/" aria-label="TONIGHT, home"><Mark />Tonight</a></header>
    <nav class="tabs" aria-label="Main" style={{'--tab': Math.max(tab, 0)}} data-on={tab >= 0 || undefined}>{TABS.map(([p, name, icon]) => <a key={p} href={'#/' + p} aria-current={p === path ? 'page' : undefined}><Icon name={icon} />{name}</a>)}</nav>
    {!stored && <p class="note" role="alert">This browser isn’t letting TONIGHT save, so your library will be gone when you close it. Private browsing does this.</p>}
    <main key={path} class={side.current}><Country.Provider value={country}><Hearts.Provider value={{loves, love, owns, own: t => setSaved(s => own(s, t)), opened, stock}}><Lib.Provider value={{library, mark}}>{page}</Lib.Provider></Hearts.Provider></Country.Provider></main>
    <footer>Where to watch in {COUNTRIES[country].the}: checked {CHECKED}, from <a href={`https://www.justwatch.com/${COUNTRIES[country].watch}`} target="_blank" rel="noopener noreferrer">JustWatch</a> through TMDB. Things move, so check before you settle in.<br />
      This product uses the TMDB API but is not endorsed or certified by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. Some series details from <a href="https://www.tvmaze.com/" target="_blank" rel="noopener noreferrer">TVmaze</a>.<br />TONIGHT 0.20.1, a prototype</footer>
  </div>;
}

function SearchBox({query = ''}: {query?: string}) {
  // Read from the box itself, so Enter right after typing or pasting searches for what's there.
  const box = useRef<HTMLInputElement>(null);
  return <form class="search" role="search" onSubmit={e => { e.preventDefault(); const text = box.current!.value.trim(); if (text) go('search?q=' + encodeURIComponent(text)); }}>
    <input type="search" ref={box} defaultValue={query} aria-label="Search titles and people" placeholder="Title, person, studio or series" />
    <button class="go" aria-label="Go"><Icon name="search" /></button></form>;
}

/** Three well-known titles from your services, a different three each day. */
function hero(pool: Title[], services: string[]) {
  const mine = pool.filter(t => ageOk(t, 2) && t.score >= 7.4 && (!services.length || t.subs.some(s => services.includes(s)))).sort((a, b) => b.votes - a.votes).slice(0, 60);
  const day = Math.floor(Date.now() / 86_400_000);
  return mine.length < 3 ? [] : [0, 1, 2].map(i => mine[(day * 7 + i * Math.floor(mine.length / 3)) % mine.length]);
}
function Home({news, dismiss, later, put, last, same, bring, country, age, pool, services, start, light, moved, library, mark, ask, how}: {news: NonNullable<Saved['news']>; dismiss: (id: string) => void; later: string[]; put: (id: string) => void; last: Saved['last'] | null; same: () => void; bring: () => Brings; country: Code; age: number; ask: Opened | null; how: (o: Opened, was: 'loved' | 'fine' | 'no') => void; pool: Title[]; services: string[]; start: (m: Session['mode']) => void; light: Light; moved: string} & MarkProps) {
  const three = useMemo(() => hero(pool, services), [pool, services]);
  useEffect(() => light(three.map(t => t.poster), 1), [three]);
  const pair = myPair(), films = useNext(library, later);
  const going = watching(library).filter(([id, e]) => next(byId.get(id), e)).slice(0, 3);
  return <>{moved && <p class="note moved">TONIGHT has a new address: tonight.dingodigital.app. This one still works for now, but keeps its own library. <a href={moved}>{moved === HOME ? 'Go to the new one' : 'Take your library there'}</a></p>}{pair && <Paired pair={pair} bring={bring} services={services} country={country} />}{ask && <section class="going how"><h3>How was it?</h3><div class="show" data-title={ask.id}><Poster title={ask} /><div><b>You opened {ask.name}.</b>
      <div class="row"><button class="chip" onClick={() => how(ask, 'loved')}><Icon name="heart" />Loved it</button><button class="chip" onClick={() => how(ask, 'fine')}>It was fine</button><button class="chip" onClick={() => how(ask, 'no')}>Didn’t watch</button></div></div></div></section>}
    <div class={'hero' + (last ? ' known' : '')}><div><h1 tabIndex={-1}>Less scrolling. More watching.</h1>
      <p class="lead">Three good picks from the services you already pay for.</p></div>
      <div class="fan" aria-hidden="true">{three.map((t, i) => <div key={t.id} style={{'--i': i - 1}}><Poster title={t} eager /></div>)}</div></div>
    {last && <button class="last" onClick={same}><Icon name="again" /><span><b>Same as last time</b><span>{last.mode === 'solo' ? summed(last.a) : `Together. You: ${summed(last.a)}. Your partner: ${summed(last.b)}`}</span></span></button>}
    <div class="modes">
      <button class="mode" onClick={() => start('solo')}><span class="ticket"><span class="what"><b>Just Me</b><span>Three picks that fit your mood.</span></span><i>1</i></span></button>
      <button class="mode two" onClick={() => start('couple')}><span class="ticket under" /><span class="ticket"><span class="what"><b>Together</b><span>Something you’ll both want to watch.</span></span><i>2</i></span></button></div>
    {myRoom() && !(pair?.sure && myRoom()?.code === pair.code) && <a class="resume" href="#/duo"><Icon name="two" />You’re picking together on two phones. <b>Go back to it</b></a>}
    {going.length + films.length > 0 && <section class="going"><h3>Carry on</h3>{going.map(([id, e]) => <Going key={id} id={id} e={e} mark={mark} services={services} />)}{films.map(f => <NextFilm key={f.t.id} {...f} services={services} put={() => put(f.t.id)} />)}</section>}
    <News news={news} library={library} dismiss={dismiss} />
    <SearchBox />
    <CinemaRow age={age} library={library} />
    <section class="have"><h3>Your services in {COUNTRIES[useContext(Country)].the}</h3>{services.length
      ? <div class="logos">{services.map(s => <Logo key={s} name={s} />)}<a href="#/services">Change</a></div>
      : <p class="hint">None chosen yet. <a href="#/services">Choose your services</a></p>}</section></>;
}

function Services({library, rent, setRent, country, move, on, toggle, age, setAge, next}: {library: MarkProps['library']; rent: boolean; setRent: (on: boolean) => void; country: Code; move: (c: Code) => void; on: string[]; toggle: (s: string) => void; age: number; setAge: (n: number) => void; next?: () => void}) {
  const h = useMemo(() => holds(region(country).byId, library, on, servicesIn(country)), [country, library, on]);
  return <><h2 tabIndex={-1}>Which services do you have?</h2><p class="sub">{rent ? 'Picks come from these, plus some titles to rent.' : 'Picks only come from these, never rentals.'}</p>
    <label class="country">Watching in <select value={country} onChange={e => move(e.currentTarget.value as Code)}>{CODES.map(c => <option key={c} value={c}>{COUNTRIES[c].name}</option>)}</select></label>
    {[false, true].map(free => <section key={String(free)} class="shelf"><h3>{free ? 'Free to watch' : 'Subscriptions'}</h3><div class="service-grid">{servicesIn(country).filter(s => isFree(s) === free).map(s => <button key={s} class="service" aria-pressed={on.includes(s)} aria-label={s} data-service={s} onClick={() => toggle(s)}><Logo name={s} /><span class="tick">{on.includes(s) ? <><Icon name="watched" />Have it</> : free ? freeHow(s) : 'Add'}</span>{h.of[s].n > 0 && <span class="holds">{h.of[s].n} saved{on.includes(s) && h.of[s].only > 0 && `, ${h.of[s].only} only here`}</span>}</button>)}</div></section>)}
    {h.missing && on.length > 0 && <p class="hint worth">Of what you saved, {h.missing.only === 1 ? 'one title is' : `${h.missing.only} titles are`} on {h.missing.name} and on none of yours.</p>}
    <Choice slide label="Rentals" options={[[0, 'Leave them out'], [1, 'Offer some']]} value={rent ? 1 : 0} set={v => setRent(v === 1)} />
    <p class="hint under-choice">{rent ? 'One of your three picks may be a title to rent, more once the rest runs out. The card says so. We don’t know the prices.' : 'Turn this on if you don’t mind paying for the right movie.'}</p>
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

const FLAG = {saved: 'Saved', watching: 'Watching', watched: 'Watched', skip: 'Not for me'};
function Card({pick, services, place, spot, by, nope, ...m}: {by?: number; nope?: ComponentChildren; pick: Pick; services: string[]; place: number; spot: () => void} & MarkProps) {
  const t = pick.title, st = m.library[t.id]?.status;
  return <article class={'card' + (pick.shared ? ' shared' : '')} data-title={t.id} data-status={st} style={{'--i': place}} onMouseEnter={spot} onFocusCapture={spot}>
    <div class="deal"><Poster title={t} eager />{st && <span key={st} class={'flag ' + st} aria-hidden="true"><Icon name={st} />{(st === 'watched' || st === 'skip') && FLAG[st]}</span>}</div>
    <div class="head"><p class="label">{pick.label}</p><div class="name"><h3>{t.name}</h3><Heart t={t} /></div><Meta t={t} /><p class="meta">{t.genres.join(', ')}. TMDB score {t.score}.</p></div>
    <Ends t={t} by={by} />{pick.reason && <p class="why">{pick.reason}</p>}{nope}<Rental t={t} services={services} /><p class="about">{t.about}</p><Where title={t} services={services} /><Marks title={t} {...m} /></article>;
}

/** What tonight's Not tonight has ruled out. Tap one to take it back. */
function Ruled({nots, set}: {nots: Nots; set: (n: Nots) => void}) {
  const l = ([['long', nots.long && `Movies up to ${time(nots.long)}`], ['episodes', nots.episodes && `Series up to ${nots.episodes} episode${nots.episodes > 1 ? 's' : ''}`], ['since', nots.since && `From ${nots.since} on`], ['light', nots.light && 'Nothing heavy']] as [keyof Nots, string | undefined][]).filter(x => x[1]);
  return l.length ? <div class="asked ruled" role="group" aria-label="Not tonight"><b>For the next ones</b>{l.map(([k, s]) => <button key={k} class="chosen" aria-label={`Take back: ${s}`} onClick={() => { const {[k]: _, ...n} = nots; set(n); }}>{s}<Icon name="close" /></button>)}</div> : null;
}
function Results({titles, rent, pool: whole, loved, age, light, spot, session, services, library, mark, batchFor, deal, swap, set}: {swap: (t: Title, why: Why) => void; set: (s: Session) => void; titles: Title[]; rent: boolean; pool: Title[]; loved: Title[]; age: number; light: Light; spot: number; session: Session; services: string[]; batchFor: (s: Session) => Batch; deal: (s: Session) => void} & MarkProps) {
  const {byId} = region(useContext(Country));
  const couple = session.mode === 'couple', {a, b, shown, now, nots} = session, pool = useMemo(() => whole.filter(t => passes(t, nots)), [whole, nots]);
  // Dealt once and then held still: saving, turning down or reloading doesn't reshuffle the cards.
  const picks = now.flatMap(({id, ...p}): Pick[] => { const title = byId.get(id); return title ? [{...p, title}] : []; });
  const row = useRef<HTMLDivElement>(null), posters = picks.map(p => p.title.poster);
  useLayoutEffect(() => { light(posters, 0); if (row.current) row.current.scrollLeft = 0; }, [now[0]?.id]);
  // On a phone the card in front lights the room.
  const slid = () => { const el = row.current; if (!el) return; const w = el.scrollWidth - el.clientWidth; if (w > 0 && picks.length) { const i = Math.round(el.scrollLeft / w * (picks.length - 1)); if (i !== spot) light(posters, i); } };
  const after: Session = {...session, shown: [...shown, ...now.map(p => p.id)]};
  const {left, split} = useMemo(() => { const n = batchFor(after); return {left: n.picks.length + n.left, split: session.turns ? 0 : n.split ?? 0}; }, [session, services, library, pool, loved, rent]);
  const count = (c: Partial<Prefs>) => { const pa = timed({...a, ...c}, Date.now()), pb = timed({...b, ...c}, Date.now()); return [services, ...(rent ? [{rentOnly: services}] : [])].reduce((n, s) => n + (couple ? couplePool(pool, s, library, pa, pb, undefined, loved, {a: nearTo(titles, pa.like), b: nearTo(titles, pb.like)}).both : soloPool(pool, s, library, pa, undefined, loved)).length, 0); };
  const again = (c: Partial<Session>) => deal({...session, shown: [], now: [], turns: false, ...c}), only = picks.every(p => !p.shared), asked = couple ? [a, b] : [a], by = Math.min(...asked.flatMap(p => p.by ?? [])), done = Number.isFinite(by) ? by : undefined;
  const freed = left === 0 && nots && Object.keys(nots).length ? (x => x.picks.length + x.left)(batchFor({...after, nots: undefined})) : 0;
  // The cards change under your finger: say what came instead, and keep the keyboard there.
  const [came, setCame] = useState('');
  const turn = (t: Title, why: Why) => { const i = now.findIndex(p => p.id === t.id); swap(t, why); setCame(t.name); requestAnimationFrame(() => (row.current?.children[i] ?? row.current?.lastElementChild)?.querySelector<HTMLElement>('.nope summary')?.focus({preventScroll: true})); };
  const one = session.one ? byId.get(session.one) : undefined, kept = [...shown, ...now.map(p => p.id)].find(id => !session.no?.includes(id) && library[id]?.status === 'saved' && library[id].at > (session.since ?? Infinity));
  if (one) return <div class={'won' + (couple ? ' blush' : '')}><div class="prize" key={one.id}><Poster title={one} eager /></div><div class="tell"><h2 tabIndex={-1}>This one, tonight.</h2><p class="sub">{library[one.id]?.status === 'saved' ? 'You saved it along the way.' : now.find(p => p.id === one.id)?.shared === false && couple ? 'The first of the last three. It fits what one of you asked for.' : 'The first of the last three. It fits everything you asked for.'}</p>
    <div class="name"><h3>{one.name}</h3><Heart t={one} /></div><Meta t={one} /><Ends t={one} by={done} /><Rental t={one} services={services} /><p class="about">{one.about}</p><Where title={one} services={services} /><Marks title={one} library={library} mark={mark} /><div class="row"><button class="quiet flat" onClick={() => { set({...session, one: undefined}); scrollTo(0, 0); }}>Back to the three</button></div></div></div>;
  return <div class={'results' + (couple ? ' blush' : '')}>
    <h2 tabIndex={-1}>{!picks.length ? couple ? 'Nothing fits you both.' : 'Nothing fits those answers.' : couple ? 'Tonight, together.' : picks.length === 3 ? 'Your three picks.' : picks.length === 1 ? 'One title fits.' : 'Two titles fit.'}</h2>
    {!services.length ? <p class="sub">Choose at least one streaming service first. <a href="#/services">Choose services</a></p>
      : <div class="answers"><Answers name={couple ? 'You' : undefined} prefs={a} set={a => again({a})} />{couple && <Answers name="Your partner" prefs={b} set={b => again({b})} />}
        {couple && picks.length > 0 && <p class="sub">{only ? 'These take turns: each fits one of you.' : 'These fit everything you both asked for.'}</p>}{nots && <Ruled nots={nots} set={n => set({...session, nots: n})} />}</div>}
    <p class="unseen" aria-live="polite">{came && `${came} is out for tonight.`}</p>
    <div class="cards" ref={row} onScroll={slid}>{picks.map((p, i) => <Card key={p.title.id} place={i} spot={() => { if (matchMedia('(min-width:860px)').matches) light(posters, i); }} by={done} nope={<NotTonight t={p.title} asked={asked} swap={w => turn(p.title, w)} />} pick={p} services={services} library={library} mark={mark} />)}</div>
    {shown.length >= 6 && picks.length > 0 && <div class="decide"><button class="quiet" onClick={() => { set({...session, one: kept ?? now[0].id}); scrollTo(0, 0); }}>Just choose one for {couple ? 'us' : 'me'}</button></div>}
    {services.length > 0 && left === 0 && <div class="note" role="status"><b>{picks.length ? couple && !session.turns ? 'That’s everything that fits you both.' : 'That’s everything that fits.' : 'No titles on your services match.'}</b> Try one of these:
      <div class="chips">{split > 0 && <button class="chip" onClick={() => deal({...after, turns: true})}>Take turns, one for each of you ({split})</button>}{freed > 0 && <button class="chip" onClick={() => deal({...after, nots: undefined})}>Allow what you ruled out tonight ({freed})</button>}{loosen(count, couple ? [a, b] : [a]).map(o => <button key={o.label} class="chip" onClick={() => again({a: {...a, ...o.change}, b: {...b, ...o.change}})}>{o.label} ({o.total})</button>)}
        {shown.length > 0 && <button class="chip" onClick={() => again({})}>Start again from the top</button>}<a class="chip" href="#/services">{age < 3 ? 'Change the age limit or services' : 'Add a service'}</a></div></div>}
    <div class="dock pair"><button class="quiet" onClick={() => go(couple ? 'together' : 'me')}><Icon name="back" />Answers</button>
      {left > 0 && <button class="primary" onClick={() => deal(after)}>{left >= 3 ? 'Three more' : left === 1 ? 'One more' : 'Two more'}</button>}</div></div>;
}
/** One title, what you may have liked about it, and three others that have that. */
function MoreLike({id, titles, pool, loved, rent, services, light, spot, library, mark}: {id: string; titles: Title[]; pool: Title[]; loved: Title[]; rent: boolean; services: string[]; light: Light; spot: number} & MarkProps) {
  const near = useMemo(() => nearTo(titles, id), [titles, id]), all = useMemo(() => near ? pieces(titles, near.from) : [], [near]), [liked, setLiked] = useState<string[]>([]), [shown, setShown] = useState<string[]>([]), row = useRef<HTMLDivElement>(null);
  // Worked out when you ask for it, then held still: marking a card doesn't change the three.
  const b = useMemo(() => near && withRent(services, rent && services.length > 0, s => moreLike(pool, services.length ? s : null, library, near, all.filter(p => liked.includes(p.key)), shown, loved)), [near, liked, shown, services, rent]);
  const picks = b?.picks ?? [], posters = picks.map(p => p.title.poster);
  useLayoutEffect(() => { light(posters, 0); if (row.current) row.current.scrollLeft = 0; }, [b]);
  if (!near || !b) return <><h2 tabIndex={-1}>We don’t have this title.</h2><p class="sub">It isn’t in our list, or no longer. <a href="#/search">Search for another</a></p></>;
  const tap = (k: string) => { setShown([]); setLiked(liked.includes(k) ? liked.filter(x => x !== k) : [...liked, k].slice(-3)); };
  const slid = () => { const el = row.current; if (!el) return; const w = el.scrollWidth - el.clientWidth; if (w > 0 && picks.length) { const i = Math.round(el.scrollLeft / w * (picks.length - 1)); if (i !== spot) light(posters, i); } };
  return <div class="results alike"><h2 tabIndex={-1}>More like {near.from.name}</h2>
    {all.length > 0 && <div class="answers"><p class="sub">What did you like about it? Tap up to three.</p><div class="chips" role="group" aria-label="What you liked">{all.map(p => <button key={p.key} class="chip" aria-pressed={liked.includes(p.key)} onClick={() => tap(p.key)}>{p.label.replace(/^./, c => c.toUpperCase())}</button>)}</div></div>}
    <div class="cards" ref={row} onScroll={slid}>{picks.map((p, i) => <Card key={p.title.id} place={i} spot={() => { if (matchMedia('(min-width:860px)').matches) light(posters, i); }} pick={p} services={services} library={library} mark={mark} />)}</div>
    {!picks.length && <p class="note" role="status">Nothing {shown.length ? 'more ' : ''}on your services shares that. {liked.length ? 'Try something else you liked about it.' : <a href="#/services">Add a service</a>}</p>}
    <div class="dock pair"><button class="quiet" onClick={() => history.length > 1 ? history.back() : go('')}><Icon name="back" />Back</button>{b.left > 0 && <button class="primary" onClick={() => { setShown([...shown, ...picks.map(p => p.title.id)]); scrollTo(0, 0); }}>Three more</button>}</div></div>;
}
const watching = (l: MarkProps['library']) => Object.entries(l).filter(([, e]) => e.status === 'watching').sort((x, y) => y[1].at - x[1].at);
/** One series you're in: what's next, one tap to move on, and a way to say you're somewhere else. */
function Going({id, e, mark, services, full}: {id: string; e: Entry; mark: MarkProps['mark']; services: string[]; full?: boolean}) {
  const t = region(useContext(Country)).byId.get(id), n = next(t, e), seasons = t?.seasons, open = t && t.subs.find(s => services.includes(s) && t.links[s]);
  const on = () => { const {at, finished} = advance(t, e); mark({id}, finished ? 'watched' : 'watching', at); };
  const last = n && t?.ended && advance(t, e).finished;
  return <div class="show" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)} aria-label={e.name}><Poster title={t ?? e} /></a><div>
    <b>{e.name}{e.two && <span class="duo-tag"><Icon name="two" />Together</span>}</b><p class="next" role="status">{n ? place(n) : 'You’re caught up'}</p>
    <div class="row">{n ? <button class="chip" onClick={on}><Icon name="watched" />{last ? 'Finished it' : 'Watched it'}</button> : <button class="chip" onClick={() => mark({id}, 'watched', {season: e.season ?? 1, episode: e.episode ?? 1})}><Icon name="watched" />Done with it</button>}
      {n && open && <a class="watch" href={t.links[open]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${e.name} on ${open}`}><Logo name={open} /><span><Icon name="play" /><i>Open</i></span></a>}</div></div>
    {full && <div class="row place">{seasons && <><select aria-label="Season" value={n?.season ?? e.season} onChange={x => mark({id}, 'watching', {season: +x.currentTarget.value, episode: 1})}>{seasons.map(([s]) => <option key={s} value={s}>Season {s}</option>)}</select>
      <select aria-label="Next episode" value={n ? n.episode : 0} onChange={x => mark({id}, 'watching', {season: n?.season ?? e.season ?? 1, episode: +x.currentTarget.value})}>{!n && <option value={0}>Nothing new</option>}{Array.from({length: seasons.find(([s]) => s === (n?.season ?? e.season))?.[1] ?? 0}, (_, i) => <option key={i} value={i + 1}>Episode {i + 1}</option>)}</select></>}
      <button class="plain" onClick={() => mark({id}, 'watching')}>Remove</button></div>}</div>;
}
function Bring({text, take}: {text: string; take: (b: NonNullable<ReturnType<typeof unpack>>) => void}) {
  const b = useMemo(() => unpack(text, byId), [text]), n = b ? Object.keys({...b.library, ...b.loves, ...b.owns}).length : 0;
  if (!b) return <><h2 tabIndex={-1}>This link isn’t whole.</h2><p class="sub">Part of it is missing. Copy it again from the library it came from.</p></>;
  return <><h2 tabIndex={-1}>Bring your library here?</h2><p class="sub">{n === 1 ? 'One title' : `${n} titles`}{b.services.length > 0 && `, and your services: ${b.services.join(', ')}`}. What’s already in this browser stays.</p>
    {b.unknown > 0 && <p class="hint">{b.unknown === 1 ? 'One title isn’t' : `${b.unknown} titles aren’t`} in this version’s list and can’t come along.</p>}
    <button class="primary wide" onClick={() => { take(b); location.replace('#/library'); }}>Bring it here</button></>;
}
/** Well-known titles of every kind, movies and series in turns, never two of the same series. */
function famous(pool: Title[]) {
  const by = [...pool].sort((a, b) => b.votes - a.votes), out: Title[] = [], taken = new Set<string>();
  for (let round = 0; round < 5; round++) GENRES.forEach((g, i) => {
    const t = by.find(t => t.genres.includes(g) && t.type === ((round + i) % 2 ? 'TV' : 'Movie') && t.score >= 7 && !taken.has(first2(t.name))); if (t) { out.push(t); taken.add(first2(t.name)); }
  });
  return out;
}
const first2 = (n: string) => n.toLowerCase().replace(/^the /, '').split(/[:–]/)[0].split(' ').slice(0, 2).join(' ');
/** A quick start: tap the ones you love. */
function Favorites({pool, library, use}: {pool: Title[]; library: MarkProps['library']; use: () => void}) {
  const {loves, love} = useContext(Hearts), n = Object.keys(loves).length, all = useMemo(() => famous(pool.filter(t => library[t.id]?.status !== 'skip')), [pool]), [shown, setShown] = useState(24);
  return <><h2 tabIndex={-1}>What do you love?</h2><p class="sub">Tap a few, and Just Me finds more like them. Something else? <a href="#/search">Search for it</a> and tap its heart.</p>
    <div class="grid love">{all.slice(0, shown).map(t => <button key={t.id} class="fave" data-title={t.id} aria-pressed={!!loves[t.id]} aria-label={t.name} onClick={() => love(t)}><Poster title={t} /><span class="heart"><Icon name="heart" /></span><b>{t.name}</b></button>)}</div>
    {shown < all.length && <button class="quiet flat" onClick={() => setShown(shown + 24)}>Show more</button>}
    <div class="dock"><button class="primary wide" disabled={!n} onClick={use}>{n ? `Find more like ${n === 1 ? 'it' : 'these'}` : 'Tap at least one'}</button></div></>;
}
function LibraryPage({library, mark, services, link}: MarkProps & {services: string[]; link: string}) {
  const [sent, setSent] = useState(''), going = watching(library), {loves, owns, own} = useContext(Hearts), mine = Object.entries(owns).sort((x, y) => y[1].at - x[1].at), hearts = Object.entries(loves).sort((x, y) => y[1].at - x[1].at);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setSent('Link copied. Open it on the other device.'); } catch { setSent('Couldn’t copy. Hold this link instead:'); } };
  const list = (s: Status) => Object.entries(library).filter(([, e]) => e.status === s).sort((x, y) => y[1].at - x[1].at);
  const section = (s: Status, name: string, empty: string) => <section class="shelf" data-shelf={s}><h3>{name}</h3>{list(s).length
    ? <div class="grid">{list(s).map(([id, e]) => <div key={id} class="item" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)}><Poster title={byId.get(id) ?? e} /></a><Heart t={{...e, id}} /><b>{e.name}</b><span class="meta">{e.year} {kind(e)}</span>
      <div class="marks">{s === 'saved' && <button onClick={() => mark({id}, 'watched')}>Watched</button>}<button onClick={() => mark({id}, s)}>Remove</button></div></div>)}</div>
    : <p class="hint">{empty}</p>}</section>;
  return <><h2 tabIndex={-1}>Your library</h2><p class="sub">Kept in this browser. Opening a title never marks it watched; you do that. What you love, save and turn down nudges Just Me towards your taste.</p>
    <section class="shelf" data-shelf="favorites"><h3>Favorites</h3>{hearts.length ? <><div class="grid">{hearts.map(([id, e]) => <div key={id} class="item" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)}><Poster title={byId.get(id) ?? e} /></a><Heart t={{...e, id}} /><b>{e.name}</b><span class="meta">{e.year} {kind(e)}</span></div>)}</div><p class="hint more"><a href="#/favorites">Add more favorites</a></p></>
      : <p class="hint">Tap the heart on anything you love, and Just Me can find more like it. <a href="#/favorites">Pick a few now</a></p>}</section>
    {going.length > 0 && <section class="shelf" data-shelf="watching"><h3>Watching</h3><div class="shows">{going.map(([id, e]) => <Going key={id} id={id} e={e} mark={mark} services={services} full />)}</div></section>}
    {mine.length > 0 && <section class="shelf" data-shelf="owned"><h3>You own</h3><div class="grid">{mine.map(([id, e]) => <div key={id} class="item" data-title={id}><a href={'#/search?q=' + encodeURIComponent(e.name)}><Poster title={byId.get(id) ?? e} /></a><b>{e.name}</b><span class="meta">{e.year} {kind(e)}</span><div class="marks"><button onClick={() => own({...e, id})}>Remove</button></div></div>)}</div></section>}
    {section('saved', 'Watchlist', 'Tap Save on a title and it waits here.')}{section('watched', 'Watched', 'Titles you mark as watched won’t be picked again.')}{section('skip', 'Not for me', 'Titles you turn down won’t be picked again.')}
    <section class="shelf"><h3>From Letterboxd or IMDb</h3><p class="hint">Bring the lists you already have.</p><div class="row"><a class="quiet flat" href="#/import">Bring a list along</a></div></section>
    {Object.keys({...library, ...loves, ...owns}).length > 0 && <section class="shelf"><h3>On another device</h3><p class="hint">The link holds a copy of this library. Anyone you give it to can see it.</p><div class="row"><button class="quiet flat" onClick={copy}>Copy the link</button><span role="status" class="hint">{sent}{sent.endsWith(':') && <> <a href={link}>your library</a></>}</span></div></section>}</>;
}

const near = (name: string, query: string) => plain(name).startsWith(plain(query));
/** Beyond our list: the server asks TMDB. Only on the site; the downloaded page has no server. */
function useFurther(query: string, titles: Title[]): {state: string; titles: Title[]} {
  const country = useContext(Country), [got, setGot] = useState<{q: string; error?: string; known: string[]; raw?: Parameters<typeof regions>[0]}>({q: '', known: []});
  useEffect(() => {
    if (!HOSTED || query.trim().length < 2 || query.trim().length > 80) return;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 20_000); let here = true;
    fetch('/api/look?q=' + encodeURIComponent(query.trim()), {signal: stop.signal}).then(async r => { const a = await r.json(); if (here) setGot(r.ok ? {q: query, known: a.known, raw: a} : {q: query, known: [], error: a.error}); })
      .catch(() => { if (here) setGot({q: query, known: [], error: 'Couldn’t look further on TMDB. Check your internet.'}); }).finally(() => clearTimeout(late));
    return () => { here = false; stop.abort(); clearTimeout(late); };
  }, [query]);
  return useMemo(() => {
    if (!HOSTED || !query.trim() || query.trim().length < 2 || query.trim().length > 80) return {state: '', titles: []};
    if (got.q !== query) return {state: 'busy', titles: []};
    const ours = new Map(titles.map(t => [t.id, t])), more = got.raw ? regions(got.raw)(country).titles : [];
    return {state: got.error ? '!' + got.error : 'done', titles: [...got.known.flatMap(id => ours.get(id) ?? []), ...more.filter(t => !ours.has(t.id))]};
  }, [got, query, titles, country]);
}
function SearchPage({titles, query, services, ...m}: {titles: Title[]; query: string; services: string[]} & MarkProps) {
  const r = useMemo(() => search(titles, query, GROUPS), [titles, query]), [all, setAll] = useState(''), further = useFurther(query, titles);
  const row = (t: Title, roles?: Role[]) => <Found key={t.id} t={t} roles={roles} services={services} {...m} />;
  const shownIds = new Set([...(r.group?.titles ?? []), ...r.titles].map(t => t.id)), beyond = further.titles.filter(t => !shownIds.has(t.id));
  const none = query && further.state !== 'busy' && !beyond.length && !r.group && !r.titles.length && !r.people.length, find = (q: string) => '#/search?q=' + encodeURIComponent(q), shown = all === query ? 200 : 12;
  return <><h2 tabIndex={-1}>Search</h2><SearchBox key={query} query={query} />
    {!query && <p class="hint">Try a title, a person, a studio or a series: <a href={find('Knives Out')}>Knives Out</a>, <a href={find('Zendaya')}>Zendaya</a>, <a href={find('Studio Ghibli')}>Studio Ghibli</a>, <a href={find('Star Wars Original Trilogy')}>Star Wars Original Trilogy</a>.</p>}
    {none && <p class="note" role="status">{further.state === 'done' ? <>Nothing for “{query}”, not even on TMDB. Check the spelling, or try fewer words.</> : <>Nothing for “{query}” in the {titles.length.toLocaleString('en-US')} titles this version knows. That doesn’t mean it isn’t streaming somewhere.</>} <a href={'https://www.themoviedb.org/search?query=' + encodeURIComponent(query)} target="_blank" rel="noopener noreferrer">Look on TMDB</a></p>}
    {r.meant && !beyond.some(t => near(t.name, query)) && <p class="hint" role="status">Nothing for “{query}”, so this is for “{r.meant}”.</p>}
    {r.group && <section data-group={r.group.name}><h3 class="group">{r.group.name}<small>{r.group.titles.length} titles</small></h3>{r.group.titles.slice(0, shown).map(t => row(t))}{r.group.titles.length > shown && <button class="quiet" onClick={() => setAll(query)}>Show all {r.group.titles.length}</button>}</section>}
    {r.more.length > 0 && <section class="sets" aria-label="Series and studios"><h3>{r.group ? 'See also' : 'Series and studios'}</h3><div class="chips">{r.more.map(g => <a key={g.name} class="chip" href={find(g.name)}>{g.name}<small>{g.titles.length}</small></a>)}</div></section>}
    {r.titles.length > 0 && <section><h3 class="group">Titles</h3>{r.titles.map(t => row(t))}</section>}
    {beyond.length > 0 && <section data-group="more"><h3 class="group">{r.group || r.titles.length || r.people.length ? 'More from TMDB' : 'From TMDB'}</h3>{beyond.map(t => row(t))}</section>}
    {r.people.map(p => <section key={p.name} data-person={p.name}><h3 class="group">{p.name}</h3>{p.credits.slice(0, 12).map(c => row(c.title, c.roles))}</section>)}
    {further.state === 'busy' && <p class="hint" role="status">Looking for more on TMDB…</p>}{further.state.startsWith('!') && !none && <p class="hint" role="status">{further.state.slice(1)}</p>}</>;
}
