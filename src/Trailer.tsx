// The trailer, in a small theater of our own. YouTube plays the picture; the buttons are ours and stay beside it, never over it
// (YouTube's rules). See docs/NOTES.md, Trailers.
import {useContext, useEffect, useLayoutEffect, useRef, useState} from 'preact/hooks';
import {Hearts, kind} from './bits';
import {Lib} from './Shelf';
import {Icon} from './icons';
import {Logo} from './logos';
import {hear, mark as at, say, spoken, type Heard, type Track} from './core/player';
import type {Title} from './core/types';

const YT = 'https://www.youtube-nocookie.com';
/** Sound off and subtitles on stay so for the next trailer too, until the page closes. */
const kept = {mute: false, subs: false};

/** Nothing is asked of YouTube before a tap. The downloaded file can't play it inside, so there it's a link. */
export function Trailer({t, on, shared}: {t: Title; /** One of your services that opens this title. */ on?: string; shared?: boolean}) {
  const [open, setOpen] = useState(false), url = 'https://www.youtube.com/watch?v=' + t.trailer;
  if (!t.trailer) return null;
  const inside = <><Icon name="trailer" />Trailer</>, label = `Trailer for ${t.name}`;
  return location.protocol.startsWith('http') ? <><button class="chip trailer" aria-label={label} onClick={() => setOpen(true)}>{inside}</button>{open && <Screen t={t} url={url} on={on} shared={shared} close={() => setOpen(false)} />}</>
    : <a class="chip trailer" aria-label={label} href={url} target="_blank" rel="noopener noreferrer">{inside}</a>;
}

function Screen({t, url, on, shared, close}: {t: Title; url: string; on?: string; shared?: boolean; close: () => void}) {
  const box = useRef<HTMLDialogElement>(null), house = useRef<HTMLDivElement>(null), film = useRef<HTMLIFrameElement>(null), main = useRef<HTMLButtonElement>(null);
  const {library, mark} = useContext(Lib), {opened} = useContext(Hearts);
  // `ours`: YouTube answers, so our buttons work. If it never does, its own come back.
  const [ours, setOurs] = useState(true), [ready, setReady] = useState(false), [state, setState] = useState(-1), [now, setNow] = useState(0), [long, setLong] = useState(0), [draft, setDraft] = useState<number | null>(null);
  const [mute, setMute] = useState(kept.mute), [tracks, setTracks] = useState<Track[]>([]), [subs, setSubs] = useState(kept.subs), [wrong, setWrong] = useState(false), [slow, setSlow] = useState(false), [full, setFull] = useState(false), [came, setCame] = useState(false);
  // What you asked for shows at once; YouTube, still loading perhaps, agrees a moment later.
  const [wish, setWish] = useState<boolean | null>(null); useEffect(() => { if (wish === null) return; const i = setTimeout(() => setWish(null), 8000); return () => clearTimeout(i); }, [wish]);
  // The picture may be there before anyone listens for it.
  const there = useRef(false), arrived = useRef(() => {}), theirs = () => { there.current = false; setOurs(false); };
  const sought = useRef({to: 0, at: 0}), tell = (f: string, ...args: unknown[]) => film.current?.contentWindow?.postMessage(say(f, args), YT);

  useLayoutEffect(() => {
    const b = box.current!, from = document.activeElement as HTMLElement | null, away = () => b.close(), size = () => setFull(!!document.fullscreenElement);
    // A trailer never plays on where nobody sees it. And a tap on the picture mustn't take the keys along.
    const hid = () => { if (document.hidden) tell('pauseVideo'); }, lost = () => { if (document.activeElement === film.current) setTimeout(() => main.current?.focus({preventScroll: true}), 250); };
    b.showModal(); addEventListener('hashchange', away); addEventListener('blur', lost); document.addEventListener('visibilitychange', hid); document.addEventListener('fullscreenchange', size);
    return () => { removeEventListener('hashchange', away); removeEventListener('blur', lost); document.removeEventListener('visibilitychange', hid); document.removeEventListener('fullscreenchange', size); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); from?.focus?.({preventScroll: true}); };
  }, []);

  useEffect(() => {
    setCame(false); const greet = (f: () => void) => { arrived.current = f; if (there.current) f(); };
    if (!ours) { setSlow(false); const i = setTimeout(() => setSlow(true), 8000), here = () => { clearTimeout(i); setCame(true); }; greet(here); return () => clearTimeout(i); }
    // Some browsers say nothing when a page can't be reached, so it doesn't wait for that.
    let answered = false, tries = 0, timer = window.setTimeout(theirs, 15_000);
    const heard = (h: Heard) => {
      if (h.ready && !answered) { answered = true; clearTimeout(timer); setReady(true); if (kept.mute) tell('mute'); }
      if (h.state !== undefined) { const st = h.state; setState(st); setWish(w => st === 0 || w === true && st === 1 || w === false && st === 2 ? null : w); } if (h.long) setLong(h.long); if (h.wrong) setWrong(true);
      if (h.mute !== undefined) setMute(h.mute);
      if (h.tracks) setTracks(h.tracks);
      // Just after a jump YouTube still names the old place for a moment.
      if (h.now !== undefined && (Date.now() - sought.current.at > 900 || Math.abs(h.now - sought.current.to) < 1.5)) setNow(h.now);
    };
    const listen = (e: MessageEvent) => { if (e.origin === YT && e.source === film.current?.contentWindow) heard(hear(e.data)); };
    const ask = () => { if (answered) return; if (++tries > 12) { theirs(); return; } film.current?.contentWindow?.postMessage(JSON.stringify({event: 'listening', id: 1, channel: 'widget'}), YT); timer = window.setTimeout(ask, 500); };
    const loaded = () => { clearTimeout(timer); setCame(true); ask(); };
    addEventListener('message', listen); greet(loaded);
    return () => { clearTimeout(timer); removeEventListener('message', listen); };
  }, [ours]);
  // iPhones and some browsers won't start it with sound, but will without. Then a tap on the speaker is all that's missing; and if even that is refused, one on the picture.
  const begun = state > 0 && state !== 5 || now > 0, [quiet, setQuiet] = useState(false);
  useEffect(() => { if (!ours) return; setSlow(false); if (begun) return; const i = setTimeout(() => setSlow(true), 5000), j = ready ? setTimeout(() => { setQuiet(!kept.mute); setMute(true); tell('mute'); tell('playVideo'); }, 1800) : 0; return () => { clearTimeout(i); clearTimeout(j); }; }, [begun, ours, ready]);
  // YouTube may begin with subtitles on. They follow our button from the start.
  const has = tracks.length > 0, texts = (on: boolean) => tell('setOption', 'captions', 'track', on ? {languageCode: spoken(tracks)} : {}); useEffect(() => { if (has) texts(kept.subs); }, [has]);

  const playing = wish ?? (state === 1 || state === 3), over = state === 0 && wish === null;
  const jump = (to: number) => { const s = Math.max(0, Math.min(long ? long - 1 : 0, to)); sought.current = {to: s, at: Date.now()}; setNow(s); tell('seekTo', s, true); if (over) { setWish(true); tell('playVideo'); } };
  const play = () => { if (over) jump(0); else { if (begun) setWish(!playing); tell(playing ? 'pauseVideo' : 'playVideo'); } };
  const sound = () => { setQuiet(false); kept.mute = !mute; setMute(!mute); tell(mute ? 'unMute' : 'mute'); };
  const titles = () => { kept.subs = !subs; setSubs(!subs); texts(!subs); };
  const can = !!document.fullscreenEnabled, turn = () => screen.orientation as unknown as {lock?: (o: string) => Promise<void>} | undefined;
  const wide = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await house.current!.requestFullscreen(); await turn()?.lock?.('landscape'); } } catch { /* a computer doesn't turn; the rest just stays as it is */ } };
  const keys = (e: KeyboardEvent) => {
    if (!ours || e.ctrlKey || e.metaKey || e.altKey) return; const el = e.target as HTMLElement, k = e.key.toLowerCase();
    const does = k === 'k' || k === ' ' && !el.closest('button,a') ? play : k === 'arrowleft' || k === 'j' ? () => jump(now - 10) : k === 'arrowright' || k === 'l' ? () => jump(now + 10) : k === 'm' ? sound : k === 'c' && has ? titles : k === 'f' && can ? wide : null;
    if (does) { e.preventDefault(); does(); }
  };
  const p = draft ?? now, saved = library[t.id]?.status === 'saved', whole = Math.max(1, Math.floor(long));
  const src = `${YT}/embed/${t.trailer}?autoplay=1&playsinline=1&rel=0` + (ours ? `&controls=0&disablekb=1&fs=0&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` : '');
  const word = wrong ? 'YouTube won’t play this one here.' : !ours ? came || !slow ? '' : 'The trailer isn’t loading. Check your internet, or try it on YouTube.' : begun ? quiet && mute ? 'Tap the speaker for sound.' : '' : !slow ? '' : ready ? 'Tap the picture to start.' : navigator.onLine === false ? 'You’re offline. The trailer needs the internet.' : 'One moment…';

  return <dialog ref={box} class="screen" aria-label={`Trailer for ${t.name}`} onClose={close} onKeyDown={keys} onClick={e => { if (e.target === box.current) box.current!.close(); }}>
    <div class="house" ref={house} data-playing={playing || undefined}>
      <img class="glow" src={'https://image.tmdb.org/t/p/w92' + t.poster} alt="" aria-hidden="true" />
      <header><p><b>{t.name}</b><span>{t.year} {kind(t)}</span></p><button class="knob" aria-label="Close" onClick={() => box.current!.close()}><Icon name="close" /></button></header>
      <div class="film"><iframe key={String(ours)} ref={film} onLoad={() => { there.current = true; arrived.current(); }} {...{credentialless: true}} src={src} title={`Trailer for ${t.name}`} tabIndex={ours ? -1 : undefined} allow="autoplay; encrypted-media; fullscreen" allowFullScreen referrerpolicy="strict-origin-when-cross-origin" /></div>
      <p class="word" role="status">{word}</p>
      {ours && !wrong && <div class="booth" role="group" aria-label="Player">
        <div class="reel" data-drag={draft !== null || undefined} style={{'--p': long ? Math.min(1, p / long) : 0}}><time>{at(p)}</time>
          <div class="track"><i /><span class="run"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" /><path d="M26 4.500a16.500 16.500 0 1 0 9.500 21.500A14 14 0 0 1 26 4.500z" /></svg></span>
            <input type="range" min={0} max={whole} step={1} value={Math.floor(p)} disabled={!long} aria-label="Place in the trailer" aria-valuetext={`${at(p)} of ${at(long)}`} onInput={e => setDraft(+e.currentTarget.value)} onChange={e => { setDraft(null); jump(+e.currentTarget.value); }} /></div><time>{long ? at(long) : ''}</time></div>
        <div class="moves"><button class="knob" aria-label="Back 10 seconds" onClick={() => jump(now - 10)}><Icon name="back10" /></button>
          <button ref={main} autoFocus class="knob go" aria-label={over ? 'Play again' : playing ? 'Pause' : 'Play'} onClick={play}><Icon name={over ? 'again' : playing ? 'pause' : 'play'} /></button>
          <button class="knob" aria-label="Forward 10 seconds" onClick={() => jump(now + 10)}><Icon name="on10" /></button></div>
        <div class="sets-up">{has && <button class="knob" aria-label="Subtitles" aria-pressed={subs} onClick={titles}><Icon name="subtitles" /></button>}
          <button class="knob" aria-label={mute ? 'Sound on' : 'Sound off'} onClick={sound}><Icon name={mute ? 'muted' : 'sound'} /></button>
          {can && <button class="knob" aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={wide}><Icon name={full ? 'smaller' : 'fuller'} /></button>}</div></div>}
      <footer>{!shared && <button class="chip" aria-label={saved ? 'Saved' : 'Save'} aria-pressed={saved} onClick={() => mark(t, 'saved')}><Icon name="saved" /><span>{saved ? 'Saved' : 'Save'}</span></button>}
        {on && <a class="watch" href={t.links[on]} target="_blank" rel="noopener noreferrer" aria-label={`Open ${t.name} on ${on}`} onClick={() => opened(t)}><Logo name={on} /><span><Icon name="play" />Open</span></a>}
        <a class="out" href={url} target="_blank" rel="noopener noreferrer" onClick={() => tell('pauseVideo')}>Watch on YouTube</a></footer>
    </div></dialog>;
}
