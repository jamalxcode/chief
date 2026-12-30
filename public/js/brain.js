// Turns what Chief says into beats: one sentence, its mood and its gesture. The model
// writes each sentence behind a [mood gesture] tag, and BeatParser reads the stream as
// it arrives, so he starts talking early.
import {MOODS, GESTURES, ON_REQUEST, LEVELS, SOUNDS, CAST, WAYS, persona, situation} from './persona.js';

export function parseTag(tag) {
  const words = tag.toLowerCase().match(/[a-z]+/g) ?? [];
  const one = list => words.find(w => list.includes(w));
  const asked = words.includes('asked');
  return {mood: one(MOODS), gesture: one(GESTURES) ?? (asked ? one(ON_REQUEST) : undefined), ...(asked && {asked}), level: one(LEVELS), sound: one(SOUNDS), who: one(Object.keys(CAST)), way: one(Object.keys(WAYS))};
}

// Where a sentence ends. In Chinese no space follows, so there it is the next sign that shows it has.
const ENDS = /[.!?؟…।۔]+["'”’)]*(?=\s)|[。！？]+["'”’）」』]*(?=[^。！？"'”’）」』])/g;
// Where a long first sentence can be broken so its start is said sooner: after its first comma. Chinese says as much in half the signs.
const breakAt = body => { const m = [...body.matchAll(/(?:[،,;؛]|—)\s+(?=\S)|[，、；]\s*(?=\S)/g)].find(m => m.index >= (/^[，、；]/.test(m[0]) ? 4 : 8)); return m && m.index < 60 ? m.index + 1 : 0; };

export class BeatParser {
  // `note` gets the silent tags: what to remember or forget, the language to hear in, the manner to take,
  // and whether to wait for more, let the words pass, or answer with a look.
  // `first` hears the mood of the first sentence before the sentence itself is there.
  // With `soon` set, he starts on the first part of a sentence before the rest of it is written.
  constructor(emit, note = () => {}, first = () => {}, soon = false) { this.first = first; this.soon = soon; this.emit = emit; this.note = note; this.used = 0; this.mood = 'neutral'; }
  // `text` is the whole reply so far.
  push(text, final = false) {
    for (;;) {
      const rest = text.slice(this.used);
      const tag = rest.match(/^\s*\[([^\]]*)\]/);
      // Until the first tag arrives the stream may hold a placeholder such as "Thinking...".
      if (!final && !this.used && !tag) return;
      if (!final && /^\s*\[[^\]]*$/.test(rest)) return;
      const quiet = tag?.[1].match(/^\s*(?:(remember|forget|hear|manner|ring|unring|look)\s*:\s*([^]*?)|(wait|ignore|hangup))\s*$/i);
      if (quiet?.[3]) { this.used += tag[0].length; this.note(quiet[3].toLowerCase()); continue; }
      if (quiet) { this.used += tag[0].length; if (quiet[2]) this.note(quiet[1].toLowerCase(), quiet[2]); continue; }
      if (tag && !this.told) { this.told = true; this.first(parseTag(tag[1])); }
      const start = tag ? tag[0].length : 0, body = rest.slice(start);
      const next = body.search(/\[/), stop = [...body.matchAll(ENDS)].find(m => !/^(\.{2,}|…)$/.test(m[0]));   // "..." is a pause, not an end
      let len = stop && (next < 0 || stop.index < next) ? stop.index + stop[0].length : next;
      const part = this.soon && !this.begun && breakAt(len < 0 ? body : body.slice(0, len));
      if (part && (len < 0 || len - part > 9)) len = part;
      if (len < 0) { if (!final) return; len = body.length; }
      const words = body.slice(0, len).replace(/[*_#`\]]/g, '').replace(/\s+/g, ' ').trim();
      const {mood, gesture, level, sound, who, way, asked} = tag ? parseTag(tag[1]) : {};
      if (mood) this.mood = mood;
      this.used += start + len;
      if (/[\p{L}\p{N}]/u.test(words)) this.begun = true, this.emit({text: words, mood: this.mood, gesture, level, cue: sound, ...(who && {who}), ...(way && {way}), ...(asked && {asked})});
      if (this.used >= text.length || (!start && !len)) return;
    }
  }
}

// Your fixes for words he says wrong, as [word, how to say it].
export const respell = (text, fixes = []) => fixes.reduce((out, [word, say]) => out.split(word).join(say), text);

// Letters or numbers said slowly, one by one. With "..." between them the voice loses its place and says some again and
// again. With commas it doesn't, but runs through them, so the player waits after each instead: `slowly` says to.
export function oneByOne(text, way) {
  const short = parts => parts.filter(p => p.trim() && p.trim().split(/\s+/).length < 3).length > 4;
  const dots = /\s*(?:\.{2,}|…|[—–])\s*/;
  if (short(text.split(dots))) return {text: text.replace(new RegExp(dots.source + '(?=[\\p{L}\\p{N}])', 'gu'), /\p{Script=Arabic}/u.test(text) ? '، ' : ', ').replace(/(?:\.{2,}|…)\s*$/, '.'), slowly: true};
  return {text, slowly: way === 'slow' && short(text.split(/[،,、，]/))};
}

export async function reply(sample, history, {onBeat, onNote, onMood, soon, signal, ...about}) {
  let turns = history.slice(-30);
  while (!sample.knowsChief && turns.length && turns[0].role !== 'user') turns = turns.slice(1);
  turns = turns.map(({role, content}) => ({role, content}));
  // Our own server adds the persona itself. Claude on claude.ai has to be told.
  const input = sample.knowsChief ? turns : [
    {role: 'user', content: `${persona()}\n\n${situation()}`},
    {role: 'assistant', content: '[soft] Got it. I’m Chief.'},
    ...turns,
  ];
  const parser = new BeatParser(onBeat, onNote, onMood, soon);
  const {text} = await sample(input, {signal, cache: false, ...(sample.knowsChief && {about}), onText: ({text}) => { if (!signal.aborted) parser.push(text); }});
  if (!signal.aborted) parser.push(text, true);
  return text;
}
