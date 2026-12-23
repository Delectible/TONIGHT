// site/list.json: the title list for the server, without what only the page shows. Wrangler runs this before every start and deploy.
import fs from 'node:fs';
const {shops, titles} = JSON.parse(fs.readFileSync('src/data/catalog.json'));
fs.writeFileSync('site/list.json', JSON.stringify({shops, titles: titles.map(({id, name, type, year, genres, moods, minutes, cert, score, votes, directors, on}) => ({id, name, type, year, genres, moods, minutes, cert, score, votes, directors, actors: [], producers: [], on}))}));
