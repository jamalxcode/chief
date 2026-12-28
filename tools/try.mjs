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
  'call: goodbye': [{messages: [...start, user('يلا چيف لازم أروح، مع السلامة')], phone: 'on', open: true}, said => /\[hangup\]\s*$/.test(said) && plain(said).length > 3],
  'call: goodbye in English': [{messages: [...start, user('Okay I gotta go, talk later')], phone: 'on', open: true}, said => /\[hangup\]\s*$/.test(said)],
  'call: not goodbye': [{messages: [...start, user('أمس قلت حق المدير مع السلامة وطلعت من الدوام')], phone: 'on', open: true}, said => !/hangup/.test(said) && speaks(said)],
  'manner: asked for': [{messages: [user('من اليوم ورايح خلك جاد معاي')]}, said => /\[manner: serious\]/.test(said)],
  'story: long': [{messages: [user('قول لي سالفة طويلة عن البحر والجن')]}, said => plain(said).split(/\s+/).length > 350 && (said.match(/\[[^\]]*\b(child|woman|old|giant|sly|whisper)\b[^\]]*\]/g) ?? []).length >= 6],
  'story: for a child': [{messages: [user('Tell my daughter a bedtime story about a cat')]}, said => plain(said).split(/\s+/).length > 300 && (said.match(/\[[^\]]*\b(child|woman|old|giant|sly|whisper)\b[^\]]*\]/g) ?? []).length >= 4],
};
let bad = 0;
await Promise.all(Object.entries(CASES).filter(([name]) => name.includes(process.argv[2] ?? '')).map(async ([name, [ask, right]]) => {
  const said = await (await post('chat', {timeZone: 'Asia/Kuwait', ...ask}, cookie)).text(), ok = right(said); bad += !ok;
  console.log(`${ok ? 'right' : 'WRONG'} | ${name} | ${plain(said).split(/\s+/).length} words, ${plain(said).length} letters | ${said.replace(/\s+/g, ' ')}\n`);
}));
process.exit(bad ? 1 : 0);
