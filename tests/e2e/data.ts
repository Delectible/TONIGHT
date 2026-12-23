// The title list as the page has it, per country.
import fs from 'node:fs';
import {elsewhere, regions} from '../../src/data/make';
export const region = regions(JSON.parse(fs.readFileSync('src/data/catalog.json', 'utf8')));
export const DATA = region('US').titles;
export {elsewhere};
