// Calls he has promised you: at a time you choose in the menu, or one you ask him for. The list stays in this
// browser. While the page is open he rings by himself; when it is closed, the site's server wakes this browser at
// that time (server/calls.js, public/calls.js), and a tap on the notification finds him ringing.
import {t, language} from './i18n.js';

const $ = id => document.getElementById(id), DAY = 864e5, two = n => String(n).padStart(2, '0');
export const MOST = 5, LATE_MS = 5*60000;       // opened later than this, you find a missed call instead

// What he writes behind [ring: ...], by the clock where you are: 2027-01-05 07:00, daily, waking them for work
export function dateFrom(said, now = Date.now()) {
  const m = said.match(/^\s*(\d{4})-(\d\d?)-(\d\d?)[T\s]+(\d\d?):(\d\d)\s*(?:[,،]\s*([^]*))?$/); if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1, 6).map(Number), when = new Date(y, mo - 1, d, h, mi), rest = (m[6] ?? '').split(/[,،]/).map(s => s.trim()).filter(Boolean);
  if (h > 23 || mi > 59 || when.getMonth() !== mo - 1) return null;
  const daily = /^(daily|every ?day)$/i.test(rest[0] ?? ''), at = daily && when <= now ? nextAt(h, mi, now) : +when;
  if (at <= now || at > now + 366*DAY) return null;
  return {at, daily, why: rest.slice(daily ? 1 : 0).join(', ').slice(0, 180)};
}
// The next time a clock here shows this.
export function nextAt(h, m, now = Date.now()) { const d = new Date(now); d.setHours(h, m, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return +d; }
const clock = at => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

// `keep(list)` tells the server; `reach()` answers whether he can ring with the page closed, and with true asks for that.
// `ring(date)` rings, or answers false if it is not the moment. `missed(at)` is a call you never saw.
export function rings({store, keep, reach, ring, missed, able}) {
  let list = store.get('dates', []), daily = false, can = false;
  const save = () => { list = list.sort((a, b) => a.at - b.at); store.set('dates', list); draw(); };
  const say = (text, ...more) => { $('date-status').textContent = t(text, ...more); };
  const day = at => new Date(at).toDateString() === new Date().toDateString() ? t('Today') : new Date(at).toDateString() === new Date(Date.now() + DAY).toDateString() ? t('Tomorrow') : new Intl.DateTimeFormat(language, {weekday: 'long', day: 'numeric', month: 'long'}).format(at);
  const when = d => `${d.daily ? t('Every day') : day(d.at)}, ${new Intl.DateTimeFormat(language, {hour: 'numeric', minute: '2-digit'}).format(d.at)}`;
  function draw() {
    $('dates-list').replaceChildren(...list.map(d => {
      const li = document.createElement('li'), text = document.createElement('span'), b = document.createElement('button');
      text.textContent = when(d) + (d.why ? ` (${d.why})` : ''); text.dir = 'auto';
      b.type = 'button'; b.textContent = t('Cancel'); b.setAttribute('aria-label', t('Cancel: {0}', when(d)));
      b.onclick = () => { me.drop(d); say(''); $('date-set').focus(); };
      li.append(text, b); return li;
    }));
    $('date-every').replaceChildren(...[false, true].map(v => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t(v ? 'Every day' : 'Once'); b.setAttribute('aria-pressed', v === daily); b.onclick = () => { daily = v; draw(); }; return b; }));
    $('date-set').disabled = list.length >= MOST; $('dates-how').hidden = can; $('dates-on').hidden = can || !able || !list.length;
  }
  const me = {
    get list() { return list; },
    get can() { return can ? 'on' : 'off'; },
    // For him to know: the times, as he would write them.
    told: () => list.map(d => `${d.daily ? 'every day' : new Intl.DateTimeFormat('en-GB', {weekday: 'long', day: 'numeric', month: 'long'}).format(d.at)} at ${clock(d.at)}${d.why ? `, ${d.why}` : ''}`),
    add(d) {
      if (!d) return false;
      const rest = list.filter(o => clock(o.at) !== clock(d.at) || !o.daily && !d.daily && o.at !== d.at); if (rest.length >= MOST) return false;
      list = [...rest, d]; save(); keep(list); return true;
    },
    drop(d) { list = list.filter(o => o !== d); save(); keep(list); },
    dropAt(said) { const [, h, m] = said.match(/(\d\d?):(\d\d)/) ?? []; const gone = list.filter(d => h !== undefined ? clock(d.at) === `${two(h)}:${m}` : true); if (gone.length) { list = list.filter(d => !gone.includes(d)); save(); keep(list); } },
    async look(ask) { can = await reach(ask); if (ask && can) keep(list); draw(); },
    // Now, or a moment ago while the page was opening.
    tick(now = Date.now()) {
      const due = list.filter(d => d.at <= now); if (!due.length || document.hidden) return;
      const d = due.at(-1), late = now - d.at > LATE_MS;
      if (!late && ring(d) === false) return;
      if (late) missed(d.at);
      list = list.flatMap(o => !due.includes(o) ? [o] : o.daily ? [{...o, at: nextAt(new Date(o.at).getHours(), new Date(o.at).getMinutes(), now)}] : []); save();
    },
  };
  const soon = new Date(Date.now() + 3600e3); $('date-time').value = `${two(soon.getHours())}:00`;
  $('date-form').onsubmit = async e => {
    e.preventDefault();
    const [h, m] = $('date-time').value.split(':').map(Number); if (!Number.isInteger(h) || !Number.isInteger(m)) return;
    const d = {at: nextAt(h, m), daily, why: ''};
    say(''); $('date-set').disabled = true;
    try { can = await reach(true); } catch (e) { console.error(e); can = false; if (e?.code === 'not_granted' || e?.name === 'NotAllowedError') say('Notifications are blocked, so he can only ring while this page is open. Allow them for this page, then try again.'); }
    const said = $('date-status').textContent; me.add(d); draw();
    if (!said) say(can ? 'Done. He’ll ring: {0}.' : 'Done. Keep this page open, and he’ll ring: {0}.', when(d));
  };
  draw();
  return me;
}
