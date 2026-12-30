// Stand-ins for Claude, ElevenLabs and Azure, seen by the server as the real internet.
export const env = {ACCESS_CODE: 'open sesame', ANTHROPIC_API_KEY: 'sk-test', AZURE_SPEECH_KEY: 'az', AZURE_SPEECH_REGION: 'uaenorth'};
export const withEleven = {...env, ELEVENLABS_API_KEY: 'el'};
export const REPLY = '[surprised] Wait, really? [smile nod] هذا خبر وايد حلو. [curious] So what happens on Monday?';

// A tone with silence either side, as a WAV file.
export function wav(seconds, quiet = .1, rate = 16000) {
  const n = Math.round(seconds*rate), b = Buffer.alloc(44 + n*2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n*2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate*2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n*2, 40);
  for (let i = quiet*rate | 0; i < n - quiet*rate; i++) b.writeInt16LE(Math.sin(i/6)*9000 | 0, 44 + i*2);
  return b;
}

export function install() {
  const seen = {claude: [], eleven: [], azure: [], pushes: [], heard: [], ears: false, fail: {}};
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input.url ?? input), headers = new Headers(init.headers);
    if (url.startsWith('https://api.anthropic.com/')) {
      seen.claude.push({url, headers, body: JSON.parse(init.body)});
      if (seen.fail.claude) return Response.json({type: 'error', error: {type: 'x', message: 'no'}}, {status: seen.fail.claude});
      if (/haiku/.test(seen.claude.at(-1).body.model) && /Picked up:/.test(seen.claude.at(-1).body.messages[0].content)) return Response.json({id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{type: 'text', text: JSON.stringify(seen.whose?.(seen.claude.at(-1).body.messages[0].content.split('Picked up: ')[1]) ?? {who: 'them', words: ''})}], stop_reason: 'end_turn', stop_sequence: null, usage: {input_tokens: 9, output_tokens: 9}});
      if (/haiku/.test(seen.claude.at(-1).body.model)) return Response.json({id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{type: 'text', text: seen.feels ?? 'soft'}], stop_reason: 'end_turn', stop_sequence: null, usage: {input_tokens: 9, output_tokens: 2}});
      if (/made-up daily life/.test(JSON.stringify(seen.claude.at(-1).body.system ?? ''))) return Response.json({id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{type: 'text', text: JSON.stringify({today: ['مشمشة slept on the bonnet.'], stories: [{title: 'The feud with فهد', since: '2026-12-01', soFar: 'It began over a parking space.'}], goal: 'Bought a rod.', mood: 'Cheerful.', opinion: 'Cold rice is a crime.', ask: '', surprise: 'A riddle.'})}], stop_reason: 'end_turn', stop_sequence: null, usage: {input_tokens: 9, output_tokens: 9}});
      if (!seen.claude.at(-1).body.stream) return Response.json({id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [{type: 'text', text: JSON.stringify({words: seen.guesses ?? []})}], stop_reason: 'end_turn', stop_sequence: null, usage: {input_tokens: 9, output_tokens: 9}});
      if (seen.slow) await new Promise(r => setTimeout(r, seen.slow));      // as long as the real one takes
      const parts = (seen.replies?.shift() ?? (typeof seen.reply === 'function' ? seen.reply(seen.claude.at(-1).body) : seen.reply) ?? REPLY).match(/.{1,9}/gsu);
      const events = [
        {type: 'message_start', message: {id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: {input_tokens: 9, output_tokens: 0}}},
        ...(seen.search ? [{type: 'content_block_start', index: 0, content_block: {type: 'server_tool_use', id: 's', name: 'web_search', input: {}}}, {type: 'content_block_stop', index: 0}] : []),
        {type: 'content_block_start', index: 0, content_block: {type: 'text', text: ''}},
        ...parts.map(text => ({type: 'content_block_delta', index: 0, delta: {type: 'text_delta', text}})),
        {type: 'content_block_stop', index: 0},
        {type: 'message_delta', delta: {stop_reason: 'end_turn', stop_sequence: null}, usage: {output_tokens: 30}},
        {type: 'message_stop'},
      ];
      return new Response(events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), {headers: {'content-type': 'text/event-stream'}});
    }
    if (url === 'https://api.elevenlabs.io/v1/speech-to-text') {
      const form = init.body, file = form.get('file');
      if (!seen.ears) return Response.json({detail: 'missing_permissions'}, {status: 401});
      if (!file) return Response.json({detail: 'no file'}, {status: 422});
      seen.heard.push({language: form.get('language_code'), type: file.type, bytes: file.size, words: form.getAll('keyterms')});
      return Response.json({text: seen.words ?? ' شلونك يا چيف؟ '});
    }
    if (url.endsWith('/single-use-token/realtime_scribe')) return seen.ears ? Response.json({token: 'once'}) : Response.json({detail: 'no'}, {status: 401});
    if (url.startsWith('https://api.elevenlabs.io/')) {
      const body = JSON.parse(init.body); seen.eleven.push({url, headers, body});
      if (seen.fail.eleven) return Response.json({detail: seen.why ?? 'down'}, {status: seen.fail.eleven});
      const chars = [...body.text], each = .03;
const at = chars.map((_, i) => i*each), half = chars.length >> 1, sound = wav(chars.length*(seen.gaps ? .12 : each));
      if (seen.gaps) { let t = 0; chars.forEach((c, i) => { at[i] = t; if (/[^\p{L}]/u.test(c)) sound.fill(0, 44 + 2*Math.round(t*16000), 44 + 2*Math.round((t + .12)*16000)); t += .12; }); }      // silence at every comma and space
      // In two parts, as the service sends them.
      const parts = [[0, half], [half, chars.length]].map(([from, to], i) => JSON.stringify({audio_base64: (i ? sound.subarray(sound.length >> 1) : sound.subarray(0, sound.length >> 1)).toString('base64'),
        alignment: {characters: chars.slice(from, to), character_start_times_seconds: at.slice(from, to), character_end_times_seconds: at.slice(from, to).map(t => t + each)}}));
      if (seen.trickle) return new Response(new ReadableStream({async start(to) { for (const part of parts) { await new Promise(r => setTimeout(r, seen.trickle)); try { to.enqueue(new TextEncoder().encode(part + '\n')); } catch { return; } } to.close(); }}), {headers: {'content-type': 'application/json'}});
      return new Response(parts.join('\n') + '\n', {headers: {'content-type': 'application/json'}});
    }
    if (url.includes('.tts.speech.microsoft.com/')) {
      seen.azure.push({url, headers, body: init.body});
      if (seen.fail.azure) return new Response('no', {status: seen.fail.azure});
      return new Response(wav(.9), {headers: {'content-type': 'audio/wav'}});
    }
    if (url.startsWith('https://fcm.googleapis.com/')) { seen.pushes.push({url, headers}); return new Response(null, {status: seen.fail.push ?? 201}); }
    throw Error('Unexpected request: ' + url);
  };
  return seen;
}

// What he was asked for himself, without the quick looks at how a story feels and the writing of his day.
export const talks = seen => seen.claude.filter(c => !/haiku/.test(c.body.model) && !/made-up daily life/.test(JSON.stringify(c.body.system ?? '')));

// Durable Objects, near enough: one Caller (or Memory) for each name, with its own storage and alarm.
export function fakeCalls(Caller) {
  const all = new Map(), space = {all, idFromName: n => n, get(name) {
    if (!all.has(name)) {
      const kept = new Map(), storage = {alarm: null, get: async k => structuredClone(kept.get(k)), put: async (k, v) => void kept.set(k, v), deleteAll: async () => kept.clear(), setAlarm: async t => { storage.alarm = t; }, deleteAlarm: async () => { storage.alarm = null; }};
      all.set(name, Object.assign(new Caller({storage}, {CALLS: space}), {kept}));
    }
    const one = all.get(name);
    return {fetch: (url, init) => one.fetch(new Request(url, init))};
  }};
  return space;
}

// Opens every part of the menu at once.
export const unfold = p => p.evaluate(() => document.querySelectorAll('#panel details').forEach(d => { d.removeAttribute('name'); d.open = true; }));
