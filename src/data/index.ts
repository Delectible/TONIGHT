import raw from './catalog.json';
import {regions} from './make';
import type {Group} from '../core/types';
export {elsewhere} from './make';

export const region = regions(raw as never);
export const {titles: TITLES, byId} = region('US');
export const GROUPS: Group[] = (raw.groups as {name: string; aka?: string[]; order?: string; of: number[]}[]).map(g => ({name: g.name, aka: g.aka ?? [], byVotes: g.order === 'votes', ids: g.of.map(i => TITLES[i].id)}));
export const CHECKED = new Date(raw.checked + 'T12:00:00').toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
