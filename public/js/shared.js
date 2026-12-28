// One memory on every device. Off until you turn it on. Then your notes, the talk, your words and your calls are
// kept on this site's server under a long random name that only your own devices know. See server/memory.js.
import {t} from './i18n.js';
import {busy} from './touch.js';

const $ = id => document.getElementById(id);
const keyOf = n => `${n.at}|${n.text}`;

// `mine()` gives what this device has. `take(theirs)` puts in place what the others have.
export function shared({store, send, mine, take}) {
  let id = store.get('memory', null), known = new Set(mine().notes.map(keyOf)), soon = 0, going = null, again = false;
  const say = text => { $('shared-status').textContent = text ? t(text) : ''; };
  const me = {
    get on() { return !!id; },
    // Notes that were here and are gone were erased, and have to go everywhere.
    changed() {
      const now = new Set(mine().notes.map(keyOf)), gone = [...known].filter(k => !now.has(k)); known = now;
      if (!id) return;
      if (gone.length) store.set('gone', [...store.get('gone', []), ...gone].slice(-200));
      clearTimeout(soon); soon = setTimeout(me.sync, 1500);
    },
    async sync() {
      if (!id) return;
      clearTimeout(soon);
      if (going) { again = true; return going; }
      const gone = store.get('gone', []);
      going = send({kind: 'sync', id, gone, ...mine()}).then(theirs => {
        const newer = store.get('gone', []); store.set('gone', newer.filter(k => !gone.includes(k)));
        // What was erased here since asking stays erased.
        theirs.notes = theirs.notes.filter(n => !newer.includes(keyOf(n)));
        take(theirs); known = new Set(mine().notes.map(keyOf));
      }, e => { if (e?.code === 'gone') { forget(); say('The online copy was erased from another device. What is on this one stays here.'); } });
      await going; going = null;
      if (again) { again = false; return me.sync(); }
    },
  };
  const forget = () => { id = null; store.set('memory', null); store.set('gone', []); draw(); };
  const have = to => { id = to; store.set('memory', id); draw(); };
  const draw = () => {
    $('shared-off').hidden = !!id; $('shared-on').hidden = !id; $('shared-join').hidden = true; $('shared-code').hidden = true;
    $('notes-where').textContent = t(id ? 'Kept in this browser and on this site’s server, for your own devices, and sent to Claude when you talk.' : 'Kept in this browser only, and sent to Claude when you talk.');
    $('words-where').textContent = t(id ? 'Saved for all your devices.' : 'Saved in this browser only.');
  };
  const work = async (button, step, does) => { say(''); button.disabled = true; try { await busy(button, does(), say, step); } catch (e) { say({wrong_code: 'That code isn’t right, or it has run out. Get a new one on the other device.', rate_limited: 'Too many tries. Wait a minute.', gone: 'The online copy was erased from another device. What is on this one stays here.'}[e?.code] ?? 'That didn’t go through. Try again.'); if (e?.code === 'gone') forget(); } button.disabled = false; };
  $('shared-start').onclick = () => work($('shared-start'), 'Copying his memory…', async () => { const {id} = await send({kind: 'start', ...mine()}); have(id); say('On. Now add your other device.'); });
  $('shared-have').onclick = () => { $('shared-off').hidden = true; $('shared-join').hidden = false; $('shared-digits').focus(); say('Type the code from your other device.'); };
  $('shared-join').onsubmit = e => { e.preventDefault(); work($('shared-enter'), 'Bringing his memory over…', async () => {
    const {id} = await send({kind: 'join', code: $('shared-digits').value.replace(/\D/g, '')}); $('shared-digits').value = ''; have(id); await me.sync(); say('Done. He remembers the same things here now.');
  }); };
  $('shared-add').onclick = () => work($('shared-add'), 'Getting a code…', async () => {
    const {code} = await send({kind: 'code', id}); $('shared-code').textContent = `${code.slice(0, 3)} ${code.slice(3)}`; $('shared-code').hidden = false;
    say('On the other device, open this same place in the menu, press “I have a code” and type it. It works once, for ten minutes.');
  });
  $('shared-erase').onclick = () => work($('shared-erase'), 'Erasing…', async () => { await send({kind: 'erase', id}); forget(); say('Erased from the server. What is on this device stays here.'); });
  draw(); $('shared').hidden = false;
  document.addEventListener('visibilitychange', () => me.sync());
  return me;
}
