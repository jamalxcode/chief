import test from 'node:test';
import assert from 'node:assert/strict';
import {Noticer} from '../public/js/watch.js';

// Plays moments 100 ms apart: each is [how many, what is seen at step i].
function play(...parts) {
  const said = [], on = {at() {}}; for (const k of ['smile', 'laugh', 'wave', 'thumb', 'left', 'back']) on[k] = v => said.push(v === undefined ? k : `${k} ${Math.round(v/1000)}`);
  const n = new Noticer(on); let now = 1000;
  for (const [count, see] of parts) for (let i = 0; i < count; i++) n.take(see(i), now += 100);
  return said;
}
const face = (smile = .1) => () => ({face: {x: .5, y: .4, size: .4, smile}, hand: null}), nobody = () => ({hand: null});
const hand = (x, sign = 'Open_Palm') => ({face: {x: .5, y: .4, size: .4, smile: .1}, hand: {x, y: .6, size: .2, sign}});

test('a held smile counts once, and talking lips do not', () => {
  assert.deepEqual(play([10, face()], [30, face(.8)]), ['smile']);
  assert.deepEqual(play([30, i => face(i % 5 < 2 ? .7 : .2)()]), []);
});
test('a laugh is a wide smile with the mouth open; saying aa is not', () => {
  const mouth = (smile, open) => () => ({face: {x: .5, y: .4, size: .4, smile, open}, hand: null});
  assert.deepEqual(play([10, mouth(.1, 0)], [12, mouth(.9, .4)], [10, mouth(.1, 0)]), ['laugh']);
  assert.deepEqual(play([20, mouth(.38, .5)]), []); assert.deepEqual(play([20, mouth(.95, .04)]), ['smile']);
});
test('leaving and coming back', () => {
  assert.deepEqual(play([30, face()], [120, nobody], [10, face()]), ['left', 'back 12']);
  assert.deepEqual(play([30, face()], [30, nobody], [10, face()]), [], 'a short look away is nothing');
  assert.deepEqual(play([100, nobody]), [], 'nobody was there to leave');
  assert.deepEqual(play([5, face()], [100, nobody]), [], 'a false glimpse of a face');
});
test('a wave goes back and forth; reaching or holding still is not one', () => {
  assert.deepEqual(play([25, i => hand(.6 + .09*Math.sin(i*1.1), i % 3 ? 'Open_Palm' : 'None')]), ['wave']);
  assert.deepEqual(play([25, i => hand(.6 + .01*Math.sin(i*1.1))]), []);
  assert.deepEqual(play([25, i => hand(.2 + i*.02)]), []);
  assert.deepEqual(play([25, i => hand(.6 + .09*Math.sin(i*1.1), 'None')]), []);
  assert.deepEqual(play([10, () => hand(.6, 'Thumb_Up')]), ['thumb']);
});
