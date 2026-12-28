// Makes Kuwaiti sentences that are finished, and ones that stop half way for breath, and writes down what is heard
// of each. For trying out ways to tell the two apart. Costs a few cents.
import {writeFileSync, readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const KEY = process.env.KEY.trim(), VOICES = {saqr: 'KylrHp6ZWnFm3rme6tlU', salem: 'G1QUjBCuRBbLbAmYlTgl'};
const DONE = ['أمس رحت البحر مع الربع.', 'شرايك نطلع نتعشى الليلة؟', 'والله تعبان من الدوام.', 'ولدي نجح بالمدرسة.', 'لا ما أبي قهوة.', 'منو فاز أمس بالمباراة؟', 'الجو اليوم حلو وايد.', 'خلصت شغلي وراجع البيت.', 'اشتريت سيارة يديدة.', 'أمي تسلم عليك.', 'إي والله صج.', 'ما نمت أمس زين.', 'شنو سويت اليوم؟', 'السفر الأسبوع الياي إن شاء الله.', 'قلت له ما يصير چذي.', 'القطوة أكلت السمچ كله.', 'طلعنا البر وكان الجو بارد.', 'مشكور ما قصرت.', 'وصلت المطار متأخر وراحت علي الطيارة.', 'خلاص باچر أكلمك.'];
const HALF = [['أمس رحت البحر مع', 'خوي العود وعياله.'], ['شفت الريال اللي', 'كان واقف عند الباب.'], ['والله أنا كنت أبي', 'أقول لك شي مهم.'], ['لما وصلت البيت', 'لقيت الباب مفتوح.'], ['الموضوع إن السيارة', 'خربت علينا بالطريق.'], ['رحت السوق واشتريت', 'خبز وحليب وبيض.'], ['أفكر أغير الشغل بس', 'خايف من القرار.'], ['خوي الصغير', 'سافر أمس لندن.'], ['إذا خلصت بدري', 'أمر عليك العصر.'], ['قال لي المدير', 'إن الدوام باچر من بيتهم.'], ['الأكل كان حلو', 'بس غالي وايد.'], ['عيالي الثلاثة', 'كلهم بالمدرسة الحين.'], ['تدري شنو صار اليوم', 'وأنا راجع من الدوام؟'], ['كنا قاعدين بالديوانية', 'وفجأة انطفت الكهربا.'], ['المشكلة مو بالفلوس', 'المشكلة بالوقت.'], ['أبي أسألك عن', 'أحسن مطعم سمچ بالديرة.'], ['سالم وناصر', 'تهاوشوا أمس مرة ثانية.'], ['قبل لا أنام', 'أحب أقرا شوي.'], ['الدكتور قال لازم', 'أخفف من السكر.'], ['من يوم رجعت من السفر', 'وأنا تعبان.']];
const say = async (voice, text) => { const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_64`, {method: 'POST', headers: {'xi-api-key': KEY, 'content-type': 'application/json'}, body: JSON.stringify({text, model_id: 'eleven_v4_turbo', language_code: 'ar', voice_settings: {similarity_boost: .75, stability: .4}})}); if (!r.ok) throw Error(r.status + ' ' + (await r.text()).slice(0, 200)); return r.json(); };
const hear = async file => { const f = new FormData(); f.set('model_id', 'scribe_v2'); f.set('language_code', 'ar'); f.set('timestamps_granularity', 'none'); f.set('file', new Blob([readFileSync(file)]), 'a.wav'); return (await (await fetch('https://api.elevenlabs.io/v1/speech-to-text', {method: 'POST', headers: {'xi-api-key': KEY}, body: f})).json()).text; };
for (const [name, voice] of Object.entries(VOICES)) for (const [i, item] of [...DONE, ...HALF].entries()) {
  try {
    const half = Array.isArray(item), text = half ? `${item[0]}... ${item[1]}` : item, {audio_base64, alignment: a} = await say(voice, text);
    writeFileSync('a.mp3', Buffer.from(audio_base64, 'base64'));
    // Where the last letter before the pause ends.
    const at = half ? a.character_end_times_seconds[item[0].length - 1] + .05 : 99;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'a.mp3', '-t', String(at), '-ac', '1', '-ar', '16000', 'a.wav']); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'a.wav', '-c:a', 'libopus', '-b:a', '24k', 'a.ogg']);
    console.log('PAUSE ' + JSON.stringify({name, i, half, text, heard: await hear('a.wav'), sound: readFileSync('a.ogg').toString('base64')}));
  } catch (e) { console.log('PAUSE-FAILED', name, i, e.message); }
}
