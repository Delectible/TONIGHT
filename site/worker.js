// Serves the one built page. The page travels inside the Worker (no separate file upload:
// from Claude's cloud that step's one-time pass is replaced by the saved key, and fails).
// Keep nothing between requests: a promise shared by two visitors makes Cloudflare answer 500.
import page from '../dist/index.html';
import {api} from './room.js';
export {Room} from './room.js';
import icon180 from './icon-180.png';
import icon192 from './icon-192.png';
import icon512 from './icon-512.png';
const manifest = JSON.stringify({name: 'Tonight', short_name: 'Tonight', description: 'Less scrolling. More watching.', start_url: '/', display: 'standalone', background_color: '#1b1130', theme_color: '#1b1130',
  icons: [['192', 'any'], ['512', 'any'], ['512', 'maskable']].map(([s, purpose]) => ({src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose}))});
const files = {'/icon-180.png': [icon180, 'image/png'], '/icon-192.png': [icon192, 'image/png'], '/icon-512.png': [icon512, 'image/png'], '/manifest.webmanifest': [manifest, 'application/manifest+json']};
// Only the hosted page can be installed; the downloaded file has none of this.
const install = '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-title" content="Tonight">';
const hosted = page.replace('<title>', () => install + '<title>');
// The page is large and changes only with a release: a phone that already has this one gets a short "still the same".
let sum = 2166136261; for (let i = 0; i < hosted.length; i++) sum = Math.imul(sum ^ hosted.charCodeAt(i), 16777619);
// Weak (W/): Cloudflare takes a strong one off when it compresses.
const tag = `W/"${hosted.length.toString(36)}-${(sum >>> 0).toString(36)}"`;
const headers = {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'max-age=300', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin'};
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/rooms')) return api(request, env);
    const {pathname} = new URL(request.url), [body, type] = pathname === '/' ? [hosted, headers['Content-Type']] : files[pathname] ?? [];
    if (!body) return new Response('Not found', {status: 404});
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', {status: 405});
    if (body === hosted && (request.headers.get('If-None-Match') ?? '').includes(tag)) return new Response(null, {status: 304, headers: {...headers, ETag: tag}});
    return new Response(request.method === 'HEAD' ? null : body, {headers: {...headers, 'Content-Type': type, ...(body === hosted ? {ETag: tag} : {})}});
  },
};
