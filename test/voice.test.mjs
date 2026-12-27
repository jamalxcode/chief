import test from 'node:test';
import assert from 'node:assert/strict';
import {mansVoice} from '../public/js/voice.js';

const v = (name, lang) => ({name, lang});
const pick = (lang, ...voices) => mansVoice(voices, lang)?.name;

test('the browser voice is a man where the device has one', () => {
  assert.equal(pick('ar', v('Microsoft Hoda - Arabic (Egypt)', 'ar-EG'), v('Microsoft Naayf - Arabic (Saudi)', 'ar-SA')), 'Microsoft Naayf - Arabic (Saudi)');
  assert.match(pick('ar', v('Microsoft Hamed Online (Natural)', 'ar-SA'), v('Microsoft Noura Online (Natural)', 'ar-KW'), v('Microsoft Fahed Online (Natural)', 'ar-KW')), /Fahed/);
  assert.equal(pick('ar', v('Laila', 'ar-SA'), v('Majed', 'ar_001')), 'Majed');
  assert.equal(pick('en', v('Google UK English Female', 'en-GB'), v('Google UK English Male', 'en-GB')), 'Google UK English Male');
});

test('a voice in another language, or a woman, is not mistaken for one', () => {
  assert.equal(pick('ar', v('Daniel', 'en-GB'), v('Laila', 'ar-SA')), undefined);
  assert.equal(pick('en', v('Google UK English Female', 'en-GB'), v('Samantha', 'en-US')), undefined);
});
