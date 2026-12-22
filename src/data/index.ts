import raw from './catalog.json';
import type {Title} from '../core/types';
export const TITLES = raw.titles as unknown as Title[];
export const byId = new Map(TITLES.map(t => [t.id, t]));
export const CHECKED = new Date(raw.checked + 'T12:00:00').toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
