// For local tests: the server's own requests can't use a saved key or a proxy, so this passes them on.
// NODE_USE_ENV_PROXY=1 node scripts/dev-tmdb.mjs, then wrangler dev --var TMDB:http://localhost:8798/3 --var YOUTUBE:http://localhost:8798/yt
import http from 'node:http';
const auth = process.env.TMDB_TOKEN ? {Authorization: 'Bearer ' + process.env.TMDB_TOKEN} : {};
http.createServer(async (q, r) => {
  if (q.url === '/') return r.end('ok');
  try { const yt = q.url.startsWith('/yt'), a = await fetch(yt ? 'https://www.youtube.com' + q.url.slice(3) : 'https://api.themoviedb.org' + q.url, {headers: yt ? {} : auth}); r.writeHead(a.status, {'Content-Type': 'application/json'}); r.end(Buffer.from(await a.arrayBuffer())); }
  catch { r.writeHead(502); r.end('{}'); }
}).listen(8798, '127.0.0.1');
