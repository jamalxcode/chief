import test from 'node:test';
import assert from 'node:assert/strict';
import {env, withEleven, install} from './fakes.mjs';
import {persona, situation, TOPICS} from '../public/js/persona.js';
import {NOURA, OPENERS} from '../public/js/noura.js';
import {OPENERS as HIS, MOMENTS} from '../public/js/openers.js';
import {EXPRESSIONS} from '../public/js/face.js';
const seen = install();
const {default: server} = await import('../server/index.js');
const call = (path, body, {e = env, cookie} = {}) => server.fetch(new Request('https://chief.test' + path, {method: body ? 'POST' : 'GET', headers: {...(cookie && {cookie})}, body: body && JSON.stringify(body)}), e);
const enter = async () => (await call('/api/login', {code: env.ACCESS_CODE})).headers.get('set-cookie').split(';')[0];
const hi = {messages: [{role: 'user', content: 'hi'}], timeZone: 'Asia/Kuwait'};

test('she has her own story, and none of his', () => {
  const hers = persona({site: true, self: NOURA}), his = persona({site: true});
  assert.match(hers, /^You are Noura Labib/); assert.match(hers, /no employer, no degree and no certificate/); assert.match(hers, /never let anyone go on thinking you are human/);
  for (const word of [/Qadsia/, /Sherif/, /grandfather/, /مشمشة/, /undefined/, /\$\{/]) assert.doesNotMatch(hers, word);
  assert.match(his, /^You are Chief/); assert.doesNotMatch(his, /Noura|undefined/);
  // What they share stays shared.
  for (const part of ['How to talk:', 'Your face and voice:', 'Your memory:', '[ignore]', 'Looking things up:']) assert.ok(hers.includes(part) && his.includes(part), part);
});

test('her moments hold nothing of his life, whatever the page sends', () => {
  const life = {date: '2026-12-28', today: ['مشمشة slept.'], stories: [], football: 'Qadsia lost'};
  for (const place of ['diwaniya', 'car', 'cafe', 'balcony']) for (const more of [{greet: true}, {nudge: true, topic: 'interview'}, {phone: 'back'}, {phone: 'dialled', opening: 'ready'}, {parting: true}]) {
    const said = situation({self: NOURA, life, place, timeZone: 'Asia/Kuwait', ...more});
    assert.doesNotMatch(said, /مشمشة|Qadsia|undefined|prayers|أصلي|fish/); assert.match(said, /backdrop/);
  }
  assert.match(situation({self: NOURA, nudge: true, topic: 'interview'}), /interview question/);
  assert.doesNotMatch(situation({nudge: true, topic: 'interview'}), /interview question/); assert.ok(TOPICS.day);
});

test('her first reactions cover the same moments, in a woman’s words', () => {
  for (const language of ['ar', 'en']) assert.deepEqual(Object.keys(OPENERS[language]).sort(), Object.keys(HIS[language]).sort());
  for (const kind of Object.keys(MOMENTS)) assert.ok(Object.hasOwn(EXPRESSIONS, MOMENTS[kind].mood));
  assert.doesNotMatch(JSON.stringify(OPENERS), /حاس فيك/);
});

test('the server answers as whoever is asked for, and as Chief otherwise', async () => {
  const cookie = await enter(), last = () => seen.claude.at(-1).body;
  await (await call('/api/chat?self=noura', hi, {cookie})).text(); assert.match(last().system[0].text, /^You are Noura/); assert.match(last().system[1].text, /backdrop/);
  for (const path of ['/api/chat', '/api/chat?self=chief', '/api/chat?self=constructor']) { await (await call(path, hi, {cookie})).text(); assert.match(last().system[0].text, /^You are Chief/); }
  assert.equal((await call('/api/chat?self=noura', hi)).status, 401);
});

test('she speaks in her own voice, on both services', async () => {
  const cookie = await enter(), e = {...withEleven, ELEVENLABS_VOICE_ID: 'his-own'};
  assert.equal((await (await call('/api/config?self=noura', null, {e})).json()).voiceId, 'KxMRrXEjbJ6kZ93yT3fq');
  await call('/api/speak?self=noura', {text: 'هلا', way: 'low'}, {e, cookie});
  assert.match(seen.eleven.at(-1).url, /KxMRrXEjbJ6kZ93yT3fq/); assert.match(seen.eleven.at(-1).body.text, /^\[lowering her voice/); assert.equal(seen.eleven.at(-1).body.model_id, 'eleven_v4_turbo');
  await call('/api/speak', {text: 'هلا', way: 'low'}, {e, cookie});
  assert.match(seen.eleven.at(-1).url, /his-own/); assert.match(seen.eleven.at(-1).body.text, /^\[lowering his voice/);
  // The first sentence goes along with the words.
  await (await call('/api/chat?self=noura', {...hi, say: {voice: 'elevenlabs', fixes: []}}, {e, cookie})).text(); assert.match(seen.eleven.at(-1).url, /KxMRrXEjbJ6kZ93yT3fq/);
  // Never a man's voice when hers fails.
  await call('/api/speak?self=noura', {text: 'هلا'}, {e: {...env, AZURE_VOICE_AR: 'ar-KW-FahedNeural'}, cookie}); assert.match(String(seen.azure.at(-1).body), /ar-KW-NouraNeural/);
});

test('those who sort what is said know her name', async () => {
  const cookie = await enter();
  await call('/api/open?self=noura', {text: 'ترقيت!'}, {cookie}); assert.match(seen.claude.at(-1).body.system, /the other, Noura[^]*something she said/); assert.doesNotMatch(seen.claude.at(-1).body.system, /\bhim\b|Chief/);
  await call('/api/whose?self=noura', {text: 'نورة شلونج'}, {cookie}); assert.match(seen.claude.at(-1).body.system, /نورة شلونج/); assert.doesNotMatch(seen.claude.at(-1).body.system, /Chief|چيف|شريف|\bhis name/i);
  await call('/api/whose', {text: 'چيف شلونك'}, {cookie}); assert.match(seen.claude.at(-1).body.system, /friend called Chief \(چيف\), also Sherif/);
});

test('her page is his page with her name on it, and calls while it is closed stay off', async () => {
  const {readFile} = await import('node:fs/promises'), file = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const e = {...env, CALLS: {}, ASSETS: {fetch: async () => new Response(file)}}, page = await (await call('/noura', null, {e})).text();
  assert.match(page, /<html data-self="noura"/); assert.match(page, /<title>Noura</); assert.match(page, /noura\.webmanifest/); assert.match(page, /icons\/noura-180/); assert.doesNotMatch(page, /icons\/[0-9]/, 'his picture'); assert.doesNotMatch(file, /noura/i);
  const moved = await call('/noura/', null, {e}); assert.equal(moved.status, 301); assert.match(moved.headers.get('location'), /\/noura$/);
  assert.equal((await (await call('/api/config?self=noura', null, {e})).json()).calls, false); assert.equal((await (await call('/api/config', null, {e})).json()).calls, true);
});
