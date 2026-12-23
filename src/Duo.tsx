// Together on two phones: the screens. The rules are in core/room.ts; the server (site/room.js) runs them.
import {useEffect, useLayoutEffect, useRef, useState} from 'preact/hooks';
import {region} from './data';
import {COUNTRIES, type Code} from './core/where';
import type {Brings, View, Vote} from './core/room';
import {defaultPrefs, type Title} from './core/types';
import {Icon} from './icons';
import {Poster} from './Poster';
import {Asked, Country, Heart, Marks, Meta, Rental, Questions, Where, go, type Light, type MarkProps} from './bits';

/** Two phones need the server; the downloaded file has none. */
export const HOSTED = location.protocol.startsWith('http');
interface Seat { code: string; key: string; at: number }
const KEY = 'tonight_room';
export function myRoom(): Seat | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return HOSTED && s?.code && s.key && Date.now() - s.at < 86_400_000 ? s : null; } catch { return null; }
}
let held: Seat | null = null; // for a browser that won't store: lasts until the page closes
const sit = (s: Seat | null) => { held = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* held */ } };

class Gone extends Error {}
async function call<T = View>(path: string, body?: unknown, key?: string): Promise<T> {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12_000);
  let r: Response, data: any;
  try {
    r = await fetch('/api/rooms' + path, {method: body === undefined ? 'GET' : 'POST', cache: 'no-store', signal: stop.signal, headers: {...(body === undefined ? {} : {'Content-Type': 'application/json'}), ...(key ? {Authorization: 'Bearer ' + key} : {})}, body: body === undefined ? undefined : JSON.stringify(body)});
    data = await r.json();
  } catch { throw new Error('No connection. Check your internet and try again.'); } finally { clearTimeout(t); }
  if (r.ok) return data;
  throw [403, 404, 410].includes(r.status) ? new Gone(data.error) : new Error(data.error);
}
const enter = async (path: string, body: object) => { const s = await call<View & {code: string; key: string}>(path, body); sit({code: s.code, key: s.key, at: Date.now()}); go('duo'); };

/** One tap at a time, and a plain sentence when it doesn't work. */
function useTry() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return {busy, error, run: async (f: () => Promise<unknown>) => { if (busy) return; setBusy(true); setError(''); try { await f(); } catch (e) { setError((e as Error).message); } setBusy(false); }};
}

export function How({bring, services, country}: {country: Code; bring: () => Brings; services: string[]}) {
  const {busy, error, run} = useTry();
  return <div class="blush"><h2 tabIndex={-1}>How are you picking?</h2><p class="sub">Either way you each answer for yourself. You don’t have to agree. Picks come from your services in {COUNTRIES[country].the}.</p>
    <div class="ways"><button class="way" disabled={busy} onClick={() => run(() => enter('', {...bring(), services, country}))}><Icon name="two" /><b>{busy ? 'Opening…' : 'Two phones'}</b><span>Send a link. Your answers and votes stay private, and a shared Yes wins.</span></button>
      <button class="way" onClick={() => go('together')}><Icon name="one" /><b>One phone</b><span>Answer, then pass it over.</span></button></div>
    {error && <p class="note" role="alert">{error}</p>}</div>;
}

export function Join({code, bring}: {code: string; bring: () => Brings}) {
  const {busy, error, run} = useTry(), mine = myRoom()?.code === code;
  // Opening your own link, or the same link twice, goes back to where you were.
  useEffect(() => { if (mine) location.replace('#/duo'); }, []);
  return <div class="blush"><h2 tabIndex={-1}>You’re invited to pick tonight.</h2>
    <p class="sub">You both say what you’re in the mood for, each on your own phone. Then you get the same three titles and vote. Your answers and votes stay private.</p>
    {HOSTED ? <button class="primary wide" disabled={busy || mine} onClick={() => run(() => enter(`/${encodeURIComponent(code)}/join`, bring()))}>{busy ? 'Joining…' : 'Join'}</button> : <p class="note">Open the link in your browser to join.</p>}
    {error && <p class="note" role="alert">{error} <a href="#/">Go to the start</a></p>}
    <p class="hint">No sign-up. If you’ve used TONIGHT on this phone, titles you’ve watched or turned down are left out. It’s all deleted after a day.</p></div>;
}

function Invite({code}: {code: string}) {
  const link = location.origin + location.pathname + '#/join/' + code, [done, setDone] = useState(''), box = useRef<HTMLInputElement>(null);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setDone('Copied. Paste it in a message.'); } catch { box.current?.select(); setDone('Press and hold the link to copy it.'); } };
  const send = async () => { try { await navigator.share({title: 'Tonight', text: 'What are we watching tonight?', url: link}); setDone('Sent? They only need to tap Join.'); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); } };
  return <section class="invite"><h3>Send them the link</h3><p>It’s for one person and works for a day.</p>
    <div class="link"><input ref={box} readOnly value={link} aria-label="Link to join" onFocus={e => e.currentTarget.select()} /><button class="quiet" onClick={copy}>Copy</button></div>
    {'share' in navigator && <button class="primary wide" onClick={send}>Send the link</button>}<p class="hint" role="status">{done}</p></section>;
}

export function Duo({light, spot, library, mark, offered}: {light: Light; spot: number; offered: (ids: string[]) => void} & MarkProps) {
  const me = useRef(myRoom() ?? held).current, [v, setV] = useState<View | null>(null), [gone, setGone] = useState(''), [lost, setLost] = useState(false);
  const [prefs, setPrefs] = useState(defaultPrefs()), [editing, setEditing] = useState(false), {busy, error, run} = useTry(), newest = useRef(0), quietSince = useRef(Date.now());
  const take = (n: View) => { setLost(false); if (n.v < newest.current) return; if (n.v > newest.current) quietSince.current = Date.now(); newest.current = n.v; setV(n); };
  const act = (action: string, body: object = {}) => run(async () => { try { take(await call(`/${me!.code}/${action}`, body, me!.key)); } catch (e) { if (e instanceof Gone) { sit(null); setGone(e.message); return; } throw e; } });
  // Votes show at once and are sent one after the other, so three quick taps all count.
  const sending = useRef<Record<string, Vote>>({}), queue = useRef(Promise.resolve()), [, redraw] = useState(0), [voteError, setVoteError] = useState('');
  const votes = {...v?.votes, ...sending.current};

  // Ask what's new every two seconds while the screen is on; slower once nothing has happened for ten minutes.
  useEffect(() => {
    if (!me || gone) return;
    let timer = 0, over = false, asking = false, first = true;
    const ask = async () => {
      clearTimeout(timer); if (over || asking || document.hidden) return; asking = true;
      try { const n = await call('/' + me.code, undefined, me.key); if (over) return; if (first && n.mine) setPrefs(n.mine); first = false; take(n); }
      catch (e) { if (over) return; if (e instanceof Gone) { sit(null); setGone(e.message); return; } setLost(true); }
      finally { asking = false; }
      timer = window.setTimeout(ask, Date.now() - quietSince.current > 600_000 ? 10_000 : 2_000);
    };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { over = true; clearTimeout(timer); document.removeEventListener('visibilitychange', ask); };
  }, [gone]);
  useEffect(() => { if (v?.ended) sit(null); }, [v?.ended]);

  const {byId} = region(v?.country ?? 'US'), picks = (v?.picks ?? []).flatMap(p => { const title = byId.get(p.id); return title ? [{...p, title}] : []; }), won = v?.result && 'id' in v.result ? byId.get(v.result.id) : undefined;
  const posters = won ? [won.poster] : picks.map(p => p.title.poster), row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { light(posters, 0); if (row.current) row.current.scrollLeft = 0; if (picks.length) offered(picks.map(p => p.id)); }, [v?.round, won?.id]);
  // A new step starts at the top, whichever phone caused it.
  const step = !v ? '' : won ? 'won' : v.result ? 'none' + v.round : v.round && !editing ? 'vote' + v.round : editing || !v.mine ? 'ask' : 'wait';
  useLayoutEffect(() => { if (step) scrollTo(0, 0); }, [step]);

  const leave = () => { if (me) call(`/${me.code}/leave`, {}, me.key).catch(() => {}); sit(null); go(''); };
  const out = <button class="plain" onClick={leave}>End this and leave</button>;
  const said = error || voteError || (lost ? 'No connection right now. Trying again by itself.' : '');
  const note = said && <p class="note" role="alert">{said}</p>;

  if (!me || gone || v?.ended) return <div class="blush"><h2 tabIndex={-1}>{v?.ended ? 'This one has ended.' : 'This link has run out.'}</h2><p class="sub">{v?.ended ? 'One of you left.' : 'Links last a day.'} You can start another in a few taps.</p><button class="primary wide" onClick={() => go('')}>Go to the start</button></div>;
  if (!v) return <div class="blush"><h2 tabIndex={-1}>{lost ? 'Can’t reach the other phone.' : 'One moment…'}</h2>{note}</div>;

  if (editing || !v.mine) return <div class="blush">{v.host && !v.joined && <Invite code={me.code} />}
    {v.joined && !v.mine && <p class="joined" role="status"><Icon name="watched" />{v.theirsIn ? 'They’ve answered. Your turn.' : v.host ? 'They’ve joined and are answering too.' : 'You’re in. They’re answering too.'}</p>}
    <Country.Provider value={v.country}><Questions key="duo" couple title={v.host && !v.joined ? 'Now your own answers.' : 'What are you in the mood for?'} sub="Only you see these, except a title you start from." hearts prefs={prefs} set={setPrefs} busy={busy} button={busy ? 'Sending…' : 'That’s my mood'} next={() => act('answer', {prefs}).then(() => setEditing(false))} /></Country.Provider>{note}{out}</div>;

  if (!v.round) return <div class="blush"><h2 tabIndex={-1}>{v.joined ? 'They’re still answering.' : 'Your answers are in.'}</h2><p class="sub">Your three titles appear here by themselves once you’re both done.</p>
    <div class="waiting" aria-hidden="true"><i /><i /><i /></div>{!v.joined && <Invite code={me.code} />}{note}<div class="row"><button class="quiet flat" onClick={() => setEditing(true)}>Change my answers</button>{out}</div></div>;

  const three = v.left >= 3 ? 'Three more' : v.left === 1 ? 'One more' : 'Two more';
  const turns = !v.left && v.split > 0;
  const onward = (first: boolean) => <div class="row">{turns && <button class={first ? 'primary' : 'quiet flat'} disabled={busy} onClick={() => act('split', {round: v.round})}>Take turns</button>}{v.left > 0 && <button class={first ? 'primary' : 'quiet flat'} disabled={busy} onClick={() => act('more', {round: v.round})}>{three}</button>}<button class="quiet flat" onClick={() => setEditing(true)}>Change my answers</button>{out}</div>;

  if (won) { const kind = (v.result as {kind: string}).kind; return <div class="blush won"><div class="prize" key={won.id}><Poster title={won} eager /></div>
    <div class="tell"><h2 tabIndex={-1}>{kind === 'yes' ? 'You both said yes.' : kind === 'close' ? 'One yes, one maybe.' : 'Two maybes.'}</h2><p class="sub">{kind === 'yes' ? 'That’s tonight sorted.' : kind === 'close' ? 'No shared yes, so this is the closest you got.' : 'Nobody said no to this one.'}</p>
      <div class="name"><h3>{won.name}</h3><Heart t={won} /></div><Meta t={won} /><Rental t={won} services={v.services} /><p class="about">{won.about}</p><Country.Provider value={v.country}><Where title={won} services={v.services} shared /></Country.Provider><Marks title={won} library={library} mark={mark} />{note}<h4>Not feeling it after all?</h4>{onward(false)}</div></div>; }

  if (!picks.length || v.result) return <div class="blush"><h2 tabIndex={-1}>{picks.length ? 'No match in these three.' : 'Nothing fits you both.'}</h2>
    <p class="sub">{turns ? `${picks.length ? 'That’s everything that fits you both. ' : ''}${v.split} ${picks.length ? 'more ' : ''}${v.split === 1 ? 'title fits' : 'titles fit'} one of you: take turns, or change your answers.` : !picks.length || !v.left ? 'That’s everything that fits your answers. One of you could change theirs.' : 'Each of them got a no from someone. Try the next three.'}</p>{note}{onward(true)}</div>;

  const cast = (t: Title, i: number, x: Vote) => { const round = v.round; sending.current[t.id] = x; setVoteError(''); redraw(n => n + 1);
    queue.current = queue.current.then(async () => {
      try { take(await call(`/${me.code}/vote`, {round, id: t.id, vote: x}, me.key)); } catch (e) { if (e instanceof Gone) { sit(null); setGone(e.message); } else setVoteError(`Your vote on ${t.name} didn’t go through. Tap it again.`); }
      if (sending.current[t.id] === x) delete sending.current[t.id]; redraw(n => n + 1); });
    // On a phone, bring the next one that still needs a vote to the front.
    const next = picks.findIndex((p, j) => j !== i && !votes[p.id]), el = row.current; if (el && next >= 0 && el.scrollWidth > el.clientWidth) setTimeout(() => el.scrollTo({left: (el.children[next] as HTMLElement).offsetLeft - 20, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}), 500); };
  const done = picks.every(p => votes[p.id]);
  const slid = () => { const el = row.current; if (!el) return; const w = el.scrollWidth - el.clientWidth; if (w > 0) { const i = Math.round(el.scrollLeft / w * (picks.length - 1)); if (i !== spot) light(posters, i); } };
  return <div class="results blush voting"><h2 tabIndex={-1}>{done ? 'Your votes are in.' : 'Yes, maybe or no?'}</h2>
    <p class="sub" role="status">{done ? 'Waiting for theirs. You can still change yours.' : v.theyVoted ? 'They’re done. Your turn.' : v.mine.like ? 'You both see these, and the title you started from. Your votes and other answers stay private.' : 'You both see these. Only you see your votes and answers.'}</p><Asked brief prefs={v.mine} tap={() => setEditing(true)} />{note}
    <div class="cards" ref={row} onScroll={slid}>{picks.map((p, i) => { const t = p.title, x = votes[t.id]; return <article key={t.id} class={'card' + (p.side === 'both' ? ' shared' : '')} data-title={t.id} data-vote={x} style={{'--i': i}} onMouseEnter={() => { if (matchMedia('(min-width:860px)').matches) light(posters, i); }}>
      <div class="deal"><Poster title={t} eager />{x && <span key={x} class="flag watched" aria-hidden="true"><Icon name={x} />{NAME[x]}</span>}</div>
      <div class="votes" role="group" aria-label={`Your vote on ${t.name}`}>{(['no', 'maybe', 'yes'] as const).map(y => <button key={y} data-vote={y} aria-pressed={x === y} onClick={() => cast(t, i, y)}><Icon name={y} />{NAME[y]}</button>)}</div>
      <div class="head"><p class="label">{p.label}</p><h3>{t.name}</h3><Meta t={t} /><p class="meta">{t.genres.join(', ')}. TMDB score {t.score}.</p></div>
      <p class="why">{p.side === 'both' ? 'Fits everything you both asked for.' : p.side === 'me' ? 'Your turn: this one fits what you asked for.' : 'Their turn: this one fits what they asked for.'}{p.why && ' ' + p.why}</p><Rental t={t} services={v.services} /><p class="about">{t.about}</p><Country.Provider value={v.country}><Where title={t} services={v.services} shared /></Country.Provider></article>; })}</div>
    <div class="row last"><button class="quiet flat" onClick={() => setEditing(true)}>Change my answers</button>{out}</div></div>;
}
const NAME = {yes: 'Yes', maybe: 'Maybe', no: 'No'};
