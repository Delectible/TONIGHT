import type {ComponentChildren} from 'preact';
import {useLayoutEffect, useRef, useState} from 'preact/hooks';
import {Poster} from './Poster';
import {deal, justTapped, moves} from './deal';
import {remember, remembered} from './core/store';
import type {Title} from './core/types';

export interface Item {t: Title; label: string; status?: string; vote?: string; flag?: ComponentChildren; words: ComponentChildren}
/** A long name in smaller letters, so the way to watch stays in view. */
export const long = (t: Title) => t.name.length > 34 ? 'longer' : t.name.length > 20 ? 'long' : '';
/** Which one is in front. Kept per three, so coming back to them finds the same one there. */
const fronts = new Map<string, number>();
export function useFront(ids: string[], posters: string[], light: (posters: string[], at: number) => void): [number, (i: number) => void] {
  const key = ids.join(), was = useRef<{ids: string[]; f: number}>({ids: [], f: 0}), [, again] = useState(0);
  // One swapped for another: whatever stood in front keeps that place.
  if (!fronts.has(key) && ids.some(x => was.current.ids.includes(x))) fronts.set(key, was.current.f);
  const f = Math.max(0, Math.min(fronts.get(key) ?? 0, ids.length - 1)); was.current = {ids, f};
  useLayoutEffect(() => { light(posters, f); }, [key, f]);
  return [f, i => { fronts.set(key, i); again(n => n + 1); }];
}

const GAP = 7;
interface Size {W: number; H: number}
/** All three in view: level while they're dealt, then one in front and the others small beside it. */
export function places({W, H}: Size, n: number, front: number) {
  const big = H / 1.5, small = Math.min((W - 2 * GAP - big) / 2, big * .78), level = Math.min((W - 2 * GAP) / 3, big); let x = 0;
  return Array.from({length: n}, (_, i) => { const w = front < 0 ? level : i === front ? big : small, p = {x, w, h: w * 1.5}; x += w + GAP; return p; });
}
/** `quiet`: a change of three without the sheets, unless a button asked for it. */
export function Lineup({items, front, bring, dock, quiet, name}: {items: Item[]; front: number; bring: (i: number) => void; dock?: ComponentChildren; quiet?: boolean; name: string}) {
  const ids = items.map(i => i.t.id), key = ids.join(), line = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), gauge = useRef<HTMLElement>(null), [size, setSize] = useState<Size | null>(null), [, draw] = useState(0);
  const s = useRef({key: '', ids: [] as string[], items: [] as Item[], held: null as Item[] | null, level: false, play: false, brisk: false, fresh: [] as string[]}).current;
  if (s.key !== key) { const same = ids.some(x => s.ids.includes(x)), asked = justTapped();
    s.play = moves() && !same && (asked || (!quiet && !document.querySelector('.change') && remembered('dealt') !== key)); s.brisk = s.ids.length > 0; s.held = s.play ? s.items : null; s.level = s.play;
    s.fresh = s.brisk && !s.play ? ids.filter(x => !s.ids.includes(x)) : []; s.key = key; s.ids = ids; }
  s.items = items;
  const covers = s.held ?? items;

  // As big as leaves the title and the way in above the button, on this screen.
  const measure = (): Size => { const el = line.current!, css = getComputedStyle(el), W = el.clientWidth, tabs = document.querySelector<HTMLElement>('.tabs')!, dock = document.querySelector<HTMLElement>('.picks .dock'), tall = gauge.current!.offsetHeight, under = (getComputedStyle(tabs).position === 'fixed' ? tabs.offsetHeight : 0) + (dock ? dock.offsetHeight + parseFloat(getComputedStyle(dock).marginTop) : 0);
    // Answers being changed above are there for a moment: the covers keep their size.
    const panel = document.querySelector<HTMLElement>('.change'), open = panel ? panel.offsetHeight + 20 : 0;
    const beside = css.getPropertyValue('--beside').trim() === '1', reach = beside ? 10 : Math.max(0, ...[...words.current!.children].map(c => (c.querySelector(tall > 720 ? '.ends,.reach:not(:has(~.ends))' : '.reach')?.getBoundingClientRect().bottom ?? 0) - c.getBoundingClientRect().top)) + 14;
    return {W, H: Math.round(Math.max(120, Math.min(W * .81, tall - (el.getBoundingClientRect().top + scrollY - open) - reach - under)))}; };
  useLayoutEffect(() => {
    remember('dealt', key); if (s.play) scrollTo(0, 0);
    const now = measure(); setSize(now); if (!s.play) return; s.play = false;
    // Where the covers will be once the page stands still: it may still be sliding in.
    let x = 0; for (let e: HTMLElement | null = line.current; e; e = e.offsetParent as HTMLElement | null) x += e.offsetLeft; const bottom = line.current!.getBoundingClientRect().top + now.H;
    return deal({slots: places(now, items.length, -1).map(p => ({x: x + p.x, y: bottom - p.h, w: p.w, h: p.h})), art: items.map(i => i.t), brisk: s.brisk,
      ready: () => !line.current || [...line.current.querySelectorAll('.poster')].every(p => p.matches('.ready,.missing')), up: () => { s.held = null; draw(n => n + 1); }, step: () => { s.held = null; s.level = false; draw(n => n + 1); }, landing: () => document.querySelector<HTMLElement>('.picks .dock .primary')});
  }, [key]);
  useLayoutEffect(() => { let w = innerWidth, h = innerHeight; // not for an address bar that folds away
    const f = () => { if (innerWidth === w && Math.abs(innerHeight - h) < 130) return; w = innerWidth; h = innerHeight; setSize(measure()); }; addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);

  // A swipe over the covers or the words: the next one comes forward.
  const down = useRef<{x: number; y: number} | null>(null);
  const touch = {onTouchStart: (e: TouchEvent) => { const t = e.touches[0]; down.current = e.touches.length === 1 && t.clientX > 24 && t.clientX < innerWidth - 24 ? {x: t.clientX, y: t.clientY} : null; },
    onTouchEnd: (e: TouchEvent) => { const d = down.current, t = e.changedTouches[0]; down.current = null; if (!d) return; const x = t.clientX - d.x, y = t.clientY - d.y; if (Math.abs(x) > 44 && Math.abs(x) > 2 * Math.abs(y)) { const to = front - Math.sign(x); if (to >= 0 && to < items.length) bring(to); } }};
  const keys = (e: KeyboardEvent) => { const to = {ArrowRight: front + 1, ArrowLeft: front - 1, Home: 0, End: items.length - 1}[e.key]; if (to === undefined) return; e.preventDefault(); if (to < 0 || to >= items.length) return; bring(to); line.current?.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus({preventScroll: true}); };
  const at = size ? places(size, covers.length, s.level ? -1 : Math.min(front, covers.length - 1)) : [], big = size ? size.H / 1.5 : 0;
  return <><div class="left" style={size ? {'--used': places(size, items.length, front).reduce((n, p) => n + p.w + GAP, -GAP) + 'px'} : undefined}><div class="line" ref={line} role="tablist" aria-label={name} style={size ? {height: size.H + 'px'} : undefined} {...touch} onKeyDown={keys}><i class="gauge" ref={gauge} />
      {size && covers.map(({t, label, status, vote, flag}, i) => { const on = !s.level && i === front; return <button key={t.id} role="tab" id={'tab-' + t.id} aria-controls={'pick-' + t.id} aria-selected={i === front} tabIndex={i === front ? 0 : -1} aria-label={`${label}: ${t.name}`} class={'cover' + (s.fresh.includes(t.id) ? ' turn' : '')} data-cover={t.id} data-status={status} data-vote={vote} onClick={() => { if (!s.held) bring(i); }}
        style={{width: big + 'px', height: size.H + 'px', transform: `translateX(${at[i].x}px) scale(${at[i].w / big})`, zIndex: on ? 2 : 1}}><Poster title={t} eager />{flag}</button>; })}
      {size && !s.held && covers.map(({t, label}, i) => <span key={'tag' + t.id} class="tag" aria-hidden="true" style={{width: at[i].w + 'px', transform: `translate(${at[i].x}px,${-at[i].h - 7}px)`, opacity: s.level || i === front ? 0 : 1}}>{label}</span>)}
    </div>{dock}</div>
    <div class="words" ref={words} {...touch}>{items.map(({t, status, vote, words: w}, i) => <div key={t.id} id={'pick-' + t.id} role="tabpanel" aria-labelledby={'tab-' + t.id} class={'card' + (i === front ? ' front' : '')} data-title={t.id} data-status={status} data-vote={vote} style={{'--d': i - front}}><div class="said">{w}</div></div>)}</div></>;
}
