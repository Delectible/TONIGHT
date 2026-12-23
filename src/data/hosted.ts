// The hosted page gets the list as a file of its own, which phones keep, and then what changed since. (The downloaded
// page has catalog.json inside instead; vite.config.ts swaps the two.)
import {freshen} from './make';
declare const __LIST__: string;
const get = async (url: string, wait: number) => { const r = await fetch(url, {signal: AbortSignal.timeout(wait)}); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
async function load() {
  const news = get('/api/news', 3000).catch(() => null);
  try { return freshen(await get(`/list/${__LIST__}.json`, 60_000), await news, __LIST__); }
  catch { document.getElementById('app')!.innerHTML = '<p class="loading">The titles didn’t load. Check your internet. <a href="">Try again</a></p>'; return new Promise<never>(() => {}); }
}
export default await load();
