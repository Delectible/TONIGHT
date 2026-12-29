// "Done by": the moon crosses the sky from now to the end of the evening. Underneath it's the browser's own slider, invisible,
// so fingers, mouse, keyboard and screen readers all work as they do everywhere else.
import {useLayoutEffect, useRef, useState} from 'preact/hooks';
import {clock, finishes} from './core/evening';
import {glide} from './smooth';

/** As in style.css, .done-by. */
const THUMB = 44, RISE = 92;
const left = (ms: number) => { const m = Math.max(0, Math.round(ms / 60_000)), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
/** Just the hour, the way this device writes it: 11 or 23. */
const hour = (at: number) => new Intl.DateTimeFormat([], {hour: 'numeric'}).formatToParts(at).find(p => p.type === 'hour')?.value ?? '';
export function DoneBy({by, set}: {by?: number; set: (by?: number) => void}) {
  const [draft, setDraft] = useState<number | null>(null), held = useRef<number[]>([]), touch = useRef<{by?: number; scrolled?: boolean}>({}), now = Date.now();
  // The half hours move on with the clock, but never under a finger.
  if (draft === null || !held.current.length) { const l = finishes(now); held.current = by && !l.includes(by) ? [...l, by].sort((a, b) => a - b) : l; }
  const l = held.current, end = l.length, at = draft ?? (by ? l.indexOf(by) : end), when = l[at] as number | undefined, p = at / end;
  // CSS puts everything in its place at once; these glide there from where they were, along the curve.
  const sky = useRef<HTMLDivElement>(null), moon = useRef<HTMLSpanElement>(null), past = useRef<HTMLDivElement>(null), path = useRef<SVGSVGElement>(null), was = useRef(p), run = useRef<{from: number; to: number; a: Animation} | null>(null);
  useLayoutEffect(() => {
    if (was.current === p || !sky.current) return;
    const r = run.current, done = r?.a.effect?.getComputedTiming().progress, from = r && typeof done === 'number' ? r.from + (r.to - r.from) * done : was.current; was.current = p; run.current = null;
    const ms = draft === null ? 420 : 90, wide = sky.current.clientWidth - THUMB, steps = Array.from({length: 25}, (_, i) => from + (p - from) * i / 24);
    const a = glide(moon.current, steps.map(q => ({transform: `translate(${((q - p) * wide).toFixed(2)}px,${(-4 * RISE * q * (1 - q)).toFixed(2)}px)`})), ms); if (!a) return;
    run.current = {from, to: p, a}; glide(past.current, [from, p].map(q => ({transform: `translateX(${(q - 1) * 100}%)`})), ms); glide(path.current, [from, p].map(q => ({transform: `translateX(${(1 - q) * 100}%)`})), ms);
  }, [p]);
  const say = when ? clock(when) : 'No set time', more = when ? `${left(when - now)} from now` : 'Slide the moon to a time';
  const pick = (i: number) => { setDraft(null); if (l[i] !== by) set(l[i]); };
  // Some browsers move a slider as soon as it's touched. If that touch turns out to scroll the page, the answer from before comes back.
  const down = () => { touch.current = {by}; }, scrolled = (e: {currentTarget: HTMLInputElement}) => { const was = touch.current.by; touch.current.scrolled = true; e.currentTarget.value = String(was ? l.indexOf(was) : end); setDraft(null); if (by !== was) set(was); };
  return <fieldset class="done-by"><legend>Done by</legend>
    <div class="sky" ref={sky} data-set={when ? '' : undefined} data-drag={draft !== null || undefined} style={{'--p': p}}>
      <svg class="arc" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100Q50 -100 100 100" /></svg>
      <div class="past" ref={past} aria-hidden="true"><svg class="arc" ref={path} viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100Q50 -100 100 100" /></svg></div>
      <span class="moon" ref={moon} aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" /><path d="M26 4.500a16.500 16.500 0 1 0 9.500 21.500A14 14 0 0 1 26 4.500z" /></svg></span>
      <p class="says" aria-hidden="true"><b>{say}</b><span>{more}</span></p>
      <input type="range" min={0} max={end} step={1} value={at} aria-label="Done by" aria-valuetext={when ? `${say}, ${more}` : say}
        onPointerDown={down} onPointerCancel={scrolled} onKeyDown={() => { touch.current.scrolled = false; }}
        onInput={e => { if (!touch.current.scrolled) setDraft(+e.currentTarget.value); }} onChange={e => { if (touch.current.scrolled) e.currentTarget.value = String(at); else pick(+e.currentTarget.value); }} onBlur={() => { if (draft !== null) pick(draft); }} /></div>
    <div class="hours">{/* The last half hour's label would sit under Any. */ l.map((m, i) => new Date(m).getMinutes() === 0 && i < end - 1 ? <button key={m} type="button" style={{'--p': i / end}} aria-pressed={at === i} aria-label={`Done by ${clock(m)}`} onClick={() => pick(i)}>{hour(m)}</button> : null)}
      <button type="button" class="any" style={{'--p': 1}} aria-pressed={at === end} aria-label="No set time" onClick={() => pick(end)}>Any</button></div></fieldset>;
}
