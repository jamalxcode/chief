import test from 'node:test';
import assert from 'node:assert/strict';
import {env, withEleven, install} from './fakes.mjs';
import {persona, situation, TOPICS} from '../public/js/persona.js';
import {NOURA, OPENERS} from '../public/js/noura.js';
import {OPENERS as HIS, MOMENTS} from '../public/js/openers.js';
import * as T from '../public/js/her-tongues.js';
import {HERS, NAMES, codeOf, tongueOf} from '../public/js/languages.js';
import {visemes, learn, retime} from '../public/js/visemes.js';
import {HANZI} from '../public/js/hanzi.js';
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

const SAID = {
  en: 'Let’s start with the hard part. What do you need from them?', zh: '你好！明天的会议准备好了吗？我们先谈重点。', hi: 'नमस्ते! कल की मीटिंग की तैयारी हो गई? सबसे ज़रूरी बात पहले करते हैं।', fr: 'Bonjour ! On commence par le plus important ?',
  ru: 'Привет! Давай начнём с главного.', pt: 'Oi! Vamos começar pela parte difícil. O que você precisa deles?', es: '¡Hola! Empecemos por lo difícil. ¿Qué necesitas de ellos?', id: 'Halo! Kita mulai dari yang paling penting. Apa yang kamu butuhkan?',
  ar: 'هلا! خل نبدأ بالأهم، شنو تبيهم يقررون؟', fil: 'Kumusta! Simulan natin sa pinakamahalaga. Ano ang kailangan mo sa kanila?', bn: 'হ্যালো! কালকের মিটিংয়ের প্রস্তুতি হয়েছে? আগে জরুরি কথাটা বলি।', ur: 'سلام! کل کی میٹنگ کی تیاری ہو گئی؟ پہلے ضروری بات کرتے ہیں۔',
};
test('she tells her twelve languages apart, and her lips follow each', () => {
  learn(HANZI); assert.deepEqual(Object.keys(HERS).map(codeOf).sort(), Object.keys(SAID).sort());
  for (const [l, line] of Object.entries(SAID)) {
    assert.equal(tongueOf(line), l); assert.ok(NAMES[l]);
    const each = l === 'zh' ? 4.5 : 14, {marks, total} = retime(visemes(line), {starts: [...line].map((_, i) => i/each), from: 0, to: line.length/each*1000}), rate = marks.length/(total/1000);
    assert.ok(rate > 4 && rate < 8.5, `${l}: ${rate.toFixed(1)} shapes a second`); assert.ok(new Set(marks.map(m => m.shape)).size > 6, `${l}: too few shapes`);
  }
  for (const line of ['شلونك؟ عندي meeting باچر', 'قاعد أفكر گد ما أقدر، چذي زين']) assert.equal(tongueOf(line), 'ar');
});
test('her lines are there in every language, in a woman’s words', () => {
  for (const l of Object.keys(HERS)) {
    assert.ok(T.GO_ON[l] && T.SOUNDS_LIKE[l], l); if (['ar-KW', 'en-US'].includes(l)) continue;
    const c = codeOf(l); assert.deepEqual(Object.keys(T.OPENERS[c]).sort(), Object.keys(HIS.en).sort(), c); assert.ok(Object.values(T.OPENERS[c]).flat().length >= 12);
    assert.ok(T.QUIPS[l] && T.BUSY[l] && T.MIC_ON[l] && T.LOOKING[c]); for (const kind of ['wave', 'left', 'back', 'hold', 'again']) assert.ok(T.REMARKS[kind][l].length, l + kind);
  }
  assert.doesNotMatch(JSON.stringify(T), /занят[^а]|occupé[^e]|obrigado|ocupado|सकता हूँ|سکتا ہوں/);
});
test('the server hears and speaks all twelve for her, and only his five for him', async () => {
  const cookie = await enter(), e = {...withEleven}; seen.ears = true;
  const heard = async (language, self = '') => { const form = new FormData(); form.set('language', language); form.set('sound', new Blob(['x'.repeat(9)]), 'a.wav'); await server.fetch(new Request('https://chief.test/api/hear' + self, {method: 'POST', headers: {cookie}, body: form}), e); return seen.heard.at(-1).language; };
  for (const l of Object.keys(HERS)) {
    assert.equal(await heard(codeOf(l), '?self=noura'), codeOf(l));
    await (await call('/api/chat?self=noura', {...hi, hears: l}, {e, cookie})).text(); if (codeOf(l) !== 'ar') assert.match(seen.claude.at(-1).body.system[1].text, new RegExp(`set to hear ${NAMES[codeOf(l)]}`));
  }
  assert.equal(await heard('fil'), 'ar'); await (await call('/api/chat', {...hi, hears: 'zh-CN'}, {e, cookie})).text(); assert.doesNotMatch(seen.claude.at(-1).body.system[1].text, /Mandarin/);
  for (const [l, code] of [['zh', 'zh'], ['hi', 'hi'], ['bn', 'bn'], ['ur', 'ur'], ['es', undefined]]) { await call('/api/speak?self=noura', {text: SAID[l]}, {e, cookie}); assert.equal(seen.eleven.at(-1).body.language_code, code); }
});
