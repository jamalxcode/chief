import {test} from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../tools/face_check.mjs';
import {eyes} from '../tools/eye_check.mjs';

test('his face holds together through a whole conversation', async () => {
  const {faults, frames} = await check();
  assert.ok(frames > 3000);
  assert.deepEqual(faults, []);
});

test('his eyes and head move like a person’s', async () => {
  assert.deepEqual((await eyes()).faults, []);
});
