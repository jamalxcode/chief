import Anthropic from '@anthropic-ai/sdk';
import {persona, situation} from '../public/js/persona.js';
const c = new Anthropic({apiKey: process.env.ANTHROPIC_API_KEY.trim()});
const SAID = ['شلونك اليوم؟', 'تعبان من الدوام والله', 'أمس رحت البحر مع الربع ووناسة', 'شرايك أغير سيارتي؟', 'I finally finished that project I told you about.', 'أبوي يقول الجو بيبرد باچر', 'منو أحسن لاعب عندك بالقادسية؟'];
const search = {type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct']};
const fb = {betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'}, low = {output_config: {effort: 'low'}};
const V = {
  now: {model: 'claude-opus-5-6', ...low, ...fb, tools: [search]},
  nofallback: {model: 'claude-opus-5-6', ...low, tools: [search]},
  notools: {model: 'claude-opus-5-6', ...low, ...fb},
  bare: {model: 'claude-opus-5-6', ...low},
  opus55: {model: 'claude-opus-5-5', ...low, ...fb, tools: [search]},
  opus55fast: {model: 'claude-opus-5-5', ...low, speed: 'fast', tools: [search]},
  sonnet56: {model: 'claude-sonnet-5-6', ...low, ...fb, tools: [search]},
};
const mid = a => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]);
const res = Object.fromEntries(Object.keys(V).map(k => [k, {words: [], whole: [], think: 0, all: []}]));
for (let r = 0; r < 2; r++) for (const text of SAID) for (const [k, v] of Object.entries(V)) {
  const t0 = performance.now(); let words = 0, whole = 0, all = '', first = '', think = 0; const bits = [];
  try {
    const s = c.beta.messages.stream({max_tokens: 2000, ...v, system: [{type: 'text', text: persona({site: true}), cache_control: {type: 'ephemeral'}}, {type: 'text', text: situation({timeZone: 'Asia/Kuwait', open: true, phone: 'on'})}], messages: [{role: 'user', content: 'هلا'}, {role: 'assistant', content: '[smile] هلا والله!'}, {role: 'user', content: text}]});
    for await (const e of s) { if (e.type === 'content_block_start' && e.content_block.type === 'thinking') think = performance.now() - t0;
      if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { const t = performance.now() - t0; words ||= t; all += e.delta.text; bits.push(Math.round(t) + ':' + e.delta.text.length); if (!whole && /[.!?؟…](\s|$)/.test(all.replace(/^\s*\[[^\]]*\]/, ''))) whole = t; } }
    const m = await s.finalMessage(); whole ||= performance.now() - t0;
    if (r) { res[k].words.push(words); res[k].whole.push(whole); res[k].think += think ? 1 : 0; res[k].all.push(performance.now() - t0); }
    if (r) console.log('ROW', k, Math.round(words), Math.round(whole), think ? 'thought' : '', 'cache', m.usage.cache_read_input_tokens, 'in', m.usage.input_tokens, 'out', m.usage.output_tokens, bits.slice(0, 6).join(' '), '|', all.replace(/\n/g, ' '));
  } catch (e) { console.log('ROW', k, 'failed', e.status, String(e.message).slice(0, 200)); }
}
for (const [k, r] of Object.entries(res)) if (r.words.length) console.log('SUM', k, 'first', mid(r.words), 'sentence', mid(r.whole), 'end', mid(r.all), 'thought', r.think);
