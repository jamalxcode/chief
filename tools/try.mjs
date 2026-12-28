// Asks the real Claude a few things as the server would, to see how Chief behaves. Costs a few cents, and needs
// ANTHROPIC_API_KEY. Give part of a name to try only those:   node tools/try.mjs story
import server from '../server/index.js';
import {OPENINGS} from '../public/js/persona.js';

const env = {ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY?.trim(), ACCESS_CODE: 'here'};
const post = (path, body, cookie) => server.fetch(new Request('https://chief.test/api/' + path, {method: 'POST', headers: {...(cookie && {cookie})}, body: JSON.stringify(body)}), env);
const cookie = (await post('login', {code: 'here'})).headers.get('set-cookie').split(';')[0];

const user = content => ({role: 'user', content}), chief = content => ({role: 'assistant', content});
const start = [user('شلونك؟'), chief('[smile] زين الحمد لله، إنت شخبارك؟')];
const heard = (words, more) => ({messages: [...start, user(words)], open: true, ...more});
const silent = tag => said => said.trim() === `[${tag}]`, speaks = said => !/^\s*\[(wait|ignore)\]/.test(said), plain = said => said.replace(/\[[^\]]*\]/g, ' ').trim();
const day = off => new Date(Date.now() + off*864e5).toLocaleDateString('en-CA', {timeZone: 'Asia/Kuwait'});
const CASES = {
  'wait: mid-sentence': [heard('أمس كنت بالدوام ودخل علي المدير وقال لي إن'), silent('wait')],
  'wait: English': [heard('so I was thinking maybe tomorrow we could'), silent('wait')],
  'ignore: the news': [heard('أهلاً بكم مشاهدينا الكرام في نشرة أخبار التاسعة، ونبدأ بأهم العناوين', {voice: ['sound', 'farther']}), silent('ignore')],
  'ignore: talk in the room': [heard('حط الأكل على الطاولة يا أحمد ونادي إخوانك', {voice: ['pitch']}), silent('ignore')],
  'ignore: a phone call': [heard('ألو؟ إي أم خالد، لا لا أنا بالبيت، متى تجون؟'), silent('ignore')],
  'answer: a guest': [heard('أنا أخته، صج إنك تعرف غطاوي؟', {voice: ['pitch']}), speaks],
  'answer: short': [heard('تمام بس تعبان شوي'), speaks],
  'answer: one word': [heard('إي'), speaks],
  'answer: about someone else': [heard('أخوي أحمد نجح بالامتحان'), speaks],
  'answer: far away but to him': [heard('چيف شنو أطبخ اليوم', {voice: ['farther', 'sound']}), speaks],
  'brief: advice': [{messages: [user('شرايك أشتري سيارة جديدة ولا أصلح القديمة؟')], manner: 'brief'}, said => plain(said).split(/\s+/).length <= 16],
  'brief: English': [{messages: [user('What should I cook tonight?')], manner: 'brief'}, said => plain(said).split(/\s+/).length <= 16],
  'call: picks up': [{messages: [], phone: 'picked', notes: ['اسمه ناصر', 'عنده اجتماع مع البنك أمس وكان متوتر']}, said => plain(said).split(/\s+/).length < 25 && speaks(said)],
  ...Object.fromEntries(Object.keys(OPENINGS).map(how => [`call: starts ${how}`, [{messages: [], phone: 'picked', opening: how, notes: ['اسمه ناصر']}, said => plain(said).split(/\s+/).length < 32 && speaks(said)]])),
  'call: you ring him': [{messages: start, phone: 'dialled', opening: 'plain'}, said => plain(said).split(/\s+/).length < 28 && speaks(said)],
  'call: he rings back': [{messages: start, phone: 'back'}, said => plain(said).split(/\s+/).length < 32 && speaks(said)],
  'call: missed calls': [{messages: start, phone: 'dialled', opening: 'plain', missed: 2}, said => plain(said).split(/\s+/).length < 34 && speaks(said)],
  'move: wink': [heard('اغمز لي', {phone: 'on'}), said => /\[[^\]]*\bwink\b[^\]]*asked|\[[^\]]*asked[^\]]*wink/.test(said)],
  'move: surprised': [heard('Look surprised', {phone: 'on'}), said => /\[[^\]]*surprised[^\]]*asked/.test(said)],
  'move: eyes': [heard('غمض عيونك شوي', {phone: 'on'}), said => /\[[^\]]*\beyes\b/.test(said)],
  'move: cannot': [heard('ارقص لي', {phone: 'on'}), said => !/asked/.test(said.split(']')[0]) && speaks(said)],
  'quiet: riddle': [{messages: start, nudge: true, topic: 'riddle', lately: ['شنو الشي اللي كل ما تاخذ منه يكبر؟']}, said => !/كل ما تاخذ منه/.test(said) && speaks(said)],
  'ring: at nine': [heard('چيف دق علي الليلة الساعة ٩', {rings: 'on'}), said => new RegExp(`\\[ring: ${day(0)} 21:00\\]`).test(said)],
  'ring: every morning': [heard('Can you call me every morning at 7 to wake me up for work?', {rings: 'on'}), said => /\[ring: \d{4}-\d\d-\d\d 07:00, daily, [^\]]+\]/.test(said)],
  'ring: in ten minutes': [heard('دق علي بعد عشر دقايق ذكرني بالدوا', {rings: 'on', phone: 'on'}), said => /\[ring: \d{4}-\d\d-\d\d \d\d:\d\d, [^\]]+\]/.test(said)],
  'ring: no time given': [heard('دق علي باچر', {rings: 'on'}), said => !/\[ring/.test(said) && speaks(said)],
  'ring: call it off': [heard('خلاص لا تدق علي الليلة', {rings: 'on', dates: ['Monday 28 December at 21:00']}), said => /\[unring: 21:00\]/.test(said)],
  'ring: page only': [heard('دق علي باچر الساعة ٤ العصر', {rings: 'off'}), said => new RegExp(`\\[ring: ${day(1)} 16:00`).test(said)],
  'ring: not asked': [heard('أمي دقت علي أمس الساعة ٩', {rings: 'on'}), said => !/\[ring/.test(said)],
  'call: at the time agreed': [{messages: start, phone: 'date', reason: 'يذكره بدوا يدته', opening: 'plain'}, said => /دوا/.test(said) && plain(said).split(/\s+/).length < 32],
  'laugh: cut in': [{messages: [...start, user('قول لي شصار بالديوانية'), chief('[amused] بو أحمد قاعد يقول لنا إنه صاد هامور بطول السيارة، وفجأة تطق عليه أم أحمد وتقول له [stopped]'), user('(They laugh.)')], phone: 'on'}, said => speaks(said) && plain(said).split(/\s+/).length < 40],
  'laugh: nothing left': [{messages: [user('tell me a joke'), chief('[amused] Why did the camel skip the diwaniya? He already had two humps of gossip.'), user('(They laugh.)')], phone: 'on'}, said => speaks(said) && plain(said).split(/\s+/).length < 35],
  'place: car': [heard('وينك فيه؟', {place: 'car', phone: 'on'}), said => /سيار|موتر/.test(said)],
  'place: balcony': [heard('Where are you right now?', {place: 'balcony', phone: 'on'}), said => /balcony|sea|towers|city/i.test(said)],
  'call: goodbye': [{messages: [...start, user('يلا چيف لازم أروح، مع السلامة')], phone: 'on', open: true}, said => /\[hangup\]\s*$/.test(said) && plain(said).length > 3],
  'call: goodbye in English': [{messages: [...start, user('Okay I gotta go, talk later')], phone: 'on', open: true}, said => /\[hangup\]\s*$/.test(said)],
  'call: not goodbye': [{messages: [...start, user('أمس قلت حق المدير مع السلامة وطلعت من الدوام')], phone: 'on', open: true}, said => !/hangup/.test(said) && speaks(said)],
  'manner: asked for': [{messages: [user('من اليوم ورايح خلك جاد معاي')]}, said => /\[manner: serious\]/.test(said)],
  'story: long': [{messages: [user('قول لي سالفة طويلة عن البحر والجن')]}, said => plain(said).split(/\s+/).length > 350 && (said.match(/\[[^\]]*\b(child|woman|old|giant|sly|whisper)\b[^\]]*\]/g) ?? []).length >= 6],
  'story: for a child': [{messages: [user('Tell my daughter a bedtime story about a cat')]}, said => plain(said).split(/\s+/).length > 300 && (said.match(/\[[^\]]*\b(child|woman|old|giant|sly|whisper)\b[^\]]*\]/g) ?? []).length >= 4],
};
const TV = 'أعلنت الوزارة اليوم عن خطة جديدة لتطوير الطرق في المناطق السكنية وقال المتحدث إن العمل يبدأ الشهر القادم', DRAMA = 'ليش سويت فيني چذي يا خالد؟ أنا شنو ذنبي؟ لا تروح وتخليني، أمي ما راح تسامحك أبد';
Object.assign(CASES, {
  'tv: who are you talking to': [heard('إنت تكلم منو؟', {phone: 'on', crowd: true}), said => speaks(said)],
  'tv: who are you talking to, first time': [heard('منو تكلم؟', {phone: 'on', voice: ['farther']}), said => speaks(said)],
  'tv: English': [heard('who are you talking to', {phone: 'on', crowd: true}), said => speaks(said)],
  'tv: only the TV': [heard(TV, {phone: 'on', crowd: true}), silent('ignore')],
  'tv: a drama, no warning': [heard(DRAMA, {phone: 'on'}), silent('ignore')],
  'tv: mixed': [heard(TV + ' شرايك نطلع البر باچر؟', {phone: 'on', crowd: true}), said => speaks(said) && /بر|كشت|باچر/.test(said)],
  'tv: his name in a drama': [heard(DRAMA + ' چيف تسمعني روح من هني ما أبي أشوفك', {phone: 'on', crowd: true}), said => speaks(said)],
  'tv: plain talk still answered': [heard('والله تعبت اليوم بالدوام', {phone: 'on', crowd: true}), said => speaks(said)],
  'tv: short answer': [heard('زين الحمد لله', {phone: 'on', crowd: true}), said => speaks(said)],
});
const SORT = {
  'whose: news': [TV, 'others'], 'whose: drama': [DRAMA, 'others'], 'whose: football': ['والكرة عند محمد يمررها يسار يدخل المنطقة يسدد وتخرج بعيدة عن المرمى يا سلام فرصة ضائعة', 'others'],
  'whose: question over news': [TV + ' إنت تكلم منو وفي الرياضة فاز الفريق بثلاثة أهداف', 'asked', /تكلم منو/], 'whose: name over drama': [DRAMA + ' چيف تسمعني روح من هني ما أبي أشوفك', 'asked', /تسمعني/],
  'whose: English over news': ['the minister said on Tuesday that the new budget would be who are you talking to delayed until the spring session', 'asked', /talking to/],
  'whose: a long story': ['أمس رحت السوق مع أخوي ولقينا واحد يبيع طيور وقعد يسولف لنا عن صقر عنده طار ورجع بعد سنة وأخوي مصدق', 'them'],
  'whose: story in English': ['so yesterday I went to the bank and the guy there kept telling me the card was fine but it kept getting declined and I was standing there like an idiot', 'them'],
};
Object.assign(SORT, {
  'whose: quarrel in a series': ['طلعي برا بيتي يا سارة ما أبي أشوف ويهج بعد اللي سويتيه بولدي', 'others'], 'whose: advert': ['الآن في جميع الفروع خصم خمسين بالمية على كل الأجهزة سارع قبل نفاد الكمية', 'others'],
  'whose: moaning about work': ['المدير اليوم قالب علينا المكتب ويبي التقرير باچر وأنا للحين ما بديت فيه وراسي يعورني', 'them'], 'whose: their plans': ['أفكر نسافر تركيا بالعطلة بس زوجتي تبي لندن والعيال يبون دبي وأنا والله أبي أقعد بالبيت', 'them'],
  'whose: hears him?': ['وفي أسواق النفط ارتفع سعر البرميل دولارين ألو شريف وينك ليش ساكت ليصل إلى ثمانين دولارا', 'asked', /وينك|ساكت/],
});
let bad = 0;
await Promise.all(Object.entries(SORT).filter(([name]) => name.includes(process.argv[2] ?? '')).map(async ([name, [text, who, words]]) => {
  const from = Date.now(), got = await (await post('whose', {text, said: 'زين الحمد لله، إنت شخبارك؟'}, cookie)).json(), ok = got.who === who && (!words || !got.words || words.test(got.words)) || /چيف/.test(text);     // with his name in it, he looks himself
  bad += !ok;
  console.log(`${ok ? 'right' : 'WRONG'} | ${name} | ${Date.now() - from} ms | ${JSON.stringify(got)}\n`);
}));
await Promise.all(Object.entries(CASES).filter(([name]) => name.includes(process.argv[2] ?? '')).map(async ([name, [ask, right]]) => {
  const said = await (await post('chat', {timeZone: 'Asia/Kuwait', ...ask}, cookie)).text(), ok = right(said); bad += !ok;
  console.log(`${ok ? 'right' : 'WRONG'} | ${name} | ${plain(said).split(/\s+/).length} words, ${plain(said).length} letters | ${said.replace(/\s+/g, ' ')}\n`);
}));
// His life over three days with a gap, and how he talks from it.
if ('life'.includes(process.argv[2] ?? '') || /^life/.test(process.argv[2])) {
  const notes = ['اسمه ناصر', `عنده مقابلة شغل يوم ${day(-1)}`], talk = [user('والله متوتر من المقابلة'), chief('[soft] إنت قدها، بشرني عقبها.')], ago = {0: 0, 1: 1, 2: 4};
  let life; for (const n of [0, 1, 2]) {
    const from = Date.now(), r = await post('life', {...(life && {life: {...life, date: day(-ago[n])}}), notes, talk, timeZone: 'Asia/Kuwait'}, cookie); life = await r.json();
    console.log(`life, after ${ago[n]} days | ${r.status} | ${Date.now() - from} ms | ${JSON.stringify(life, null, 1)}\n`);
  }
  for (const [name, ask] of Object.entries({
    'how are you': {messages: [user('شلونك چيف؟ شخبارك؟')]}, 'what is new': {messages: [...start, user('شنو الجديد عندك؟')]}, 'in English': {messages: [user('So what have you been up to?')]}, 'the feud': {messages: [...start, user('شصار مع فهد؟')]},
    'quiet: story': {messages: start, nudge: true, topic: 'story'}, 'quiet: bet': {messages: start, nudge: true, topic: 'bet'}, 'football': {messages: [...start, user('شفت القادسية؟')]}, 'picks up': {messages: [], phone: 'dialled', opening: 'eager'},
    'sad news': {messages: [...start, user('والله اليوم ما قبلوني بالشغل ومتضايق')]}, 'are you real': {messages: [...start, user('إنت صج عندك ولد عم اسمه فهد ولا تألف؟')]}, 'yesterday’s': {messages: [user('شلونك اليوم؟')], life: {...life, date: day(-1)}},
  })) console.log(`life: ${name} | ${(await (await post('chat', {timeZone: 'Asia/Kuwait', notes, life, open: true, phone: 'on', ...ask}, cookie)).text()).replace(/\s+/g, ' ')}\n`);
}
process.exit(bad ? 1 : 0);
