// As fast as the screen goes, and calm on a phone that can't keep up. See docs/NOTES.md, Smooth.
const KEY = 'tonight_calm', still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/** Runs on the graphics layer, which Chrome on Android doesn't hold to 60 frames a second. Null where that can't be: then it's simply in its place. */
export function glide(el: HTMLElement | SVGElement | null, frames: Keyframe[], ms: number): Animation | null {
  if (!el || still() || typeof el.animate !== 'function') return null;
  try { return el.animate(frames, {duration: ms, easing: ms < 100 ? 'linear' : 'cubic-bezier(.2,.8,.2,1)'}); } catch { return null; }
}
/** Two frames in three later than 30 a second: that's a phone struggling, not a hiccup. Long gaps are the page being away. */
export function struggling(gaps: number[]) { const l = gaps.filter(g => g < 250); return l.length >= 12 && l.filter(g => g > 34).length > l.length * 2 / 3; }
const calm = () => { document.documentElement.dataset.calm = ''; };
/** Watches a page with the lit room for a moment. Twice too slow in one visit, and the blurred light behind the page goes off until the next visit. */
export function watch(): () => void {
  let over = false, last = 0; const gaps: number[] = [], began = performance.now(), stop = () => { over = true; };
  let was = 0; try { was = +(sessionStorage.getItem(KEY) ?? 0); } catch { /* counts from none */ }
  if (was >= 2) { calm(); return stop; }
  const look = (t: number) => {
    if (over || document.hidden) return; if (last) gaps.push(t - last); last = t;
    if (performance.now() - began < 1500) { requestAnimationFrame(look); return; }
    if (struggling(gaps)) { try { sessionStorage.setItem(KEY, String(was + 1)); } catch { /* asks again */ } if (was + 1 >= 2) calm(); }
  };
  requestAnimationFrame(look); return stop;
}
