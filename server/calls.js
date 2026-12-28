// Lets Chief reach you while the page is closed, with a browser notification, if you turned that on: a message
// now and then, or a call at a time you chose. Each browser has one Durable Object holding only its push address,
// its time zone and those times. The push itself carries no words: public/calls.js on your device finds out which
// of the two it is, and for a message asks Chief what to say.
const HOUR = 3600e3, DAY = 24*HOUR, LATE = 10*60e3;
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

// The same time tomorrow, by the clock where they are, whatever summer time does.
export function tomorrow(at, timeZone) {
  const clock = t => new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit', timeZone}).format(t);
  return [0, HOUR, -HOUR].map(off => at + DAY + off).find(t => clock(t) === clock(at)) ?? at + DAY;
}
// The times they chose: at most five, each once or every day, no further off than a year.
const MOST = 5;
export const datesFrom = (sent, now = Date.now()) => Array.isArray(sent) && sent.length <= MOST && sent.every(d => Number.isFinite(d?.at) && d.at > now - 60e3 && d.at < now + 366*DAY) ? sent.map(d => ({at: d.at, daily: !!d.daily})) : null;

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
    // Which of the two the last push was, asked by the device it reached.
    if (kind === 'why') return Response.json(await storage.get('last') ?? {});
    let who = await storage.get('who');
    if (kind === 'on' || kind === 'dates') {
      who = {...who, address: sent.address, timeZone: sent.timeZone, site: sent.site};
      if (kind === 'on') who.quiet = false; else { who.quiet = !sent.messages; await storage.put('dates', sent.dates); }
      await storage.put('who', who);
    }
    if (!who) return Response.json({ok: false});
    if (kind === 'now') return Response.json({ok: await this.ring(who, 'message')});
    // Turning it on, or a visit: his next message waits until tomorrow.
    await storage.put('missed', 0);
    await storage.put('next', who.quiet ? null : nextCall(Date.now(), who.timeZone, WAITS[0]));
    await this.wait();
    return Response.json({ok: true});
  }

  // Sleeps until the first thing there is to do.
  async wait() {
    const all = [await this.storage.get('next'), ...(await this.storage.get('dates') ?? []).map(d => d.at)].filter(Boolean);
    if (all.length) await this.storage.setAlarm(Math.min(...all)); else await this.storage.deleteAlarm();
  }

  async alarm() {
    const {storage} = this, who = await storage.get('who'), now = Date.now(), dates = await storage.get('dates') ?? [], due = dates.filter(d => d.at <= now + 1000);
    if (!who) return;
    if (due.length) {
      // Set before he rings, so a push that fails is never sent twice.
      await storage.put('dates', dates.flatMap(d => { if (!due.includes(d)) return [d]; if (!d.daily) return []; let at = d.at; while (at <= now + 1000) at = tomorrow(at, who.timeZone); return [{...d, at}]; }));
      await this.wait();
      // Long after the time, say when the service was down, he lets it go.
      if (due.some(d => now - d.at < LATE)) await this.ring(who, 'call', Math.max(...due.map(d => d.at)));
      return;
    }
    const next = await storage.get('next') ?? (dates.length || who.quiet ? null : 0);
    // One set before there were times to choose has none written down, and is due.
    if (next === null || next > now + 1000) return this.wait();
    if (!await this.ring(who, 'message')) { if (await storage.get('who')) { await storage.put('next', null); await this.wait(); } return; }
    const missed = await storage.get('missed') + 1;
    await storage.put('missed', missed);
    await storage.put('next', WAITS[missed] ? nextCall(now, who.timeZone, WAITS[missed]) : null);
    await this.wait();
  }

  async ring({address, site}, kind, at = Date.now()) {
    await this.storage.put('last', {kind, at});
    const {CALLS} = this.env;
    const {authorization} = await (await CALLS.get(CALLS.idFromName('badge')).fetch('https://calls', {method: 'POST', body: JSON.stringify({kind: 'sign', address, site})})).json();
    const r = await fetch(address, {method: 'POST', headers: {authorization, ...(kind === 'call' ? {ttl: '180', urgency: 'high'} : {ttl: '14400', urgency: 'normal'}), 'content-length': '0'}});
    // The browser took the permission back, or was removed.
    if (r.status === 404 || r.status === 410) await this.storage.deleteAll();
    if (!r.ok) console.error('push:', r.status, (await r.text()).slice(0, 200));
    return r.ok;
  }
}

// POST /api/calls {kind: badge | on | dates | seen | now | why | off, address, timeZone, dates, messages}
export async function calls(request, env) {
  if (!env.CALLS) return Response.json({code: 'not_set_up'}, {status: 503});
  const {kind, address, timeZone, dates: sent, messages} = await request.json(), ask = (name, body) => env.CALLS.get(env.CALLS.idFromName(name)).fetch('https://calls', {method: 'POST', body: JSON.stringify(body)});
  if (kind === 'badge') return ask('badge', {kind});
  const to = pushAddress(address);
  let zone = 'Asia/Kuwait'; try { zone = new Intl.DateTimeFormat('en', {timeZone}).resolvedOptions().timeZone; } catch {}
  const dates = kind === 'dates' ? datesFrom(sent) : undefined;
  if (!to || dates === null || !['on', 'dates', 'seen', 'now', 'why', 'off'].includes(kind)) return Response.json({code: 'invalid'}, {status: 400});
  return ask('to:' + to, {kind, address: to, timeZone: zone, site: new URL(request.url).origin, dates, messages: !!messages});
}
