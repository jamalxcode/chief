import test from 'node:test';
import assert from 'node:assert/strict';
import {env, withEleven, install, REPLY} from './fakes.mjs';
const seen = install();
const {default: server} = await import('../server/index.js');

const call = (path, body, {e = env, cookie} = {}) => server.fetch(new Request('https://chief.test' + path, {
  method: body ? 'POST' : 'GET', headers: {...(cookie && {cookie})}, body: body && JSON.stringify(body)}), e);
const enter = async (code = env.ACCESS_CODE) => (await call('/api/login', {code})).headers.get('set-cookie')?.split(';')[0];
const hi = {messages: [{role: 'user', content: 'hi'}], timeZone: 'Asia/Kuwait'};

test('nothing paid for works without the code', async () => {
  for (const cookie of [undefined, 'chief=', 'chief=abc', await enter('wrong')])
    for (const path of ['/api/chat', '/api/speak']) assert.equal((await call(path, {...hi, text: 'hi'}, {cookie})).status, 401);
  assert.equal((await call('/api/speak', {text: 'hi'}, {e: {...env, ACCESS_CODE: ''}, cookie: await enter()})).status, 401, 'no code set means closed, not open');
  assert.equal(seen.claude.length + seen.azure.length, 0);
});

test('config names what is missing and never shows a value', async () => {
  const text = await (await call('/api/config', null, {e: {AZURE_SPEECH_KEY: 'az-secret', AZURE_SPEECH_REGION: 'x'}})).text();
  assert.deepEqual(JSON.parse(text), {chief: true, open: false, voices: ['azure'], missing: ['ACCESS_CODE', 'ANTHROPIC_API_KEY']});
});

test('chat streams words, with the persona added by the server', async () => {
  const r = await call('/api/chat', hi, {cookie: await enter()});
  assert.equal(await r.text(), REPLY);
  const {body} = seen.claude.at(-1);
  assert.match(body.system, /You are Chief/); assert.deepEqual(body.messages, hi.messages); assert.equal(body.model, 'claude-opus-5-6');
});

test('chat refuses bad input and reports trouble plainly', async () => {
  const cookie = await enter();
  for (const messages of [[], [{role: 'system', content: 'x'}], [{role: 'user', content: 'x'.repeat(5000)}], 'x', [null]]) assert.equal((await call('/api/chat', {messages}, {cookie})).status, 400);
  assert.equal((await call('/api/chat', {...hi, timeZone: 'Nowhere/Bad'}, {cookie})).status, 200);
  seen.fail.claude = 401;
  assert.deepEqual(await (await call('/api/chat', hi, {cookie})).json(), {code: 'bad_key'});
  delete seen.fail.claude;
});

test('Azure alone is enough, with a Kuwaiti voice for Arabic', async () => {
  const cookie = await enter();
  assert.equal((await call('/api/speak', {text: 'أنا چيف <b> & co'}, {cookie})).status, 200);
  assert.match(seen.azure.at(-1).url, /^https:\/\/uaenorth\.tts/);
  assert.match(seen.azure.at(-1).body, /ar-KW-FahedNeural.*تشيف &#60;b&#62; &#38; co/);
  await call('/api/speak', {text: 'Hello', voice: 'elevenlabs'}, {cookie});
  assert.match(seen.azure.at(-1).body, /en-US-Andrew/);
});

test('the chosen voice is used, and the other steps in when it fails', async () => {
  const cookie = await enter(), say = voice => call('/api/speak', {text: 'شلونك', voice}, {cookie, e: withEleven});
  assert.equal((await say('azure')).headers.get('x-chief-voice'), 'azure');
  assert.equal((await say('elevenlabs')).headers.get('x-chief-voice'), 'elevenlabs');
  assert.equal(seen.eleven.at(-1).body.language_code, 'ar');
  assert.match(seen.eleven.at(-1).url, /\/G1QUjBCuRBbLbAmYlTgl\//);
  await call('/api/speak', {text: 'hi'}, {cookie, e: {...withEleven, ELEVENLABS_VOICE_ID: 'other'}});
  assert.match(seen.eleven.at(-1).url, /\/other\//);
  seen.fail.eleven = 402;
  assert.equal((await say('elevenlabs')).headers.get('x-chief-voice'), 'azure');
  seen.fail.azure = 429;
  assert.equal((await say('azure')).status, 502);
  seen.fail = {};
});

test('limits stop guessing', async () => {
  const LOGIN_LIMIT = {limit: async () => ({success: false})};
  assert.equal((await call('/api/login', {code: env.ACCESS_CODE}, {e: {...env, LOGIN_LIMIT}})).status, 429);
});

test('ElevenLabs listens only when its key allows', async () => {
  const cookie = await enter(), e = withEleven;
  const record = (bytes, q = '') => server.fetch(new Request('https://chief.test/api/hear' + q, {method: 'POST', headers: {cookie, 'content-type': 'audio/webm'}, body: new Uint8Array(bytes)}), e);
  assert.equal((await call('/api/hear', null, {e})).status, 401);
  assert.deepEqual(await (await call('/api/hear', null, {cookie})).json(), {ready: false});
  assert.deepEqual(await (await call('/api/hear', null, {e, cookie})).json(), {ready: false});
  assert.deepEqual(await (await record(9)).json(), {code: 'no_ears'});
  seen.ears = true;
  assert.deepEqual(await (await call('/api/hear', null, {e, cookie})).json(), {ready: true});
  assert.deepEqual(await (await record(9)).json(), {text: 'شلونك يا چيف؟'});
  assert.equal((await record(0)).status, 400);
  await record(9, '?language=en');
  assert.deepEqual(seen.heard, [{language: 'ar', type: 'audio/webm', bytes: 9}, {language: 'en', type: 'audio/webm', bytes: 9}]);
  seen.ears = false; seen.heard.length = 0;
});
