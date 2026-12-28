// Runs in the background, only if you let Chief message you first or gave him a time to ring. A push says nothing by
// itself, so this asks the site which it is. For a message it asks him for one line, using the notes this browser
// keeps, and shows it. For a call it says that he is calling, and a tap opens the page, where he is ringing.
const FALLBACK = {ar: 'هلا، وينك؟ صار لنا مدة ما سولفنا.', en: 'Hey, where have you been? It’s been a while.', ru: 'Эй, куда ты пропал? Давно не болтали.', fr: 'Salut, tu deviens quoi ? Ça fait un moment.', ka: 'ჰეი, სად ხარ? დიდი ხანია არ გვილაპარაკია.'};

const CALLING = {ar: 'قاعد يدق عليك. اضغط وترد عليه.', en: 'Video call. Tap to see him ringing.', ru: 'Видеозвонок. Нажмите, чтобы ответить.', fr: 'Appel vidéo. Touchez pour répondre.', ka: 'ვიდეოზარი. შეეხეთ საპასუხოდ.'};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const about = () => caches.open('chief-calls').then(c => c.match('/about')).then(r => r?.json()).catch(() => null).then(kept => kept ?? {});
async function rings() {
  const address = (await self.registration.pushManager.getSubscription())?.endpoint ?? (await about()).address;
  const {kind, at} = await fetch('/api/calls', {method: 'POST', headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(6000), body: JSON.stringify({kind: 'why', address})}).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  return kind === 'call' && Date.now() - at < 5*60000;
}
async function line() {
  const kept = await about(), language = (kept.hears ?? 'ar').slice(0, 2);
  try {
    const r = await fetch('/api/chat', {method: 'POST', headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({messages: kept.messages ?? [], notes: kept.notes ?? [], hears: kept.hears, timeZone: kept.timeZone, minutesAway: Math.floor((Date.now() - (kept.at ?? Date.now()))/60000), call: true})});
    const text = r.ok ? (await r.text()).replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() : '';
    return text || FALLBACK[language];
  } catch { return FALLBACK[language]; }
}
self.addEventListener('push', e => e.waitUntil(rings().then(async yes => {
  if (yes) { const {hears = 'ar'} = await about(); return self.registration.showNotification('Chief', {body: CALLING[hears.slice(0, 2)] ?? CALLING.en, icon: '/icons/192.png', badge: '/icons/192.png', tag: 'chief-call', renotify: true, requireInteraction: true, vibrate: [350, 250, 350, 900, 350, 250, 350], dir: 'auto'}); }
  const body = await line();
  await caches.open('chief-calls').then(c => c.put('/said', Response.json({text: body, at: Date.now()})));
  await self.registration.showNotification('Chief', {body, icon: '/icons/192.png', badge: '/icons/192.png', tag: 'chief', dir: 'auto'});
})));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(([open]) => open ? open.focus() : self.clients.openWindow('/')));
});
