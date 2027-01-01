// The button is three tickets standing in a slot. They come up, go over the covers, and back down uncover them. See docs/NOTES.md, Picks.
import {covers} from './Poster';
export interface Box {x: number; y: number; w: number; h: number}
let tapped: {box: Box; text: string; at: number} | null = null;
// Measured in the tap itself: by the time the new page is there, the button is gone. Its full size, not the pressed one.
if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = (e.target as Element | null)?.closest?.<HTMLElement>('.primary'); if (b) tapped = {box: full(b), text: b.textContent ?? '', at: performance.now()}; }, true);
const full = (b: HTMLElement): Box => { const r = b.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight; return {x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w, h}; };
export const justTapped = () => !!tapped && performance.now() - tapped.at < 700;
export const moves = () => typeof document !== 'undefined' && !document.hidden && typeof document.body.animate === 'function' && !matchMedia('(prefers-reduced-motion:reduce)').matches;

const OUT = 'cubic-bezier(.2,.8,.2,1)', wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
let over = () => {};
/** `up`: the sheets stand in front of the covers, so change them. `step`: the covers are in view again. `landing`: the button they become. */
export function deal({slots, art, brisk, ready, up, step, landing}: {slots: Box[]; art: {name: string; poster: string}[]; brisk: boolean; ready: () => boolean; up: () => void; step: () => void; landing: () => HTMLElement | null}): () => void {
  over();
  const from = justTapped() ? tapped : null; tapped = null;
  for (const t of art) new Image().src = covers(t)[0]; // on their way while the sheets go up
  const n = slots.length, sheets = document.createElement('div'); sheets.className = 'sheets'; sheets.setAttribute('aria-hidden', 'true');
  const pick = getComputedStyle(document.querySelector('.picks') ?? document.body).getPropertyValue('--pick');
  const all = slots.map((s, i) => { const e = document.createElement('i'), t = document.createElement('span'); e.append(t); e.style.cssText = `width:${s.w + (i < n - 1 ? 2 : 0)}px;height:${s.h}px;background:${pick}`; if (!i) e.className = 'first'; if (i === n - 1) e.className += ' last'; sheets.append(e); return {e, t, s}; });
  /** Where the sheets stand when together they are this button, and the slot they stand in. */
  const stand = (b: Box | null, text: string) => all.map(({e, t, s}, i) => {
    if (!b) return `translate(${s.x}px,${innerHeight + 12}px)`;
    const w = b.w / n, k = w / s.w; e.style.setProperty('--k', String(1 / k)); t.textContent = text; t.style.cssText = `width:${b.w}px;height:${b.h}px;transform:scale(${1 / k}) translateX(${-i * w}px)`;
    return `translate(${b.x + i * w}px,${b.y}px) scale(${k})`; });
  // The slot has the button's own rounded bottom corners.
  const slot = (b: Box | null) => { const v = b && b.y + b.h, c = 12; sheets.style.clipPath = b && v && v < innerHeight ? `path('M-99 -99H${innerWidth + 99}V${v - c}H${b.x + b.w}A${c} ${c} 0 0 1 ${b.x + b.w - c} ${v}H${b.x + c}A${c} ${c} 0 0 1 ${b.x} ${v - c}H-99Z')` : ''; };
  let gone = false; const hid = landing(); if (hid) hid.style.opacity = '0'; let hidden = hid;
  const end = () => { if (gone) return; gone = true; over = () => {}; sheets.remove(); if (hidden) hidden.style.opacity = ''; for (const k of ['wheel', 'touchmove', 'resize']) removeEventListener(k, hurry); };
  // Whoever scrolls already isn't waiting for a show.
  let shown = false; const reveal = () => { if (!shown) { shown = true; up(); } }, hurry = () => { if (!gone) { end(); reveal(); step(); } };
  over = end; for (const k of ['wheel', 'touchmove', 'resize']) addEventListener(k, hurry, {passive: true});
  const run = async () => {
    const a = stand(from?.box ?? null, from?.text ?? ''), at = all.map(({s}) => `translate(${s.x}px,${s.y}px)`), began = performance.now(), rise = brisk ? 300 : 380, fall = brisk ? 340 : 420; slot(from?.box ?? null);
    document.querySelector('.shell')!.append(sheets);
    await Promise.all(all.map(({e, t}, i) => { t.animate([{opacity: 1}, {opacity: 0}], {duration: rise * .7, fill: 'both', easing: 'ease-out'}); return e.animate([{transform: a[i]}, {transform: at[i]}], {duration: rise, delay: i * 40, easing: OUT, fill: 'both'}).finished; }));
    if (gone) return; reveal(); await wait(30);
    while (!gone && !ready() && performance.now() - began < 1300) await wait(30);
    if (gone) return; const b = landing(); if (b !== hidden) { if (hidden) hidden.style.opacity = ''; hidden = b; if (b) b.style.opacity = '0'; }
    const box = b && full(b), c = stand(box, b?.textContent ?? ''); slot(box); setTimeout(() => { if (!gone) step(); }, fall * .55 + 60 * (n - 1));
    await Promise.all(all.map(({e, t}, i) => { t.animate([{opacity: 0}, {opacity: 0, offset: .6}, {opacity: 1}], {duration: fall, delay: i * 60, fill: 'both'}); return e.animate([{transform: at[i]}, {transform: c[i]}], {duration: fall, delay: i * 60, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'both'}).finished; }));
    end(); };
  run().catch(hurry);
  return end;
}
