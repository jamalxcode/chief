// Where words and sentences begin and end in each language, and whether what was heard is their own voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import {count, bare, sameWords, isEcho} from '../public/js/words.js';
import {BeatParser} from '../public/js/brain.js';
import {tongueOf} from '../public/js/languages.js';

test('in Hindi and Bengali other words are other words', () => {
  assert.ok(!isEcho('मेरी बैठक कल सुबह है', ['अच्छा, तो हम पहले बजट की बात करेंगे, फिर टीम के काम की और आखिर में समय की।'], ''));
  assert.ok(!isEcho('আমার মিটিং কাল সকালে', ['ঠিক আছে, আগে বাজেটের কথা বলি, তারপর দলের কাজ আর শেষে সময়।'], ''));
  assert.ok(isEcho('तो हम पहले बजट की बात करेंगे', ['अच्छा, तो हम पहले बजट की बात करेंगे।'], ''));
  assert.ok(isEcho('আগে বাজেটের কথা বলি', ['ঠিক আছে, আগে বাজেটের কথা বলি।'], ''));
  assert.ok(!sameWords('मैं घर गया', 'में घर गये')); assert.ok(!sameWords('আমি যাই', 'আমি যাও'));
  assert.ok(sameWords('मैं घर गया।', 'मैं घर गया')); assert.ok(sameWords('ज़रूरी बात', 'ज़रूरी बात'), 'one letter written two ways');
});
test('in Chinese her own voice is known, even heard a little differently, and yours is let through', () => {
  const hers = ['我觉得这件事可以先跟客户谈一谈，明天的会议再决定价格。'];
  for (const said of ['我觉得这件事可以先跟客户谈一谈', '明天的会议再决定价格', '明天的会议在决定价格', '这件是可以先跟客户谈一谈']) assert.ok(isEcho(said, hers, ''), said);
  for (const said of ['我的客户明天不来', '价格我还没有想好', '你可以先说说你的看法吗', '好，那我们开始吧']) assert.ok(!isEcho(said, hers, ''), said);
  assert.ok(!isEcho('没问题', ['好，没问题。'], '好，没问题。')); assert.ok(isEcho('没问题', ['好，没问题。'], '好，没问题。', {over: true}));
  assert.ok(!isEcho('明天的会议在决定价格', hers, '', {yours: true}));
  assert.ok(sameWords('你好，明天见。', '你好明天见')); assert.ok(!sameWords('明天见', '后天见'));
});
test('words are counted in Chinese too', () => {
  assert.equal(count('我想跟你说一下昨天公司里发生的事情'), 11); assert.equal(count('我们明天有 meeting 吗？'), 5);
  assert.ok(count('好的') < 3); for (const s of ['', 'one two  three', 'شلونك اليوم', 'मैं घर गया']) assert.equal(count(s), s.split(/\s+/).length);
});
test('for Chief all of it is as it was', () => {
  const oldBare = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const plain = t => t.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/چ/g, 'ج').replace(/گ/g, 'ق').match(/[\p{L}\p{N}]+/gu) ?? [];
  const pairs = w => { const p = []; for (let i = 0; i < w.length - 1; i++) p.push(w.slice(i, i + 2)); return p; };
  const near = (a, b) => { if (a === b) return true; const x = pairs(a), y = pairs(b); return a.length > 3 && b.length > 3 && 2*x.filter(p => y.includes(p)).length/(x.length + y.length) >= .6; };
  const old = (said, lately, last, {yours, over}) => {
    const theirs = plain(said), mine = [...new Set(plain(lately.join(' ')))], share = theirs.filter(w => mine.some(m => near(w, m))).length/theirs.length;
    if (theirs.length >= 3) return share > (yours ? .95 : .75);
    if (!theirs.length || yours || !over) return false;
    const end = plain(last).slice(-3); return theirs.every(w => end.includes(w));
  };
  const bits = 'هلا والله، شلونك؟ گلت له وين رايح أنا إنت مُو الدوانية ديوانية [smile] [laugh nod] Hello, there you’re don’t it’s well-known Привет, как дела? ещё Ça va été où გამარჯობა როგორ ხარ? 12 3.5 … — می‌خوام چذي سالفة السالفه on'.split(' ');
  const line = n => Array.from({length: Math.random()*n | 0}, () => bits[Math.random()*bits.length | 0]).join(' '); let echoes = 0;
  for (let i = 0; i < 20000; i++) {
    const b = line(14), c = line(5), a = i % 2 ? line(8) : `${(i % 4 ? b : c).split(' ').slice(-6).join(' ')} ${line(2)}`, how = {yours: Math.random() < .3, over: Math.random() < .5};
    assert.equal(bare(a), oldBare(a)); assert.equal(count(a), a.split(/\s+/).length);
    const was = old(a, [b, c], c, how); echoes += was; assert.equal(isEcho(a, [b, c], c, how), was, JSON.stringify([a, b, c, how]));
  }
  assert.ok(echoes > 500);
});
test('she starts on her first sentence as soon as it is there, in every script', () => {
  const said = (text, soon) => { const out = []; const p = new BeatParser(b => out.push(b.text), undefined, undefined, soon); let first; for (let i = 1; i <= text.length; i++) { p.push(text.slice(0, i)); if (out.length && !first) first = i; } p.push(text, true); return {out, first}; };
  for (const [text, ...parts] of [
    ['[smile] 你好！明天的会议准备好了吗？我们先谈重点。', '你好！', '明天的会议准备好了吗？', '我们先谈重点。'],
    ['[smile] 她说：“好吧。”然后就走了。', '她说：“好吧。”', '然后就走了。'], ['[smile] 真的吗？！太好了。', '真的吗？！', '太好了。'],
    ['[smile] नमस्ते। कल बात करते हैं।', 'नमस्ते।', 'कल बात करते हैं।'], ['[smile] ঠিক আছে। কাল কথা হবে।', 'ঠিক আছে।', 'কাল কথা হবে।'], ['[smile] ٹھیک ہے۔ کل بات کرتے ہیں۔', 'ٹھیک ہے۔', 'کل بات کرتے ہیں۔'],
    ['[smile] It’s 3.5 now. Wait... what?', 'It’s 3.5 now.', 'Wait... what?'],
  ]) { const {out, first} = said(text); assert.deepEqual(out, parts); assert.ok(first <= text.indexOf(parts[0]) + parts[0].length + 1, text); }
  assert.deepEqual(said('[smile] 我觉得这件事，我们明天开会的时候再慢慢谈吧。', true).out, ['我觉得这件事，', '我们明天开会的时候再慢慢谈吧。']);
});
test('Kuwaiti written with Persian letters is still Arabic, and Urdu is Urdu', () => {
  for (const line of ['گلت له وین رایح', 'وین', 'یلا', 'شلونک الیوم', 'أبی أروح السوگ ھالحین', 'کل یوم أشوفک', 'کان زین']) { assert.equal(tongueOf(line), 'ar', line); assert.equal(tongueOf(line, 'ar'), 'ar'); }
  for (const line of ['ٹھیک ہے', 'کیا حال ہے؟', 'آپ کا شکریہ', 'کل صبح کی میٹنگ', 'میں آ رہی ہوں']) assert.equal(tongueOf(line), 'ur', line);
  assert.equal(tongueOf('کل صبح ملیں گی', 'ur'), 'ur'); assert.equal(tongueOf('شلونك اليوم', 'ur'), 'ar');
  for (const [l, line] of [['pt', 'bom dia'], ['pt', 'Boa tarde!'], ['es', 'buenos días'], ['id', 'selamat pagi'], ['fil', 'magandang umaga'], ['en', 'good morning']]) assert.equal(tongueOf(line), l, line);
});
