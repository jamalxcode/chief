// Lets Chief message you first, with a browser notification, if you turned that on. Each browser
// has one Durable Object holding only its push address, its time zone and when to call next. The
// push itself carries no words: public/calls.js on your device asks Chief what to say when it lands.
const HOUR = 3600e3, DAY = 24*HOUR;
// After three calls with no visit he stops. Opening the page starts the count again.
const WAITS = [1, 2, 4];

const SERVICES = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function pushAddress(s) {
  try { const u = new URL(s); return s.length < 1000 && u.protocol === 'https:' && !u.port && SERVICES.some(r => r.test(u.hostname)) ? u.href : null; } catch { return null; }
}

// A moment between 11 in the morning and 8 in the evening where they are, `days` from now.
export function nextCall(now, timeZone, days, random = Math.random()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {hour: '2-digit', hourCycle: 'h23', timeZone}).format(now));
  return now + days*DAY + (11 - hour + random*9)*HOUR - now % HOUR;
}

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = {name: 'ECDSA', namedCurve: 'P-256'};

// The site's name badge for push services: a pair of keys it makes itself and keeps.
async function badge(storage) {
  let jwk = await storage.get('badge');
  if (!jwk) {
    const {privateKey} = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    await storage.put('badge', jwk = await crypto.subtle.exportKey('jwk', privateKey));
  }
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return {jwk, publicKey: b64(Uint8Array.of(4, ...bytes(jwk.x), ...bytes(jwk.y)))};
}
export async function sign({jwk, publicKey}, address, site, now = Date.now()) {
  const text = s => b64(new TextEncoder().encode(JSON.stringify(s)));
  const body = `${text({typ: 'JWT', alg: 'ES256'})}.${text({aud: new URL(address).origin, exp: Math.floor(now/1000) + 12*3600, sub: site})}`;
  const key = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']);
  return `vapid t=${body}.${b64(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, new TextEncoder().encode(body)))}, k=${publicKey}`;
}

export class Caller {
  constructor(state, env) { this.storage = state.storage; this.env = env; }

  async fetch(request) {
    const {kind, ...sent} = await request.json(), {storage} = this;
    if (kind === 'badge') return Response.json({publicKey: (await badge(storage)).publicKey});
    if (kind === 'sign') return Response.json({authorization: await sign(await badge(storage), sent.address, sent.site)});
    if (kind === 'off') { await storage.deleteAlarm(); await storage.deleteAll(); return Response.json({ok: true}); }
    // Turning it on, or a visit: he waits until tomorrow.
    if (kind === 'on') await storage.put('who', {address: sent.address, timeZone: sent.timeZone, site: sent.site});
    const who = await storage.get('who');
    if (!who) return Response.json({ok: false});
    if (kind === 'now') return Response.json({ok: await this.ring(who)});
    await storage.put('missed', 0);
    await storage.setAlarm(nextCall(Date.now(), who.timeZone, WAITS[0]));
    return Response.json({ok: true});
  }

  async alarm() {
    const who = await this.storage.get('who');
    if (!who || !await this.ring(who)) return;
    const missed = await this.storage.get('missed') + 1;
    await this.storage.put('missed', missed);
    if (WAITS[missed]) await this.storage.setAlarm(nextCall(Date.now(), who.timeZone, WAITS[missed]));
  }

  async ring({address, site}) {
    const {CALLS} = this.env;
    const {authorization} = await (await CALLS.get(CALLS.idFromName('badge')).fetch('https://calls', {method: 'POST', body: JSON.stringify({kind: 'sign', address, site})})).json();
    const r = await fetch(address, {method: 'POST', headers: {authorization, ttl: '14400', urgency: 'normal', 'content-length': '0'}});
    // The browser took the permission back, or was removed.
    if (r.status === 404 || r.status === 410) await this.storage.deleteAll();
    if (!r.ok) console.error('push:', r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }
}

// POST /api/calls {kind: badge | on | seen | now | off, address, timeZone}
export async function calls(request, env) {
  if (!env.CALLS) return Response.json({code: 'not_set_up'}, {status: 503});
  const {kind, address, timeZone} = await request.json(), ask = (name, body) => env.CALLS.get(env.CALLS.idFromName(name)).fetch('https://calls', {method: 'POST', body: JSON.stringify(body)});
  if (kind === 'badge') return ask('badge', {kind});
  const to = pushAddress(address);
  let zone = 'Asia/Kuwait'; try { zone = new Intl.DateTimeFormat('en', {timeZone}).resolvedOptions().timeZone; } catch {}
  if (!to || !['on', 'seen', 'now', 'off'].includes(kind)) return Response.json({code: 'invalid'}, {status: 400});
  return ask('to:' + to, {kind, address: to, timeZone: zone, site: new URL(request.url).origin});
}
