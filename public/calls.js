// Runs in the background, only if you let Chief message you first. When it is time, it asks him for
// one line, using the notes this browser keeps, and shows it.
const FALLBACK = {ar: 'هلا، وينك؟ صار لنا مدة ما سولفنا.', en: 'Hey, where have you been? It’s been a while.', ru: 'Эй, куда ты пропал? Давно не болтали.', fr: 'Salut, tu deviens quoi ? Ça fait un moment.', ka: 'ჰეი, სად ხარ? დიდი ხანია არ გვილაპარაკია.'};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function line() {
  const kept = await caches.open('chief-calls').then(c => c.match('/about')).then(r => r?.json()).catch(() => null) ?? {};
  const language = (kept.hears ?? 'ar').slice(0, 2);
  try {
    const r = await fetch('/api/chat', {method: 'POST', headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({messages: kept.messages ?? [], notes: kept.notes ?? [], hears: kept.hears, timeZone: kept.timeZone, minutesAway: Math.floor((Date.now() - (kept.at ?? Date.now()))/60000), call: true})});
    const text = r.ok ? (await r.text()).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() : '';
    return text || FALLBACK[language];
  } catch { return FALLBACK[language]; }
}
self.addEventListener('push', e => e.waitUntil(line().then(async body => {
  await caches.open('chief-calls').then(c => c.put('/said', Response.json({text: body, at: Date.now()})));
  await self.registration.showNotification('Chief', {body, icon: '/icons/192.png', badge: '/icons/192.png', tag: 'chief', dir: 'auto'});
})));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(([open]) => open ? open.focus() : self.clients.openWindow('/')));
});
