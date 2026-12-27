// Chief's server, a Cloudflare Worker. It holds the keys, checks the access code and
// passes requests on to Claude for his words and to ElevenLabs or Azure for his voice.
// ElevenLabs can also listen for him, which it does better in Kuwaiti than browsers do.
import Anthropic from '@anthropic-ai/sdk';
import {persona, situation} from '../public/js/persona.js';
import {EXPECTED} from './words.js';

const json = (body, status = 200, headers = {}) => Response.json(body, {status, headers: {'cache-control': 'no-store', ...headers}});
const fail = (code, status) => json({code}, status);

// Abu Salem, a Kuwaiti voice from ElevenLabs' Voice Library. ELEVENLABS_VOICE_ID overrides it.
const ELEVENLABS_VOICE = 'G1QUjBCuRBbLbAmYlTgl';

const voices = env => [
  ...(env.ELEVENLABS_API_KEY ? ['elevenlabs'] : []),
  ...(env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION ? ['azure'] : []),
];

async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('chief:' + text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function allowed(request, env) {
  if (!env.ACCESS_CODE) return false;
  const pass = request.headers.get('cookie')?.match(/(?:^|;\s*)chief=([a-f0-9]+)/)?.[1] ?? '';
  return same(pass, await digest(env.ACCESS_CODE));
}
async function limited(limit, request) {
  if (!limit) return false;
  const {success} = await limit.limit({key: request.headers.get('cf-connecting-ip') ?? 'local'});
  return !success;
}

async function login(request, env) {
  if (await limited(env.LOGIN_LIMIT, request)) return fail('rate_limited', 429);
  const {code} = await request.json();
  if (!env.ACCESS_CODE || typeof code !== 'string') return fail('wrong_code', 401);
  const want = await digest(env.ACCESS_CODE);
  if (!same(await digest(code.trim()), want)) return fail('wrong_code', 401);
  return json({ok: true}, 200, {'set-cookie': `chief=${want}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000`});
}

async function chat(request, env) {
  if (!env.ANTHROPIC_API_KEY) return fail('not_set_up', 503);
  const {messages, timeZone, notes = [], minutesAway, greet = false} = await request.json();
  const text = (s, most) => typeof s === 'string' && s.length > 0 && s.length <= most;
  const fine = Array.isArray(messages) && messages.length <= 40 && (greet || messages.at(-1)?.role === 'user')
    && messages.every(m => (m.role === 'user' || m.role === 'assistant') && text(m.content, 4000))
    && Array.isArray(notes) && notes.length <= 80 && notes.every(n => text(n, 300));
  if (!fine) return fail('invalid', 400);
  const turns = messages.map(({role, content}) => ({role, content}));
  // He may have spoken first, and Claude expects the person to.
  if (turns[0]?.role !== 'user') turns.unshift({role: 'user', content: '(They opened the page.)'});
  if (greet && turns.length > 1) turns.push({role: 'user', content: '(They opened the page again.)'});

  const client = new Anthropic({apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 45_000});
  let stream;
  const ask = () => client.beta.messages.stream({
    model: env.CHIEF_MODEL || 'claude-opus-5-6',
    max_tokens: 4000,                      // short spoken replies; also caps what one turn can cost
    output_config: {effort: 'low'},        // quick back-and-forth matters more than long thought
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // Searching straight away, without having Claude write code to sift results, is quicker.
    tools: [{type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct']}],
    system: [
      {type: 'text', text: PERSONA, cache_control: {type: 'ephemeral'}},
      {type: 'text', text: situation({timeZone: text(timeZone, 60) ? timeZone : undefined, notes, minutesAway: Number(minutesAway) || 0, greet})},
    ],
    messages: turns,
  }, {signal: request.signal});

  const words = (async function* () {
    let spoken = false;
    for (let round = 0; round < 3; round++) {
      stream = ask();
      for await (const e of stream) {
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { spoken = true; yield e.delta.text; }
        // A search takes a few seconds, so he says he is looking.
        if (e.type === 'content_block_start' && e.content_block.type === 'server_tool_use' && !spoken) {
          spoken = true;
          yield isArabic(turns.at(-1).content) ? '[thinking] لحظة، خل أشوف لك. ' : '[thinking] One second, let me look. ';
        }
      }
      const {stop_reason, content} = await stream.finalMessage();
      if (stop_reason !== 'pause_turn') return;
      turns.push({role: 'assistant', content});
    }
  })();
  // Wait for the first words, so a failure can still be reported as one.
  let next;
  try { next = await words.next(); }
  catch (e) {
    console.error('Claude:', e.status, e.message);
    if (e instanceof Anthropic.RateLimitError) return fail('rate_limited', 429);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail('bad_key', 502);
    return fail('unavailable', 502);
  }
  if (next.done) return fail('no_answer', 502);
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    async pull(c) {
      if (next.done) return c.close();
      c.enqueue(encoder.encode(next.value));
      try { next = await words.next(); } catch (e) { console.error('Claude:', e.message); c.error(e); }
    },
    cancel() { stream.abort(); },
  }), {headers: {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'}});
}

const PERSONA = persona({site: true});
// Mixed sentences go by whichever there is more of.
const isArabic = text => (text.match(/\p{Script=Arabic}/gu)?.length ?? 0) > (text.match(/\p{Script=Latin}/gu)?.length ?? 0)*.5;

// How each mood sounds: lower stability lets the voice move more, and speed is relative to normal.
const TONE = {
  laugh: {stability: .3, speed: 1.06}, surprised: {stability: .3, speed: 1.06}, amused: {stability: .38, speed: 1.02}, smile: {stability: .42, speed: 1.02},
  curious: {stability: .42, speed: 1}, skeptical: {stability: .45, speed: .97}, thinking: {stability: .55, speed: .93},
  soft: {stability: .55, speed: .95}, concern: {stability: .58, speed: .91}, serious: {stability: .65, speed: .94},
};
const xml = s => s.replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`);

const SPEAK = {
  // Answers {audio_base64, alignment}: the sound, and when each character is said.
  elevenlabs(text, env, {mood, before}) {
    // Abu Salem is an Arabic voice. Flash is quickest and keeps him so, but gives him a British or
    // Australian accent in English; Multilingual v2 is a little slower and doesn't.
    const model = env.ELEVENLABS_MODEL || (isArabic(text) ? 'eleven_flash_v2_5' : 'eleven_multilingual_v2');
    return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(env.ELEVENLABS_VOICE_ID || ELEVENLABS_VOICE)}/with-timestamps?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: {'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json'},
      // Knowing what he said just before keeps his tone from starting afresh each sentence.
      body: JSON.stringify({text, model_id: model, ...(before && !/_v3/.test(model) && {previous_text: before}),
        voice_settings: {similarity_boost: .75, stability: .5, speed: 1, ...TONE[mood]}, ...(/_v2_5$/.test(model) && {language_code: isArabic(text) ? 'ar' : 'en'})}),
    });
  },
  // Answers plain sound.
  azure(text, env) {
    const arabic = isArabic(text);
    const voice = arabic ? env.AZURE_VOICE_AR || 'ar-KW-FahedNeural' : env.AZURE_VOICE_EN || 'en-US-AndrewMultilingualNeural';
    // The Kuwaiti voices skip the "ch" in چيف.
    if (arabic) text = text.replaceAll('چ', 'تش');
    const lang = voice.split('-').slice(0, 2).join('-');
    return fetch(`https://${encodeURIComponent(env.AZURE_SPEECH_REGION)}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY, 'content-type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'user-agent': 'chief'},
      body: `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${xml(lang)}'><voice name='${xml(voice)}'>${xml(text)}</voice></speak>`,
    });
  },
};

async function speak(request, env) {
  const {text, voice, mood, before} = await request.json();
  if (typeof text !== 'string' || !text.trim() || text.length > 1000 || (before !== undefined && (typeof before !== 'string' || before.length > 600))) return fail('invalid', 400);
  const ready = voices(env);
  if (!ready.length) return fail('not_set_up', 503);
  // The chosen voice first; the other one steps in if it fails, say when credits run out.
  const order = [...ready].sort((a, b) => (b === voice) - (a === voice));
  let status = 0, spent = false;
  for (const name of order) {
    try {
      const r = await SPEAK[name](text, env, {mood, before});
      if (r.ok) return new Response(r.body, {headers: {'content-type': r.headers.get('content-type') ?? 'audio/mpeg', 'cache-control': 'no-store', 'x-chief-voice': name}});
      status = r.status;
      const why = (await r.text()).slice(0, 300);
      spent ||= /quota_exceeded|insufficient_credits/.test(why);
      console.error(`${name}:`, status, why);
    } catch (e) { console.error(`${name}:`, e.message); }
  }
  return spent ? fail('voice_spent', 502) : status === 429 ? fail('rate_limited', 429) : status === 401 || status === 403 ? fail('voice_key', 502) : fail('unavailable', 502);
}

const listen = (env, form) => fetch('https://api.elevenlabs.io/v1/speech-to-text', {method: 'POST', headers: {'xi-api-key': env.ELEVENLABS_API_KEY}, body: form});

// Whether the key may listen. An empty request costs nothing: it is turned away for having no
// recording if the key may, and for lack of permission if not.
async function canHear(env) {
  if (!env.ELEVENLABS_API_KEY) return json({ready: false});
  const form = new FormData();
  form.set('model_id', 'scribe_v2');
  const r = await listen(env, form);
  return json({ready: r.status === 400 || r.status === 422});
}

// A one-time pass, so the page can send what you say straight to ElevenLabs while you are still
// saying it, without ever seeing the key.
async function pass(_, env) {
  if (!env.ELEVENLABS_API_KEY) return fail('no_ears', 503);
  const r = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', {method: 'POST', headers: {'xi-api-key': env.ELEVENLABS_API_KEY}});
  if (r.ok) return json({token: (await r.json()).token, expected: EXPECTED});
  console.error('pass:', r.status, (await r.text()).slice(0, 300));
  return fail('no_ears', 503);
}

// Takes a recording, with any private words to expect, and answers {text}.
async function hear(request, env) {
  if (!env.ELEVENLABS_API_KEY) return fail('no_ears', 503);
  const sent = await request.formData(), sound = sent.get('sound'), own = sent.getAll('word');
  if (!(sound instanceof Blob) || !sound.size || sound.size > 4e6 || own.length > 60 || own.some(w => typeof w !== 'string' || !w || w.length > 50)) return fail('invalid', 400);
  const form = new FormData();
  form.set('model_id', 'scribe_v2');
  form.set('language_code', sent.get('language') === 'en' ? 'en' : 'ar');
  for (const word of [...own, ...EXPECTED]) form.append('keyterms', word);
  form.set('tag_audio_events', 'false');
  form.set('timestamps_granularity', 'none');
  form.set('file', sound, 'speech.wav');
  const r = await listen(env, form);
  if (r.ok) return json({text: String((await r.json()).text ?? '').trim()});
  console.error('listening:', r.status, (await r.text()).slice(0, 300));
  return r.status === 401 || r.status === 403 ? fail('no_ears', 503) : r.status === 429 ? fail('rate_limited', 429) : fail('unavailable', 502);
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url), route = `${request.method} ${pathname}`;
    try {
      if (route === 'GET /api/config') return json({
        chief: true,
        open: await allowed(request, env),
        voices: voices(env),
        missing: ['ACCESS_CODE', 'ANTHROPIC_API_KEY'].filter(k => !env[k]),
      });
      if (route === 'POST /api/login') return await login(request, env);
      const paid = {'POST /api/chat': chat, 'POST /api/speak': speak, 'GET /api/hear': (_, env) => canHear(env), 'POST /api/hear': hear, 'POST /api/pass': pass}[route];
      if (paid) {
        if (!await allowed(request, env)) return fail('locked', 401);
        if (await limited(env.TALK_LIMIT, request)) return fail('rate_limited', 429);
        return await paid(request, env);
      }
      return fail('not_found', 404);
    } catch (e) {
      if (e instanceof SyntaxError || e instanceof TypeError) return fail('invalid', 400);
      console.error(e); return fail('unavailable', 500);
    }
  },
};
