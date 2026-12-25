// What a library does for you: news about saved titles, the next film, bringing a list along, and one title's own page.
import {createContext} from 'preact';
import {useContext, useEffect, useLayoutEffect, useMemo, useState} from 'preact/hooks';
import {GROUPS, region} from './data';
import {regions} from './data/make';
import {match, rows, wanted, type Row} from './core/bring-list';
import {current, nextFilms, type Item} from './core/shelf';
import {unzip} from './core/unzip';
import type {Library, Loves, Title} from './core/types';
import {Country, Ends, Heart, Marks, Meta, Where, type Light, type MarkProps} from './bits';
import {HOSTED} from './Duo';
import {Icon} from './icons';
import {Logo} from './logos';
import {Poster} from './Poster';

export const page = (id: string) => '#/title/' + id.replace('tmdb-', '');

/** Up to three things that changed about saved titles. */
export function News({news, library, dismiss}: {news: Item[]; library: Library; dismiss: (id: string) => void}) {
  const {byId} = region(useContext(Country)), l = current(news, library).flatMap(n => { const t = byId.get(n.id); return t ? [{...n, t}] : []; }).slice(0, 3);
  return l.length ? <section class="going news"><h3>Since you last looked</h3>{l.map(({t, ...n}) => <div key={n.id} class="show" data-title={n.id}><a href={page(n.id)} aria-label={t.name}><Poster title={t} /></a><div>
    <b>{t.name}</b><p class="next">{n.kind === 'here' ? `Now on ${n.on}` : n.kind === 'gone' ? `Left ${n.on}` : `Season ${n.season} is here`}</p></div>
    <button class="x" aria-label={`Dismiss the news about ${t.name}`} onClick={() => dismiss(n.id)}><Icon name="close" /></button></div>)}</section> : null;
}
/** Film series to go on with. Our own sets that aren't one story don't count. */
const STORIES = GROUPS.filter(g => !g.byVotes && g.name !== 'Disney Renaissance' && g.ids.every(id => id.startsWith('tmdb-movie'))).map(g => g.ids);
export function useNext(library: Library, later: string[]) { const {byId} = region(useContext(Country)); return useMemo(() => nextFilms(STORIES, byId, library, later), [byId, library, later]); }
export function NextFilm({from, t, services, put}: {from: Title; t: Title; services: string[]; put: () => void}) {
  const {library, mark} = useContext(Lib), on = t.subs.filter(s => services.includes(s)), open = on.find(s => t.links[s]);
  return <div class="show film-next" data-title={t.id}><a href={page(t.id)} aria-label={t.name}><Poster title={t} /></a><div><b>{t.name}</b><p class="next">Comes after {from.name}</p>
    {!on.length && <p class="meta">{t.subs.length ? `On ${t.subs[0]}, not one of yours.` : t.rent.length ? 'Only to rent or buy.' : 'Not to stream right now.'}</p>}
    <div class="row">{open ? <a class="watch" href={t.links[open]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${t.name} on ${open}`}><Logo name={open} /><span><Icon name="play" /><i>Open</i></span></a> : on[0] && <Logo name={on[0]} />}
      <button class="chip" onClick={() => mark(t, 'watched')}><Icon name="watched" />Watched it</button>{library[t.id]?.status !== 'saved' && <button class="plain" onClick={put}>Not now</button>}</div></div></div>;
}
/** The library, for the small pieces that would only pass it on. */
export const Lib = createContext<MarkProps>({library: {}, mark: () => {}});

/** Someone sent this title, or you tapped it. From here: where it plays, save it, or start an evening from it. */
export function TitlePage({id, services, light, together}: {id: string; services: string[]; light: Light; together: (t: Title) => void}) {
  const country = useContext(Country), ours = region(country).byId.get(id), [got, setGot] = useState<{id: string; error?: string; raw?: Parameters<typeof regions>[0]}>({id: ''}), {library, mark} = useContext(Lib);
  const fine = /^tmdb-(movie|tv)-\d{1,9}$/.test(id);
  useEffect(() => {
    if (ours || !HOSTED || !fine) return; let here = true;
    fetch('/api/title?id=' + id.replace('tmdb-', ''), {signal: AbortSignal.timeout(20_000)}).then(async r => { const a = await r.json(); if (here) setGot(r.ok ? {id, raw: a} : {id, error: a.error}); }).catch(() => { if (here) setGot({id, error: 'Couldn’t load this title. Check your internet and open the link again.'}); });
    return () => { here = false; };
  }, [id, !ours]);
  const t = useMemo(() => ours ?? (got.id === id && got.raw ? regions(got.raw)(country).titles[0] : undefined), [ours, got, country, id]);
  useLayoutEffect(() => { light(t ? [t.poster] : [], 0); }, [t?.id]);
  if (!t) return <><h2 tabIndex={-1}>{fine && HOSTED && got.id !== id ? 'One moment…' : 'We don’t have this title.'}</h2>{(got.id === id && got.error || !fine || !HOSTED) && <p class="sub">{got.id === id && got.error ? got.error : 'It isn’t in our list.'} <a href="#/search">Search for another</a></p>}</>;
  return <div class="won one-title"><div class="prize"><Poster title={t} eager /></div><div class="tell"><div class="name"><h2 tabIndex={-1}>{t.name}</h2><Heart t={t} /></div><Meta t={t} />
    {t.genres.length > 0 && <p class="meta">{t.genres.join(', ')}.{t.votes > 0 && ` TMDB score ${t.score}.`}</p>}<Ends t={t} /><p class="about">{t.about}</p>
    {t.directors.length + t.actors.length > 0 && <p class="meta">{t.directors.length > 0 && `Directed by ${t.directors.slice(0, 2).join(', ')}. `}{t.actors.length > 0 && `With ${t.actors.slice(0, 3).join(', ')}.`}</p>}
    <Where title={t} services={services} /><Marks title={t} library={library} mark={mark} />
    {ours && <div class="row"><button class="quiet two-up" onClick={() => together(t)}><Icon name="two" />Find something like it, together</button></div>}</div></div>;
}

/** A list from Letterboxd or IMDb. Shown first, added only after a yes. */
export function ImportPage({titles, library, loves, add}: {titles: Title[]; library: Library; loves: Loves; add: (l: Library, h: Loves) => void}) {
  const [list, setList] = useState<Row[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(0);
  const got = useMemo(() => list && match(list, titles, library, loves), [list, titles]);
  const take = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true); setError(''); setList(null); setDone(0);
    try {
      const all: Row[] = []; let known = false;
      for (const f of files) {
        if (f.size > 20_000_000) throw new Error('big');
        const parts = /\.zip$/i.test(f.name) || f.type.includes('zip') ? await unzip(await f.arrayBuffer(), wanted) : [{path: f.name, text: await f.text()}];
        for (const p of parts) { const r = rows(p.path, p.text); if (r) { known = true; all.push(...r); } }
      }
      if (!known) throw new Error('unknown'); setList(all);
    } catch { setError('We can’t read that file. It has to be the .zip from Letterboxd, or a .csv from Letterboxd or IMDb, just as you downloaded it.'); }
    setBusy(false);
  };
  const n = (s: string) => got ? Object.values(got.library).filter(e => e.status === s).length : 0, hearts = got ? Object.keys(got.loves).length : 0, total = n('saved') + n('watched') + hearts;
  const parts = [n('saved') && `${n('saved')} for your watchlist`, n('watched') && `${n('watched')} watched`, hearts && `${hearts} ${hearts === 1 ? 'favorite' : 'favorites'}`].filter(Boolean).join(', ');
  return <><h2 tabIndex={-1}>Bring a list along</h2><p class="sub">Already keep a list on Letterboxd or IMDb? Take it with you. The file is read on this device and sent nowhere.</p>
    {done > 0 ? <p class="note" role="status"><b>{done === 1 ? 'One title added.' : `${done} titles added.`}</b> <a href="#/library">Go to your library</a></p> : <>
      <div class="how-to"><p><b>Letterboxd</b> Settings, Data, Export your data. Choose the .zip here as it is.</p><p><b>IMDb</b> Open your watchlist or ratings, then Export. Choose the .csv here.</p></div>
      <label class="quiet pick-file"><Icon name="library" />{busy ? 'Reading…' : list ? 'Choose another file' : 'Choose the file'}<input type="file" accept=".csv,.zip,text/csv,application/zip" multiple disabled={busy} onChange={e => { take(e.currentTarget.files); e.currentTarget.value = ''; }} /></label></>}
    {error && <p class="note" role="alert">{error}</p>}
    {got && !done && <section class="found" role="status"><h3>{total ? `${total} ${total === 1 ? 'title' : 'titles'} to add` : 'Nothing new to add'}</h3>{total > 0 && <p>{parts}.</p>}
      {got.kept > 0 && <p class="hint">{got.kept === 1 ? 'One is' : `${got.kept} are`} in your library already and {got.kept === 1 ? 'stays' : 'stay'} as {got.kept === 1 ? 'it is' : 'they are'}.</p>}
      {got.missing.length > 0 && <details><summary>{got.missing.length === 1 ? 'One title isn’t' : `${got.missing.length} titles aren’t`} in our list</summary><p class="hint">{got.missing.slice(0, 100).map(r => `${r.name} (${r.year})`).join(', ')}{got.missing.length > 100 && ` and ${got.missing.length - 100} more`}. Search finds most of these on TMDB.</p></details>}
      {total > 0 && <button class="primary wide" onClick={() => { add(got.library, got.loves); setDone(total); scrollTo(0, 0); }}>Add {total === 1 ? 'it' : 'them'}</button>}</section>}</>;
}
