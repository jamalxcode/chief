// Drives Chief's own site in Chromium: the real page and server, with fake outside services.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {env, withEleven, install, talks, REPLY, unfold} from './fakes.mjs';
const seen = install();
const {default: chief} = await import('../server/index.js');

const types = {html:'text/html', css:'text/css', js:'text/javascript', json:'application/json', jpg:'image/jpeg', webp:'image/webp'};
let settings = env, down = false, cut = 0;     // the internet: gone, or cut in the middle of the next reply
const http = createServer(async (q, r) => {
  if (down) return q.socket.destroy();
  if (q.url.startsWith('/api/')) {
    const body = await new Promise(d => { const c = []; q.on('data', x => c.push(x)).on('end', () => d(Buffer.concat(c))); });
    const a = await chief.fetch(new Request('http://localhost' + q.url, {method: q.method, headers: q.headers, body: body.length ? body : undefined}), settings);
    r.writeHead(a.status, Object.fromEntries(a.headers));
    let sent = 0;
    for await (const c of a.body) { r.write(c); sent += c.length; if (cut && q.url === '/api/chat' && sent > cut) { cut = 0; down = true; await new Promise(d => setTimeout(d, 500)); return q.socket.destroy(); } }
    return r.end();
  }
  const path = q.url === '/' ? 'index.html' : q.url.slice(1);
  try { const b = await readFile(new URL('../public/' + path, import.meta.url)); r.setHeader('content-type', types[path.split('.').pop()] ?? 'text/plain'); r.end(b); }
  catch { r.statusCode = 404; r.end(); }
}).listen(0);

function fakeMic() {
  window.webkitSpeechRecognition = class {
    start() { window.mic = this; setTimeout(() => this.onstart()); }
    stop() { setTimeout(() => this.onend()); }
    abort() { this.onend(); }
    say(text, isFinal) { this.onresult({resultIndex: 0, results: [Object.assign([{transcript: text}], {isFinal})]}); }
  };
  delete window.SpeechRecognition;
}
const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required']});
const errors = [], url = `http://localhost:${http.address().port}/`;
const state = (p, s) => p.waitForFunction(s => document.body.dataset.state === s, s, {timeout: 25000});
const said = p => p.evaluate(() => window.captions);
try {
  const p = await (await browser.newContext({locale: 'en-US'})).newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(fakeMic);
  // Counts lines that really reach the speakers.
  await p.addInitScript(() => {
    window.aloud = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { const p = play.call(this); p.then(() => { const long = this.duration > .2; this.addEventListener('ended', () => { if (long) aloud++; }, {once: true}); }, () => {}); return p; };
  });
  await p.addInitScript(() => { window.captions = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => captions.push(document.querySelector('#caption').textContent)).observe(document.querySelector('#caption'), {childList: true})); });
  // The live listening line, which answers when a turn is settled.
  await p.addInitScript(() => {
    window.wire = {sent: 0, opened: 0, says: 'شلونك يا چيف؟', broken: false};
    const Real = WebSocket;
    window.WebSocket = class {
      readyState = 0;
      constructor(url) { if (!/^wss:\/\/api\.elevenlabs/.test(url)) return new Real(url); wire.opened++; wire.url = url; wire.now = this; setTimeout(() => { this.readyState = 1; this.tell({message_type: 'session_started'}); }, 80); }
      tell(m) { this.onmessage?.({data: JSON.stringify(m)}); }
      send(s) {
        const m = JSON.parse(s);
        if (m.message_type === 'update_keyterms') { wire.words = m.keyterms; return; }
        if (wire.broken) return;
        if (m.commit) setTimeout(() => this.tell({message_type: 'committed_transcript', text: wire.says}), 60);
        else if (++wire.sent % 8 === 0) this.tell({message_type: 'partial_transcript', text: wire.says.replace(/[؟.]$/, '')});
      }
      close() { this.readyState = 3; this.onclose?.({}); }
    };
  });
  await p.goto(url, {waitUntil: 'domcontentloaded'});
  await p.waitForSelector('#gate:not([hidden])');
  await p.fill('#code', 'nope'); await p.press('#code', 'Enter');
  await p.waitForFunction(() => /isn’t right/.test(document.querySelector('#status').textContent));
  await p.fill('#code', env.ACCESS_CODE); await p.press('#code', 'Enter');
  await p.waitForSelector('#form:not([hidden])');
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/site.png'});

  // Azure only, with the browser listening. Entering the code opens the conversation, he hears,
  // thinks, speaks with moving lips, and listens again.
  // The first time, he speaks first.
  await state(p, 'speaking'); assert.match(seen.claude[0].body.system[1].text, /Speak first/);
  await state(p, 'listening'); seen.azure.length = 0; await p.evaluate(() => { aloud = 0; });
  assert.equal(await p.evaluate(() => mic.lang), 'ar-KW');
  await p.evaluate(() => { mic.say('I got the', false); mic.say('I got the job', true); });
  await state(p, 'speaking');
  const shapes = await p.evaluate(async () => { const s = new Set(); for (let i = 0; i < 30; i++) { s.add(chiefFace.opening.toFixed(1)); await new Promise(r => setTimeout(r, 25)); } return s.size; });
  assert.ok(shapes > 8, `mouth shapes: ${shapes}`);
  await state(p, 'listening');
  assert.equal(talks(seen).at(-1).body.messages.at(-1).content, 'I got the job');
  assert.deepEqual((await said(p)).slice(-3), ['Wait, really?', 'هذا خبر وايد حلو.', 'So what happens on Monday?']);
  // Each line is made once, though the first was made ahead. The rest are his small sounds.
  for (const line of ['Wait, really?', 'هذا خبر وايد حلو.', 'So what happens on Monday?']) assert.equal(seen.azure.filter(a => a.body.includes(line)).length, 1, line);
  assert.ok([3, 4].includes(await p.evaluate(() => aloud)), 'every line is heard, with no press after the code');      // and perhaps a "hmm" while he thinks
  // He sits in his diwaniya, or in another place if you prefer.
  assert.equal(await p.evaluate(() => document.body.hasAttribute('data-room')), true);
  await p.click('#open-panel'); await unfold(p); await p.click('#places button:has-text("Parked car")'); await p.waitForFunction(() => chiefFace.room?.name.startsWith('car-'));
  await p.click('#places button:has-text("Diwaniya")'); await p.waitForFunction(() => chiefFace.room?.name && !chiefFace.room.name.includes('-')); await p.click('#close-panel');
  // The browser hanging up on a silence is not the end of the conversation.
  await p.evaluate(() => { window.old = mic; mic.onend(); });
  await p.waitForFunction(() => window.mic !== window.old); await state(p, 'listening');
  await p.click('#mic'); await state(p, 'idle');

  // The code is remembered, both voices are offered, and exact timing drives the lips.
  settings = withEleven;
  await p.reload(); await p.waitForSelector('#voices button >> nth=1', {state: 'attached'});
  assert.equal(await p.isVisible('#gate'), false);
  await p.click('#open-panel'); await unfold(p); await p.click('#voices button:has-text("ElevenLabs")');
  await state(p, 'speaking'); await state(p, 'idle');
  assert.equal(seen.eleven.length, 1);

  // Cutting in stops the sound at once.
  await p.click('#close-panel');
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter'); await state(p, 'speaking');
  await p.click('#mic'); await state(p, 'listening');
  await p.waitForTimeout(1000); await p.click('#mic'); await state(p, 'idle');

  // Both voices down: captions still carry the reply.
  seen.fail = {eleven: 500, azure: 500};
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter');
  await p.waitForFunction(() => /can’t hear Chief/.test(document.querySelector('#no-sound').textContent));
  await state(p, 'idle');

  // With a key that may listen: one press, then a conversation without another.
  seen.fail = {}; seen.ears = true; settings = withEleven;
  await p.addInitScript(() => {
    // A microphone in a quiet room that talks when told to.
    navigator.mediaDevices.getUserMedia = async () => {
      const c = new AudioContext(), out = c.createMediaStreamDestination(), hum = c.createOscillator(), voice = window.voiceLevel = c.createGain();
      voice.gain.value = .0005; hum.connect(voice).connect(out); hum.start();
      return window.line = out.stream;
    };
    window.talk = async (ms, level = .3) => { voiceLevel.gain.value = level; await new Promise(r => setTimeout(r, ms)); voiceLevel.gain.value = .0005; };
    window.micOn = () => window.line?.getTracks()[0].readyState === 'live';
  });
  const replies = () => talks(seen).length, start = replies();
  await p.reload(); await p.waitForSelector('#languages button >> nth=1', {state: 'attached'});
  await p.click('#mic'); await state(p, 'listening');
  await p.waitForTimeout(2500);
  assert.equal(seen.heard.length, 0, 'silence is never sent');
  assert.ok(await p.evaluate(() => wire.words.includes('ديوانية')));
  await p.evaluate(() => { talk(900); }); await p.waitForFunction(() => document.querySelector('#caption').textContent.startsWith('شلونك'));
  await state(p, 'speaking');
  assert.match(talks(seen).at(-1).body.messages.at(-1).content, /^شلونك يا چيف؟?$/);
  // The words came while he listened, so no recording was sent, and one answer was asked for.
  assert.equal(seen.heard.length, 0); assert.equal(replies(), start + 1); assert.equal(await p.evaluate(() => wire.opened), 1);
  // His own voice, faint in the microphone, doesn't stop him; yours does, and nothing needs pressing.
  await p.waitForTimeout(750); await p.evaluate(() => talk(400, .02));
  assert.equal(await p.evaluate(() => document.body.dataset.state), 'speaking');
  await p.evaluate(() => talk(700)); await state(p, 'listening');
  await state(p, 'speaking'); assert.equal(replies(), start + 2);
  await state(p, 'listening');
  // Breaking off in the middle makes him wait, and the two halves become one message.
  await p.evaluate(async () => { wire.says = 'أبي أسافر بس'; await talk(700); await new Promise(r => setTimeout(r, 900)); window.waited = document.body.dataset.state; wire.says = 'محتار وين.'; await talk(700); });
  assert.equal(await p.evaluate(() => waited), 'listening');
  await state(p, 'speaking'); assert.match(talks(seen).at(-1).body.messages.at(-1).content, /^أبي أسافر بس محتار وين\.?$/);
  await state(p, 'listening');
  const signed = is => p.waitForFunction(is => document.querySelector('#sign').dataset.is === is, is, {timeout: 25000});
  const lastAsked = () => talks(seen).at(-1).body, open = () => p.evaluate(() => document.querySelector('#sign').textContent);
  // He says what he is doing, and says so when he heard a voice but no words.
  assert.equal(await open(), 'Listening');
  seen.words = '[سعال]'; await p.evaluate(() => { wire.says = ''; talk(1300); }); await signed('hearing'); await signed('missed'); delete seen.words;
  assert.equal(await open(), 'Didn’t catch that'); assert.match(await p.textContent('#caption'), /Say it again/);
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/missed.png'});
  // When the live line misses words that the recording has, he answers those.
  await p.waitForTimeout(2200); seen.words = 'سمعتني؟'; await p.evaluate(() => { talk(1300); }); await state(p, 'speaking'); assert.equal(lastAsked().messages.at(-1).content, 'سمعتني؟'); delete seen.words; await state(p, 'listening');
  // Words that stop halfway get more time, and are answered as they are if nothing follows.
  seen.replies = ['[wait]']; await p.evaluate(() => { wire.says = 'أمس رحت حق الدكتور'; talk(900); });
  await signed('waiting'); const held = replies(); await p.waitForTimeout(3000); assert.equal(replies(), held);
  await state(p, 'speaking'); assert.match(lastAsked().system[1].text, /said nothing more/); assert.equal(lastAsked().messages.at(-1).content, 'أمس رحت حق الدكتور');
  await state(p, 'listening');
  // Talk that isn't for him is let pass, unless you say it was.
  seen.replies = ['[ignore]']; await p.evaluate(() => { wire.says = 'حط الأكل على الطاولة.'; talk(900); });
  await signed('passed'); await p.click('#heard .plain'); await state(p, 'speaking');
  assert.match(lastAsked().system[1].text, /were for you/); assert.equal(lastAsked().messages.filter(m => m.content === 'حط الأكل على الطاولة.').length, 1);
  await state(p, 'listening');
  // A wrong word is put right with a tap: the message goes again, and the word is remembered.
  seen.guesses = ['الجمعة', 'الجامعة']; await p.evaluate(() => { wire.says = 'بروح الجمل باچر.'; talk(900); });
  await state(p, 'speaking'); await p.click('.word:has-text("الجمل")'); await p.waitForSelector('#guesses button');
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/fix.png'});
  await p.click('#guesses button:has-text("الجمعة")'); await p.waitForFunction(() => /الجمعة/.test(document.querySelector('#heard').textContent));
  await state(p, 'speaking'); assert.equal(lastAsked().messages.at(-1).content, 'بروح الجمعة باچر.'); assert.ok(!JSON.stringify(lastAsked().messages).includes('الجمل'));
  assert.equal(await p.inputValue('#my-words'), 'الجمعة'); await state(p, 'listening'); await p.evaluate(() => { localStorage.removeItem('chief.my-words'); });
  // The internet drops in the middle of an answer: he says so, then carries on from the last whole sentence.
  seen.replies = [REPLY, '[curious] وبعدين؟']; cut = 140; await p.evaluate(() => { wire.says = 'تدري شصار؟'; talk(900); });
  await signed('offline'); if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/offline.png'});
  await p.waitForTimeout(1500); down = false;
  await p.waitForFunction(() => captions.at(-1) === 'وبعدين؟', null, {timeout: 25000}); assert.match(lastAsked().messages.at(-1).content, /connection dropped/);
  assert.equal(lastAsked().messages.at(-2).content, '[surprised] Wait, really? '); await state(p, 'listening');
  // Dropped while you talk: what you said waits, and is answered once it is back.
  down = true; await p.evaluate(() => { wire.says = 'شلونك يا چيف؟'; talk(900); }); await signed('offline'); await p.waitForTimeout(800); down = false;
  await state(p, 'speaking'); await state(p, 'listening');
  // A story: characters in their own voices, and cut off he knows where he was. Asked to, he turns brief.
  seen.reply = '[neutral] وقف الولد عند الباب. [surprised child] يدي! أكو ضو بالبحر! [soft old] لا تطالعه يا وليدي، هذا مو ضو. [manner: brief]';
  await p.evaluate(() => { talk(900); }); await p.waitForFunction(() => /أكو ضو/.test(captions.at(-1)), null, {timeout: 25000});
  assert.ok(await p.evaluate(() => { const a = chiefFace; return !!a; })); assert.ok(seen.eleven.some(e => e.body.text.startsWith('[small excited child] ')));
  await p.waitForTimeout(100); await p.click('#mic'); await state(p, 'listening'); delete seen.reply;
  await p.evaluate(() => { talk(900); }); await state(p, 'speaking');
  assert.match(lastAsked().messages.at(-2).content, /أكو ضو بالبحر! \[stopped\]$/); assert.match(lastAsked().system[1].text, /asked you to be brief/);
  await state(p, 'listening'); assert.equal(await p.getAttribute('#manners button:has-text("Brief")', 'aria-pressed'), 'true');
  // Told to talk Russian, he hears Russian from then on, and laughing aloud doesn't upset his lips.
  seen.reply = '[laugh haha strong] Давай по-русски! [hear: ru]';
  await p.evaluate(() => { talk(900); }); await state(p, 'speaking'); await state(p, 'listening');
  assert.ok(seen.eleven.some(e => e.body.text === '[laughs] Давай по-русски!'));
  delete seen.reply; await p.waitForFunction(() => wire.url?.includes('language_code=ru') && wire.url.includes('secondary_languages=ar&secondary_languages=en'));
  await p.click('#open-panel'); await unfold(p); await p.click('#languages button:has-text("العربية")'); await p.click('#close-panel'); await state(p, 'listening');
  // Back in Arabic, he still understands the Russian they used before.
  await p.evaluate(() => talk(900)); await state(p, 'speaking'); await state(p, 'listening');
  assert.match(await p.evaluate(() => wire.url), /language_code=ar&.*secondary_languages=en&secondary_languages=ru/);
  // If the live line goes quiet, the recording is sent instead.
  await p.evaluate(() => { wire.broken = true; talk(900); }); await state(p, 'speaking');
  assert.equal(seen.heard.length - 2, 1); assert.equal(seen.heard[0].language, 'ar'); assert.equal(seen.heard[0].type, 'audio/wav');
  assert.ok(seen.heard[0].bytes > 32000*1.2 && seen.heard[0].bytes < 32000*4, `sent ${seen.heard[0].bytes} bytes`);
  await p.evaluate(() => { wire.broken = false; }); await state(p, 'listening');
  // If the microphone hears his own words, he doesn't answer himself.
  const before = replies(); await p.evaluate(words => { wire.says = words; }, REPLY.replace(/\[[^\]]*\] /g, ''));
  await p.evaluate(() => talk(700)); await p.waitForTimeout(1500); await state(p, 'listening');
  assert.equal(replies(), before); await p.evaluate(() => { wire.says = 'شلونك يا چيف؟'; });
  // Mute lets go of the microphone.
  assert.equal(await p.textContent('#mic-label'), 'Mute'); assert.equal(await p.evaluate(() => micOn()), true);
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/live.png'});
  await p.click('#mic'); await state(p, 'idle');
  assert.equal(await p.evaluate(() => micOn()), false);

  // What he remembers shows up in the settings, goes along with the next message, and can be erased.
  seen.reply = REPLY + ' [remember: عنده قطوة] [remember: اسمه ناصر]';
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter'); await state(p, 'speaking'); await state(p, 'idle');
  delete seen.reply;
  assert.deepEqual(await p.locator('#notes span').allTextContents(), ['عنده قطوة', 'اسمه ناصر']);
  assert.ok(!(await said(p)).some(c => /remember|قطوة/.test(c)));
  await p.click('#open-panel'); await unfold(p); await p.fill('#my-fixes', 'حلو = حِلو'); await p.click('#notes button >> nth=0');
  if (process.argv[2]) { await p.locator('#my-words').scrollIntoViewIfNeeded(); await p.screenshot({path: process.argv[2] + '/settings.png'}); }
  await p.click('#close-panel');
  await p.fill('#message', 'hello'); await p.press('#message', 'Enter'); await state(p, 'speaking'); await state(p, 'idle');
  assert.match(talks(seen).at(-1).body.system[1].text, /1\. اسمه ناصر/); assert.doesNotMatch(talks(seen).at(-1).body.system[1].text, /قطوة/);
  assert.ok(seen.eleven.some(e => e.body.text.includes('حِلو')));

  // Credits run out: it says so, and stays in sight while he listens again.
  await p.reload(); await p.waitForSelector('#languages button >> nth=1', {state: 'attached'});
  seen.fail = {eleven: 401, azure: 500}; seen.why = 'quota_exceeded';
  await p.click('#mic'); await state(p, 'listening');
  await p.evaluate(() => talk(700)); await state(p, 'speaking'); await state(p, 'listening');
  assert.match(await p.textContent('#no-sound:visible'), /credits have run out/);
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/nosound.png'});
  // It goes away once he is heard.
  seen.fail = {}; const loud = await p.evaluate(() => aloud);
  await p.evaluate(() => talk(700)); await state(p, 'speaking'); await state(p, 'listening');
  assert.equal(await p.isVisible('#no-sound'), false); assert.ok(await p.evaluate(() => aloud) > loud);

  // The sound test reports each step, with the microphone off.
  await p.click('#open-panel'); await unfold(p); await p.click('#test-sound'); await p.waitForFunction(() => /Page:/.test(document.querySelector('#sound-report').textContent));
  const report = await p.textContent('#sound-report');
  assert.match(report, /Ding: played to the end\.\nChief: played to the end, [\d.]+ seconds, loud enough/); assert.equal(await p.evaluate(() => micOn()), false);
  if (process.argv[2]) await p.screenshot({path: process.argv[2] + '/report.png'});

  // The same page in Arabic, on a phone.
  await p.setViewportSize({width: 390, height: 844});
  await p.click('#page-languages button:has-text("العربية")');
  await p.waitForFunction(() => document.documentElement.dir === 'rtl' && document.querySelector('#mic-label').textContent === 'سولف');
  await p.waitForSelector('#stage[data-ready]'); await p.waitForTimeout(1500);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.argv[2]) { await p.screenshot({path: process.argv[2] + '/arabic.png'}); await p.click('#open-panel'); await unfold(p); await p.screenshot({path: process.argv[2] + '/arabic-panel.png'}); await p.click('#close-panel'); }
  await p.evaluate(() => localStorage.removeItem('chief.page'));

  settings = {ACCESS_CODE: 'x'};
  await p.reload(); await p.fill('#message', 'hi'); await p.press('#message', 'Enter');
  await p.waitForFunction(() => /ANTHROPIC_API_KEY/.test(document.querySelector('#status').textContent));
  assert.deepEqual(errors, []);
  console.log('All site checks passed.');
} finally { await browser.close(); http.close(); http.closeAllConnections(); }
