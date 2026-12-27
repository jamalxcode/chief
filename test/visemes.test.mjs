import test from 'node:test';
import assert from 'node:assert/strict';
import {visemes, retime} from '../public/js/visemes.js';
import {languageOf} from '../public/js/languages.js';

const LINES = ['Слушай, я весь день думал о море. Приезжай в Кувейт, посидим и попьём чаю.', 'იცი, მთელი დღე ზღვაზე ვფიქრობდი. ჩამოდი ქუვეითში, ჩაი დავლიოთ.', 'Écoute, j’ai pensé à la mer toute la journée. Viens boire un thé avec moi.', 'هلا والله، شلونك اليوم؟ وايد مشتاقين لك، قول لي شنو سويت.', 'Honestly, I think you should take the job and move before summer.'];
// 14 characters a second is a brisk talker.
const timed = text => retime(visemes(text), {starts: [...text].map((_, i) => i/14), from: 0, to: text.length/14*1000});

test('the mouth keeps up without fluttering', () => {
  for (const line of LINES) {
    const {marks, total} = timed(line), each = marks.slice(1).map((m, i) => m.at - marks[i].at);
    const rate = marks.length/(total/1000);
    assert.ok(rate > 4 && rate < 8.5, `${rate.toFixed(1)} shapes a second`);
    assert.ok(Math.min(...each) >= 69, `shortest ${Math.min(...each)} ms`);
  }
});

test('lips still close for م and ب', () => {
  const shut = t => t.marks.filter(m => m.shape.photos.mbp).length;
  assert.equal(shut(timed('مبروك يا بومحمد')), 5 - 1);   // the first two run together
});

test('each line is known by its language', () => {
  for (const [line, language] of [['عندي meeting باچر', 'ar'], ['See you tomorrow', 'en'], ['Как дела?', 'ru'], ['როგორ ხარ?', 'ka'], ['Tu viens avec nous ce soir ?', 'fr'], ['Le café est là', 'fr'], ['I had a café latte', 'en'], ['...', 'en']]) assert.equal(languageOf(line), language, line);
});
