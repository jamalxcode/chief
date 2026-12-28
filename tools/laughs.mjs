import {execFileSync} from 'node:child_process';
import {writeFileSync, readFileSync} from 'node:fs';
const key = process.env.KEY.trim(), H = {'xi-api-key': key}, V = 'KylrHp6ZWnFm3rme6tlU', api = 'https://api.elevenlabs.io/v1/';
const say = t => fetch(api + `text-to-speech/${V}?output_format=mp3_44100_64`, {method: 'POST', headers: {...H, 'content-type': 'application/json'}, body: JSON.stringify({text: t, model_id: 'eleven_v4_turbo', language_code: 'ar', voice_settings: {similarity_boost: .75, stability: .3}})});
const sound = (t, s) => fetch(api + 'sound-generation', {method: 'POST', headers: {...H, 'content-type': 'application/json'}, body: JSON.stringify({text: t, duration_seconds: s, prompt_influence: .6})});
const clips = {laugh1: () => say('[laughs] هههههه'), laugh2: () => say('[laughs hard] ههههههههه'), chuckle: () => say('[chuckles] هه'), laughwords: () => say('[laughs] هههه شدعوة!'), yes: () => say('إي والله صج'), mm: () => say('امممم'),
  man: () => sound('a man laughing out loud, close to a phone microphone, no music', 2.5), woman: () => sound('a woman giggling, close microphone', 2), short: () => sound('a man chuckling briefly', 1), cough: () => sound('a man coughing twice', 1.5), door: () => sound('a wooden door slams shut', 1), keys: () => sound('typing on a laptop keyboard', 2), breath: () => sound('a man sighing deeply, close microphone', 1.5), tv: () => sound('a sitcom audience laughing on a TV across the room', 3)};
const {token: _} = {};
for (const [name, make] of Object.entries(clips)) {
  const r = await make(); if (!r.ok) { console.log('SEE', name, r.status, (await r.text()).slice(0, 200)); continue; }
  writeFileSync('a.mp3', Buffer.from(await r.arrayBuffer()));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'a.mp3', '-ar', '16000', '-ac', '1', '-f', 's16le', 'a.pcm']);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'a.mp3', '-ar', '16000', '-ac', '1', 'a.wav']);
  const pcm = readFileSync('a.pcm'), out = [];
  for (const events of [true, false]) {
    const f = new FormData(); f.set('model_id', 'scribe_v2'); f.set('language_code', 'ar'); f.set('tag_audio_events', String(events)); f.set('timestamps_granularity', 'none'); f.set('file', new Blob([readFileSync('a.wav')]), 'a.wav');
    const at = Date.now(), a = await fetch(api + 'speech-to-text', {method: 'POST', headers: H, body: f}); const j = await a.json(); out.push(`${events ? 'events' : 'plain'} ${Date.now() - at}ms ${JSON.stringify(j.text ?? j.detail?.code)}`);
  }
  const {token} = await (await fetch(api + 'single-use-token/realtime_scribe', {method: 'POST', headers: H})).json();
  const live = await new Promise(done => {
    const seen = [], q = new URLSearchParams({model_id: 'scribe_v2_realtime', audio_format: 'pcm_16000', commit_strategy: 'manual', language_code: 'ar', token}); q.append('secondary_languages', 'en');
    const ws = new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?' + q), end = setTimeout(() => { seen.push('timeout'); ws.close(); done(seen); }, 15000);
    ws.onmessage = async ({data}) => { const m = JSON.parse(data);
      if (m.message_type === 'session_started') { for (let i = 0; i < pcm.length; i += 1600) { ws.send(JSON.stringify({message_type: 'input_audio_chunk', audio_base_64: pcm.subarray(i, i + 1600).toString('base64'), commit: false, sample_rate: 16000})); await new Promise(r => setTimeout(r, 50)); } ws.send(JSON.stringify({message_type: 'input_audio_chunk', audio_base_64: '', commit: true, sample_rate: 16000})); }
      else if (m.message_type === 'partial_transcript') seen.push('~' + m.text); else if (m.message_type === 'committed_transcript') { seen.push('=' + m.text); clearTimeout(end); ws.close(); done(seen); } else seen.push(m.message_type); };
    ws.onerror = () => done(['error']);
  });
  console.log('SEE', name, (pcm.length/32000).toFixed(1) + 's', '|', out.join(' | '), '| live', JSON.stringify(live));
  console.log('CLIP', name, readFileSync('a.mp3').toString('base64'));
}
