// Turns TMDB's answer about one title into ours. Used by the list builder (scripts/) and by the server for titles outside the list (site/).
import SERVICES from './services.json' with {type: 'json'};
import STORY from './story.json' with {type: 'json'};
const WORD=new Map(Object.values(STORY).flatMap((l,i)=>l.map(w=>[w,i])));
export {SERVICES};
export const COUNTRIES=['US','AU','GB','CA','NZ','IE'],uniq=a=>[...new Set(a)];
/** Everything about a title in one question. */
export const ASK={movie:'credits,alternative_titles,release_dates,external_ids,keywords,videos,watch/providers',tv:'aggregate_credits,alternative_titles,content_ratings,external_ids,keywords,videos,watch/providers'};
const serviceIn=(id,c)=>SERVICES.findIndex(s=>s.ids.includes(id)&&s.in.includes(c));
const G={28:'Action',12:'Adventure',16:'Animation',35:'Comedy',80:'Crime',99:'Documentary',18:'Drama',10751:'Family',14:'Fantasy',36:'History',27:'Horror',10402:'Musical',9648:'Mystery',10749:'Romance',878:'Sci-Fi',53:'Thriller',10759:'Action',10762:'Family',10764:'Reality',10752:'War',37:'Western'};
const MG={'Science-Fiction':'Sci-Fi',Action:'Action',Adventure:'Adventure',Comedy:'Comedy',Crime:'Crime',Drama:'Drama',Family:'Family',Fantasy:'Fantasy',History:'History',Horror:'Horror',Music:'Musical',Mystery:'Mystery',Romance:'Romance',Sports:'Sports',Thriller:'Thriller',War:'War',Western:'Western'};
const HOST={'tv.apple.com':'Apple TV','www.netflix.com':'Netflix','www.hulu.com':'Hulu','www.disneyplus.com':'Disney+','www.peacocktv.com':'Peacock','www.paramountplus.com':'Paramount+','www.hbomax.com':'HBO Max','play.hbomax.com':'HBO Max'};
function moodsFor(g){const h=x=>g.includes(x),dark=h('Horror')||h('Thriller')||h('Crime');return uniq([
  h('Comedy')&&'Funny',(h('Family')||h('Animation')||h('Romance')||h('Musical')||(h('Comedy')&&!h('Action')))&&!dark&&'Relaxed',
  (dark||h('Mystery')||h('War'))&&'Suspenseful',(h('Action')||h('Adventure')||h('Sports')||h('Western'))&&'Exciting',
  (h('Mystery')||h('Documentary')||h('History')||(h('Sci-Fi')&&h('Drama')))&&'Clever'].filter(Boolean))}
/** Its trailers on YouTube, best first: official, English, not an anniversary or fan cut. */
export const trailersOf=d=>(d.videos?.results||[]).filter(v=>v.site==='YouTube'&&v.iso_639_1==='en'&&/^[\w-]{11}$/.test(v.key)&&(v.type==='Trailer'||v.type==='Teaser'))
  .map(v=>({...v,rank:(v.type==='Trailer'?0:4)+(v.official?0:2)+(/official.*trailer/i.test(v.name)?0:1)+(/anniversary|re-?release|recut|honest|fan|4k|imax|dub|sign language|described/i.test(v.name)?3:0)})).sort((a,b)=>a.rank-b.rank||a.published_at.localeCompare(b.published_at)).map(v=>v.key);
/** Per country "subs|free elsewhere|rent|buy": numbers into SERVICES and into the list of shops. */
export function offers(results,shopNo){  const on={};for(const c of COUNTRIES){const o=results?.[c];if(!o)continue;const all=key=>o[key]||[],inc=[...all('flatrate'),...all('free'),...all('ads')];
    const subs=uniq(inc.map(p=>serviceIn(p.provider_id,c)).filter(i=>i>=0)),names=l=>uniq(l.map(p=>p.provider_name)).slice(0,5).map(shopNo);
    const free=names([...all('free'),...all('ads')].filter(p=>serviceIn(p.provider_id,c)<0)).slice(0,3),rent=names(all('rent')).join(),buy=names(all('buy')).join();
    if(subs.length||free.length||rent||buy)on[c]=[subs.join(),free.join(),rent,buy===rent?'=':buy].join('|')}
  return on}
/** Seasons and how many episodes of each are out (no specials, nothing still to come), and whether that's all there'll be. */
export function seasonsOf(d){const last=d.last_episode_to_air,seasons=last?d.seasons.filter(x=>x.season_number>0&&x.season_number<=last.season_number&&x.episode_count).sort((a,b)=>a.season_number-b.season_number).map(x=>[x.season_number,x.season_number===last.season_number?Math.min(x.episode_count,last.episode_number):x.episode_count]):[];
  return seasons.length?{seasons,...(/^(Ended|Canceled)$/.test(d.status)?{ended:true}:{})}:{}}
/** `k` is "movie/123" or "tv/123". Null when something the cards need is missing, unless `loose`. */
export function toTitle(k,d,{shopNo,seed:s,maze:m,pages,trailer,nicknames=[],loose}){
  const tv=k.startsWith('tv'),name=tv?d.name:d.title,year=+(tv?d.first_air_date:d.release_date||'').slice(0,4);
  const on=offers(d['watch/providers']?.results,shopNo);
  const genres=uniq([...d.genres.filter(g=>g.id!==10765).map(g=>G[g.id]).filter(Boolean),...(m?m.genres.map(g=>MG[g]).filter(Boolean):[]),
    ...((tv?d.keywords.results:d.keywords.keywords).some(w=>/^(sports?|american football|basketball|baseball|boxing|football \(soccer\)|soccer|ice hockey|motorsport|rock climbing|sports documentary)$/i.test(w.name))?['Sports']:[])]);
  if(tv&&!m&&d.genres.some(g=>g.id===10765))genres.push('Fantasy','Sci-Fi');
  const minutes=tv?(m?.averageRuntime||m?.runtime||d.episode_run_time?.[0]||d.last_episode_to_air?.runtime||0):d.runtime;
  if(!d.poster_path||!minutes||!genres.length||!d.overview||!year){if(!loose||!d.poster_path||!year)return null}
  const crew=tv?(d.aggregate_credits?.crew||[]).map(c=>({name:c.name,jobs:c.jobs.map(j=>j.job),n:c.total_episode_count})).sort((a,b)=>b.n-a.n):d.credits.crew.map(c=>({name:c.name,jobs:[c.job]}));
  const by=re=>uniq(crew.filter(c=>c.jobs.some(j=>re.test(j))).map(c=>c.name));
  const cert=tv?d.content_ratings?.results?.find(r=>r.iso_3166_1==='US')?.rating:d.release_dates?.results?.find(r=>r.iso_3166_1==='US')?.release_dates.map(r=>r.certification).find(Boolean);
  const L={...pages};try{const h=HOST[new URL(m.officialSite).host];if(h&&new URL(m.officialSite).pathname.length>3)L[h]??=m.officialSite}catch{}
  const words=uniq((tv?d.keywords.results:d.keywords.keywords).flatMap(w=>WORD.get(w.name)??[]));
  const latin=x=>x&&/^[\u0000-\u024f\u2010-\u2026]+$/.test(x),flat=x=>x.toLowerCase().replace(/[^a-z0-9]/g,''),alt=d.alternative_titles?.titles||d.alternative_titles?.results||[];
  const seen=new Set([flat(name)]),aka=[...(nicknames),d.original_title||d.original_name,...alt.filter(a=>COUNTRIES.includes(a.iso_3166_1)).map(a=>a.title)].filter(x=>latin(x)&&x.length<60&&!seen.has(flat(x))&&seen.add(flat(x))).slice(0,(nicknames).length+4);
  return {id:`tmdb-${tv?'tv':'movie'}-${d.id}`,...(s?{legacyId:s.legacyId}:{}),name,type:tv?'TV':'Movie',year,genres,moods:uniq([...(s?s.moods.filter(m=>m!=='Funny'||genres.includes('Comedy')):[]),...moodsFor(genres)]),minutes,
    about:d.overview.length>230?d.overview.slice(0,230).replace(/\s+\S*$/,'')+'…':d.overview,...(tv?seasonsOf(d):{}),...(trailer?{trailer}:{}),...(words.length?{words}:{}),cert:cert||'',score:+d.vote_average.toFixed(1),votes:d.vote_count,poster:d.poster_path,...(m?.image?{posterAlt:m.image.medium}:{}),
    on,...(Object.keys(L).length?{pages:L}:{}),...(aka.length?{aka}:{}),
    actors:uniq((tv?d.aggregate_credits?.cast||[]:d.credits.cast).map(c=>c.name)).slice(0,10),directors:by(/^(Co-)?Director$/).slice(0,8),producers:uniq([...(d.created_by||[]).map(c=>c.name),...by(/^(Executive |Co-)?Producer$/)]).slice(0,5)}}
/** The day a movie first opened in cinemas there: everywhere (3) before a few cinemas (2). A re-release doesn't count as new. */
export function opensIn(d,c){const l=(d.release_dates?.results?.find(r=>r.iso_3166_1===c)?.release_dates||[]),first=type=>l.filter(r=>r.type===type).map(r=>r.release_date.slice(0,10)).sort()[0];return first(3)??first(2)}
