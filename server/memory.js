// One memory on every device, for those who turn it on. Each memory is a Durable Object under a long random name
// that only your own devices know: the access code alone doesn't open it, since you may have shared that. Another
// device joins with a six-digit code that works once, for ten minutes.
import {fineLife} from './life.js';
const DAY = 24*3600e3, JOIN_MS = 10*60e3, KEEP_MS = 365*DAY;
const NOTES = 60, GONE = 200, TALK = 60, CALLS = 30, MOST = 600_000;
const ID = /^[a-f0-9]{32}$/;
const text = (s, most) => typeof s === 'string' && s.length <= most, time = n => Number.isFinite(n) && n >= 0;
const list = (a, most, fine) => a === undefined || Array.isArray(a) && a.length <= most && a.every(x => x && fine(x));
export const noteKey = n => `${n.at}|${n.text}`;

export function fine({life, notes, gone, talk, talkAt = 0, own, calls, last = 0} = {}) {
  return (life == null || fineLife(life)) && list(notes, 80, n => text(n.text, 300) && n.text && time(n.at)) && list(gone, 400, k => text(k, 330)) && list(talk, 80, m => ['user', 'assistant'].includes(m.role) && text(m.content, 12000))
    && list(calls, 60, c => time(c.at) && text(c.how, 12) && text(c.from, 4) && text(c.long ?? '', 9)) && time(talkAt) && time(last) && (own === undefined || own && text(own.words, 4000) && text(own.fixes, 4000) && time(own.at));
}
// Notes from both sides are kept, except those erased on either. For the talk itself the later one wins.
export function merge(old, sent) {
  const gone = [...new Set([...old.gone ?? [], ...sent.gone ?? []])].slice(-GONE), out = new Set(gone);
  const union = (a = [], b = [], key, most) => [...new Map([...a, ...b].map(x => [key(x), x])).values()].sort((x, y) => x.at - y.at).slice(-most);
  const notes = union(old.notes, sent.notes?.map(({text, at}) => ({text, at})), noteKey, 1000).filter(n => !out.has(noteKey(n))).slice(-NOTES);
  const later = (sent.talkAt ?? 0) >= (old.talkAt ?? 0) && sent.talk, own = !old.own || sent.own?.at > old.own.at ? sent.own ?? old.own : old.own;
  return {notes, gone, own, life: (sent.life?.made ?? 0) >= (old.life?.made ?? 0) ? sent.life ?? old.life : old.life, talk: later ? sent.talk.slice(-TALK).map(({role, content}) => ({role, content})) : old.talk ?? [], talkAt: later ? sent.talkAt ?? 0 : old.talkAt ?? 0,
    calls: union(old.calls, sent.calls?.map(({at, from, how, long}) => ({at, from, how, long})), c => c.at, CALLS), last: Math.max(old.last ?? 0, sent.last ?? 0)};
}

export class Memory {
  constructor(state) { this.storage = state.storage; }
  async fetch(request) {
    const {kind, ...sent} = await request.json(), {storage} = this;
    // Under a six-digit name it only points to a memory, once.
    if (kind === 'point') { await storage.put('to', {id: sent.id, until: Date.now() + JOIN_MS}); await storage.setAlarm(Date.now() + JOIN_MS); return Response.json({ok: true}); }
    if (kind === 'follow') { const to = await storage.get('to'); await storage.deleteAlarm(); await storage.deleteAll(); return Response.json({id: to && to.until > Date.now() ? to.id : null}); }
    if (kind === 'erase') { await storage.deleteAlarm(); await storage.deleteAll(); return Response.json({ok: true}); }
    if (kind === 'start') await storage.put('kept', {});
    const kept = await storage.get('kept');
    if (!kept) return Response.json({code: 'gone'}, {status: 404});
    if (kind === 'there') return Response.json({ok: true});
    const now = merge(kept, sent);
    while (JSON.stringify(now).length > MOST) now.talk = now.talk.slice(2);
    await storage.put('kept', now); await storage.setAlarm(Date.now() + KEEP_MS);
    return Response.json(now);
  }
  // A code nobody used, or a memory nobody opened for a year.
  async alarm() { await this.storage.deleteAll(); }
}

// POST /api/memory {kind: start | sync | code | join | erase, id, code, ...}. `slow` says whether joining was tried too often.
export async function memory(request, env, slow) {
  const no = (code, status) => Response.json({code}, {status, headers: {'cache-control': 'no-store'}});
  if (!env.MEMORY) return no('not_set_up', 503);
  const {kind, id, code, ...sent} = await request.json(), // Noura's memories have names of their own, so a code from one never opens the other.
    own = new URL(request.url).searchParams.get('self') === 'noura' ? 'noura:' : '',
    ask = (name, body) => env.MEMORY.get(env.MEMORY.idFromName(own + name)).fetch('https://memory', {method: 'POST', body: JSON.stringify(body)});
  if (kind === 'join') {
    if (await slow()) return no('rate_limited', 429);
    if (!/^\d{6}$/.test(code)) return no('wrong_code', 400);
    const {id} = await (await ask('join:' + code, {kind: 'follow'})).json();
    return id ? Response.json({id}) : no('wrong_code', 404);
  }
  if (!fine(sent)) return no('invalid', 400);
  if (kind === 'start') {
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    return Response.json({id, ...await (await ask('of:' + id, {kind, ...sent})).json()});
  }
  if (!ID.test(id)) return no('invalid', 400);
  if (kind === 'code') {
    if (!(await ask('of:' + id, {kind: 'there'})).ok) return no('gone', 404);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
    await ask('join:' + code, {kind: 'point', id});
    return Response.json({code});
  }
  return ['sync', 'erase'].includes(kind) ? ask('of:' + id, {kind, ...sent}) : no('invalid', 400);
}
