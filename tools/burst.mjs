import Anthropic from '@anthropic-ai/sdk';
import {persona, situation} from '../public/js/persona.js';
const c = new Anthropic({apiKey: process.env.ANTHROPIC_API_KEY.trim()});
const base = {model: 'claude-opus-5-6', max_tokens: 8000, output_config: {effort: 'low'}, system: [{type: 'text', text: persona({site: true}), cache_control: {type: 'ephemeral'}}, {type: 'text', text: situation({timeZone: 'Asia/Kuwait', open: true, phone: 'on'})}]};
const tools = [{type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct']}], fb = {betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'};
const V = {now: {...base, ...fb, tools}, noFallback: {...base, tools}, noTools: {...base, ...fb}, plain: base};
const mid = a => a.sort((x, y) => x - y)[a.length >> 1];
for (const [n, v] of Object.entries(V)) {
  const f = [], w = [];
  for (const q of ['شلونك اليوم؟', 'تعبان من الدوام والله', 'أمس رحت البحر مع الربع ووناسة', 'شرايك أغير سيارتي؟', 'ولدي نجح بالمدرسة', 'What should I eat tonight?', 'أبي أنام بدري']) {
    const t0 = performance.now(), at = []; let all = '', first, whole;
    for await (const e of c.beta.messages.stream({...v, messages: [{role: 'user', content: q}]})) if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { const t = performance.now() - t0; at.push(`${Math.round(t)}:${JSON.stringify(e.delta.text)}`); first ??= t; all += e.delta.text; if (!whole && /[.!?؟](\s|$)/.test(all)) whole = t; }
    f.push(first); w.push(whole ?? first); if (q === 'شلونك اليوم؟') console.log('SEE', n, at.slice(0, 8).join(' '));
  }
  console.log('MID', n, Math.round(mid(f)), Math.round(mid(w)));
}
