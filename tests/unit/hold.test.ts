import {expect, it} from 'vitest';
import {hold, type Lost} from '../../src/data/make';
const titles = [{id: 'tmdb-movie-1', on: {CA: '3,7||1|='}}, {id: 'tmdb-movie-2', on: {CA: '7|||'}}, {id: 'tmdb-movie-3', on: {CA: '3|||'}}], base = new Map(titles.map(t => [t.id.slice(5), t.on])), lost: Lost = {key: 'CA AMC+', country: 'CA', service: 7, now: 80};
it('a service that suddenly shrank keeps what it had; everything else moves', () => {
  const on = {'movie-1': {CA: '3||2|=', US: '1|||'}, 'movie-2': {}, 'movie-3': {CA: '|||'}}; expect(hold([lost], titles, on, base)).toEqual({'CA AMC+': 80});
  expect(on).toEqual({'movie-1': {CA: '3,7||2|=', US: '1|||'}, 'movie-2': {CA: '7|||'}, 'movie-3': {CA: '|||'}});
});
it('a week later and still that small: believed. Not when it fell again', () => {
  const on = {'movie-2': {}}; expect(hold([{...lost, now: 78}], titles, on, base, {'CA AMC+': 80})).toEqual({}); expect(on).toEqual({'movie-2': {}}); expect(hold([{...lost, now: 20}], titles, on, base, {'CA AMC+': 80})).toEqual({'CA AMC+': 20});
});
it('many at once: nothing changes', () => expect(hold([1, 2, 3, 4].map(service => ({...lost, key: 'k' + service, service})), titles, {}, base)).toBeNull());
