// App icons of the services without a wordmark of our own, from TMDB: node scripts/get-logos.mjs
import fs from 'node:fs';
const auth = process.env.TMDB_TOKEN ? {Authorization: 'Bearer ' + process.env.TMDB_TOKEN} : {}, icon = new Map();
for (const c of ['US', 'AU', 'GB', 'CA', 'NZ', 'IE']) for (const k of ['movie', 'tv']) for (const p of (await (await fetch(`https://api.themoviedb.org/3/watch/providers/${k}?watch_region=${c}`, {headers: auth})).json()).results) icon.set(p.provider_id, p.logo_path);
for (const s of JSON.parse(fs.readFileSync('src/core/services.json')).slice(8)) {
  const r = await fetch('https://image.tmdb.org/t/p/w92' + icon.get(s.ids[0])), to = `src/assets/logos/${s.name.toLowerCase().replace(/\+/g, '-plus').replace(/ /g, '-')}.jpg`;
  if (!r.ok) throw new Error(s.name + ' ' + r.status); fs.writeFileSync(to, Buffer.from(await r.arrayBuffer())); console.log(to, fs.statSync(to).size);
}
