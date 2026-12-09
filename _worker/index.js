// The Cloudflare Worker in front of the site's static files.
//
// - /api/corpse/*  the visitors' exquisite-corpse game (KV binding CORPSE)
// - /admin/corpse  reported drawings: restore or delete (HTTP Basic auth, secret ADMIN_PASSWORD)
// - /m/*           media: answers HTTP Range requests with 206, so films play in Safari and on iPhones
// - everything else goes straight to the static assets (wrangler.jsonc only runs the Worker
//   first for the paths above).
//
// Optional: secret TURNSTILE_SECRET plus var TURNSTILE_SITEKEY (set in build.mjs) require a Turnstile
// check on each drawing (both must be set); IP_SALT to salt the hashed visitor tally (falls back to ADMIN_PASSWORD).
//
// KV layout, kept to few writes per drawing (free tier: 1,000 writes a day):
//   c:<id>   one corpse: { id, t, parts: [greyscale PNG data URLs, head first], hidden, reports, done, forkOf }
//   open     unfinished corpses: [{ id, slot (next part to draw), t, u, strip (fold PNG), lock, hidden }]
//   done     finished corpses, newest first: [{ id, t, hidden }]
//   rl:<h>   a visitor's tally for the day ({ n: parts, r: reports }), h = salted hash of IP + day
// A part costs about 4 writes (claim: open + tally; submit: corpse + open; + done when finished).

const W = 640, H = 400, FOLD = 40;            // canvas size of each part; the fold strip is the bottom 10%
const PARTS = ['head', 'body', 'legs', 'feet'];
const MAX_PNG = 150 * 1024;                   // max size of the posted data URL
const LOCK_MS = 10 * 60 * 1000;               // a slot is kept for whoever started drawing it
const PER_DAY = 15, REPORTS_PER_DAY = 6;      // per visitor per day
const PAGE = 6;                               // corpses per gallery page
const ORIGINS = ['https://krishsanghvi2007.github.io'];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    try {
      if (p.startsWith('/api/corpse/')) return await api(request, env, url, p.slice(12));
      if (p === '/admin/corpse' || p === '/admin/corpse/') return await admin(request, env, url);
      if (p.startsWith('/m/')) return await ranged(request, env, ctx);
    } catch (e) {
      if (e instanceof Reply) return e.res;
      console.error(e && e.stack || e);
      if (p.startsWith('/api/')) return json(request, { error: 'Something went wrong. Please try again later.' }, 500);
      return new Response('Something went wrong.', { status: 500 });
    }
    return env.ASSETS.fetch(request);
  },
};

class Reply { constructor(res) { this.res = res; } }
const fail = (request, msg, status = 400, extra = {}) => { throw new Reply(json(request, { error: msg, ...extra }, status)); };

/* ───────── Range requests for media ───────── */

async function ranged(request, env, ctx) {
  const range = request.headers.get('Range');
  let res = await env.ASSETS.fetch(request);
  if (!range || request.method !== 'GET' || res.status !== 200 || !res.body) return withRanges(res);
  const ifRange = request.headers.get('If-Range');
  if (ifRange && ifRange !== res.headers.get('ETag') && ifRange !== res.headers.get('Last-Modified')) return withRanges(res);
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) return withRanges(res);  // several ranges, or nonsense: send it all
  let size = +res.headers.get('Content-Length'), body = res.body;
  if (!size) { const buf = new Uint8Array(await res.arrayBuffer()); size = buf.length; body = new Blob([buf]).stream(); }
  let start, end;
  if (m[1] === '') { start = Math.max(0, size - +m[2]); end = size - 1; }
  else { start = +m[1]; end = m[2] === '' ? size - 1 : Math.min(+m[2], size - 1); }
  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  if (start >= size || start > end) {
    body.cancel();
    headers.set('Content-Range', `bytes */${size}`); headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  const len = end - start + 1;
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(len));
  const { readable, writable } = typeof FixedLengthStream === 'function' ? new FixedLengthStream(len) : new TransformStream();
  ctx.waitUntil(slice(body, writable, start, end));
  return new Response(readable, { status: 206, headers });
}
function withRanges(res) {
  if (res.status !== 200) return res;
  const r = new Response(res.body, res);
  r.headers.set('Accept-Ranges', 'bytes');
  return r;
}
async function slice(body, writable, start, end) {
  const reader = body.getReader(), writer = writable.getWriter();
  let pos = 0;
  try {
    while (pos <= end) {
      const { done, value } = await reader.read();
      if (done) break;
      const a = Math.max(start - pos, 0), b = Math.min(end + 1 - pos, value.length);
      if (b > a) await writer.write(value.subarray(a, b));
      pos += value.length;
    }
    await writer.close();
  } catch (e) { writer.abort(e).catch(() => {}); }
  reader.cancel().catch(() => {});
}

/* ───────── the API ───────── */

function cors(request) {
  const o = request.headers.get('Origin');
  return o && ORIGINS.includes(o) ? { 'Access-Control-Allow-Origin': o, 'Vary': 'Origin' } : {};
}
function json(request, data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(request), ...extra } });
}

async function api(request, env, url, route) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors(request), 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  }
  if (!env.CORPSE) fail(request, 'The drawing game is not switched on yet.', 503);
  const kv = env.CORPSE;
  const get = request.method === 'GET', post = request.method === 'POST';
  if (get && route === 'next') return next(request, env, kv);
  if (get && route === 'gallery') return gallery(request, kv, url);
  if (post && route === 'claim') return claim(request, env, kv);
  if (post && route === 'part') return part(request, env, kv);
  if (post && route === 'report') return report(request, env, kv);
  fail(request, 'Not found.', 404);
}

const now = () => Date.now();
const newId = () => { const b = crypto.getRandomValues(new Uint8Array(9)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_'); };
const okId = id => typeof id === 'string' && /^[\w-]{6,20}$/.test(id);
const readList = async (kv, key) => (await kv.get(key, 'json')) || [];
async function put(request, kv, key, value, opts) {
  try { await kv.put(key, typeof value === 'string' ? value : JSON.stringify(value), opts); }
  catch (e) { console.error('KV put failed', key, e && e.message); fail(request, 'The game is very busy today. Please try again tomorrow.', 503); }
}
async function body(request, max = MAX_PNG + 4096) {
  const len = +request.headers.get('Content-Length') || 0;
  if (len > max) fail(request, 'That drawing is too big.', 413);
  const text = await request.text();
  if (text.length > max) fail(request, 'That drawing is too big.', 413);
  try { return JSON.parse(text); } catch { fail(request, 'Bad request.'); }
}

// a salted hash of the visitor's IP and today's date: nothing else about them is kept, and it expires
async function tally(request, env, kv) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const day = Math.floor(now() / 864e5);
  const salt = env.IP_SALT || env.ADMIN_PASSWORD || 'exquisite';
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${day}|${ip}`));
  const key = 'rl:' + [...new Uint8Array(h).slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
  const t = (await kv.get(key, 'json')) || { n: 0, r: 0 };
  return { t, save: () => put(request, kv, key, t, { expirationTtl: 86400 }) };
}

// on only when both the secret and the site key (a build-time var) are set, so a secret alone can't lock everyone out
// The build writes the site key in here too, so the check doesn't depend on a dashboard variable surviving.
const BAKED_SITEKEY = "0x4AAAAAAGn7QzP7UIMF6TAh";
// the baked key wins, so a dashboard entry with this name (or the secret key pasted under it) can never reach the page
const siteKey = env => (BAKED_SITEKEY.startsWith('__') ? '' : BAKED_SITEKEY) || env.TURNSTILE_SITEKEY || '';
const turnstileOn = env => !!(env.TURNSTILE_SECRET && siteKey(env));
async function turnstile(request, env, token) {
  if (!turnstileOn(env)) return;
  if (!token) fail(request, 'Please tick the box to show you are not a robot.', 400, { turnstile: true });
  const form = new FormData();
  form.append('secret', String(env.TURNSTILE_SECRET).trim()); form.append('response', String(token).trim());
  const ip = request.headers.get('CF-Connecting-IP'); if (ip) form.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const out = await r.json().catch(() => ({}));
  // a wrong or missing secret is my set-up mistake, not the visitor's: let the drawing through (the daily
  // limits still apply) rather than turn everyone away
  if (!out.success && (out['error-codes'] || []).some(c => c === 'invalid-input-secret' || c === 'missing-input-secret')) { console.log('Turnstile secret rejected by Cloudflare'); return; }
  if (!out.success) fail(request, 'The robot check didn’t work. Please try again.', 403, { turnstile: true, codes: out['error-codes'] || [] });
}

// the next slot to draw: the unfinished corpse that has waited longest, or a new head
async function next(request, env, kv) {
  const open = await readList(kv, 'open');
  const t = now();
  const free = open.filter(e => !e.hidden && !(e.lock && e.lock.until > t)).sort((a, b) => a.u - b.u);
  const e = free[0];
  const base = { w: W, h: H, fold: FOLD, sitekey: turnstileOn(env) ? siteKey(env) : '' };
  if (!e) return json(request, { ...base, id: null, slot: 0, part: PARTS[0], strip: null });
  return json(request, { ...base, id: e.id, slot: e.slot, part: PARTS[e.slot], strip: e.strip });
}

// keep a slot for ten minutes once someone starts drawing in it
async function claim(request, env, kv) {
  const { id, slot } = await body(request, 2000);
  if (!okId(id)) fail(request, 'Bad request.');
  const rl = await tally(request, env, kv);
  if (rl.t.n >= PER_DAY) fail(request, `That’s ${PER_DAY} drawings today: thank you! Come back tomorrow.`, 429);
  const open = await readList(kv, 'open');
  const e = open.find(x => x.id === id), t = now();
  if (!e || e.hidden || e.slot !== slot || (e.lock && e.lock.until > t)) return json(request, { tok: null });
  const tok = newId();
  e.lock = { until: t + LOCK_MS, tok };
  await put(request, kv, 'open', open);
  rl.t.n++; await rl.save();
  return json(request, { tok });
}

async function part(request, env, kv) {
  const b = await body(request);
  const slot = b.slot;
  if (![0, 1, 2, 3].includes(slot) || (slot > 0 && !okId(b.id))) fail(request, 'Bad request.');
  if (typeof b.png !== 'string' || b.png.length > MAX_PNG) fail(request, 'That drawing is too big.', 413);
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(b.png);
  if (!m) fail(request, 'That isn’t a PNG drawing.');
  let img;
  try { img = await decodePNG(b64decode(m[1])); } catch (e) { fail(request, 'That isn’t a PNG drawing I can read.'); }
  if (img.w !== W || img.h !== H) fail(request, `The drawing must be ${W} × ${H}.`);
  const ink = toGrey(img);
  if (ink.count < 40) fail(request, 'Draw something first.');
  await turnstile(request, env, b.turnstile);

  const t = now();
  // a claim already counted this part in the visitor's tally; without one, count it now
  const rl = await tally(request, env, kv);
  const claimed = slot > 0 && typeof b.tok === 'string' && b.tok.length > 0;
  if (!claimed && rl.t.n >= PER_DAY) fail(request, `That’s ${PER_DAY} drawings today: thank you! Come back tomorrow.`, 429);

  const png = 'data:image/png;base64,' + b64encode(await encodePNG(W, H, ink.grey));
  const strip = slot < 3 ? 'data:image/png;base64,' + b64encode(await encodePNG(W, FOLD, ink.grey.subarray((H - FOLD) * W))) : null;
  const open = await readList(kv, 'open');
  let rec, forked = false;

  if (slot === 0) {
    rec = { id: newId(), t, parts: [png] };
    open.push({ id: rec.id, slot: 1, t, u: t, strip });
  } else {
    const old = await kv.get('c:' + b.id, 'json');
    if (!old || old.hidden || old.parts.length < slot) fail(request, 'That corpse has gone. Please start another.', 410);
    const e = open.find(x => x.id === b.id);
    const mine = e && e.slot === slot && old.parts.length === slot && !e.hidden &&
      (!e.lock || e.lock.until <= t || (claimed && e.lock.tok === b.tok));
    if (mine) {
      rec = old; rec.parts.push(png);
      if (rec.parts.length < 4) Object.assign(e, { slot: slot + 1, u: t, strip, lock: null });
      else open.splice(open.indexOf(e), 1);
    } else {
      // someone else drew this slot first: fork the chain so both drawings are kept
      forked = true;
      rec = { id: newId(), t, parts: [...old.parts.slice(0, slot), png], forkOf: old.id };
      if (slot < 3) open.push({ id: rec.id, slot: slot + 1, t, u: t, strip });
    }
  }
  const finished = rec.parts.length === 4;
  if (finished) rec.done = t;
  await put(request, kv, 'c:' + rec.id, rec);
  await put(request, kv, 'open', open);
  if (finished) {
    const done = await readList(kv, 'done');
    done.unshift({ id: rec.id, t });
    await put(request, kv, 'done', done);
  }
  if (!claimed) { rl.t.n++; await rl.save(); }
  return json(request, { ok: true, id: rec.id, slot, finished, forked, parts: finished ? rec.parts : undefined });
}

async function gallery(request, kv, url) {
  const page = Math.max(0, Math.min(1000, parseInt(url.searchParams.get('page') || '0', 10) || 0));
  const done = (await readList(kv, 'done')).filter(e => !e.hidden);
  const slice = done.slice(page * PAGE, page * PAGE + PAGE);
  const recs = await Promise.all(slice.map(e => kv.get('c:' + e.id, 'json')));
  const items = recs.filter(r => r && !r.hidden && r.parts.length === 4).map(r => ({ id: r.id, t: r.done || r.t, parts: r.parts }));
  return json(request, { items, page, more: done.length > page * PAGE + PAGE, total: done.length }, 200, { 'Cache-Control': 'public, max-age=20' });
}

// hides a corpse at once, until I've looked at it
async function report(request, env, kv) {
  const { id } = await body(request, 2000);
  if (!okId(id)) fail(request, 'Bad request.');
  const rec = await kv.get('c:' + id, 'json');
  if (!rec) return json(request, { ok: true });
  if (rec.hidden) return json(request, { ok: true });
  const rl = await tally(request, env, kv);
  if (rl.t.r >= REPORTS_PER_DAY) fail(request, 'Thanks: you’ve reported a lot today. I’ll look at them soon.', 429);
  rec.hidden = true; rec.reports = (rec.reports || 0) + 1; rec.reported = now();
  await put(request, kv, 'c:' + id, rec);
  await setHidden(request, kv, id, true);
  rl.t.r++; await rl.save();
  return json(request, { ok: true });
}

async function setHidden(request, kv, id, hidden) {
  for (const key of ['done', 'open']) {
    const list = await readList(kv, key);
    const e = list.find(x => x.id === id);
    if (e && !!e.hidden !== hidden) { if (hidden) e.hidden = true; else delete e.hidden; await put(request, kv, key, list); }
  }
}

/* ───────── admin ───────── */

async function admin(request, env, url) {
  if (!env.ADMIN_PASSWORD) return new Response('Set the ADMIN_PASSWORD secret first.', { status: 503 });
  const auth = request.headers.get('Authorization') || '';
  let ok = false;
  if (auth.startsWith('Basic ')) {
    try { const [, pw] = /^[^:]*:(.*)$/s.exec(atob(auth.slice(6))) || []; ok = await same(pw || '', env.ADMIN_PASSWORD); } catch {}
  }
  if (!ok) return new Response('Password needed.', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="corpse admin", charset="UTF-8"' } });
  if (!env.CORPSE) return new Response('Bind the CORPSE KV namespace first.', { status: 503 });
  const kv = env.CORPSE;

  if (request.method === 'POST') {
    // forms only from this page
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response('Forbidden.', { status: 403 });
    const f = await request.formData();
    const id = f.get('id'), action = f.get('action');
    if (okId(id)) {
      const rec = await kv.get('c:' + id, 'json');
      if (action === 'delete') {
        await kv.delete('c:' + id);
        for (const key of ['done', 'open']) {
          const list = await readList(kv, key), i = list.findIndex(x => x.id === id);
          if (i >= 0) { list.splice(i, 1); await kv.put(key, JSON.stringify(list)); }
        }
      } else if (rec && (action === 'restore' || action === 'hide')) {
        const hide = action === 'hide';
        if (hide) { rec.hidden = true; rec.reported = rec.reported || now(); } else { delete rec.hidden; }
        await kv.put('c:' + id, JSON.stringify(rec));
        await setHidden(request, kv, id, hide);
      }
    }
    return new Response(null, { status: 303, headers: { Location: '/admin/corpse' } });
  }

  const [done, open] = await Promise.all([readList(kv, 'done'), readList(kv, 'open')]);
  const hiddenIds = [...done.filter(e => e.hidden), ...open.filter(e => e.hidden)].map(e => e.id);
  const latest = done.filter(e => !e.hidden).slice(0, 8).map(e => e.id);
  const recs = Object.fromEntries((await Promise.all([...hiddenIds, ...latest].map(id => kv.get('c:' + id, 'json')))).filter(Boolean).map(r => [r.id, r]));
  const date = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const btn = (id, action, label, warn) => `<form method="post"${warn ? ` onsubmit="return confirm('${warn}')"` : ''}><input type="hidden" name="id" value="${id}"><button name="action" value="${action}">${label}</button></form>`;
  const card = (r, actions) => `<article><div class="stack">${r.parts.map(p => `<img src="${p}" alt="">`).join('')}</div>
    <p>${r.parts.length} of 4 parts${r.reports ? ` · reported ${r.reports}×` : ''} · ${date(r.reported || r.done || r.t)}</p><div class="acts">${actions}</div></article>`;
  const del = id => btn(id, 'delete', 'Delete', 'Delete this for good?');
  const hiddenCards = hiddenIds.map(id => recs[id]).filter(Boolean).map(r => card(r, btn(r.id, 'restore', 'Restore') + del(r.id))).join('');
  const latestCards = latest.map(id => recs[id]).filter(Boolean).map(r => card(r, btn(r.id, 'hide', 'Hide') + del(r.id))).join('');
  const openRows = open.filter(e => !e.hidden).sort((a, b) => b.u - a.u).slice(0, 30).map(e => `<article class="row"><img src="${e.strip}" alt=""><p>${PARTS[e.slot]} next · ${date(e.u)}${e.lock && e.lock.until > now() ? ' · being drawn' : ''}</p><div class="acts">${btn(e.id, 'hide', 'Hide')}${del(e.id)}</div></article>`).join('');
  return new Response(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Corpse admin</title>
<style>body{margin:0 auto;max-width:900px;padding:16px;background:#f5efe3;color:#1e1a15;font:17px/1.45 Georgia,serif}h1{font-weight:400}h2{font-weight:400;border-top:1px solid #d9cdb6;padding-top:14px;margin-top:28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px}article{background:#fbf7ee;border:1px solid #d9cdb6;padding:8px}.stack img{display:block;width:100%;height:auto;background:#fbf7ee;mix-blend-mode:multiply}
p{margin:6px 0;font-size:14px;color:#5f574b}.acts{display:flex;gap:6px}form{margin:0}button{font:inherit;font-size:15px;min-height:40px;padding:6px 14px;border:1.5px solid #1e1a15;border-radius:99px;background:#fbf7ee;color:#1e1a15}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin-bottom:10px}.row img{grid-column:1/-1;width:100%;background:#fff}.empty{color:#5f574b}</style></head><body>
<h1>Visitors’ corpses</h1>
<h2>Reported or hidden (${hiddenIds.length})</h2>${hiddenCards ? `<div class="grid">${hiddenCards}</div>` : '<p class="empty">Nothing reported.</p>'}
<h2>Latest in the gallery (${done.length - hiddenIds.filter(id => done.some(e => e.id === id)).length} in all)</h2>${latestCards ? `<div class="grid">${latestCards}</div>` : '<p class="empty">None yet.</p>'}
<h2>Unfinished (${open.filter(e => !e.hidden).length}): the fold strip the next person sees</h2>${openRows || '<p class="empty">None.</p>'}
</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

async function same(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

/* ───────── PNG: decode, reduce to grey ink on white, re-encode ───────── */

function b64decode(s) { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
function b64encode(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes, start, end) { let c = 0xffffffff; for (let i = start; i < end; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

async function pump(stream, data, limit) {
  const out = []; let size = 0;
  const writer = stream.writable.getWriter();
  const w = writer.write(data).then(() => writer.close()).catch(() => {});
  const reader = stream.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (limit && size > limit) { reader.cancel().catch(() => {}); throw new Error('too big'); }
    out.push(value);
  }
  await w;
  const all = new Uint8Array(size); let o = 0; for (const c of out) { all.set(c, o); o += c.length; }
  return all;
}

// accepts 8-bit greyscale, grey+alpha, RGB or RGBA, not interlaced: what canvas.toDataURL makes
async function decodePNG(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (buf.length < 57 || sig.some((v, i) => buf[i] !== v)) throw new Error('not a PNG');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8, w = 0, h = 0, ct = -1, idat = [], idatLen = 0, end = false;
  while (pos + 12 <= buf.length) {
    const len = dv.getUint32(pos), type = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
    const d0 = pos + 8, d1 = d0 + len;
    if (d1 + 4 > buf.length) throw new Error('truncated');
    if (crc32(buf, pos + 4, d1) !== dv.getUint32(d1)) throw new Error('bad crc');
    if (type === 'IHDR') {
      w = dv.getUint32(d0); h = dv.getUint32(d0 + 4); ct = buf[d0 + 9];
      if (buf[d0 + 8] !== 8 || ![0, 2, 4, 6].includes(ct) || buf[d0 + 12] !== 0) throw new Error('unsupported');
      if (w !== W || h !== H) return { w, h };
    } else if (type === 'IDAT') { idat.push(buf.subarray(d0, d1)); idatLen += len; }
    else if (type === 'IEND') { end = true; break; }
    pos = d1 + 4;
  }
  if (!end || !w || !idatLen) throw new Error('incomplete');
  const z = new Uint8Array(idatLen); let o = 0; for (const c of idat) { z.set(c, o); o += c.length; }
  const bpp = [1, 0, 3, 0, 2, 0, 4][ct], stride = w * bpp;
  const raw = await pump(new DecompressionStream('deflate'), z, h * (stride + 1));
  if (raw.length !== h * (stride + 1)) throw new Error('wrong size');
  // undo the PNG row filters, one tight loop per filter type
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride, u = d - stride;
    if (f === 0) px.set(raw.subarray(s, s + stride), d);
    else if (f === 1) { for (let x = 0; x < stride; x++) px[d + x] = raw[s + x] + (x >= bpp ? px[d + x - bpp] : 0); }
    else if (f === 2) { if (y) for (let x = 0; x < stride; x++) px[d + x] = raw[s + x] + px[u + x]; else px.set(raw.subarray(s, s + stride), d); }
    else if (f === 3) { for (let x = 0; x < stride; x++) px[d + x] = raw[s + x] + (((x >= bpp ? px[d + x - bpp] : 0) + (y ? px[u + x] : 0)) >> 1); }
    else if (f === 4) {
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? px[d + x - bpp] : 0, b = y ? px[u + x] : 0, c = y && x >= bpp ? px[u + x - bpp] : 0;
        const p = a + b - c, pa = p > a ? p - a : a - p, pb = p > b ? p - b : b - p, pc = p > c ? p - c : c - p;
        px[d + x] = raw[s + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
    } else throw new Error('bad filter');
  }
  return { w, h, ct, bpp, px };
}

const DARK = Uint16Array.from({ length: 256 }, (_, g) => Math.min(256, Math.round((255 - g) * 256 / 200)));
// every pixel becomes a grey on white paper: dark and opaque is ink, light or clear is paper.
// This also throws away colour and anything else hidden in the file. The page sends greyscale already.
function toGrey({ w, h, ct, bpp, px }) {
  let grey, count = 0;
  if (ct === 0) grey = px;
  else {
    grey = new Uint8Array(w * h);
    const g1 = ct === 4, ao = ct === 4 ? 1 : ct === 6 ? 3 : -1;
    for (let i = 0, j = 0; i < grey.length; i++, j += bpp) {
      const a = ao < 0 ? 255 : px[j + ao];
      const g = g1 ? px[j] : (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
      grey[i] = 255 - ((a * DARK[g]) >> 8);
    }
  }
  for (let i = 0; i < grey.length; i++) if (grey[i] < 160) count++;
  return { grey, count };
}

async function encodePNG(w, h, grey) {
  // 8-bit greyscale, no filtering
  const raw = new Uint8Array(h * (w + 1));
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; raw.set(grey.subarray(y * w, y * w + w), y * (w + 1) + 1); }
  const z = await pump(new CompressionStream('deflate'), raw);
  const chunk = (type, data) => {
    const c = new Uint8Array(12 + data.length), dv = new DataView(c.buffer);
    dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
    c.set(data, 8); dv.setUint32(8 + data.length, crc32(c, 4, 8 + data.length)); return c;
  };
  const ihdr = new Uint8Array(13), hv = new DataView(ihdr.buffer);
  hv.setUint32(0, w); hv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 0;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
