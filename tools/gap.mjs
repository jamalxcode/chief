// Times the parts of a reply with the real Claude and ElevenLabs: how long until his first words, until his first
// sentence is whole, and until its sound is there, as a browser that plays it while it arrives needs it and as one
// that waits for all of it does (Safari and iPhones). Also tries how his face is told what to do while you talk.
// Costs a few cents. Needs ANTHROPIC_API_KEY and ELEVENLABS_API_KEY.
import server from '../server/index.js';
import {BeatParser} from '../public/js/brain.js';

const env = {ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY?.trim(), ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY?.trim(), ACCESS_CODE: 'here'};
const post = (path, body, cookie) => server.fetch(new Request('https://chief.test/api/' + path, {method: 'POST', headers: {...(cookie && {cookie})}, body: JSON.stringify(body)}), env);
const cookie = (await post('login', {code: 'here'})).headers.get('set-cookie').split(';')[0];
const middle = a => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]);

const SAID = ['شلونك اليوم؟', 'تعبان من الدوام والله', 'أمس رحت البحر مع الربع ووناسة', 'شرايك أغير سيارتي؟', 'I finally finished that project I told you about.', 'أبوي يقول الجو بيبرد باچر', 'منو أحسن لاعب عندك بالقادسية؟', 'ولدي نجح بالمدرسة', 'What should I eat tonight?'];
const rows = [];
for (const text of SAID) {
  const t0 = performance.now(), r = await post('chat', {messages: [{role: 'user', content: 'هلا'}, {role: 'assistant', content: '[smile] هلا والله!'}, {role: 'user', content: text}], timeZone: 'Asia/Kuwait', open: true, phone: 'on'}, cookie);
  let all = '', words = 0, whole = 0, soon = 0, beat, part; const quick = new BeatParser(b => { if (!part) { part = b; soon = performance.now() - t0; } }, undefined, undefined, true), parser = new BeatParser(b => { if (!beat) { beat = b; whole = performance.now() - t0; } });
  for await (const part of r.body.pipeThrough(new TextDecoderStream())) { words ||= performance.now() - t0; all += part; parser.push(all); quick.push(all); }
  parser.push(all, true); quick.push(all, true);
  const row = {words, whole, soon, letters: beat.text.length, first: part.text.length};
  for (const [name, say] of [['all', beat.text], ['start', part.text]]) {
    const from = performance.now(), v = await post('speak', {text: say, mood: beat.mood}, cookie); let size = 0;
    for await (const p of v.body) { size += p.length; if (size > 8000) row[name + 'Early'] ??= performance.now() - from; }
    row[name] = performance.now() - from; row[name + 'Early'] ??= row[name];
  }
  // From the pause that sets him off to his first sound: playing as it arrives, waiting for it all, and in parts.
  Object.assign(row, {streamed: whole + row.allEarly, waited: whole + row.all, inParts: soon + row.start});
  rows.push(row); console.log(JSON.stringify(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Math.round(v)]))), beat.text);
}
console.log('GAP medians, ms:', JSON.stringify(Object.fromEntries(Object.keys(rows[0]).map(k => [k, middle(rows.map(r => r[k] ?? 0))]))));

const FEEL = {
  concern: ['أمس يدتي طاحت بالحمام ودوها المستشفى', 'كنت فرحان بالوظيفة بس أمس قالوا لي ما نبيك', 'my dog has been sick all week and'],
  surprised: ['كنت قاعد بالبيت عادي وفجأة طاح السقف', 'so I open the door and there is a camel standing there'],
  smile: ['أختي يابت ولد أمس', 'I got the job!'],
  amused: ['المهم أبوي لبس نعال أمي وطلع الدوام وما درى', 'he put salt in the tea instead of sugar and drank all of it to be polite'],
  soft: ['رحت السوق وشريت خبز وحليب', 'tomorrow I have to go to the bank and then home'],
};
const NEAR = {amused: ['laugh', 'smile'], smile: ['laugh', 'amused', 'surprised'], surprised: ['laugh', 'amused', 'concern'], soft: ['neutral', 'smile', 'curious'], concern: ['serious']};
const took = [];
for (const [want, lines] of Object.entries(FEEL)) for (const text of lines) {
  const from = performance.now(), felt = await (await post('feel', {text}, cookie)).json(); took.push(performance.now() - from);
  console.log(`${felt.mood === want ? 'right' : NEAR[want].includes(felt.mood) ? 'near ' : 'WRONG'} | wanted ${want} | ${JSON.stringify(felt)} | ${Math.round(took.at(-1))} ms | ${text}`);
}
console.log('FEEL median, ms:', middle(took));
