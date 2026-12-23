// What the server needs of the title list: the list as text, the way it's sent to phones, and which titles are in it.
// Runs before every hosted build (npm run build) and every wrangler start.
import fs from 'node:fs';
const list = JSON.parse(fs.readFileSync('src/data/catalog.json'));
fs.writeFileSync('site/list.txt', JSON.stringify(list));
fs.writeFileSync('site/ids.txt', ',' + list.titles.map(t => t.id.replace('tmdb-', '')).join() + ',');
