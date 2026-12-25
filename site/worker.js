// Serves the one built page. The page travels inside the Worker (no separate file upload:
// from Claude's cloud that step's one-time pass is replaced by the saved key, and fails).
// Keep nothing between requests: a promise shared by two visitors makes Cloudflare answer 500.
import page from '../dist/hosted/index.html';
import {api} from './room.js';
export {Room} from './room.js';
import {lists, theList} from './list.js';
export {List} from './list.js';
import icon180 from './icon-180.png';
import icon192 from './icon-192.png';
import icon512 from './icon-512.png';
const manifest = JSON.stringify({name: 'Tonight', short_name: 'Tonight', description: 'Less scrolling. More watching.', start_url: '/', display: 'standalone', background_color: '#1b1130', theme_color: '#1b1130',
  icons: [['192', 'any'], ['512', 'any'], ['512', 'maskable']].map(([s, purpose]) => ({src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose}))});
const files = {'/icon-180.png': [icon180, 'image/png'], '/icon-192.png': [icon192, 'image/png'], '/icon-512.png': [icon512, 'image/png'], '/manifest.webmanifest': [manifest, 'application/manifest+json']};
// Only the hosted page can be installed; the downloaded file has none of this.
const install = '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-title" content="Tonight">';
const hosted = page.replace('<title>', () => install + '<title>');
// Only the Dingo Digital app may open this inside its own window.
const headers = {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'max-age=300', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'self' https://dingodigital.app", 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Resource-Policy': 'same-site', Vary: 'Sec-Fetch-Dest, Sec-CH-UA'};
// dingodigital.app isolates itself in Chromium, and then only opens pages that send this. Nowhere else: Firefox would refuse the trailers.
const apart = request => request.headers.get('Sec-Fetch-Dest') === 'iframe' && request.headers.has('Sec-CH-UA') ? {'Cross-Origin-Embedder-Policy': 'credentialless'} : {};
export default {
  /** Once a week (wrangler.jsonc): start refreshing where everything is. */
  async scheduled(event, env) { await theList(env).start(); },
  fetch(request, env, ctx) {
    const {pathname} = new URL(request.url);
    if (pathname.startsWith('/api/rooms')) return api(request, env);
    if (pathname.startsWith('/list/') || pathname === '/api/news' || pathname === '/api/state' || pathname === '/api/look' || pathname === '/api/title' || pathname === '/api/cinema') return lists(request, env, ctx);
    const [body, type] = pathname === '/' ? [hosted, headers['Content-Type']] : files[pathname] ?? [];
    if (!body) return new Response('Not found', {status: 404});
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', {status: 405});
    return new Response(request.method === 'HEAD' ? null : body, {headers: {...headers, ...(pathname === '/' ? apart(request) : {}), 'Content-Type': type}});
  },
};
