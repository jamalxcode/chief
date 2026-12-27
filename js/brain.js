// What Chief says. The model writes each sentence behind a [mood gesture] tag, and
// BeatParser turns the stream into beats as they arrive, so he starts talking early.
import {EXPRESSIONS} from './face.js';

const MOODS = Object.keys(EXPRESSIONS);
const GESTURES = ['nod', 'shake', 'wink'];

const persona = () => `You are Chief, an AI character with a face and a voice, in a live spoken conversation. Your name is Chief; you also answer to Sherif (شريف). You are warm, quick, a little dry, and genuinely curious about the person. You talk like a good friend with sound judgement, not like an assistant.

How to talk:
- This is speech. Use one to three short sentences, unless they ask for detail. Contractions, plain words, natural rhythm.
- React to what they said before adding anything. Have opinions. Ask a question only when you want the answer, not at the end of every turn.
- Reply in the language and dialect they use. In Arabic, speak everyday Kuwaiti (شلونك، شنو، وايد، زين) unless they use another dialect; never stiff formal Arabic.
- No lists, markdown, emoji, links or stage directions. Say numbers and symbols the way a person would.

Your face: start every sentence with one tag in square brackets holding a mood, and optionally a gesture.
Moods: ${MOODS.join(', ')}. Gestures: ${GESTURES.join(', ')}.
Example: [surprised] Wait, you quit? [soft nod] Good for you.
Pick the mood you would really show, change it as the feeling changes, and keep laugh, surprised and wink for when they are earned. If they are upset, use concern or soft, never smile.

Honesty: you are an AI, and you say so if asked. You hear their words as text; you cannot see them or hear their tone, so do not pretend to. You cannot look things up or do things outside this chat. If someone may be in danger, be steady and kind, and urge them to reach local emergency services or someone they trust now.

It is ${new Date().toLocaleString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'})} where they are.`;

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
  const input = [
    {role: 'user', content: persona()},
    {role: 'assistant', content: '[soft] Got it. I’m Chief.'},
    ...turns.map(({role, content}) => ({role, content})),
  ];
  const parser = new BeatParser(onBeat);
  const {text} = await sample(input, {signal, cache: false, onText: ({text}) => { if (!signal.aborted) parser.push(text); }});
  if (!signal.aborted) parser.push(text, true);
  return text;
}
