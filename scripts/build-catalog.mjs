// Builds src/data/catalog.json: npm run catalog
// Needs TMDB access: TMDB_TOKEN, or a proxy that adds the credential (Claude's cloud sessions).
// Everything is matched by id (TMDB -> IMDb -> TVmaze / Wikidata); nothing is searched by name.
// Answers are cached in data/cache for a day, so a stopped run carries on. FRESH=1 ignores the cache.
import fs from 'node:fs';import crypto from 'node:crypto';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const DAY=864e5;
fs.mkdirSync('data/cache',{recursive:true});
async function get(url,opt={}){const f='data/cache/'+crypto.createHash('md5').update(url+(opt.body||'')).digest('hex')+'.json';
  if(!process.env.FRESH&&fs.existsSync(f)&&Date.now()-fs.statSync(f).mtimeMs<DAY)return JSON.parse(fs.readFileSync(f));
  for(let i=0;;i++){let r;try{r=await fetch(url,{signal:AbortSignal.timeout(20000),...opt,headers:{'User-Agent':'tonight-prototype/0.8',...opt.headers}})}catch(e){if(i>4)throw e;await sleep(1000);continue}
    if(r.ok||r.status===404||opt.gone?.includes(r.status)){const d=r.ok?await r.json():null;fs.writeFileSync(f,JSON.stringify(d));return d}
    if(i>6||r.status===401)throw new Error(r.status+' '+url);await sleep(1500*(i+1))}}
const auth=process.env.TMDB_TOKEN?{Authorization:'Bearer '+process.env.TMDB_TOKEN}:{};
const tmdb=(p,q={})=>get('https://api.themoviedb.org/3/'+p+'?'+new URLSearchParams({language:'en-US',...q}),{headers:auth});
async function pool(items,n,fn){const out=[];let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;out[k]=await fn(items[k])}}));return out}
const uniq=a=>[...new Set(a)];

// The services, their TMDB / JustWatch provider ids and the countries we follow them in: src/core/services.json.
// Add-on "channels" don't count as having the service. Its order is the number each service has here: only ever add at the end.
const SERVICES=JSON.parse(fs.readFileSync('src/core/services.json')),COUNTRIES=['US','AU','GB','CA','NZ','IE'];
const serviceIn=(id,c)=>SERVICES.findIndex(s=>s.ids.includes(id)&&s.in.includes(c));
const sets=JSON.parse(fs.readFileSync('data/sets.json')),nicknames=JSON.parse(fs.readFileSync('data/nicknames.json'));
const STUDIOS=[10342,3,420,9993,128064,41077,6125,521,6704,297,11537,1,3172];
const seeds=JSON.parse(fs.readFileSync('data/seeds.json'));
const want=new Map(seeds.map(s=>[(s.type==='TV'?'tv':'movie')+'/'+s.tmdb,s]));

// 1. What each service carries today in each country, best known first
const lists=[],D={with_watch_monetization_types:'flatrate|free|ads',sort_by:'vote_count.desc',include_adult:'false','vote_average.gte':'6'};
const add=(kind,pages,q)=>{for(let page=1;page<=pages;page++)lists.push([kind,{...D,...q,page}])};
for(const c of COUNTRIES)for(const s of SERVICES.filter(s=>s.in.includes(c))){const only=s.in.length<3,q={watch_region:c,with_watch_providers:s.ids.join('|')};add('movie',c==='US'&&!s.free?4:only?3:2,q);add('tv',c==='US'&&!s.free?3:2,q)}
// ...and enough of the smaller genres, and of titles that are two things at once (a comma means both), that a strict filter has something to show
const PAIRS={movie:['35,80','35,27','35,10749','35,28','35,878','35,9648','35,14','80,53','80,9648','27,878','27,9648','28,878','28,53','18,10749','18,36','18,10752'],tv:['35,80','35,9648','35,10765','35,10759','80,9648','18,80','18,9648']};
for(const c of COUNTRIES){const q={watch_region:c,with_watch_monetization_types:'flatrate',with_watch_providers:SERVICES.filter(s=>s.in.includes(c)&&!s.free).flatMap(s=>s.ids).join('|')},us=c==='US';
  for(const g of [10749,878,27,99,36,10402,10751,14,9648,10752,37])add('movie',us?3:1,{...q,with_genres:g});
  for(const g of [10764,99,10751,9648,10765,10768,37])add('tv',us?2:1,{...q,with_genres:g});
  for(const g of PAIRS.movie)add('movie',us?2:1,{...q,with_genres:g});for(const g of PAIRS.tv)add('tv',1,{...q,with_genres:g})}
// ...and what people look for wherever it streams, so search can say "not in your country" instead of nothing
const any={with_watch_monetization_types:'','vote_average.gte':'5'};
add('movie',60,any);add('tv',30,any);
for(const id of STUDIOS)add('movie',id===10342?3:2,{...any,with_companies:id,'vote_count.gte':'100'});
for(const s of sets.filter(s=>s.keyword)){add('movie',3,{...any,with_keywords:s.keyword,'vote_count.gte':'300'});add('tv',1,{...any,with_keywords:s.keyword,'vote_count.gte':'300'})}
const looked=new Set();
await pool(lists,8,async([kind,q])=>{for(const x of (await tmdb('discover/'+kind,q)).results){const k=kind+'/'+x.id;if(!want.has(k))want.set(k,null);if(!q.watch_region)looked.add(k)}});
console.log(want.size,'titles to read');

// 2. Details, all in one call per title
const read=k=>tmdb(k,{append_to_response:k.startsWith('tv')?'aggregate_credits,alternative_titles,content_ratings,external_ids,keywords,videos,watch/providers':'credits,alternative_titles,release_dates,external_ids,keywords,videos,watch/providers'});
const got=await pool([...want.keys()],16,async k=>[k,await read(k)]);
// The rest of every film series we have a part of, and of the ones our own sets name
const series=uniq([...got.map(([,d])=>d?.belongs_to_collection?.id),...sets.flatMap(s=>s.collections||[])].filter(Boolean)),parts=[];
await pool(series,16,async id=>{for(const p of (await tmdb('collection/'+id))?.parts||[])if(p.vote_count>=200&&!want.has('movie/'+p.id)){want.set('movie/'+p.id,null);looked.add('movie/'+p.id);parts.push('movie/'+p.id)}});
got.push(...await pool(parts,16,async k=>[k,await read(k)]));console.log(series.length,'film series,',parts.length,'missing parts added');

// 3. TVmaze genres: TMDB lumps "Sci-Fi & Fantasy" together and has no romance or horror for series
const maze={};let t0=Date.now();
await pool(got.filter(([k,d])=>d&&k.startsWith('tv')&&d.external_ids?.imdb_id),3,async([k,d])=>{maze[k]=await get('https://api.tvmaze.com/lookup/shows?imdb='+d.external_ids.imdb_id)});
console.log('TVmaze',Object.values(maze).filter(Boolean).length,Math.round((Date.now()-t0)/1000)+'s');

// 4. Title pages on each service, from Wikidata, by TMDB id
const LINK={P1874:['Netflix','https://www.netflix.com/title/'],P6466:['Hulu','https://www.hulu.com/movie/'],P6467:['Hulu','https://www.hulu.com/series/'],P7595:['Disney+','https://www.disneyplus.com/movies/wd/'],P7596:['Disney+','https://www.disneyplus.com/series/wp/'],P9586:['Apple TV','https://tv.apple.com/movie/'],P9751:['Apple TV','https://tv.apple.com/show/'],P8298:['HBO Max','https://play.hbomax.com/'],P8055:['Prime Video','https://www.amazon.com/gp/video/detail/']};
const links={};
for(const [kind,prop] of [['movie','P4947'],['tv','P4983']]){const ids=[...want.keys()].filter(k=>k.startsWith(kind+'/')).map(k=>k.split('/')[1]);
  for(let i=0;i<ids.length;i+=250){const q=`SELECT ?id ?p ?v WHERE { VALUES ?id {${ids.slice(i,i+250).map(x=>`"${x}"`).join(' ')}} ?f wdt:${prop} ?id. VALUES ?p {${Object.keys(LINK).map(p=>'wdt:'+p).join(' ')}} ?f ?p ?v }`;
    const d=await get('https://query.wikidata.org/sparql',{method:'POST',body:new URLSearchParams({query:q}).toString(),headers:{Accept:'application/sparql-results+json','Content-Type':'application/x-www-form-urlencoded'}});
    for(const b of d.results.bindings){const [svc,base]=LINK[b.p.value.split('/').pop()];(links[kind+'/'+b.id.value]??={})[svc]??=base+b.v.value}}}

const G={28:'Action',12:'Adventure',16:'Animation',35:'Comedy',80:'Crime',99:'Documentary',18:'Drama',10751:'Family',14:'Fantasy',36:'History',27:'Horror',10402:'Musical',9648:'Mystery',10749:'Romance',878:'Sci-Fi',53:'Thriller',10759:'Action',10762:'Family',10764:'Reality',10752:'War',37:'Western'};
const MG={'Science-Fiction':'Sci-Fi',Action:'Action',Adventure:'Adventure',Comedy:'Comedy',Crime:'Crime',Drama:'Drama',Family:'Family',Fantasy:'Fantasy',History:'History',Horror:'Horror',Music:'Musical',Mystery:'Mystery',Romance:'Romance',Sports:'Sports',Thriller:'Thriller',War:'War',Western:'Western'};
const HOST={'tv.apple.com':'Apple TV','www.netflix.com':'Netflix','www.hulu.com':'Hulu','www.disneyplus.com':'Disney+','www.peacocktv.com':'Peacock','www.paramountplus.com':'Paramount+','www.hbomax.com':'HBO Max','play.hbomax.com':'HBO Max'};
function moodsFor(g){const h=x=>g.includes(x),dark=h('Horror')||h('Thriller')||h('Crime');return uniq([
  h('Comedy')&&'Funny',(h('Family')||h('Animation')||h('Romance')||h('Musical')||(h('Comedy')&&!h('Action')))&&!dark&&'Relaxed',
  (dark||h('Mystery')||h('War'))&&'Suspenseful',(h('Action')||h('Adventure')||h('Sports')||h('Western'))&&'Exciting',
  (h('Mystery')||h('Documentary')||h('History')||(h('Sci-Fi')&&h('Drama')))&&'Clever'].filter(Boolean))}
// 5. One trailer per title: the first official one in English that YouTube still has and lets other pages play
// (its own oEmbed answer: 404 is gone, 401 and 403 mean it can't be shown elsewhere).
const trailers={};
await pool(got.filter(([,d])=>d),12,async([k,d])=>{
  const list=(d.videos?.results||[]).filter(v=>v.site==='YouTube'&&v.iso_639_1==='en'&&/^[\w-]{11}$/.test(v.key)&&(v.type==='Trailer'||v.type==='Teaser'))
    .map(v=>({...v,rank:(v.type==='Trailer'?0:4)+(v.official?0:2)+(/official.*trailer/i.test(v.name)?0:1)+(/anniversary|re-?release|recut|honest|fan|4k|imax|dub|sign language|described/i.test(v.name)?3:0)})).sort((a,b)=>a.rank-b.rank||a.published_at.localeCompare(b.published_at));
  for(const v of list.slice(0,4))if(await get('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://www.youtube.com/watch?v='+v.key),{gone:[400,401,403]})){trailers[k]=v.key;break}});
console.log('trailers',Object.keys(trailers).length);
const problems=[],out=[],shops=[],groups={},words={};
const shopNo=n=>{let i=shops.indexOf(n);return i<0?shops.push(n)-1:i},group=(k,name,i)=>(groups[k]??={name,of:[]}).of.push(i);
for(const [k,d] of got){const s=want.get(k);if(!d){problems.push('gone from TMDB: '+k);continue}
  const tv=k.startsWith('tv'),m=maze[k],name=tv?d.name:d.title,year=+(tv?d.first_air_date:d.release_date||'').slice(0,4);
  if(s&&Math.abs(year-s.year)>1)problems.push(`year ${s.name} ${s.year} vs ${name} ${year}`);
  if(s&&name.toLowerCase().replace(/[^a-z0-9]/g,'')!==s.name.toLowerCase().replace(/[^a-z0-9]/g,''))problems.push(`name "${s.name}" vs "${name}"`);
  // Per country "subs|free elsewhere|rent|buy": numbers into SERVICES and into the list of shops
  const on={};for(const c of COUNTRIES){const o=d['watch/providers']?.results?.[c];if(!o)continue;const all=key=>o[key]||[],inc=[...all('flatrate'),...all('free'),...all('ads')];
    const subs=uniq(inc.map(p=>serviceIn(p.provider_id,c)).filter(i=>i>=0)),names=l=>uniq(l.map(p=>p.provider_name)).slice(0,5).map(shopNo);
    const free=names([...all('free'),...all('ads')].filter(p=>serviceIn(p.provider_id,c)<0)).slice(0,3),rent=names(all('rent')).join(),buy=names(all('buy')).join();
    if(subs.length||free.length||rent||buy)on[c]=[subs.join(),free.join(),rent,buy===rent?'=':buy].join('|')}
  const subs=Object.values(on).some(v=>v[0]!=='|');
  const genres=uniq([...d.genres.filter(g=>g.id!==10765).map(g=>G[g.id]).filter(Boolean),...(m?m.genres.map(g=>MG[g]).filter(Boolean):[]),
    ...((tv?d.keywords.results:d.keywords.keywords).some(w=>/^(sports?|american football|basketball|baseball|boxing|football \(soccer\)|soccer|ice hockey|motorsport|rock climbing|sports documentary)$/i.test(w.name))?['Sports']:[])]);
  if(tv&&!m&&d.genres.some(g=>g.id===10765))genres.push('Fantasy','Sci-Fi');
  const minutes=tv?(m?.averageRuntime||m?.runtime||d.episode_run_time?.[0]||d.last_episode_to_air?.runtime||0):d.runtime;
  if(!d.poster_path||!minutes||!genres.length||!d.overview||!year){problems.push('left out, incomplete: '+name);continue}
  if(!s&&!subs&&!looked.has(k))continue;
  // Seasons and how many episodes of each are out (no specials, nothing still to come).
  const last=tv&&d.last_episode_to_air,seasons=last?d.seasons.filter(x=>x.season_number>0&&x.season_number<=last.season_number&&x.episode_count).sort((a,b)=>a.season_number-b.season_number).map(x=>[x.season_number,x.season_number===last.season_number?Math.min(x.episode_count,last.episode_number):x.episode_count]):[];
  const crew=tv?(d.aggregate_credits?.crew||[]).map(c=>({name:c.name,jobs:c.jobs.map(j=>j.job),n:c.total_episode_count})).sort((a,b)=>b.n-a.n):d.credits.crew.map(c=>({name:c.name,jobs:[c.job]}));
  const by=re=>uniq(crew.filter(c=>c.jobs.some(j=>re.test(j))).map(c=>c.name));
  const cert=tv?d.content_ratings?.results?.find(r=>r.iso_3166_1==='US')?.rating:d.release_dates?.results?.find(r=>r.iso_3166_1==='US')?.release_dates.map(r=>r.certification).find(Boolean);
  const L={...(links[k]||{})};try{const h=HOST[new URL(m.officialSite).host];if(h&&new URL(m.officialSite).pathname.length>3)L[h]??=m.officialSite}catch{}
  const latin=x=>x&&/^[\u0000-\u024f\u2010-\u2026]+$/.test(x),flat=x=>x.toLowerCase().replace(/[^a-z0-9]/g,''),alt=d.alternative_titles?.titles||d.alternative_titles?.results||[];
  const seen=new Set([flat(name)]),aka=[...(nicknames[name]||[]),d.original_title||d.original_name,...alt.filter(a=>COUNTRIES.includes(a.iso_3166_1)).map(a=>a.title)].filter(x=>latin(x)&&x.length<60&&!seen.has(flat(x))&&seen.add(flat(x))).slice(0,(nicknames[name]||[]).length+4);
  if(d.belongs_to_collection)group('c'+d.belongs_to_collection.id,d.belongs_to_collection.name.replace(/ Collection$/,''),out.length);
  if(!tv)for(const c of d.production_companies)group('s'+c.id,c.name,out.length);
  for(const w of (tv?d.keywords.results:d.keywords.keywords))words[w.id]=[...(words[w.id]||[]),out.length];
  out.push({id:`tmdb-${tv?'tv':'movie'}-${d.id}`,...(s?{legacyId:s.legacyId}:{}),name,type:tv?'TV':'Movie',year,genres,moods:uniq([...(s?s.moods.filter(m=>m!=='Funny'||genres.includes('Comedy')):[]),...moodsFor(genres)]),minutes,
    about:d.overview.length>230?d.overview.slice(0,230).replace(/\s+\S*$/,'')+'…':d.overview,...(seasons.length?{seasons,...(/^(Ended|Canceled)$/.test(d.status)?{ended:true}:{})}:{}),...(trailers[k]?{trailer:trailers[k]}:{}),cert:cert||'',score:+d.vote_average.toFixed(1),votes:d.vote_count,poster:d.poster_path,...(m?.image?{posterAlt:m.image.medium}:{}),
    on,...(Object.keys(L).length?{pages:L}:{}),...(aka.length?{aka}:{}),
    actors:uniq((tv?d.aggregate_credits?.cast||[]:d.credits.cast).map(c=>c.name)).slice(0,10),directors:by(/^(Co-)?Director$/).slice(0,8),producers:uniq([...(d.created_by||[]).map(c=>c.name),...by(/^(Executive |Co-)?Producer$/)]).slice(0,5)})}
// Things people search for that aren't one title: film series, studios, and our own sets (data/sets.json)
const at=x=>{const i=out.findIndex(t=>t.name+' '+t.year===x);if(i<0)problems.push('set: no '+x);return i};
const listed=[...sets.map(s=>({name:s.name,aka:s.aka,...(s.order?{order:s.order}:{}),of:s.movies?s.movies.map(at).filter(i=>i>=0):s.keyword?words[s.keyword]||[]:s.collections.flatMap(c=>groups['c'+c]?.of||[])})),
  ...Object.entries(groups).filter(([k,g])=>g.of.length>=(k[0]==='c'?2:5)&&!sets.some(s=>s.collections?.length===1&&k==='c'+s.collections[0])).map(([k,g])=>({name:g.name,...(k[0]==='s'?{order:'votes'}:{}),of:g.of}))].filter((g,i,l)=>g.of.length>1&&l.findIndex(h=>h.of.length===g.of.length&&h.of.every(x=>g.of.includes(x)))===i);
fs.mkdirSync('src/data',{recursive:true});
// A bad day at the source must not empty the app: refuse a list that suddenly shrank. FORCE=1 writes it anyway.
const before=fs.existsSync('src/data/catalog.json')?JSON.parse(fs.readFileSync('src/data/catalog.json')).titles:[];
const has=(t,c,i)=>t.on?(t.on[c]||'|').split('|')[0].split(',').includes(String(i)):c==='US'&&t.subs.includes(SERVICES[i].name);
const shrank=[['titles',x=>1],...COUNTRIES.flatMap(c=>SERVICES.flatMap((s,i)=>s.in.includes(c)?[[c+' '+s.name,x=>has(x,c,i)]]:[]))].map(([n,f])=>[n,before.filter(f).length,out.filter(f).length]).filter(([,a,b])=>b<a*(a>400?.9:.75)&&a-b>3);
if(shrank.length&&!process.env.FORCE){console.error('Not written, too many lost: '+shrank.map(([n,a,b])=>`${n} ${a} -> ${b}`).join(', '));process.exit(1)}
fs.writeFileSync('src/data/catalog.json','{"checked":"'+new Date().toISOString().slice(0,10)+'","shops":'+JSON.stringify(shops)+',"groups":[\n'+listed.map(g=>JSON.stringify(g)).join(',\n')+'\n],"titles":[\n'+out.map(x=>JSON.stringify(x)).join(',\n')+'\n]}\n');
const n=f=>out.filter(f).length;
console.log(out.length,'titles',n(x=>x.type==='Movie'),'movies',n(x=>x.type==='TV'),'TV;',Math.round(fs.statSync('src/data/catalog.json').size/1024)+'KB; with a title link',n(x=>x.pages),'; groups',listed.length);
for(const c of COUNTRIES)console.log(' ',c,n(x=>x.on[c]&&x.on[c][0]!=='|'),SERVICES.flatMap((s,i)=>s.in.includes(c)?[s.name+' '+n(x=>has(x,c,i))]:[]).join(', '));
console.log(uniq(out.flatMap(x=>x.genres)).sort().map(g=>g+' '+n(x=>x.genres.includes(g))).join(', '));
console.log(problems.join('\n'));
