import test from 'node:test';
import assert from 'node:assert/strict';
import {withEleven, install, fakeCalls} from './fakes.mjs';
install();
const {default: server, Memory} = await import('../server/index.js');
const {merge} = await import('../server/memory.js');

const e = {...withEleven, MEMORY: fakeCalls(Memory)};
const post = (path, body, cookie) => server.fetch(new Request('https://chief.test/api/' + path, {method: 'POST', headers: {...(cookie && {cookie})}, body: JSON.stringify(body)}), e);
const cookie = (await post('login', {code: withEleven.ACCESS_CODE})).headers.get('set-cookie').split(';')[0];
const ask = async body => { const r = await post('memory', body, cookie); return {status: r.status, ...await r.json()}; };
const cat = {text: 'عنده قطوة', at: 1}, work = {text: 'Works at a bank', at: 2};

test('closed without the access code, and to anyone who guesses', async () => {
  assert.equal((await post('memory', {kind: 'start', notes: [cat]})).status, 401);
  assert.equal((await ask({kind: 'sync', id: 'f'.repeat(32), notes: []})).code, 'gone');
  assert.equal((await ask({kind: 'sync', id: '../x'})).code, 'invalid');
  assert.equal((await ask({kind: 'start', notes: [{text: 'x'.repeat(400), at: 1}]})).code, 'invalid');
  for (const code of ['', '12345', '123456', null]) assert.equal((await ask({kind: 'join', code})).code, 'wrong_code');
});

test('a second device joins with a code that works once', async () => {
  const {id} = await ask({kind: 'start', notes: [cat], talk: [{role: 'user', content: 'هلا'}], talkAt: 5});
  assert.match(id, /^[a-f0-9]{32}$/);
  const {code} = await ask({kind: 'code', id}); assert.match(code, /^\d{6}$/);
  assert.equal((await ask({kind: 'join', code})).id, id); assert.equal((await ask({kind: 'join', code})).code, 'wrong_code');
  const there = await ask({kind: 'sync', id, notes: [work], talk: [], talkAt: 0, last: 9});
  assert.deepEqual(there.notes, [cat, work]); assert.equal(there.talk[0].content, 'هلا'); assert.equal(there.last, 9);
  // Erased on one, it is gone from both, even when the other still sends it.
  await ask({kind: 'sync', id, notes: [work], gone: ['1|عنده قطوة']});
  assert.deepEqual((await ask({kind: 'sync', id, notes: [cat, work]})).notes, [work]);
  assert.equal((await ask({kind: 'erase', id})).ok, true); assert.equal((await ask({kind: 'sync', id, notes: [cat]})).code, 'gone'); assert.equal((await ask({kind: 'code', id})).code, 'gone');
});

test('a code runs out after ten minutes', async () => {
  const {id} = await ask({kind: 'start'}), {code} = await ask({kind: 'code', id}), now = Date.now;
  Date.now = () => now() + 11*60e3; try { assert.equal((await ask({kind: 'join', code})).code, 'wrong_code'); } finally { Date.now = now; }
});

test('the later talk and the later words win, and calls are put together', () => {
  const a = {talk: [{role: 'user', content: 'a'}], talkAt: 10, own: {words: 'x', fixes: '', at: 3}, calls: [{at: 1, from: 'you', how: 'answered', long: '00:10'}]};
  const b = {talk: [{role: 'user', content: 'b'}], talkAt: 9, own: {words: 'y', fixes: '', at: 4}, calls: [{at: 2, from: 'him', how: 'missed', long: ''}]};
  const m = merge(merge({}, a), b);
  assert.equal(m.talk[0].content, 'a'); assert.equal(m.own.words, 'y'); assert.deepEqual(m.calls.map(c => c.at), [1, 2]);
  assert.deepEqual(merge(m, {talk: [], talkAt: 11}).talk, [], 'clearing the conversation clears it everywhere');
});

test('his face is told in a word or three', async () => {
  const {feel} = {feel: async text => (await post('feel', {text}, cookie)).json()};
  assert.deepEqual(await feel('طاح أخوي'), {mood: 'soft'}); assert.equal((await post('feel', {text: ''}, cookie)).status, 400); assert.equal((await post('feel', {text: 'x'})).status, 401);
});

test('a code from Noura’s memory never opens Chief’s, nor his hers', async () => {
  const hers = async body => { const r = await post('memory?self=noura', body, cookie); return {status: r.status, ...await r.json()}; };
  const {id} = await hers({kind: 'start', notes: [cat]}), his = await ask({kind: 'start', notes: [work]});
  assert.equal((await ask({kind: 'sync', id, notes: []})).code, 'gone'); assert.equal((await hers({kind: 'sync', id: his.id, notes: []})).code, 'gone');
  const {code} = await hers({kind: 'code', id}); assert.equal((await ask({kind: 'join', code})).code, 'wrong_code'); assert.equal((await hers({kind: 'join', code})).id, id);
});
