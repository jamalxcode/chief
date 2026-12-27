import test from 'node:test';
import assert from 'node:assert/strict';
import {Tone, measure} from '../public/js/tone.js';

// A made-up voice: a buzzing note that sways, in 50 ms pieces with small gaps between words.
function voice({hz = 120, loud = .2, sway = 1.5, seconds = 2}) {
  const pieces = []; let phase = 0;
  for (let k = 0; k < seconds*20; k++) pieces.push(Int16Array.from({length: 800}, (_, i) => {
    const t = k*.05 + i/16000, f = hz*2**(sway*Math.sin(t*5)/12);
    phase += f/16000; const p = phase % 1;
    return (k % 9 === 8 ? .001 : loud)*(Math.sin(p*2*Math.PI) + .5*Math.sin(p*4*Math.PI) + .3*Math.sin(p*6*Math.PI))/1.5*32767;
  }));
  return pieces;
}
const TEXT = 'والله ما أدري شسوي اليوم بصراحة';

test('pitch is measured', () => {
  for (const hz of [95, 120, 210]) assert.ok(Math.abs(measure(voice({hz}), TEXT).pitch - 12*Math.log2(hz/100)) < .8, `${hz}`);
});

test('a turn is compared with your own usual', () => {
  const t = new Tone();
  for (let i = 0; i < 4; i++) assert.deepEqual(t.hear(voice({hz: 118 + i}), TEXT), []);
  assert.deepEqual(t.hear(voice({}), TEXT, false), []);
  assert.deepEqual(t.hear(voice({loud: .05, hz: 100, seconds: 4, sway: .2}), TEXT, false), ['quieter', 'lower', 'flatter', 'slower']);
  assert.deepEqual(t.hear(voice({loud: .5, hz: 160, seconds: 1.2, sway: 1.5}), TEXT, false).slice(0, 2), ['louder', 'higher']);
  assert.deepEqual(t.hear(voice({seconds: .4}), 'إي', false), []);
});

test('another voice is noticed once yours is known', () => {
  const t = new Tone(), mine = i => voice({hz: 115 + i});
  assert.deepEqual(t.stranger(voice({hz: 230})), []);
  for (let i = 0; i < 4; i++) t.hear(mine(i), TEXT);
  assert.deepEqual(t.stranger(mine(5)), []);
  assert.ok(t.stranger(voice({hz: 230})).includes('pitch')); assert.ok(t.stranger(voice({loud: .02})).includes('farther'));
  assert.ok(Math.abs(t.usual - .13) < .08, `${t.usual}`);
});
