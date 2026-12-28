// Times the parts of a reply with the real Claude and ElevenLabs: how long until his first words, until his first
// sentence is whole, and until its sound is there. Also tries how his face is told what to do while you talk.
// Costs a few cents. Needs ANTHROPIC_API_KEY and ELEVENLABS_API_KEY.
import {readFileSync} from 'node:fs';
import server from '../server/index.js';

const env = {ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY?.trim(), ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY?.trim(), ACCESS_CODE: 'here'};
const post = (path, body, cookie) => server.fetch(new Request('https://chief.test/api/' + path, {method: 'POST', headers: {...(cookie && {cookie})}, body: JSON.stringify(body)}), env);
const cookie = (await post('login', {code: 'here'})).headers.get('set-cookie').split(';')[0];
const middle = a => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]);

const SAID = ['شلونك اليوم؟', 'تعبان من الدوام والله', 'أمس رحت البحر مع الربع ووناسة', 'شرايك أغير سيارتي؟', 'I finally finished that project I told you about.', 'أبوي يقول الجو بيبرد باچر', 'منو أحسن لاعب عندك بالقادسية؟', 'ولدي نجح بالمدرسة', 'What should I eat tonight?'];
// What a real call sends along: his notes, his day, a longer talk, and with the camera on, your picture (here his own).
const day = new Date().toLocaleDateString('en-CA', {timeZone: 'Asia/Kuwait'}), user = content => ({role: 'user', content}), chief = content => ({role: 'assistant', content});
const CALL = {
  notes: ['اسمه ناصر', 'يشتغل بشركة بالشرق', 'عنده ولدين', 'بيننا: وزير النسيان', 'يحب الكشتات'], hears: 'ar-KW', place: 'car', rings: 'on',
  life: {date: day, made: Date.now(), today: ['طلعت السوق مع أمي ونسيت الخبز', 'ضاري اخترع قانون جديد بالورق'], stories: [{title: 'بيت بو ناصر', since: '2026-12-10', soFar: 'المقاول غيّر لون الصالة مرة ثالثة وبو ناصر ساكت.'}], goal: 'لقى طعم جديد', mood: 'رايق', opinion: 'الكرك بالزعفران غلط', football: '', ask: '', surprise: ''},
};
const TALK = [user('هلا'), chief('[smile] هلا والله! شخبارك؟'), user('زين الحمد لله، توني راد من الدوام'), chief('[soft] الله يعطيك العافية. [curious] شلون كان الدوام اليوم؟'), user('عادي، بس زحمة'), chief('[amused] زحمة الفحيحيل؟ [skeptical] هذي مو زحمة، هذي عقوبة.')];
const WAYS = {plain: {more: {}, talk: [user('هلا'), chief('[smile] هلا والله!')]}, 'a call': {more: CALL, talk: TALK}, 'a call, camera on': {more: {...CALL, sight: readFileSync(new URL('./you.jpg', import.meta.url)).toString('base64')}, talk: TALK}, 'a call, his first reaction already said': {more: {...CALL, opened: true}, talk: TALK}};
for (const [kind, {more, talk}] of Object.entries(WAYS)) {
const rows = [];
for (const text of SAID) {
  const t0 = performance.now(), r = await post('chat', {messages: [...talk, user(text)], ...more, timeZone: 'Asia/Kuwait', open: true, phone: 'on', say: {soon: true}}, cookie);
  const row = {}, now = () => performance.now() - t0; let rest = '', size = 0, said = '';
  for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + part).split('\n'); rest = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const {t, v, a, z} = JSON.parse(line);
      if (t) row.words ??= now();
      if (v) { row.sentence = now(); row.letters = v.text.length; said = v.text; }
      if (a) { size += (JSON.parse(a).audio_base64 ?? '').length*.75; if (size > 6000) row.starts ??= now(); }
      if (z) { row.whole = now(); row.starts ??= row.whole; }
    }
  }
  if (!row.whole) { console.log('no sound for:', text); continue; }
  rows.push(row); console.log(JSON.stringify(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Math.round(v)]))), said);
}
// starts: a browser that plays sound while it arrives can begin. whole: one that waits for all of it can, as iPhones do.
console.log('GAP medians, ms:', kind, JSON.stringify(Object.fromEntries(Object.keys(rows[0]).map(k => [k, middle(rows.map(r => r[k] ?? 0))]))));
}

// The first reaction: which one, and how soon.
const {OPENERS} = await import('../public/js/openers.js'), {languageOf} = await import('../public/js/languages.js'), quick = [];
for (const [text, said = 'زين الحمد لله، إنت شخبارك؟'] of [...SAID.map(s => [s]), ['أمي دخلت المستشفى اليوم'], ['جدي توفى أمس'], ['الساعة كم الحين؟'], ['إي'], ['لا، غلطان، مو چذي', 'عاصمة أستراليا سيدني.'], ['مع السلامة چيف'], ['قول لي سالفة طويلة'], ['وطحت بالماي بثيابي والكل يضحك'], ['I got the job!'], ['My flight got cancelled again'], ['شرايك بالقهوة التركية؟'], ['طردوني من الشغل'], ['هلا چيف'], ['مشكور على النصيحة'], ['أمس كنت بالبيت وبعدين رحت'], ['عندي حرارة من أمس'], ['السعر صار ثلاث آلاف دينار تخيل!']]) {
  const language = languageOf(text), from = performance.now(), {n} = await (await post('open', {text, said, language, can: OPENERS[language].map((_, i) => i)}, cookie)).json(); quick.push(performance.now() - from);
  console.log(`OPEN ${Math.round(quick.at(-1))} ms | ${text} | ${OPENERS[language][n]?.[0] ?? '(nothing)'}`);
}
console.log('OPEN median, ms:', middle(quick));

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
