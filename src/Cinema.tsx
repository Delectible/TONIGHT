// In cinemas now: a row on Home, and a page with everything about each. Only on the site; the downloaded page has no server.
import {useContext, useEffect, useMemo, useState} from 'preact/hooks';
import {Country, Found, type MarkProps} from './bits';
import {dayOf, said, when, word} from './core/cinema';
import {ageOk} from './core/types';
import type {Title} from './core/types';
import type {Code} from './core/where';
import {regions} from './data/make';
import {Poster} from './Poster';

type Film = Title & {opens: string};
type Raw = Parameters<typeof regions>[0];
const got: Partial<Record<Code, Raw>> = {};
/** Undefined while asking, null when it can't be had. */
export function useCinema(age: number): Film[] | null | undefined {
  const c = useContext(Country), [, redraw] = useState(0), [failed, setFailed] = useState<Code | ''>('');
  useEffect(() => {
    if (!location.protocol.startsWith('http') || got[c]) return;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 20_000); let here = true;
    fetch('/api/cinema?in=' + c, {signal: stop.signal}).then(async r => { if (!r.ok) throw 0; const a = await r.json(); if (!Array.isArray(a.titles)) throw 0; got[c] = a; if (here) { setFailed(''); redraw(n => n + 1); } })
      .catch(() => { if (here) setFailed(c); }).finally(() => clearTimeout(late));
    return () => { here = false; stop.abort(); clearTimeout(late); };
  }, [c]);
  const raw = got[c], today = dayOf(new Date());
  return useMemo(() => !location.protocol.startsWith('http') || (failed === c && !raw) ? null : raw && (regions(raw)(c).titles as Film[]).filter(t => when(t.opens, today) && ageOk(t, age))
    .sort((a, b) => +(when(a.opens, today) === 'soon') - +(when(b.opens, today) === 'soon')), [raw, c, failed, age, today]);
}
const key = (t: Title) => t.id.replace('tmdb-', '');

export function CinemaRow({age, library}: {age: number; library: MarkProps['library']}) {
  const c = useContext(Country), all = useCinema(age), today = dayOf(new Date());
  const films = (all ?? []).filter(t => library[t.id]?.status !== 'skip' && library[t.id]?.status !== 'watched');
  if (!films.length) return null;
  return <section class="cinema" aria-label={`In ${word(c)} now`}><div class="over"><h3>In {word(c)} now</h3><a href="#/cinema">See all</a></div>
    <div class="strip">{films.map(t => <a key={t.id} href={'#/cinema/' + key(t)} data-title={t.id}><Poster title={t} /><b>{t.name}</b><span class="meta">{said(t.opens, today)}</span></a>)}</div></section>;
}

export function CinemaPage({age, at, services, ...m}: {age: number; at: string; services: string[]} & MarkProps) {
  const c = useContext(Country), films = useCinema(age), today = dayOf(new Date());
  // The one that was tapped comes to the front of the screen, once it's there.
  useEffect(() => { if (at && films?.length) document.querySelector(`[data-title="tmdb-${CSS.escape(at)}"]`)?.scrollIntoView({block: 'start'}); }, [at, !!films?.length]);
  const group = (w: 'now' | 'soon', name: string) => { const l = (films ?? []).filter(t => when(t.opens, today) === w); return l.length > 0 && <section data-group={w}>{name && <h3 class="group">{name}</h3>}{l.map(t => <Found key={t.id} t={t} services={services} cinema={said(t.opens, today)} {...m} />)}</section>; };
  return <><h2 tabIndex={-1}>In {word(c)} now</h2>
    {films === undefined ? <p class="hint" role="status">Looking what’s playing…</p> : films === null ? <p class="note" role="status">We can’t see what’s playing right now. Check your internet, or try again later.</p>
      : <><p class="sub">New movies, best known first. Not every one plays near you, so check the showtimes.{age < 3 && ' Kept to your age limit.'}</p>{!films.length && <p class="note" role="status">Nothing to show{age < 3 ? ' within your age limit' : ' right now'}.</p>}</>}
    {group('now', '')}{group('soon', 'Opens this week')}</>;
}
