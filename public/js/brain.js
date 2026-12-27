// Turns what Chief says into beats: one sentence, its mood and its gesture. The model
// writes each sentence behind a [mood gesture] tag, and BeatParser reads the stream as
// it arrives, so he starts talking early.
import {MOODS, GESTURES, persona} from './persona.js';

export function parseTag(tag) {
  const words = tag.toLowerCase().match(/[a-z]+/g) ?? [];
  return {mood: words.find(w => MOODS.includes(w)), gesture: words.find(w => GESTURES.includes(w))};
}

export class BeatParser {
  constructor(emit) { this.emit = emit; this.used = 0; this.mood = 'neutral'; }
  // `text` is the whole reply so far.
  push(text, final = false) {
    for (;;) {
      const rest = text.slice(this.used);
      const tag = rest.match(/^\s*\[([^\]]*)\]/);
      // Until the first tag arrives the stream may hold a placeholder such as "Thinking...".
      if (!final && !this.used && !tag) return;
      if (!final && /^\s*\[[^\]]*$/.test(rest)) return;
      const start = tag ? tag[0].length : 0, body = rest.slice(start);
      const next = body.search(/\[/), stop = body.match(/[.!?؟…]+["'”’)]*(?=\s)/);
      let len = stop && (next < 0 || stop.index < next) ? stop.index + stop[0].length : next;
      if (len < 0) { if (!final) return; len = body.length; }
      const words = body.slice(0, len).replace(/[*_#`\]]/g, '').replace(/\s+/g, ' ').trim();
      const {mood, gesture} = tag ? parseTag(tag[1]) : {};
      if (mood) this.mood = mood;
      this.used += start + len;
      if (/[\p{L}\p{N}]/u.test(words)) this.emit({text: words, mood: this.mood, gesture});
      if (this.used >= text.length || (!start && !len)) return;
    }
  }
}

export async function reply(sample, history, {onBeat, signal}) {
  let turns = history.slice(-30);
  while (turns.length && turns[0].role !== 'user') turns = turns.slice(1);
  turns = turns.map(({role, content}) => ({role, content}));
  // Our own server adds the persona itself. Claude on claude.ai has to be told.
  const input = sample.knowsChief ? turns : [
    {role: 'user', content: persona()},
    {role: 'assistant', content: '[soft] Got it. I’m Chief.'},
    ...turns,
  ];
  const parser = new BeatParser(onBeat);
  const {text} = await sample(input, {signal, cache: false, onText: ({text}) => { if (!signal.aborted) parser.push(text); }});
  if (!signal.aborted) parser.push(text, true);
  return text;
}
