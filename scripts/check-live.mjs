// Loads the head of every poster and reports any that don't answer. Usage: node scripts/check-live.mjs
import fs from 'node:fs';const t=JSON.parse(fs.readFileSync('src/data/catalog.json')).titles;let i=0,ok=0;const bad=[];
await Promise.all(Array.from({length:12},async()=>{while(i<t.length){const x=t[i++];const r=await fetch('https://image.tmdb.org/t/p/w500'+x.poster,{method:'HEAD'}).catch(e=>({status:String(e)}));r.status===200?ok++:bad.push(x.name+' '+r.status)}}));
console.log(ok,'of',t.length,'posters answer',bad.slice(0,20));
