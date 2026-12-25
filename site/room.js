// One room = one Durable Object: every tap on either phone goes through here, one at a time. Rules: src/core/room.ts.
import {DurableObject} from 'cloudflare:workers';
import {base, theList} from './list.js';
import {freshen, regions} from '../src/data/make.ts';
import * as rules from '../src/core/room.ts';

let made; // The list per country, for as long as this server runs.
/** Only titles every phone knows: new ones since the release stay out of it. */
const listOf = async env => { const news = await theList(env).news(), key = news?.checked ?? ''; if (made?.key !== key) made = {key, region: regions(freshen(base(), news && {...news, added: []}))}; return made.region; };
// A pair nobody used for two months is forgotten.
const DAY = 86_400_000, PAIR = 60 * DAY;
export class Room extends DurableObject {
  async run(action, body, key) {
    try {
      const region = this.region ??= await listOf(this.env), {byId} = region('US');
      let room = await this.ctx.storage.get('room'), who;
      if (action === 'open') {
        if (room) throw new rules.Refused(409, 'Try again.');
        room = rules.open(key, body.services, rules.brings(body, byId), body.country, body.rent, body.apart); who = 0;
        await this.ctx.storage.setAlarm(Date.now() + DAY);
      } else {
        if (!room) throw new rules.Refused(404, 'This link has run out. They last a day.');
        const {titles} = region(room.country ?? 'US');
        if (action === 'join') { rules.join(room, key, rules.brings(body, byId)); who = 1; }
        else who = rules.seat(room, key);
        if (action === 'answer') rules.answer(room, who, rules.prefsFrom(body.prefs, byId), titles, Date.now());
        if (action === 'vote') rules.vote(room, who, body.round, body.id, body.vote);
        if (action === 'more') rules.more(room, body.round, titles, Date.now());
        if (action === 'choose') rules.choose(room, body.round, titles, Date.now());
        if (action === 'split') rules.split(room, body.round, titles, Date.now());
        if (action === 'near') rules.near(room, titles, Date.now());
        if (action === 'keep') rules.keep(room, who);
        if (action === 'part') rules.part(room);
        if (action === 'again') { rules.again(room, who, rules.brings(body, byId), body.services, body.country, body.rent, body.apart); who = rules.seat(room, key); }
        if (action === 'leave') rules.leave(room);
        if (['part', 'again', 'leave'].includes(action)) await this.ctx.storage.setAlarm(Date.now() + (room.asleep && !room.ended ? PAIR : DAY));
      }
      if (action !== 'look') await this.ctx.storage.put('room', room);
      return {status: 200, body: rules.view(room, who)};
    } catch (e) {
      if (e instanceof rules.Refused) return {status: e.status, body: {error: e.message}};
      throw e;
    }
  }
  /** A day after it began, an evening is gone; two who are paired keep only that. */
  async alarm() {
    const room = await this.ctx.storage.get('room');
    if (room && rules.paired(room) && !room.asleep) { rules.rest(room); await this.ctx.storage.put('room', room); await this.ctx.storage.setAlarm(Date.now() + PAIR); }
    else await this.ctx.storage.deleteAll();
  }
}

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
/** Long enough that nobody finds a room by trying. */
const code = () => [...crypto.getRandomValues(new Uint8Array(40))].filter(b => b < 248).slice(0, 12).map(b => LETTERS[b % 31]).join('');
const json = (status, body) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});
const ACTIONS = ['join', 'answer', 'vote', 'more', 'choose', 'split', 'leave', 'near', 'keep', 'part', 'again'];

/** POST /api/rooms opens one; GET /api/rooms/<code> looks; POST /api/rooms/<code>/<action> acts. The phone's key is in Authorization. */
export async function api(request, env) {
  const [, , , id, action, extra] = new URL(request.url).pathname.split('/'), look = request.method === 'GET';
  const {success} = await env.LIMIT.limit({key: request.headers.get('CF-Connecting-IP') ?? 'local'});
  if (!success) return json(429, {error: 'Too many tries from this network. Wait a minute.'});
  if (extra !== undefined || (id && !/^[a-z2-9]{10,12}$/.test(id)) || (look ? !id || action : request.method !== 'POST' || (id ? !ACTIONS.includes(action) : action))) return json(404, {error: 'Not found.'});
  let body = {};
  if (!look) {
    // JSON only: a form on another site can't send that.
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json(415, {error: 'JSON only.'});
    const text = await request.text(); if (text.length > 100_000) return json(413, {error: 'Too much.'});
    try { body = JSON.parse(text) ?? {}; } catch { return json(400, {error: 'Bad request.'}); }
  }
  const room = id ?? code(), key = !id || action === 'join' ? crypto.randomUUID() : (request.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const answer = await env.ROOMS.get(env.ROOMS.idFromName(room)).run(id ? action ?? 'look' : 'open', body, key);
  return json(answer.status, answer.status === 200 && (!id || action === 'join') ? {...answer.body, code: room, key} : answer.body);
}
