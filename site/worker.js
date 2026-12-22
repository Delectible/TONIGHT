// Serves the one built page. The page travels inside the Worker (no separate file upload:
// from Claude's cloud that step's one-time pass is replaced by the saved key, and fails).
// Keep nothing between requests: a promise shared by two visitors makes Cloudflare answer 500.
import page from '../dist/index.html';
const headers = {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'max-age=300', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin'};
export default {
  fetch(request) {
    if (new URL(request.url).pathname !== '/') return new Response('Not found', {status: 404});
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', {status: 405});
    return new Response(request.method === 'HEAD' ? null : page, {headers});
  },
};
