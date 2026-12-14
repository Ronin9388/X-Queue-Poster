importScripts('presets.js', 'lib.js', 'skins.js');

// ---------- defaults ----------
const D = {
  feeds: [], feedShow: 20, feedKeepDays: 3, feedKeepMax: 100, prompts: [], promptId: '',
  sites: [],                                  // [{url,on,match,max,suffix}]
  ai: { on: false, p: {} },
  prompt: 'Write one engaging X post (max 200 characters, no hashtags, no quotes) for this news article. Return only the post text.\n\nTitle: {title}\nSummary: {lead}',
  build: {
    layout: '{title}\n\n{lead}\n\n{url}',     // tokens: {title} {lead} {url} {suffix}
    maxLen: 280,
    dateline: 'long',                         // always | long | never
    urlMode: 'shortlink',                     // shortlink | canonical | original
    leadSource: 'meta',                       // meta | paragraph
    fitMode: 'title',                         // when too long: title (keep headline, shorten lead) | lead (keep lead whole, drop headline first)
    leadOverflow: 'trim',                     // lead mode, lead + link still too long: trim (cut the lead) | nolink (drop the link)
    cleanTitle: true,
    use: [],                                  // [{t:'#News', at:'start|beforeurl|end'}] added to every post
    avoid: [],                                // [{t:'sponsored', mode:'remove|skip'}] kept out of every post
  },
  media: {
    mode: 'attach',                           // attach (big photo uploaded with the post) | card (X link card only)
    onFail: 'continue',                       // continue (post without the photo) | stop (mark the post failed)
    minWidth: 400,                            // smaller photos are skipped (logos, icons)
    count: 1,                                 // photos per post taken from the article (1-4)
    textWait: 2,                              // seconds to let the typed text settle in X's box before the photo is added
    photoWait: 8,                             // seconds to wait for each photo to show up in the box (the file-input fallback waits 3x)
    uploadWait: 40,                           // seconds to wait for each photo's upload bar to finish (videos always get 3 minutes)
    beforePost: 3,                            // extra seconds after everything is attached, before Post is pressed
    tries: 2,                                 // attempts to attach each photo before giving up (1-5)
  },
  profile: { name: '', handle: '', avatar: '', theme: 'auto', manual: false },   // used for the X-style preview
  post: {
    method: 'browser',                        // browser | xapi | webhook
    useOpenTab: true,                         // post inside the x.com tab you already have open (falls back to a new tab)
    foreground: false,                        // true = open the X tab in front (more reliable)
    hiddenTab: 'try',                         // X tab hidden by Chrome (other virtual desktop / covered window): try = post in it anyway (text is verified first) | newtab = old rule, use a new tab
    stall: 'quiet',                           // X page stalls while hidden: quiet = wait and retry without switching tabs or desktops | front = bring the tab to the front (jumps your screen)
    xapi: { accessToken: '', refreshToken: '', clientId: '', clientSecret: '' },
    hook: { url: '', headerName: '', headerValue: '', body: '{"text":"{text}","title":"{title}","url":"{url}"}' },
  },
  aiu: { src: 'auto', dst: '', mode: 'ask', collapse: true, trim: true, clean: true, draftOnly: true, keepTitle: true },   // AI languages + AI button behaviour
  keeper: { on: false, url: 'http://127.0.0.1:8765' },   // optional local helper (nqp_keeper.py) that keeps X tab + extension awake
  look: { ...NQP_SKIN.DEFAULT },              // skin colour, colour mode, text size, corners, density (Looks tab / right-click menu)
  cap: 10, minGap: 3, maxGap: 0, maxPerDay: 0, startHour: 8, endHour: 23, resumeAfter: 0, spreadHours: 0, spreadAsk: false,   // spreadHours / maxGap / maxPerDay / resumeAfter: 0 = off
  auto: false, approval: true, browse: true,
  pullEvery: 30, maxQueue: 60, failLimit: 2, notify: true,
};
const H = 36e5, M = 6e4;
let chain = Promise.resolve();
const lock = f => { const r = chain.then(f); chain = r.catch(() => {}); return r; };
const rnd = (a, b) => a + Math.random() * (b - a);

// Removes every key / token / secret from a settings object (used by export and import).
function stripSecrets(c) {
  for (const p of Object.values(c.ai?.p || {})) if (p) delete p.key;
  for (const k of ['accessToken', 'refreshToken', 'clientId', 'clientSecret']) if (c.post?.xapi) delete c.post.xapi[k];
  if (c.post?.hook) delete c.post.hook.headerValue;
  return c;
}
const mergeCfg = (k = {}) => {
  const p = k.post || {};
  return {
    ...D, ...k,
    ai: { ...D.ai, ...k.ai },
    build: { ...D.build, ...k.build },
    media: { ...D.media, ...k.media },
    profile: { ...D.profile, ...k.profile },
    keeper: { ...D.keeper, ...k.keeper },
    look: { ...D.look, ...k.look },
    aiu: { ...D.aiu, ...k.aiu },
    post: { ...D.post, ...p, xapi: { ...D.post.xapi, ...p.xapi }, hook: { ...D.post.hook, ...p.hook } },
    sites: k.sites || (k.sources || []).map(u => ({ url: u, on: true, max: 5, match: '', suffix: '' })),
  };
};
// ---------- .env: API keys kept in a file next to the extension (never copied into settings) ----------
// KEY=value lines, # comments. Values typed in the dashboard win over .env.
let ENV = null;
async function loadEnv(force) {
  if (ENV && !force) return ENV;
  const out = {};
  try {
    const r = await fetch(chrome.runtime.getURL('.env'), { cache: 'no-store' });
    if (r.ok) for (const line of (await r.text()).split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || m[1].startsWith('#')) continue;
      let v = m[2];
      if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1); else v = v.replace(/\s+#.*$/, '');
      if (v) out[m[1]] = v;
    }
  } catch {}
  return (ENV = out);
}
const envOf = async k => (await loadEnv())[k] || '';
const get = async () => {
  const s = await chrome.storage.local.get(null);
  return { cfg: mergeCfg(s.cfg), q: s.q || [], hist: s.hist || [], inbox: s.inbox || [], basket: s.basket || [], feedSeen: s.feedSeen || [], feedState: s.feedState || {}, log: s.log || [], fails: s.fails || 0, busy: s.busy || 0, pausedAt: s.pausedAt || 0, envNames: Object.keys(await loadEnv()) };
};
const put = o => chrome.storage.local.set(o);
async function log(m) {
  const { log: l = [] } = await chrome.storage.local.get('log');
  l.unshift({ t: Date.now(), m });
  await put({ log: l.slice(0, 200) });
}
async function note(m) {
  const { cfg } = await get();
  if (cfg.notify) chrome.notifications.create({ type: 'basic', iconUrl: 'icon.png', title: 'Queue Poster', message: m });
}
const F = (u, o = {}) => fetch(u, { ...o, signal: o.signal || AbortSignal.timeout(2e4) });

// ---------- scheduling ----------
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function slotOk(t, c) {
  const h = new Date(t).getHours();
  return c.startHour < c.endHour ? h >= c.startHour && h < c.endHour : (h >= c.startHour || h < c.endHour);
}
// true when the wait since the post before x is within the max gap, or when the break is just the hours outside the active window
function gapOk(x, all, c) {
  if (!c.maxGap) return true;
  const prev = all.filter(y => y < x).sort((a, b) => b - a)[0];
  if (prev == null || x - prev <= c.maxGap * M) return true;
  for (let t = Math.floor(prev / H) * H; t <= x; t += H) if (!slotOk(t, c)) return true;
  return false;
}
function pickTimes(n, taken, c, now) {
  const out = [], all = [...taken];
  let slot = Math.floor(now / H) * H;
  for (let g = 0; g < 336 && out.length < n; g++, slot += H) {
    if (!slotOk(slot, c)) continue;
    const inS = all.filter(t => t >= slot && t < slot + H);
    while (inS.length < c.cap && out.length < n && !(c.maxPerDay && all.filter(y => sameDay(y, slot)).length >= c.maxPerDay)) {
      const lo = Math.max(slot, now + M), hi = slot + H - M;
      if (lo >= hi) break;
      let t = null;
      // the min gap is checked against every post, so two posts either side of an hour boundary cannot sit closer than the min gap
      // max gap is a wish, not a wall: 40 tries that respect it, then 20 that do not (so a post is never left unscheduled)
      for (let i = 0; i < 60 && t === null; i++) { const x = rnd(lo, hi); if (all.every(y => Math.abs(y - x) >= c.minGap * M) && (i >= 40 || gapOk(x, all, c))) t = x; }
      if (t === null) break;
      inS.push(t); all.push(t); out.push(t);
    }
  }
  return out;
}
function check(t, others, hist, c) {
  const ts = [...others, ...hist.map(x => x.at).filter(Boolean)];
  if (ts.some(x => Math.abs(x - t) < c.minGap * M)) return 'Too close to another post (min ' + c.minGap + ' min)';
  const s = Math.floor(t / H) * H;
  if (ts.filter(x => x >= s && x < s + H).length >= c.cap) return 'That hour already has ' + c.cap + ' posts';
  if (c.maxPerDay && ts.filter(x => sameDay(x, t)).length >= c.maxPerDay) return 'That day already has ' + c.maxPerDay + ' posts';
  return '';
}
// Posts added with a range (x.spread = {id, h, by}) are spaced evenly over the active hours between now and x.spread.by.
// The range starts when the first of them becomes ready (so drafts start it when you approve them).
function spreadFill(q, rd, hist, c, now) {
  const groups = new Map();
  rd.filter(x => x.spread && !x.pinned).forEach(x => groups.set(x.spread.id, [...(groups.get(x.spread.id) || []), x]));
  for (const [id, g] of groups) {
    if (g.every(x => x.time)) continue;
    const by = q.find(x => x.spread?.id === id && x.spread.by)?.spread.by || now + g[0].spread.h * H;
    const iv = []; let total = 0;
    for (let s = Math.floor(now / H) * H; s < by; s += H) {
      const lo = Math.max(s, now + M), hi = Math.min(s + H, by);
      if (slotOk(s, c) && hi > lo) { iv.push([lo, hi - lo]); total += hi - lo; }
    }
    g.forEach(x => { x.spread = { ...x.spread, by }; x.time = 0; });
    if (!total) continue;                     // range over or outside the active hours: scheduled the normal way
    const at = p => { for (const [lo, l] of iv) { if (p < l) return lo + p; p -= l; } return by - M; };
    const taken = [...rd.map(x => x.time).filter(Boolean), ...hist.map(x => x.at).filter(Boolean)], part = total / g.length;
    g.forEach((x, i) => {
      for (let k = 0; k < 200 && !x.time; k++) {
        const t = at(k < 100 ? rnd(i * part, (i + 1) * part) : rnd(0, total));
        if (!check(t, taken, [], c)) { x.time = t; taken.push(t); }
      }
    });
  }
}
const newSpread = (h, cfg) => { const n = Math.min(336, Math.max(0, +(h ?? cfg.spreadHours) || 0)); return n ? { id: crypto.randomUUID(), h: n } : null; };

// Returns how many automatic times had to move because a time you set now clashes with them.
function schedule(q, c, hist) {
  const rd = q.filter(x => x.status === 'ready');
  // 1) times you picked yourself ("pinned") stay; automatic times that now break the gap / per-hour rule are dropped and re-picked
  const kept = hist.map(x => x.at).filter(Boolean);
  rd.filter(x => x.time && x.pinned).sort((a, b) => a.time - b.time).forEach(x => kept.push(x.time));
  let moved = 0;
  for (const x of rd.filter(x => x.time && !x.pinned).sort((a, b) => a.time - b.time)) {
    const s = Math.floor(x.time / H) * H;
    const bad = kept.some(y => Math.abs(y - x.time) < c.minGap * M) || kept.filter(y => y >= s && y < s + H).length >= c.cap || (c.maxPerDay && kept.filter(y => sameDay(y, x.time)).length >= c.maxPerDay) || !slotOk(x.time, c);
    if (bad) { x.time = 0; moved++; } else kept.push(x.time);
  }
  spreadFill(q, rd, hist, c, Date.now());
  const need = rd.filter(x => !x.time);
  const taken = [...rd.filter(x => x.time).map(x => x.time), ...hist.map(x => x.at).filter(Boolean)];
  pickTimes(need.length, taken, c, Date.now()).forEach((t, i) => need[i].time = t);
  const r = rd.filter(x => x.time).sort((a, b) => a.time - b.time);
  let k = 0;
  q.forEach((x, i) => { if (x.status === 'ready' && x.time) q[i] = r[k++]; });
  return moved;
}

// ---------- AI writer (optional) ----------
async function callOne(id, p, prompt) {
  const pr = PRESETS[id], env = await loadEnv();
  p = { ...p, key: p.key || env[pr.env] || '' };
  const acct = env.CLOUDFLARE_ACCOUNT_ID;
  const url = (p.url || env[id.toUpperCase() + '_URL'] || (acct ? pr.url.replace('YOUR_ACCOUNT_ID', acct) : pr.url)).replace(/\/$/, ''), model = p.model || env[id.toUpperCase() + '_MODEL'] || pr.model;
  if (!url || url.includes('YOUR_')) throw new Error('set the URL');
  if (!model) throw new Error('set the model');
  const an = pr.fmt === 'anthropic';
  const r = an
    ? await F(url + '/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': p.key || '', 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: 400, messages: [{ role: 'user', content: prompt }] }) })
    : await F(url + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', ...(p.key ? { authorization: 'Bearer ' + p.key } : {}) }, body: JSON.stringify({ model, max_tokens: 800, messages: [{ role: 'user', content: prompt }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status + ' ' + (j.error?.message || JSON.stringify(j.error || '')));
  const t = (an ? (j.content || []).map(x => x.text || '').join('') : j.choices?.[0]?.message?.content || '')
    .replace(/<think>[\s\S]*?<\/think>/g, '').trim().replace(/^["“]|["”]$/g, '');
  if (!t) throw new Error('empty reply');
  return { text: t, model };
}
// Prompt = your prompt with {title} {lead} {text} {source} {target} filled in. For your own posts ({manual}) {title} and {text}
// are your text and {lead} is empty. If the prompt has no {source}/{target}, the language choice is added as one short sentence.
function aiPromptFor(cfg, v, manual) {
  const u = { ...D.aiu, ...cfg.aiu }, s = /^\s*(auto.*)?$/i.test(u.src || '') ? '' : u.src.trim(), t = (u.dst || '').trim();
  let p = cfg.prompt;
  const hadLang = /\{(source|target)\}/.test(p), hasText = /\{(title|text)\}/.test(p);
  if (!v.lead) p = p.replace(/^[ \t]*[^\n{]{0,30}\{(lead|desc)\}[ \t]*$/gm, '');          // drop an empty "Summary: {lead}" line
  const vals = { ...v, source: s || 'the same language as the article', target: t || (s ? 'the same language as the source' : 'the same language as the article') };
  p = p.replace(/\{(title|lead|desc|text|source|target)\}/g, (_, k) => vals[k] ?? '').replace(/\n{3,}/g, '\n\n').trim();
  if (manual && !hasText) p += '\n\n' + v.text;
  if (!hadLang) {
    if (t) p += '\n\nWrite the post in ' + t + '.' + (s ? ' The source text is in ' + s + '.' : '');
    else if (s) p += '\n\nThe source text is in ' + s + '; write the post in the same language.';
  }
  return p;
}
// Tidies the AI reply: removes "Here is your post:" intros and hashtags, cuts it at a sentence end when over `max` (0 = do not cut).
function cleanAi(cfg, t, max) {
  const u = { ...D.aiu, ...cfg.aiu };
  t = String(t || '').trim();
  if (u.clean) {
    t = t.replace(/^(?:here(?:'|’)?s|here is|sure|okay|ok)\b[^\n]{0,70}:\s*\n+/i, '');
    t = t.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/[ \t]+([.,;:!?؟])/g, '$1').trim();
  }
  if (u.trim && max && len(t) > max) {
    let cut = '';
    for (const ch of t) { if (len(cut + ch + '…') > max) break; cut += ch; }
    const sent = [...cut.matchAll(/[.!?؟。]["”’)]?(?=\s|$)/g)].pop();
    if (sent && sent.index + sent[0].length >= cut.length * 0.6) cut = cut.slice(0, sent.index + sent[0].length);
    else { const sp = cut.lastIndexOf(' '); if (sp >= cut.length * 0.6) cut = cut.slice(0, sp); cut = cut.replace(/[\s,;:–—-]+$/, '') + '…'; }
    t = cut;
  }
  return t;
}
// Returns { text, prompt, via }: `prompt` is exactly what was sent, `via` the provider and model that answered.
// On failure the thrown error carries the prompt too (e.prompt).
async function aiFull(cfg, title, lead, opt = {}) {
  const prompt = aiPromptFor(cfg, { title, lead: (lead || '').slice(0, 800), desc: (lead || '').slice(0, 800), text: title }, opt.manual);
  let err;
  for (const id of Object.keys(PRESETS)) {
    const p = cfg.ai.p[id];
    if (!p || !p.on) continue;     // check "enable" once in the AI Writer tab; the key itself can come from .env
    try { const r = await callOne(id, p, prompt); return { text: cleanAi(cfg, r.text, opt.max || 0), prompt, via: PRESETS[id].n + ' · ' + r.model }; }
    catch (e) { err = e; await log('AI ' + id + ' failed: ' + e.message); }
  }
  err = err || new Error('no provider enabled');
  err.prompt = prompt;
  throw err;
}
const ai = async (...a) => (await aiFull(...a)).text;

// ---------- ingest: article link -> queue item ----------
async function fetchInfo(url, b, rule = {}) {
  const r = await F(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const h = await r.text();
  const info = parsePage(h, r.url || url, r.headers.get('link'), b, rule);
  info.ogType = meta(h, 'og:type').toLowerCase();
  info.published = !!(meta(h, 'article:published_time', 'og:published_time', 'datepublished') || /"datePublished"/.test(h));
  return info;
}

// ---------- files added from the computer (kept in IndexedDB, only metadata goes in the queue) ----------
const FILE_MAX = { image: 5 * 1024 * 1024, video: 30 * 1024 * 1024 };
const FILE_OK = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|quicktime))$/;
const idbOpen = () => new Promise((res, rej) => { const r = indexedDB.open('nqp-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function idbDo(mode, fn) {
  const db = await idbOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction('f', mode); let out;
    const rq = fn(tx.objectStore('f')); if (rq) rq.onsuccess = () => { out = rq.result; };
    tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
  });
}
const fPut = (id, blob) => idbDo('readwrite', s => s.put(blob, id));
const fGet = id => idbDo('readonly', s => s.get(id));
const fDel = id => idbDo('readwrite', s => s.delete(id));
const isVid = f => f.mime.startsWith('video/');
// '' when the files may be added to an item that already holds `cur`, otherwise the reason
function fileError(cur, add) {
  const all = [...cur, ...add];
  if (add.some(f => !FILE_OK.test(f.mime))) return 'Only JPG, PNG, WebP, GIF photos and MP4 / MOV videos are supported.';
  if (add.some(f => (f.b64 ? f.b64.length * .75 : f.size) > FILE_MAX[isVid(f) ? 'video' : 'image'])) return 'File too large (photos up to 5 MB, videos up to 30 MB).';
  if (all.some(isVid) && all.length > 1) return 'X allows either one video, or up to 4 photos, not both.';
  if (all.length > 4) return 'X allows up to 4 photos per post.';
  return '';
}
async function storeFiles(it, add) {
  const cur = it.files || [];
  for (const f of add) {
    const blob = new Blob([Uint8Array.from(atob(f.b64), c => c.charCodeAt(0))], { type: f.mime }), fid = crypto.randomUUID();
    await fPut(fid, blob);
    cur.push({ id: fid, name: f.name, mime: f.mime, size: blob.size, ...(isVid(f) ? {} : { thumb: await thumbOf(blob) }) });
  }
  it.files = cur;
}
const dropFiles = async items => { for (const it of items) for (const f of it.files || []) await fDel(f.id).catch(() => {}); };
async function blobB64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function thumbOf(blob) {
  try {
    const bmp = await createImageBitmap(blob), s = Math.min(1, 360 / Math.max(bmp.width, bmp.height));
    const cv = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s)), g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
    return 'data:image/jpeg;base64,' + await blobB64(await cv.convertToBlob({ type: 'image/jpeg', quality: .7 }));
  } catch { return ''; }
}

// ---------- article photo ----------
// Downloads an image, re-encodes it as JPEG (X accepts it, <5 MB) and returns base64.
async function prepImage(url, sizes = [[2048, .9], [1600, .8], [1200, .7]]) {
  const r = await F(url);
  if (!r.ok) throw new Error('photo HTTP ' + r.status);
  const blob = await r.blob();
  if (!/^image\//.test(blob.type)) throw new Error('not an image (' + (blob.type || 'unknown') + ')');
  const bmp = await createImageBitmap(blob);
  let out;
  for (const [maxPx, q] of sizes) {
    const s = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * s), hgt = Math.round(bmp.height * s);
    const cv = new OffscreenCanvas(w, hgt), g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, hgt);
    g.drawImage(bmp, 0, 0, w, hgt);
    const b = await cv.convertToBlob({ type: 'image/jpeg', quality: q });
    out = { blob: b, w, h: hgt };
    if (b.size < 4.8 * 1024 * 1024) break;
  }
  const buf = new Uint8Array(await out.blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { b64: btoa(bin), mime: 'image/jpeg', name: 'photo.jpg', w: out.w, h: out.h, ow: bmp.width, oh: bmp.height, bytes: out.blob.size };
}
// Small copy for the preview (also works where the page's own CSP would block remote images).
async function makeThumb(url, quiet) {
  if (!url) return null;
  try {
    const p = await prepImage(url, [[900, .8]]);
    return { thumb: 'data:image/jpeg;base64,' + p.b64, iw: p.ow, ih: p.oh };
  } catch (e) { if (!quiet) await log('Photo preview failed: ' + e.message); return null; }
}
// Tries the best few photo candidates and keeps the first that is big enough,
// otherwise the widest one that downloaded.
async function bestPhoto(urls, minW) {
  let best = null;
  for (const u of (urls || []).slice(0, 4)) {
    const p = await makeThumb(u, true);
    if (!p) continue;
    const cur = { url: u, ...p };
    if (p.iw >= minW) return cur;
    if (!best || p.iw > best.iw) best = cur;
  }
  if (!best && urls && urls.length) await log('No usable photo found: ' + urls[0]);
  return best;
}

async function ingest(url, site = {}, opt = {}) {
  // opt.why is filled with the reason when nothing was added: known | full | fetch | notitle | section
  // opt.force: add it even if it is already queued / posted. Links you removed yourself can always be added again by hand (not by "pull").
  const known = async () => {
    const { q, hist, cfg } = await get(), k = norm(url);
    if (!opt.force) {
      if (q.some(x => norm(x.url) === k)) return 'queued';
      const h = hist.filter(x => norm(x.url) === k);
      if (h.some(x => x.at)) return 'posted';
      if (h.length && opt.fromPull) return 'removed';
    }
    return q.length >= cfg.maxQueue ? 'full' : '';
  };
  let w = await known();
  if (w) { opt.why = w; return 0; }
  const { cfg } = await get();
  let info;
  try { info = await fetchInfo(url, cfg.build, site); } catch (e) { await log('Fetch failed: ' + url + ' (' + e.message + ')'); opt.why = 'fetch'; opt.detail = e.message; return 0; }
  if (!info.title) { opt.why = 'notitle'; return 0; }
  if (!opt.force) { const hit = avoidHit(cfg.build, info.title, info.lead); if (hit) { opt.why = 'avoided'; opt.detail = '"' + hit + '"'; return 0; } }
  // a section / tag page that slipped through the link filter: skip it when pulling from a site
  // (only when the address has no number in it; article addresses almost always do)
  if (opt.fromPull && info.ogType === 'website' && !info.published && !/\d/.test(url.split('?')[0].split('/').filter(Boolean).pop() || '')) { opt.why = 'section'; return 0; }

  const parts = { title: info.title, lead: info.lead, url: pickUrl(info, cfg.build.urlMode, url), suffix: site.suffix || '', datelineRx: site.datelineRx || '' };
  let text = build(cfg.build, parts).text, usedAi = false;
  if (cfg.ai.on) {
    try {
      const body = await ai(cfg, info.title, stripDateline(info.lead));
      // keepTitle (default): the AI text takes the place of the lead inside YOUR layout, so the headline is still sent when it fits.
      // Off: the AI text stands alone with the link, like before.
      text = cfg.aiu.keepTitle !== false
        ? build({ ...cfg.build, dateline: 'never' }, { title: info.title, lead: body, url: parts.url, suffix: parts.suffix }).text
        : build({ ...cfg.build, layout: '{lead}\n{url}', dateline: 'never' }, { title: '', lead: body, url: parts.url, suffix: parts.suffix }).text;
      usedAi = true;
    } catch (e) { await log('AI failed, used the builder: ' + e.message); }
  }
  const pic = opt.skipPhoto ? null : await bestPhoto(info.images, cfg.media.minWidth);   // skipPhoto: the RSS item brings its own photos
  if (pic) info.image = pic.url;
  return lock(async () => {
    const { cfg, q, hist } = await get();
    w = await known();
    if (w) { opt.why = w; return 0; }
    const nk = norm(url);
    for (let i = hist.length - 1; i >= 0; i--) if (!hist[i].at && norm(hist[i].url) === nk) hist.splice(i, 1);   // adding it again forgets that you removed it
    q.push({
      id: crypto.randomUUID(), url, title: info.title, text, ai: usedAi,
      info: {
        title: info.title, lead: info.lead, short: info.short, canonical: info.canonical, ogUrl: info.ogUrl, jsonShort: info.jsonShort,
        suffix: parts.suffix, datelineRx: parts.datelineRx,
        image: info.image, images: info.images, card: info.card, site: info.site, ...(pic ? { iw: pic.iw, ih: pic.ih } : {}),
      },
      ...(pic ? { thumb: pic.thumb } : {}),
      ...(opt.spread ? { spread: opt.spread } : {}),
      // opt.ready = you already approved it (Feeds > Approval): it goes straight to ready, neither the review setting nor "AI posts wait" sends it back to a draft
      status: opt.draft || (!opt.ready && ((usedAi && cfg.aiu.draftOnly !== false) || cfg.approval)) ? 'draft' : 'ready', time: 0,
    });
    schedule(q, cfg, hist);
    await put({ q, hist });
    return 1;
  });
}

// Rebuild text of queued items from the saved parts with the current builder settings.
function rebuildItem(cfg, it) {
  if (!it.info || it.ai) return false;
  const url = pickUrl(it.info, cfg.build.urlMode, it.url);
  it.text = build(cfg.build, { title: it.info.title, lead: it.info.lead, url, suffix: it.info.suffix, datelineRx: it.info.datelineRx }).text;
  return true;
}

// ---------- sites: read everything under a section page ----------
const list = v => (v || '').split(',').map(x => x.trim()).filter(Boolean);
const ASSET = /\.(jpe?g|png|gif|svg|webp|css|js|pdf|zip|mp3|mp4|xml|json|ico)$/i;
const NOT_ARTICLE = /^(tag|tags|author|authors|category|categories|topic|topics|search|page|feed|rss|login|register|account)$/i;
const host0 = u => u.host.replace(/^www\./, '');
const feedLinks = h => [...h.matchAll(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi)].map(m => {
  const a = m[0].match(/<link\b[^>]*href=["']([^"']+)["']/i);
  const t = m[0].match(/<link[^>]*>\s*(?:<!\[CDATA\[)?\s*([^<\s][^<]*?)\s*(?:\]\]>)?\s*<\/link>/i);
  return dec((a && a[1]) || (t && t[1]) || '');
}).filter(Boolean);
const looksLikeFeed = h => /<(rss|feed|rdf:RDF)\b/i.test(h.slice(0, 1000));
// your own "only / skip links containing" filters
const passFilters = (href, site) => !list(site.exclude).some(x => href.includes(x)) && (!list(site.match).length || list(site.match).some(x => href.includes(x)));

// Does the link look like an article (not a menu / tag / section page)?
function articleLike(u) {
  const segs = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length < 2 || segs.some(x => NOT_ARTICLE.test(x))) return false;
  const last = segs[segs.length - 1];
  return last.split(/[-_]+/).filter(Boolean).length >= 3 || /\d/.test(last) || last.length > 25;
}
// Why a link is not taken ('' = it is an article under the section):  /en/europe  ->  /en/europe/some-title/12345
function scopeWhy(u, base, site) {
  if (!/^https?:$/.test(u.protocol) || host0(u) !== host0(base)) return 'offsite';
  if (ASSET.test(u.pathname)) return 'asset';
  if (list(site.exclude).some(x => u.href.includes(x))) return 'excluded';
  const ms = list(site.match);
  if (ms.length) return ms.some(x => u.href.includes(x)) ? '' : 'nomatch';   // your own filter replaces the automatic scope
  const path = u.pathname.replace(/\/+$/, ''), sec = base.pathname.replace(/\/+$/, '');
  if (path === sec) return 'self';
  if (sec && !path.startsWith(sec + '/')) return 'othersection';
  const rest = path.slice(sec.length).split('/').filter(Boolean);
  if (!rest.length || rest.some(x => NOT_ARTICLE.test(x))) return 'tag';
  if (site.articleOnly !== false) {                                // skip sub-section pages like /europe/politics
    const last = rest[rest.length - 1], words = last.split(/[-_]+/).filter(Boolean).length;
    if (!(words >= 3 || /\d/.test(last) || last.length > 25)) return 'subsection';
  }
  return '';
}

// pagination: ?page=2, /page/2/, rel="next", "Next" / "›" links
const PAGE_Q = /([?&])(?:page|paged|pg|p|sayfa)=\d+&?/i;
const pageNum = u => +((u.match(/[?&](?:page|paged|pg|p|sayfa)=(\d+)/i) || u.match(/\/page\/(\d+)/i) || [])[1] || 1);
const stripPage = u => u.replace(PAGE_Q, '$1').replace(/\/page\/\d+\/?/i, '/').replace(/[?&]$/, '');
function nextPage(h, pageUrl) {
  const cur = pageNum(pageUrl), curBase = stripPage(pageUrl);
  let numbered = null, textual = abs(linkRel(h, 'next'), pageUrl);
  for (const m of h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attrs('<a' + m[1] + '>');
    if (!a.href || /^(#|javascript:)/i.test(a.href)) continue;
    const u = abs(dec(a.href), pageUrl);
    if (!u || u === pageUrl) continue;
    const txt = dec(m[2].replace(/<[^>]+>/g, ' '));
    if (stripPage(u) === curBase && pageNum(u) > cur && (!numbered || pageNum(u) < pageNum(numbered))) numbered = u;
    if (!textual && ((a.rel || '').toLowerCase().split(/\s+/).includes('next') || /^(next|older|more|›|»|>|التالي|الصفحة التالية|suivant|siguiente|weiter|sonraki|ileri)\b/i.test(txt))) textual = u;
  }
  return numbered || textual || '';
}

// "Read like a browser": open the page in a background tab, scroll, press "Load more" a few times,
// and hand back the page as it looks after JavaScript ran.
async function collectDom(clicks) {
  const w = t => new Promise(r => setTimeout(r, t));
  const MORE = /^(load more|show more|see more|view more|more|more news|daha fazla|المزيد|عرض المزيد|اظهر المزيد|voir plus|mehr laden|cargar más)\b/i;
  await w(2500);
  let last = 0;
  for (let i = 0; i <= clicks; i++) {
    window.scrollTo(0, document.body.scrollHeight);
    await w(1200);
    const btn = [...document.querySelectorAll('button, a, [role="button"], span, div')].find(e => e.children.length < 3 && MORE.test((e.innerText || '').trim()) && e.offsetParent !== null);
    const n = document.querySelectorAll('a[href]').length;
    if (btn && i < clicks) { btn.click(); await w(2200); }
    else if (n === last) break;
    last = n;
  }
  return { html: document.documentElement.outerHTML, url: location.href };
}
async function renderPage(url, clicks) {
  let tab;
  try {
    tab = await chrome.tabs.create({ url, active: false });
    await tabDone(tab.id);
    const r = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectDom, args: [clicks] }))[0].result;
    return { ok: true, status: 200, text: r.html, url: r.url };
  } finally { if (tab) chrome.tabs.remove(tab.id).catch(() => {}); }
}
async function getPage(url, site) {
  if (site.render) return renderPage(url, Math.max(0, +site.loadMore || 0));
  const r = await F(url);
  return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : '', url: r.url || url };
}

// Collects article links for one site entry. Follows pagination (site.pages) and the section's RSS feed.
// Returns { links, pages, feed, diag } where diag explains what the page looked like.
async function discoverLinks(site) {
  const base = new URL(site.url), pages = Math.min(20, Math.max(1, +site.pages || 1));
  const links = [], seen = new Set(), visited = new Set();
  const diag = { status: 0, bytes: 0, anchors: 0, rendered: !!site.render, reasons: {} }, cands = new Map();
  let url = base.href, read = 0, feedUrl = '', feedUsed = false;
  while (url && read < pages && !visited.has(url)) {
    visited.add(url);
    const res = await getPage(url, site);
    if (!read) { diag.status = res.status; diag.bytes = res.text.length; }
    if (!res.ok) { if (!read) throw new Error('HTTP ' + res.status); break; }
    const h = res.text;
    read++;
    if (looksLikeFeed(h)) {                                         // the link you gave is itself a feed
      diag.feedGiven = true;
      for (const u of feedLinks(h).map(x => abs(x, base)).filter(Boolean)) if (!seen.has(u) && passFilters(u, site)) { seen.add(u); links.push(u); }
      feedUsed = true; break;
    }
    if (read === 1) {
      for (const m of h.matchAll(/<link\b[^>]*>/gi)) {
        const a = attrs(m[0]);
        if ((a.rel || '').toLowerCase() === 'alternate' && /(rss|atom)\+xml/i.test(a.type || '') && a.href && !feedUrl) feedUrl = abs(a.href, base);
      }
    }
    const before = links.length;
    for (const m of h.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) {
      diag.anchors++;
      const u = abs(dec(m[1]), url);
      if (!u || seen.has(u)) continue;
      let uu; try { uu = new URL(u); } catch { continue; }
      const why = scopeWhy(uu, base, site);
      if (!why) { seen.add(u); links.push(u); } else {
        diag.reasons[why] = (diag.reasons[why] || 0) + 1;
        if ((why === 'othersection' || why === 'subsection') && articleLike(uu)) cands.set(u, uu);
      }
    }
    if (read > 1 && links.length === before) break;                 // a page with nothing new: stop
    url = nextPage(h, url);
  }
  // Fallback: the section page lists articles that live under a different path (e.g. /en/news/... instead of /en/world/...).
  // If nothing matched, take the article-looking links that share the most common parent path.
  if (!links.length && cands.size) {
    const groups = new Map();
    for (const [u, uu] of cands) {
      const k = uu.pathname.replace(/\/+$/, '').split('/').slice(0, -1).join('/') + '/';
      (groups.get(k) || groups.set(k, []).get(k)).push(u);
    }
    const [pre, arr] = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    diag.alt = [...cands.keys()].slice(0, 6);
    if (arr.length >= 2 && !list(site.match).length) {
      diag.relaxed = pre;
      for (const u of arr) if (!seen.has(u)) { seen.add(u); links.push(u); }
    }
  }
  if (!feedUsed && feedUrl && site.useFeed !== false) {
    try {
      const r = await F(feedUrl);
      if (r.ok) {
        const x = await r.text();
        if (looksLikeFeed(x)) for (const u of feedLinks(x).map(y => abs(y, base)).filter(Boolean)) {
          let uu; try { uu = new URL(u); } catch { continue; }
          if (!seen.has(u) && !scopeWhy(uu, base, site)) { seen.add(u); links.push(u); feedUsed = true; }
        }
      }
    } catch {}
  }
  return { links, pages: read, feed: feedUsed, diag };
}

async function pull() {
  const { cfg } = await get(), t0 = Date.now(), report = [];
  let n = 0;
  const active = cfg.sites.filter(s => s.on && s.url);
  if (!active.length) {
    await log('Pull: no sites to read. Add a section link in the Feeds tab (Sites section) and press Save settings.');
    return { n: 0, report: [], none: true };
  }
  for (const s of active) {
    const r = { url: s.url, found: 0, added: 0, why: {}, error: '', diag: null };
    try {
      const d = await discoverLinks(s);
      r.found = d.links.length; r.diag = d.diag; r.pages = d.pages; r.feed = d.feed;
      for (const u of d.links) {
        if (r.added >= (s.max || 5)) { r.limit = true; break; }
        if (Date.now() - t0 > 240000) { r.why.time = 1; break; }
        const o = { fromPull: true, why: '' };
        if (await ingest(u, s, o)) r.added++;
        else { r.why[o.why || 'other'] = (r.why[o.why || 'other'] || 0) + 1; if (o.why === 'fetch' && o.detail && !r.fetchErr) r.fetchErr = o.detail; if (o.why === 'full') break; }
      }
    } catch (e) { r.error = e.message; }
    n += r.added;
    report.push(r);
    await log('Checked ' + s.url + ': ' + pullLine(r));
  }
  return { n, report };
}

// ---------- publishing: X API ----------
async function xRefresh(x) {
  if (!x.refreshToken || !x.clientId) throw new Error('access token missing/expired - add a refresh token + client ID, or paste a new access token');
  const h = { 'content-type': 'application/x-www-form-urlencoded' };
  if (x.clientSecret) h.authorization = 'Basic ' + btoa(x.clientId + ':' + x.clientSecret);
  const r = await F('https://api.x.com/2/oauth2/token', { method: 'POST', headers: h, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: x.refreshToken, client_id: x.clientId }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('token refresh failed: ' + r.status + ' ' + (j.error_description || j.error || ''));
  await lock(async () => {
    const s = await get();
    await put({ cfg: { ...s.cfg, post: { ...s.cfg.post, xapi: { ...s.cfg.post.xapi, accessToken: j.access_token, refreshToken: j.refresh_token || x.refreshToken } } } });
  });
  await log('X API token refreshed');
  return j.access_token;
}
async function xFetch(path, opts = {}) {
  const { cfg } = await get(), env = await loadEnv(), xs = cfg.post.xapi;
  const x = { accessToken: xs.accessToken || env.X_ACCESS_TOKEN || '', refreshToken: xs.refreshToken || env.X_REFRESH_TOKEN || '', clientId: xs.clientId || env.X_CLIENT_ID || '', clientSecret: xs.clientSecret || env.X_CLIENT_SECRET || '' };
  const go = tok => F('https://api.x.com' + path, { ...opts, headers: { ...opts.headers, authorization: 'Bearer ' + tok } });
  let r = x.accessToken ? await go(x.accessToken) : null;
  if (!r || r.status === 401) r = await go(await xRefresh(x));
  return r;
}
// Uploads the article photo (needs the media.write scope on the token). Returns the media id.
async function xUpload(img) {
  const bytes = Uint8Array.from(atob(img.b64), c => c.charCodeAt(0));
  const fd = new FormData();
  fd.append('media', new Blob([bytes], { type: img.mime }), img.name);
  fd.append('media_category', 'tweet_image');
  fd.append('media_type', img.mime);
  const r = await xFetch('/2/media/upload', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('photo upload ' + r.status + ' ' + (j.detail || j.title || JSON.stringify(j.errors || j)));
  const id = j.data?.id || j.media_id_string;
  if (!id) throw new Error('photo upload gave no media id');
  return String(id);
}
// Video upload (chunked): initialize -> append -> finalize -> wait until X has processed it.
async function xUploadVideo(f) {
  const bytes = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)), long = () => ({ signal: AbortSignal.timeout(12e4) });
  const err = async (r, what) => { const j = await r.json().catch(() => ({})); return new Error(what + ' ' + r.status + ' ' + (j.detail || j.title || JSON.stringify(j.errors || j))); };
  let r = await xFetch('/2/media/upload/initialize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ media_type: f.mime === 'video/quicktime' ? 'video/mov' : f.mime, total_bytes: bytes.length, media_category: 'tweet_video' }), ...long() });
  if (!r.ok) throw await err(r, 'video start');
  const id = String((await r.json()).data?.id || '');
  if (!id) throw new Error('video start gave no media id');
  const CH = 2 * 1024 * 1024;
  for (let i = 0, seg = 0; i < bytes.length; i += CH, seg++) {
    const fd = new FormData();
    fd.append('segment_index', String(seg));
    fd.append('media', new Blob([bytes.subarray(i, i + CH)], { type: f.mime }), f.name);
    r = await xFetch('/2/media/upload/' + id + '/append', { method: 'POST', body: fd, ...long() });
    if (!r.ok) throw await err(r, 'video upload');
  }
  r = await xFetch('/2/media/upload/' + id + '/finalize', { method: 'POST', ...long() });
  if (!r.ok) throw await err(r, 'video finish');
  let info = (await r.json().catch(() => ({}))).data?.processing_info;
  for (let k = 0; info && info.state !== 'succeeded' && k < 60; k++) {
    if (info.state === 'failed') throw new Error('X could not process the video: ' + (info.error?.message || 'unknown'));
    await new Promise(res => setTimeout(res, Math.max(2, +info.check_after_secs || 3) * 1000));
    const s = await xFetch('/2/media/upload?command=STATUS&media_id=' + id, long());
    info = (await s.json().catch(() => ({}))).data?.processing_info;
  }
  return id;
}
// What gets uploaded with a post: the files you added, otherwise the best article photos (up to "Photos per post").
async function collectMedia(cfg, it) {
  if (it.files && it.files.length) {
    const out = [];
    for (const f of it.files) {
      const blob = await fGet(f.id);
      if (!blob) throw new Error('your file "' + f.name + '" is missing, add it again');
      out.push({ b64: await blobB64(blob), mime: f.mime, name: f.name, video: /^video\//.test(f.mime), user: true });
    }
    return out;
  }
  if (mediaPlan(it, cfg.media).mode !== 'attach') return [];
  const urls = [...new Set([it.info?.image, ...(it.info?.images || [])].filter(Boolean))].slice(0, 10), want = it.photoCount === 1 ? 1 : it.photoCount > 1 ? 4 : Math.max(1, +cfg.media.count || 1), out = [];
  let first = null;
  for (const u of urls) {
    if (out.length >= want) break;
    try {
      const p = await prepImage(u);
      if (out.length && p.ow < (cfg.media.minWidth || 0)) continue;
      out.push({ ...p, name: 'photo' + (out.length + 1) + '.jpg' });
    } catch (e) { first = first || e; }
  }
  if (!out.length && first) {
    if (cfg.media.onFail === 'stop') throw new Error('photo failed: ' + first.message);
    await log('Photo skipped: ' + first.message);
  }
  return out;
}
async function viaX(cfg, it) {
  const ids = [];
  for (const f of await collectMedia(cfg, it)) {
    try { ids.push(f.video ? await xUploadVideo(f) : await xUpload(f)); }
    catch (e) {
      if (f.user || cfg.media.onFail === 'stop') throw new Error('media failed: ' + e.message);
      await log('Photo skipped: ' + e.message);
    }
  }
  const body = { text: it.text, ...(ids.length ? { media: { media_ids: ids } } : {}) };
  const r = await xFetch('/2/tweets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status + ' ' + (j.detail || j.title || JSON.stringify(j.errors || j)));
  return j.data?.id || '';
}

// ---------- publishing: webhook ----------
async function viaHook(cfg, it, extra = {}) {
  const env = await loadEnv(), h0 = cfg.post.hook;
  const k = { ...h0, url: h0.url || env.WEBHOOK_URL || '', headerName: h0.headerName || env.WEBHOOK_HEADER_NAME || '', headerValue: h0.headerValue || env.WEBHOOK_HEADER_VALUE || '' };
  if (!k.url) throw new Error('set the webhook URL');
  const info = it.info || {};
  const vals = { text: it.text, title: info.title || it.title || '', lead: info.lead || '', url: info.short || it.url || '', original: it.url || '', image: info.image || '' };
  const esc = v => JSON.stringify(String(v ?? '')).slice(1, -1);
  const body = k.body.replace(/\{(text|title|lead|url|original|image)\}/g, (_, n) => esc(vals[n]));
  const h = { 'content-type': 'application/json', ...extra };
  if (k.headerName) h[k.headerName] = k.headerValue;
  const r = await F(k.url, { method: 'POST', headers: h, body });
  if (!r.ok) throw new Error(r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
}

// ---------- keeper (optional local helper: nqp_keeper.py) ----------
// The keeper is only a small server on this computer. It never opens Chrome or a profile.
// This extension, in whatever profile it is installed in, connects to it with a 20 s long poll.
// That traffic keeps this background worker awake, and the keeper answers with "refresh" when needed.
// Nothing depends on it: when it is off or not running, everything works as before.
let keeperUp = null, keeperLoopOn = false;
const XURLS = ['https://x.com/*', 'https://twitter.com/*'];
async function keeperCall(path, cfg, ms = 7e3) {
  const base = ((cfg || (await get()).cfg).keeper.url || D.keeper.url).replace(/\/+$/, '');
  try {
    const r = await F(base + path, { signal: AbortSignal.timeout(ms) });
    const j = await r.json();
    return r.ok ? j : null;
  } catch { return null; }
}
// Wake x.com tabs in the background: stop Chrome discarding them and load any that were put to sleep.
// Opens no window, does not switch tabs, does not take focus.
async function keeperRefresh() {
  let woke = 0;
  for (const t of await chrome.tabs.query({ url: XURLS })) {
    try { if (t.autoDiscardable !== false) await chrome.tabs.update(t.id, { autoDiscardable: false }); } catch { /* tab gone */ }
    if (t.discarded) { try { await chrome.tabs.reload(t.id); woke++; } catch { /* tab gone */ } }
  }
  return woke;
}
async function keeperLoop() {
  if (keeperLoopOn) return;
  keeperLoopOn = true;
  try {
    for (;;) {
      const { cfg } = await get();
      if (!cfg.keeper.on) break;
      const tabs = await chrome.tabs.query({ url: XURLS });
      const j = await keeperCall('/poll?x=' + tabs.length + '&disc=' + tabs.filter(t => t.discarded).length, cfg, 3e4);
      const up = !!(j && j.ok);
      if (up !== keeperUp) { keeperUp = up; await log(up ? 'Keeper connected.' : 'Keeper not reachable. Posting continues without it.'); }
      if (!up) { await new Promise(r => setTimeout(r, 15e3)); continue; }
      if ((j.cmds || []).includes('refresh')) { const n = await keeperRefresh(); if (n) await log('Keeper refresh: woke ' + n + ' sleeping X tab(s).'); }
      await chrome.runtime.getPlatformInfo();     // an extension API call: resets Chrome's idle timer for this worker
    }
  } finally { keeperLoopOn = false; }
}
// ---- start / stop the keeper from the panel ----
// Chrome cannot start a program by itself. A one-time setup (setup-server.bat in the keeper folder) registers a tiny
// "native messaging" helper for this extension; after that the Start button can launch the server. The same helper
// writes the AI prompts file into this extension's folder.
const NATIVE = 'com.queueposter.keeper', PROMPTS_FILE = 'prompts.json';
const SETUP_HELP = 'The one-time setup has not been done yet (or Python moved). Double-click setup-server.bat in the queue-poster-keeper folder, then try again.';
async function native(msg) {
  try {
    const r = await chrome.runtime.sendNativeMessage(NATIVE, msg);
    return r || { error: 'The helper gave no answer.' };
  } catch (e) {
    const m = String((e && e.message) || e);
    return /not found|forbidden|has exited|Native host/i.test(m) ? { error: SETUP_HELP, needSetup: true, detail: m } : { error: m };
  }
}
const keeperBase = cfg => (cfg.keeper.url || D.keeper.url).replace(/\/+$/, '');
const keeperPort = cfg => { try { return +new URL(keeperBase(cfg)).port || 8765; } catch { return 8765; } };
async function setKeeperOn(on) {
  await lock(async () => { const s = await get(); if (s.cfg.keeper.on !== on) await put({ cfg: { ...s.cfg, keeper: { ...s.cfg.keeper, on } } }); });
}
async function serverStatus() {
  const { cfg } = await get(), j = await keeperCall('/ping', cfg, 2500);
  return j && j.ok ? { running: true, extension: !!j.extension, version: j.keeper, xTabs: j.xTabs, discarded: j.discarded, on: cfg.keeper.on } : { running: false, on: cfg.keeper.on };
}
async function serverStart() {
  const { cfg } = await get(), r = await native({ cmd: 'start', port: keeperPort(cfg) });
  if (r.error) return r;
  if (!r.ok) return { error: r.message || 'The server did not start.', log: r.log || '' };
  await setKeeperOn(true);
  keeperLoop();
  return { ok: true, already: !!r.already };
}
async function serverStop() {
  const { cfg } = await get();
  try { await F(keeperBase(cfg) + '/stop', { method: 'POST', headers: { 'x-nqp': '1' }, signal: AbortSignal.timeout(4000) }); } catch { /* already stopped */ }
  await setKeeperOn(false);
  return { ok: true };
}
// ---- AI prompts <-> prompts.json in the extension folder ----
async function readPromptsFile() {
  try {
    const r = await fetch(chrome.runtime.getURL(PROMPTS_FILE), { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json(), arr = Array.isArray(j) ? j : j.prompts;
    if (!Array.isArray(arr)) return null;
    const prompts = arr.filter(x => x && typeof x.title === 'string' && typeof x.text === 'string' && x.title.trim())
      .map((x, i) => ({ id: String(x.id || 'p' + Date.now() + i), title: x.title.trim().slice(0, 80), text: x.text }));
    return prompts.length ? { prompts, promptId: Array.isArray(j) ? '' : j.promptId } : null;
  } catch { return null; }
}
// force=false: only when no prompts are saved yet (first run). force=true: the file replaces the saved prompts.
async function adoptPromptsFile(force) {
  const f = await readPromptsFile();
  if (!f) return { n: 0, missing: true };
  return lock(async () => {
    const s = await get();
    if (!force && (s.cfg.prompts || []).length) return { n: 0 };
    const promptId = f.prompts.some(p => p.id === f.promptId) ? f.promptId : f.prompts[0].id;
    await put({ cfg: { ...s.cfg, prompts: f.prompts, promptId, prompt: f.prompts.find(p => p.id === promptId).text } });
    return { n: f.prompts.length };
  });
}
async function writePromptsFile(cfg) {
  if (!(cfg.prompts || []).length) return { error: 'There are no prompts to save yet.' };
  return native({ cmd: 'savePrompts', data: { promptId: cfg.promptId, prompts: cfg.prompts.map(({ id, title, text }) => ({ id, title, text })) } });
}
async function keeperWake(cfg) {                   // right before posting
  if (cfg.keeper.on) await keeperRefresh().catch(() => 0);
}

// ---------- publishing: browser (runs inside the X tab) ----------
async function browse(ms) {
  const w = t => new Promise(r => setTimeout(r, t)), r = (a, b) => a + Math.random() * (b - a), end = Date.now() + ms;
  await w(r(1500, 3000));
  while (Date.now() < end) {
    const a = [...document.querySelectorAll('article')], el = a[Math.floor(Math.random() * a.length)];
    const f = scrollY, t = el && Math.random() < .7 ? el.getBoundingClientRect().top + f - innerHeight / 3 : f + r(200, 600);
    for (let i = 1; i <= 12; i++) { scrollTo(0, f + (t - f) * i / 12); await w(60 + r(0, 60)); }
    await w(r(2000, 8000));
    if (Math.random() < .2) await w(r(6000, 14000));
  }
  scrollTo(0, 0);
  await w(r(1000, 2500));
}
async function clickPost(maxWait = 40000, inPage = false, expect = '', T = {}, needMedia = 0) {
  const w = t => new Promise(r => setTimeout(r, t));
  await w(inPage ? 600 : 2500);
  if (!inPage && /login|flow/.test(location.pathname)) return 'logged-out';
  const dlg = () => document.querySelector('[role="dialog"]:has([data-testid="tweetTextarea_0"])');
  const root = () => dlg() || document;
  const SEL = '[data-testid="tweetButton"],[data-testid="tweetButtonInline"]';
  const boxOf = () => root().querySelector('[data-testid="tweetTextarea_0"]');
  const t0 = Date.now();
  let b = null, seen = false;
  while (Date.now() - t0 < maxWait) {
    const all = [...root().querySelectorAll(SEL)];
    seen = seen || all.length > 0;
    b = all.find(x => x.getAttribute('aria-disabled') !== 'true' && !x.disabled && x.getClientRects().length > 0) || null;
    if (b) break;
    await w(500);
  }
  if (!b) {
    const why = !boxOf() ? 'the compose box never loaded' : seen ? 'the Post button stayed greyed out (text empty or too long, or a photo still uploading)' : 'no Post button on the page (a pop-up may cover it, or X changed its layout)';
    const hid = document.visibilityState === 'hidden' ? ' [Chrome had this X page hidden: its window is on another desktop or covered, so it paused the page. Fix: chrome://flags/#calculate-native-win-occlusion -> Disabled, then relaunch Chrome]' : '';
    return 'no-button: ' + why + hid;
  }
  const hadDialog = !!dlg();
  await w((inPage ? 800 + Math.random() * 1500 : 2000 + Math.random() * 4000) + (+T.beforePost || 0) * 1000);
  // A photo alone enables the Post button. Before clicking, the box must hold exactly the intended text (start and end match,
  // whitespace ignored). If it holds nothing, part of it, or it twice, the box content is REPLACED with the text, never added to.
  // If it still is not right, nothing is sent.
  const squash = s => (s || '').replace(/[\s\u200b]+/g, '');
  const want = squash(expect);
  const held = () => squash(boxOf()?.innerText);
  const good = () => { const h = held(); return h === want || (h.length > 0 && Math.abs(h.length - want.length) <= 2 && h.slice(0, 12) === want.slice(0, 12) && h.slice(-12) === want.slice(-12)); };
  if (want && !good()) {
    const bx = boxOf();
    if (bx) {
      bx.focus(); await w(300);
      const sel = getSelection(), rg = document.createRange();
      rg.selectNodeContents(bx); sel.removeAllRanges(); sel.addRange(rg);
      document.execCommand('insertText', false, expect);
      await w(1200);
    }
    if (!good()) return 'no-text: the compose box held ' + held().length + ' of ' + want.length + ' characters of the post, so nothing was posted';
    b = [...root().querySelectorAll(SEL)].find(x => x.getAttribute('aria-disabled') !== 'true' && !x.disabled && x.getClientRects().length > 0) || b;
  }
  // X's editor can end up treating the whole text as one coloured link (everything blue); then Post does nothing or sends only the link.
  // Detect it (far more coloured characters than the links/#tags/@mentions in the text), clear the box and type it again line by line.
  const baseCol = () => { const bx = boxOf(); return bx ? getComputedStyle(bx).color : ''; };
  const coloured = () => {
    const bx = boxOf(); if (!bx) return 0;
    const base = baseCol(); let n = 0;
    for (const sp of bx.querySelectorAll('[data-text="true"]')) { const t = (sp.textContent || '').replace(/[\s\u200b]+/g, '').length; if (t && getComputedStyle(sp).color !== base) n += t; }
    return n;
  };
  const allowed = () => ((expect.match(/https?:\/\/\S+|[#@$][\w\u0600-\u06ff]+/g) || []).join('')).length;
  const broken = () => want.length > 40 && coloured() > allowed() + 30;
  if (want && broken()) {
    console.log('The whole text is coloured like a link in X\'s editor. Clearing the box and pasting clean text.');
    const bx = boxOf();
    if (bx) {
      bx.focus(); await w(300);
      const sel = getSelection(), rg = document.createRange();
      rg.selectNodeContents(bx); sel.removeAllRanges(); sel.addRange(rg);
      document.execCommand('selectAll', false, null);
      bx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', keyCode: 8, which: 8, bubbles: true, cancelable: true }));
      document.execCommand('delete', false, null);
      await w(500);
      const dt = new DataTransfer();
      dt.setData('text/plain', expect);
      bx.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await w(1200);
      if (!good()) {
        const lines = expect.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (i) document.execCommand('insertParagraph');
          if (lines[i]) document.execCommand('insertText', false, lines[i]);
          await w(120);
        }
        await w(1000);
      }
    }
    if (!good()) return 'no-text: after clearing, the compose box held ' + held().length + ' of ' + want.length + ' characters of the post, so nothing was posted';
    if (broken()) return 'no-text: X\'s editor shows the whole text as a link (' + coloured() + ' coloured characters), so nothing was posted';
    b = [...root().querySelectorAll(SEL)].find(x => x.getAttribute('aria-disabled') !== 'true' && !x.disabled && x.getClientRects().length > 0) || b;
  }
  // A photo that is missing or still uploading would make X post the text alone: wait for it, and if it never shows, send nothing.
  if (needMedia) {
    const up = () => root().querySelector('[data-testid="attachments"] [role="progressbar"]');
    const has = () => root().querySelectorAll('[data-testid="removeMediaButton"]').length > 0 || !!root().querySelector('[data-testid="attachments"] img, [data-testid="attachments"] video, [aria-label*="Remove media" i]');
    const tm = Date.now();
    while (Date.now() - tm < (+T.uploadWait || 40) * 1000 && (up() || !has())) await w(400);
    if (!has()) return 'no-media: the photo is not in the compose box, so nothing was posted';
    if (up()) return 'no-media: the photo was still uploading after ' + (+T.uploadWait || 40) + ' s, so nothing was posted';
    await w(600);
    b = [...root().querySelectorAll(SEL)].find(x => x.getAttribute('aria-disabled') !== 'true' && !x.disabled && x.getClientRects().length > 0) || b;
  }
  b.click();
  // Success = the compose box was emptied or closed (works in any X language). A box that still holds the text means X refused it.
  const t1 = Date.now();
  while (Date.now() - t1 < 20000) {
    await w(500);
    const box = boxOf();
    if (hadDialog && !dlg()) return 'ok';
    if (!box) return 'ok';
    if (!(box.innerText || '').replace(/[\s​]/g, '')) return 'ok';
    if (!inPage && !location.pathname.includes('intent')) return 'ok';
  }
  const said = [...document.querySelectorAll('[data-testid="toast"],[role="alert"]')].map(x => (x.innerText || '').trim()).filter(Boolean).join(' | ').slice(0, 200);
  return 'unconfirmed - check X before retrying' + (said ? ' (X said: "' + said + '")' : '');
}
// Closes a compose pop-up we left behind (best effort), discarding its text.
async function closeCompose() {
  const w = t => new Promise(r => setTimeout(r, t));
  const d = () => document.querySelector('[role="dialog"]:has([data-testid="tweetTextarea_0"])');
  if (!d()) return 'none';
  (d().querySelector('[data-testid="app-bar-close"]') || d().querySelector('[aria-label="Close"],[aria-label="بستن"]'))?.click();
  await w(700);
  document.querySelector('[data-testid="confirmationSheetConfirm"]')?.click();   // "Discard"
  await w(500);
  return d() ? 'still-open' : 'closed';
}
// Types the post into X's compose pop-up in the tab you already have open (runs inside that tab).
async function composeInPage(text, T = {}) {
  const w = t => new Promise(r => setTimeout(r, t));
  const ta = () => document.querySelector('[role="dialog"] [data-testid="tweetTextarea_0"]');
  if (/\/login|\/i\/flow\//.test(location.pathname)) return 'logged-out';
  let box = ta();
  if (box && (box.innerText || '').replace(/[\s​]/g, '')) return 'inpage-busy: a compose box with text is already open in that tab';
  if (!box) {
    const open = document.querySelector('[data-testid="SideNav_NewTweet_Button"]') || document.querySelector('a[href="/compose/post"]') || document.querySelector('[data-testid="FloatingActionButton_Tweet"]');
    if (!open) return 'inpage-nocompose: no "Post" button found on that X page';
    open.click();
    const t0 = Date.now();
    while (!(box = ta()) && Date.now() - t0 < 8000) await w(250);
  }
  if (!box) return 'inpage-nocompose: the compose pop-up did not open';
  box.focus(); await w(250);
  const have = () => (box.innerText || '').replace(/\s+/g, '').length;
  const need = Math.min(12, text.replace(/\s+/g, '').length);
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  for (let i = 0; i < 6 && have() < need; i++) await w(300);
  if (have() < need) {
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) { if (i) document.execCommand('insertParagraph'); if (lines[i]) document.execCommand('insertText', false, lines[i]); }
    await w(700);
  }
  if (have() < need) return 'inpage-typefail: could not type the text into X\'s compose box';
  await w((+T.textWait || 0) * 1000);
  return 'ok';
}
const tabDone = id => new Promise(res => {
  const f = (i, c) => { if (i === id && c.status === 'complete') { chrome.tabs.onUpdated.removeListener(f); res(); } };
  chrome.tabs.onUpdated.addListener(f);
  setTimeout(() => { chrome.tabs.onUpdated.removeListener(f); res(); }, 3e4);
});
// Puts photos / a video into X's composer, one file at a time (runs inside the X tab):
// 1) paste it into the editor, 2) fall back to the hidden file input.
async function attachFiles(files, T = {}) {
  const w = t => new Promise(r => setTimeout(r, t));
  const PW = Math.max(2, +T.photoWait || 8) * 1000, UW = Math.max(5, +T.uploadWait || 40) * 1000, TRIES = Math.min(5, Math.max(1, Math.round(+T.tries || 2)));
  const root = () => document.querySelector('[role="dialog"]:has([data-testid="tweetTextarea_0"])') || document;
  const count = () => root().querySelectorAll('[data-testid="removeMediaButton"]').length;
  const shown = () => count() > 0 || !!root().querySelector('[aria-label*="Remove media" i], [data-testid="attachments"] img, [data-testid="attachments"] video, [aria-label*="Edit media" i]');
  const busy = () => !!root().querySelector('[data-testid="attachments"] [role="progressbar"]');
  const settle = async video => {                                    // wait for the upload bar to go away
    await w(700);
    const t = Date.now();
    while (Date.now() - t < (video ? 180000 : UW) && busy()) await w(400);
  };
  for (let i = 0; i < files.length; i++) {
    const f = files[i], video = /^video\//.test(f.mime), bin = atob(f.b64), u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    const file = new File([u8], f.name, { type: f.mime }), want = i + 1;
    const ok = () => count() >= want || (want === 1 && shown()) || (want > 1 && shown() && count() === 0);
    let done = false, err = '';
    for (let tr = 0; tr < TRIES && !done; tr++) {
      if (tr) await w(1500);
      err = '';
      let box = null;
      const t0 = Date.now();
      while (!box && Date.now() - t0 < 15000) { box = root().querySelector('[data-testid="tweetTextarea_0"]'); if (!box) await w(300); }
      if (box) {
        box.focus(); await w(150);
        const dt = new DataTransfer(); dt.items.add(file);
        box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        const t = Date.now();
        while (Date.now() - t < (video ? 10000 : PW) && !ok()) await w(250);
        done = ok();
      }
      if (!done) {
        let inp = null;
        const t1 = Date.now();
        while (!inp && Date.now() - t1 < 8000) {
          inp = root().querySelector('input[data-testid="fileInput"]') || root().querySelector('input[type="file"]') || document.querySelector('input[data-testid="fileInput"]') || document.querySelector('input[type="file"]');
          if (!inp) await w(300);
        }
        if (!inp) { err = 'no-file-input'; continue; }
        const dt2 = new DataTransfer(); dt2.items.add(file);
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files')?.set;
        if (setter) setter.call(inp, dt2.files); else inp.files = dt2.files;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        const t2 = Date.now();
        while (Date.now() - t2 < (video ? 40000 : PW * 3) && !ok()) await w(300);
        done = ok();
      }
    }
    if (!done) return err || ('not-attached (file ' + want + ' of ' + files.length + ', tried ' + TRIES + 'x)');
    await settle(video);
    if (busy()) return 'not-attached (upload of file ' + want + ' did not finish in ' + Math.round(UW / 1000) + ' s)';
  }
  return 'ok';
}
// The waiting times (seconds) from the "Waiting times" settings, passed into the X tab.
const media_T = cfg => ({ textWait: cfg.media.textWait ?? 2, photoWait: cfg.media.photoWait ?? 8, uploadWait: cfg.media.uploadWait ?? 40, beforePost: cfg.media.beforePost ?? 3, tries: cfg.media.tries ?? 2 });
// An x.com tab you already have open (the one with the Queue Poster panel), most recently used first.
async function findXTab() {
  const tabs = (await chrome.tabs.query({ url: ['https://x.com/*', 'https://twitter.com/*'] }))
    .filter(t => !t.discarded && !/\/intent\/|\/i\/flow\/|\/login/.test(t.url || '') && t.status === 'complete');
  tabs.sort((a, b) => (b.active - a.active) || ((b.lastAccessed || 0) - (a.lastAccessed || 0)));
  return tabs[0] || null;
}
// Posts inside the open tab: opens X's own compose pop-up there, types, attaches, clicks Post. Returns 'FALLBACK' when nothing was typed yet.
async function viaOpenTab(cfg, it, media, tab) {
  const run = async (func, args) => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
  const prev = (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  const ka = setInterval(() => chrome.runtime.getPlatformInfo(), 2e4);
  let clicked = false, attached = false;
  try {
    // A tab Chrome has put in the background (other desktop, covered window) can show typed text that X's editor never registered,
    // so X then posts without it. Only type in a tab that is really visible; otherwise use a new tab, where X fills in the text itself.
    // A tab Chrome hides (the window is on another desktop / covered) is posted in anyway: clickPost checks that the box holds the whole text
    // before Post is pressed and sends nothing if it does not, so this can no longer post an empty or half post. 'newtab' keeps the old rule.
    const visible = await run(() => document.visibilityState === 'visible');
    if (!visible && cfg.post.hiddenTab === 'newtab') { await log('The open X tab is in the background. Using a new tab instead.'); return 'FALLBACK'; }
    await log(visible ? 'Posting inside the open X tab.' : 'Posting inside the open X tab (Chrome has it hidden, e.g. on another desktop; the text is checked before Post is pressed).');
    if (cfg.browse) await run(browse, [Math.round(rnd(20, 50)) * 1000]);      // the same human-like scrolling as in a new tab
    const T = media_T(cfg), c = await run(composeInPage, [it.text, T]);
    if (c === 'logged-out') return c;
    if (/^inpage-(nocompose|busy)/.test(c)) { await log('Open X tab not usable (' + c + '). Using a new tab instead.'); return 'FALLBACK'; }
    if (c !== 'ok') { await run(closeCompose, []).catch(() => {}); await log('Typing in the open tab failed (' + c + '). Using a new tab instead.'); return 'FALLBACK'; }
    if (media.length) {
      const a = await run(attachFiles, [media.map(({ b64, mime, name }) => ({ b64, mime, name })), T]);
      attached = a === 'ok';
      if (a !== 'ok') {
        if (cfg.media.onFail === 'stop' || media.some(f => f.user)) { await run(closeCompose, []).catch(() => {}); return 'media failed: ' + a; }
        await log('Photo not attached (' + a + '), posting with the link card');
      }
    }
    const video = media.some(f => f.video), wait = video ? 180000 : 40000;
    clicked = true;
    let res = await run(clickPost, [wait, true, it.text, T, attached ? media.length : 0]);
    if (/^no-media/.test(res)) { await run(closeCompose, []).catch(() => {}); return 'media failed: ' + res; }
    if (/^no-(button|text)/.test(res)) {                            // a hidden tab can stall X's page
      if (cfg.post.stall === 'front') {                              // old behaviour: bring it to the front once (this jumps to its desktop)
        await log('Open X tab gave "' + res + '". Trying once more with that tab in front.');
        await chrome.tabs.update(tab.id, { active: true });
        res = await run(clickPost, [40000, true, it.text, T, attached ? media.length : 0]);
        if (prev && prev.id !== tab.id) chrome.tabs.update(prev.id, { active: true }).catch(() => {});
      } else {                                                       // quiet: no tab or desktop switch, just give the page more time
        await log('Open X tab gave "' + res + '". Trying once more in the background (no tab or desktop switch).');
        await new Promise(r => setTimeout(r, 4000));
        res = await run(clickPost, [90000, true, it.text, T, attached ? media.length : 0]);
      }
      if (/^no-media/.test(res)) { await run(closeCompose, []).catch(() => {}); return 'media failed: ' + res; }
    }
    if (/^no-(button|text)/.test(res)) {                            // nothing was sent: clean up and let the new-tab route try
      await run(closeCompose, []).catch(() => {});
      await log('Open tab could not press Post (' + res + '). Using a new tab instead.');
      return 'FALLBACK';
    }
    return res;
  } catch (e) {
    if (clicked) return 'error: ' + e.message;
    await log('Open tab failed before posting (' + e.message + '). Using a new tab instead.');
    return 'FALLBACK';
  } finally { clearInterval(ka); }
}
async function viaBrowser(cfg, it) {
  let tab, res, media = [], attached = false;
  const T = media_T(cfg);
  await keeperWake(cfg);                             // keeper on: make sure X tabs are awake right before posting
  try { media = await collectMedia(cfg, it); } catch (e) { return 'media failed: ' + e.message; }
  if (cfg.post.useOpenTab !== false) {
    const open = await findXTab();
    if (open) { const r = await viaOpenTab(cfg, it, media, open); if (r !== 'FALLBACK') return r; }
  }
  const video = media.some(f => f.video);
  const ka = setInterval(() => chrome.runtime.getPlatformInfo(), 2e4);
  await log('Posting in a new X tab.');
  try {
    tab = await chrome.tabs.create({ url: 'https://x.com/home', active: !!cfg.post.foreground });
    await tabDone(tab.id);
    if (cfg.browse) await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: browse, args: [Math.round(rnd(20, 50)) * 1000] });
    await chrome.tabs.update(tab.id, { url: 'https://x.com/intent/post?text=' + encodeURIComponent(it.text) });
    await tabDone(tab.id);
    await new Promise(r => setTimeout(r, T.textWait * 1000));      // let X fill the text into its box before the photo is added
    if (media.length) {
      const a = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: attachFiles, args: [media.map(({ b64, mime, name }) => ({ b64, mime, name })), T] }))[0].result;
      attached = a === 'ok';
      if (a !== 'ok') {
        if (cfg.media.onFail === 'stop' || media.some(f => f.user)) throw new Error('media failed: ' + a);
        await log('Photo not attached (' + a + '), posting with the link card');
      }
    }
    res = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clickPost, args: [video ? 180000 : 40000, false, it.text, T, attached ? media.length : 0] }))[0].result;
    if (/^no-media/.test(res)) throw new Error('media failed: ' + res);
    if (/^no-(button|text)/.test(res) && !cfg.post.foreground) {          // Chrome throttles background tabs
      if (cfg.post.stall === 'front') {                                    // old behaviour: bring the X tab to the front (jumps to its desktop)
        await log('X tab gave "' + res + '". Trying once more with the tab in front.');
        await chrome.tabs.update(tab.id, { active: true });
        res = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clickPost, args: [40000, false, it.text, T, attached ? media.length : 0] }))[0].result;
      } else {                                                             // quiet: no tab or desktop switch, just give the page more time
        await log('X tab gave "' + res + '". Trying once more in the background (no tab or desktop switch).');
        await new Promise(r => setTimeout(r, 4000));
        res = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clickPost, args: [90000, false, it.text, T, attached ? media.length : 0] }))[0].result;
      }
      if (/^no-media/.test(res)) throw new Error('media failed: ' + res);
    }
  } catch (e) { res = 'error: ' + e.message; }
  clearInterval(ka);
  if (tab) setTimeout(() => chrome.tabs.remove(tab.id).catch(() => {}), 3000);
  return res;
}

// ---------- posting one item ----------
async function postItem(id) {
  const { cfg, q } = await get(), it = q.find(x => x.id === id);
  if (!it) return;
  const method = cfg.post.method;
  let res = 'error', tid = '';
  try {
    if (method === 'xapi') { tid = await viaX(cfg, it); res = 'ok'; }
    else if (method === 'webhook') { await viaHook(cfg, it); res = 'ok'; }
    else res = await viaBrowser(cfg, it);
  } catch (e) { res = 'error: ' + e.message; }
  await lock(async () => {
    const s = await get(), i = s.q.findIndex(x => x.id === id);
    if (i < 0) return;
    if (res === 'ok') {
      const [x] = s.q.splice(i, 1);
      await dropFiles([x]);
      s.hist.unshift({ url: x.url, title: x.title, at: Date.now(), via: method, ...(tid ? { tid } : {}) });
      await put({ q: s.q, hist: s.hist.slice(0, 2000), fails: 0 });
      await log('Posted (' + method + '): ' + x.title);
    } else {
      s.q[i].status = 'failed'; s.q[i].err = res;
      const f = s.fails + 1, p = { q: s.q, fails: f };
      const pause = f >= s.cfg.failLimit || res === 'logged-out';
      if (pause) { p.cfg = { ...s.cfg, auto: false }; if (res !== 'logged-out') p.pausedAt = Date.now(); }
      await put(p);
      await log('FAILED (' + res + '): ' + s.q[i].title);
      note(res === 'logged-out' ? 'Logged out of X. Auto paused.' : 'Post failed: ' + res + (pause ? ' Auto paused.' : ''));
    }
  });
}
async function run(id) {
  await put({ busy: Date.now() });
  await lock(async () => {
    const s = await get(), x = s.q.find(y => y.id === id);
    if (x) { x.status = 'posting'; x.pAt = Date.now(); await put({ q: s.q }); }
  });
  try { await postItem(id); } finally { await put({ busy: 0 }); }
}

// ---------- feeds (RSS / Atom): new articles wait in the inbox until you approve or reject them ----------
// Up to 4 photos / videos of an RSS item: enclosures, media:content, <img>, <video> in the description.
const feedMedia = (b, base) => {
  const out = [], seen = new Set(), d = dec(b);
  const add = (u, t) => { u = abs(dec(u || ''), base) || ''; if (/^https?:/i.test(u) && !seen.has(u) && out.length < 4) { seen.add(u); out.push({ t, u }); } };
  for (const m of b.matchAll(/<(?:media:content|enclosure)\b[^>]*>/gi)) {
    const u = (m[0].match(/\burl=["']([^"']+)["']/i) || [])[1], ty = (m[0].match(/\btype=["']([^"']+)["']/i) || [])[1] || '', md = (m[0].match(/\bmedium=["']([^"']+)["']/i) || [])[1] || '';
    if (!u) continue;
    if (/^video/i.test(ty) || md === 'video' || /\.(mp4|mov|m4v)(\?|$)/i.test(u)) add(u, 'video');
    else if (/^image/i.test(ty) || md === 'image' || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u)) add(u, 'image');
  }
  for (const m of d.matchAll(/<video\b[^>]*\bsrc=["']([^"']+)["']/gi)) add(m[1], 'video');
  for (const m of d.matchAll(/<source\b[^>]*\bsrc=["']([^"']+\.(?:mp4|mov)[^"']*)["']/gi)) add(m[1], 'video');
  for (const m of d.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) add(m[1], 'image');
  for (const m of b.matchAll(/<media:thumbnail\b[^>]*\burl=["']([^"']+)["']/gi)) add(m[1], 'image');
  return out;
};
const feedItems = (x, base) => [...x.matchAll(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi)].slice(0, 20).map(m => {
  const b = m[0], tag = n => { const r = b.match(new RegExp('<' + n + '\\b[^>]*>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</' + n + '>', 'i')); return r ? r[1].trim() : ''; };
  const plain = s => dec(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const a = b.match(/<link\b[^>]*href=["']([^"']+)["']/i), url = abs(dec((a && a[1]) || tag('link') || tag('guid')), base) || '';
  const media = feedMedia(b, base), img = (media.find(y => y.t === 'image') || {}).u || '';
  return { id: crypto.randomUUID(), url, title: plain(tag('title')), desc: plain(tag('description') || tag('summary') || tag('content')).slice(0, 300),
    img, media, date: tag('pubDate') || tag('published') || tag('updated') || tag('dc:date'), feed: new URL(base).host };
}).filter(it => /^https?:/i.test(it.url) && it.title);

// ---- public Telegram channels: the t.me/s/<name> web preview lists the latest posts with their photos and videos ----
const isTg = u => /^https?:\/\/(www\.)?t\.me\//i.test(u);
const tgFetchUrl = u => 'https://t.me/s/' + ((u.match(/t\.me\/(?:s\/)?([^/?#]+)/i) || [])[1] || '');
const tgText = h => dec(h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
function telegramItems(x, base) {
  const ch = ((base.match(/t\.me\/(?:s\/)?([^/?#]+)/i) || [])[1] || '').trim();
  return x.split('tgme_widget_message_wrap').slice(1).map(c => {
    const post = (c.match(/data-post="([^"]+)"/) || [])[1]; if (!post) return null;
    const mt = c.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/), body = mt ? tgText(mt[1]) : '';
    const media = [], seen = new Set(), add = (u, t) => { u = dec(u || ''); if (/^https?:/i.test(u) && !seen.has(u) && media.length < 4) { seen.add(u); media.push({ t, u }); } };
    for (const m of c.matchAll(/tgme_widget_message_photo_wrap[^>]*background-image:url\(['"]?([^'")]+)/g)) add(m[1], 'image');
    for (const m of c.matchAll(/<video\b[^>]*\bsrc="([^"]+)"/g)) add(m[1], 'video');
    const poster = (c.match(/tgme_widget_message_video_thumb[^>]*background-image:url\(['"]?([^'")]+)/) || [])[1] || '';
    if (!body && !media.length) return null;
    return { id: crypto.randomUUID(), url: 'https://t.me/' + post, title: (body.split('\n')[0] || 'Telegram post').slice(0, 140), desc: body.slice(0, 300), body: body.slice(0, 1500),
      img: (media.find(y => y.t === 'image') || {}).u || dec(poster), media, date: (c.match(/<time[^>]*datetime="([^"]+)"/) || [])[1] || '', feed: 't.me/' + ch, tg: true };
  }).filter(Boolean).slice(-20);
}
// Downloads the media of a post. X takes up to 4 photos or one video, not both: photos win, otherwise the first video.
async function downloadMedia(list) {
  const photos = list.filter(m => m.t === 'image'), pick = photos.length ? photos.slice(0, 4) : list.filter(m => m.t === 'video').slice(0, 1), files = [];
  for (const m of pick) {
    try {
      const r = await fetch(m.u, { signal: AbortSignal.timeout(m.t === 'video' ? 90000 : 30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      let blob = await r.blob(), mime = (blob.type || '').split(';')[0];
      if (!mime || mime === 'application/octet-stream') mime = m.t === 'video' ? 'video/mp4' : /\.png/i.test(m.u) ? 'image/png' : 'image/jpeg';
      if (!FILE_OK.test(mime)) throw new Error('unsupported type ' + mime);
      if (blob.size > FILE_MAX[m.t === 'video' ? 'video' : 'image']) throw new Error('file too large');
      if (blob.type !== mime) blob = new Blob([blob], { type: mime });
      const fid = crypto.randomUUID(); await fPut(fid, blob);
      files.push({ id: fid, name: m.t === 'video' ? 'video.mp4' : 'photo' + (files.length + 1) + '.jpg', mime, size: blob.size, ...(m.t === 'video' ? {} : { thumb: await thumbOf(blob) }) });
    } catch (e) { await log('Media skipped: ' + e.message + ' (' + m.u.slice(0, 70) + ')'); }
  }
  return files;
}
async function addTelegramPost(it, o = {}) {
  const { cfg, q } = await get(), k = norm(it.url);
  if (q.some(x => norm(x.url) === k)) return '';
  if (q.length >= cfg.maxQueue) return 'The queue is full.';
  let media = it.media || []; if (it.xv && it.grab !== false) { const v = await xVideo(it.xv); if (v) media = [{ t: 'video', u: v }]; }
  const files = it.grab === false ? [] : await downloadMedia(media), lines = (it.body || it.title).split('\n'), title = lines[0].slice(0, 140), lead = lines.slice(1).join('\n').trim();
  const text = build(cfg.build, { title, lead, url: it.url, suffix: '', datelineRx: '' }).text;
  await lock(async () => {
    const s = await get(); if (s.q.some(x => norm(x.url) === k)) return;
    s.q.push({ id: crypto.randomUUID(), url: it.url, title, text, ai: false,
      info: { title, lead, short: '', canonical: it.url, ogUrl: it.url, jsonShort: '', suffix: '', datelineRx: '', image: '', images: [], card: '', site: it.x ? 'X' : 'Telegram' },
      ...(files.length ? { files } : {}), status: o.draft ? 'draft' : 'ready', time: 0, ...(o.spread ? { spread: o.spread } : {}) });
    schedule(s.q, s.cfg, s.hist); await put({ q: s.q, hist: s.hist });
  });
  return '';
}

// ---- X (Twitter): post links and account links. No API: the page is opened in a background tab of this Chrome (your x.com login) and read ----
const X_RESERVED = new Set(['home', 'i', 'search', 'explore', 'intent', 'hashtag', 'share', 'settings', 'messages', 'notifications', 'compose', 'login', 'signup', 'tos', 'privacy']);
const isX = u => /^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i.test(u);
const xUser = u => { const m = String(u).match(/(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#]|$)/i); return m && !X_RESERVED.has(m[1].toLowerCase()) ? m[1] : ''; };
const xPostId = u => (String(u).match(/\/status\/(\d+)/) || [])[1] || '';
// Runs INSIDE the x.com page (must stay self-contained). kind: 'account' scrolls and collects; 'post' waits for one post.
async function xPage(kind, wantId) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), me = (location.pathname.split('/')[1] || '').toLowerCase(), seen = new Map();
  const txt = el => { let s = ''; (function w(n) { for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.nodeName === 'IMG') s += c.alt || ''; else if (c.nodeName === 'BR') s += '\n'; else if (c.nodeName === 'A' && /^https?:\/\/t\.co\//i.test(c.href)) s += c.href; else w(c); } })(el); return s.trim(); };
  const grab = () => {
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
      const own = el => { const r = el.closest('div[role="link"]'); return !r || !a.contains(r); };    // skip the quoted post (a div role=link); time / photo links are <a role=link> and must stay
      const tm = [...a.querySelectorAll('time')].find(t => own(t) && t.closest('a')), link = tm && tm.closest('a').getAttribute('href') || '';
      const m = link.match(/^\/([^/]+)\/status\/(\d+)/); if (!m || seen.has(m[2])) continue;
      const tt = [...a.querySelectorAll('[data-testid="tweetText"]')].find(own), text = tt ? txt(tt) : '', media = [];
      for (const im of a.querySelectorAll('[data-testid="tweetPhoto"] img')) if (own(im) && /pbs\.twimg\.com\/media\//.test(im.src)) media.push({ t: 'image', u: /[?&]name=/.test(im.src) ? im.src.replace(/([?&])name=\w+/, '$1name=large') : im.src + (im.src.includes('?') ? '&' : '?') + 'name=large' });
      const vd = [...a.querySelectorAll('video')].find(own);
      seen.set(m[2], { id: m[2], user: m[1], text, media, video: vd ? { poster: vd.poster || '' } : null, hasLink: !!a.querySelector('[data-testid="card.wrapper"]') || /https?:\/\//.test(text), reply: /^@\w/.test(text), date: tm.getAttribute('datetime') || '' });
    }
  };
  for (let i = 0; i < 40; i++) { grab(); if (kind === 'post' ? seen.has(wantId) : seen.size) break; await sleep(500); }
  if (kind === 'account') for (let i = 0; i < 5; i++) { scrollBy(0, innerHeight * 1.5); await sleep(1200); grab(); }
  if (!seen.size) {
    const b = document.body.innerText || '';
    return { error: /doesn.t exist|account suspended|this page doesn.t exist/i.test(b) ? 'That x.com page does not exist or the account is suspended.' : /log in|sign in|sign up/i.test(b) ? 'Not logged in to x.com in this Chrome. Log in once, then try again.' : 'No posts found on the page (private account you do not follow, or X changed its layout).' };
  }
  return { posts: [...seen.values()], me };
}
async function xRead(url, kind, id) {
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await new Promise(res => {
      const done = () => { clearTimeout(t); chrome.tabs.onUpdated.removeListener(l); res(); }, t = setTimeout(done, 25000), l = (i, c) => { if (i === tab.id && c.status === 'complete') done(); };
      chrome.tabs.onUpdated.addListener(l); chrome.tabs.get(tab.id).then(x => { if (x.status === 'complete') done(); }).catch(done);
    });
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: xPage, args: [kind, id || ''] });
    return r?.result || { error: 'Could not read the x.com page.' };
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}
// X shows videos as streams the extension cannot download. A public mirror gives the plain .mp4 (only asked when you approve a video post).
async function xVideo(id) {
  try {
    const j = await (await F('https://api.fxtwitter.com/i/status/' + id)).json(), v = (j.tweet?.media?.all || []).find(m => (m.type === 'video' || m.type === 'gif') && m.url);
    return v ? v.url : '';
  } catch { return ''; }
}
function xItems(posts, me, o = {}) {
  const out = [];
  for (const p of posts) {
    if (o.account && (p.user.toLowerCase() !== me || p.reply)) continue;                         // only the account's own posts: no reposts, no replies
    if (o.onlyMedia && !p.media.length && !p.video && !p.hasLink) continue;
    if (!p.text && !p.media.length && !p.video) continue;
    const media = p.video ? (p.video.poster ? [{ t: 'image', u: p.video.poster }] : []) : p.media;
    out.push({ id: crypto.randomUUID(), url: 'https://x.com/' + p.user + '/status/' + p.id, title: (p.text.split('\n')[0] || 'X post').slice(0, 140), desc: p.text.slice(0, 300), body: p.text.slice(0, 1500),
      img: (media.find(y => y.t === 'image') || {}).u || '', media, xv: p.video ? p.id : '', date: p.date, feed: 'x.com/' + p.user, x: true });
  }
  return o.account ? out.slice(0, 20) : out;
}

// One x.com post link pasted into the Add box: read it, then queue its text and photos / video (draft = waits for your approval)
async function addXPost(url, opt) {
  const id = xPostId(url), { q, hist } = await get(), res = await xRead(url, 'post', id);
  if (res.error) { opt.why = 'xerr'; opt.detail = res.error; return 0; }
  const it = xItems(res.posts.filter(p => p.id === id), '', {})[0];
  if (!it) { opt.why = 'xerr'; opt.detail = 'the post has no text or media to use'; return 0; }
  const k = norm(it.url);
  if (!opt.force) { if (q.some(x => norm(x.url) === k)) { opt.why = 'queued'; return 0; } if (hist.some(x => x.at && norm(x.url) === k)) { opt.why = 'posted'; return 0; } }
  it.grab = true;
  const e = await addTelegramPost(it, { draft: opt.draft });
  if (e) { opt.why = 'full'; return 0; }
  return 1;
}
const feedList = cfg => (cfg.feeds || []).map(f => typeof f === 'string' ? { url: f, name: '', on: true, every: 10, unit: 'min' } : f).filter(f => f && /^https?:/i.test(f.url));
const everyMs = f => Math.max(2, +f.every || 10) * (f.unit === 'h' ? 36e5 : 6e4);
const keepMs = cfg => Math.max(1, +cfg.feedKeepDays || 3) * 864e5;
// Removes rejected cards after their 5 seconds and drops older articles that passed the number of days you set.
const sweepGone = () => lock(async () => {
  const s = await get(), now = Date.now(), ok = x => !x.gone || x.gone > now, km = keepMs(s.cfg);
  const inb = s.inbox.filter(x => ok(x) && now - x.ts < km);
  if (inb.length !== s.inbox.length || s.basket.some(x => !ok(x))) await put({ inbox: inb, basket: s.basket.filter(ok) });
});
// Each feed has its own timer. force = "check now" (every enabled feed). Articles seen once are remembered, so deleted ones never come back.
async function pollFeeds(force) {
  await sweepGone();
  const { cfg } = await get(), fs = (await chrome.storage.local.get('feedState')).feedState || {};
  let n = 0;
  for (const f of feedList(cfg)) {
    if (!f.on) continue;
    const st = fs[f.url] || {};
    if (!force && Date.now() - (st.last || 0) < everyMs(f)) continue;
    try {
      const tg = isTg(f.url), xx = isX(f.url);
      let title, items;
      if (xx) {
        const me = xUser(f.url).toLowerCase(); if (!me) throw new Error('not an x.com account link');
        const res = await xRead('https://x.com/' + me, 'account'); if (res.error) throw new Error(res.error);
        title = '@' + me; items = xItems(res.posts, me, { account: true, onlyMedia: f.onlyMedia });
      } else {
        const r = await F(tg ? tgFetchUrl(f.url) : f.url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const x = await r.text();
        if (!tg && !looksLikeFeed(x)) throw new Error('not an RSS/Atom feed');
        title = tg ? dec((x.match(/property="og:title" content="([^"]*)"/i) || [])[1] || '').trim().slice(0, 60) : dec(((x.match(/<title\b[^>]*>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i) || [])[1] || '').replace(/<[^>]+>/g, '')).trim().slice(0, 60);
        items = tg ? telegramItems(x, f.url) : feedItems(x, f.url);
        if (tg && !items.length) throw new Error('no public posts found (private channel, or preview turned off)');
      }
      fs[f.url] = { last: Date.now(), err: '', n: items.length, title };
      await lock(async () => {
        const s = await get(), seen = new Set(s.feedSeen), known = new Set([...s.q, ...s.hist, ...s.inbox, ...s.basket].map(y => norm(y.url)));
        for (const it of items) {
          const k = norm(it.url);
          if (seen.has(k) || known.has(k)) continue;
          seen.add(k); it.grab = f.media !== false; it.ts = Date.parse(it.date) || Date.now(); it.feedName = f.name || title || it.feed; s.inbox.push(it); n++;
        }
        s.inbox.sort((a, b) => b.ts - a.ts);
        const km = keepMs(cfg), mx = Math.max(+cfg.feedShow || 20, +cfg.feedKeepMax || 100);
        await put({ inbox: s.inbox.filter(x => Date.now() - x.ts < km).slice(0, mx), feedSeen: [...seen].slice(-3000) });
      });
    } catch (e) { fs[f.url] = { ...st, last: Date.now(), err: e.message }; await log('Feed failed ' + f.url + ': ' + e.message); }
  }
  await put({ feedState: fs });
  if (n) await log('Feeds: ' + n + ' new article(s) to review');
  return n;
}
const dropFeed = ids => lock(async () => {
  const s = await get(), set = new Set(ids);
  await put({ inbox: s.inbox.filter(x => !set.has(x.id)), basket: s.basket.filter(x => !set.has(x.id)) });
});
async function approveFeedItem(it) {
  if (it.tg || it.x) { const e = await addTelegramPost(it); if (!e) await dropFeed([it.id]); return e; }
  // Fetch the article and download the item's own photos at the same time (and skip the article-photo search they replace).
  const withMedia = it.grab !== false && (it.media || []).length, o = { ready: true, skipPhoto: !!withMedia };
  let pics = [];
  if (withMedia) {                      // an RSS item often lists the same picture twice (enclosure + <img> + thumbnail). Use "Photos per post".
    const want = it.photoCount === 1 ? 1 : it.photoCount > 1 ? 4 : Math.max(1, Math.min(4, +(await get()).cfg.media?.count || 1)), vids = it.media.filter(m => m.t === 'video');
    pics = it.media.filter(m => m.t === 'image').slice(0, want); if (!pics.length) pics = vids;
  }
  const [n, files] = await Promise.all([ingest(it.url, {}, o), withMedia ? downloadMedia(pics) : []]);
  if (files.length) {
    if (n) await lock(async () => {
      const s = await get(), qi = s.q.find(x => norm(x.url) === norm(it.url));
      if (qi && !qi.files) { qi.files = files; await put({ q: s.q }); } else for (const f of files) await fDel(f.id).catch(() => {});
    }); else for (const f of files) await fDel(f.id).catch(() => {});
  }
  if (n || o.why === 'known') { await dropFeed([it.id]); return ''; }
  return o.why === 'full' ? 'The queue is full.' : o.why === 'fetch' ? 'Could not open the article.' : 'Could not add it (' + (o.why || 'unknown') + ').';
}

// ---------- alarms ----------
async function alarms() {
  const { cfg } = await get();
  chrome.alarms.create('tick', { periodInMinutes: 1 });
  chrome.alarms.create('pull', { periodInMinutes: Math.max(5, +cfg.pullEvery || 30) });
  chrome.alarms.create('feeds', { periodInMinutes: 1 });
}
get().then(({ cfg }) => { if (cfg.keeper.on) keeperLoop(); }).catch(() => {});   // worker woke up: reconnect to the keeper
chrome.runtime.onInstalled.addListener(alarms);
chrome.runtime.onStartup.addListener(alarms);
// The icon opens the small panel (panel.html). The full dashboard opens from the right-click menu of the icon.
async function openDashboard(hash) {
  const base = chrome.runtime.getURL('dashboard.html'), [t] = await chrome.tabs.query({ url: base + '*' });
  if (t) {
    await chrome.tabs.update(t.id, { active: true, ...(hash ? { url: base + '#' + hash } : {}) });
    chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
  } else await chrome.tabs.create({ url: base + (hash ? '#' + hash : '') });
}
// Right-click the icon: Open dashboard, and one "Looks" section holding every look setting.
function buildMenus(cfg) {
  const L = NQP_SKIN.clean(cfg.look), prev = ['dark', 'light'].includes(cfg.profile.theme) ? cfg.profile.theme : 'auto', done = () => void chrome.runtime.lastError;
  chrome.contextMenus.removeAll(() => {
    const mk = o => chrome.contextMenus.create({ contexts: ['action'], ...o }, done);
    const group = (key, title, list, cur) => {
      mk({ id: 'g-' + key, parentId: 'looks', title });
      for (const [v, name] of list) mk({ id: key + ':' + v, parentId: 'g-' + key, type: 'radio', title: name, checked: v === cur });
    };
    mk({ id: 'dash', title: 'Open dashboard' });
    mk({ id: 'looks', title: 'Looks' });
    mk({ id: 'g-skin', parentId: 'looks', title: 'Colour (Persian colours)' });
    for (const k of NQP_SKIN.PERSIAN) mk({ id: 'skin:' + k.id, parentId: 'g-skin', type: 'radio', title: k.en, checked: k.id === L.skin });
    mk({ id: 'skin:custom', parentId: 'g-skin', type: 'radio', title: 'Your own colour (set in All look settings)', checked: L.skin === 'custom' });
    group('mode', 'Day / Night', NQP_SKIN.MODES, L.mode);
    group('surface', 'Background', NQP_SKIN.SURFACES, L.surface);
    group('depth', 'Shadows', NQP_SKIN.DEPTH, L.depth);
    group('buttons', 'Button style', NQP_SKIN.BUTTONS, L.buttons);
    group('font', 'Font', NQP_SKIN.FONTS.map(x => [x[0], x[1]]), L.font);
    group('bsize', 'Button size', NQP_SKIN.BSIZES.map(x => [x[0], x[1]]), L.bsize);
    group('icons', 'Icon size', NQP_SKIN.ICONS.map(x => [x[0], x[1]]), L.icons);
    group('ibtn', 'Buttons show', NQP_SKIN.IBTN, L.ibtn);
    group('istroke', 'Icon line', NQP_SKIN.ISTROKE.map(x => [x[0], x[1]]), L.istroke);
    group('icolor', 'Icon colour', NQP_SKIN.ICOLOR, L.icolor);
    group('check', 'Tick-box style', NQP_SKIN.CHECKS, L.check);
    group('sb', 'Panel colours on x.com', NQP_SKIN.SIDEBAR, L.sb);
    group('size', 'Text size', NQP_SKIN.SIZES.map(x => [x[0], x[1]]), L.size);
    group('corners', 'Corners', NQP_SKIN.CORNERS.map(x => [x[0], x[1]]), L.corners);
    group('density', 'Spacing', NQP_SKIN.DENSITY, L.density);
    group('preview', 'Post preview look', NQP_SKIN.PREVIEW, prev);
    group('auto', 'Automatic looks', NQP_SKIN.AUTO_MODES, L.auto.mode);
    mk({ id: 'g-theme', parentId: 'looks', title: 'Themes and saved looks' });
    for (const t of NQP_SKIN.PRESETS) mk({ id: 'theme:' + t.id, parentId: 'g-theme', title: t.name });
    for (const t of NQP_SKIN.OLD) mk({ id: 'theme:' + t.id, parentId: 'g-theme', title: t.name + ' (old)' });
    for (const v of L.saved) mk({ id: 'theme:s:' + v.id, parentId: 'g-theme', title: v.name + ' (mine)' });
    mk({ id: 'sep', parentId: 'looks', type: 'separator' });
    mk({ id: 'looks-all', parentId: 'looks', title: 'All look settings…' });
  });
}
chrome.contextMenus.onClicked.addListener(async info => {
  const id = String(info.menuItemId);
  if (id === 'dash') return openDashboard();
  if (id === 'looks-all') return openDashboard('looks');
  const m = id.match(/^(skin|mode|surface|depth|buttons|bsize|icons|font|size|corners|density|preview|ibtn|istroke|icolor|check|sb|auto|theme):(.+)$/);
  if (!m) return;
  await lock(async () => {
    const s = await get(), c = { ...s.cfg };
    if (m[1] === 'preview') c.profile = { ...c.profile, theme: ['auto', 'dark', 'light'].includes(m[2]) ? m[2] : 'auto' };
    else if (m[1] === 'auto') c.look = NQP_SKIN.clean({ ...c.look, auto: { ...NQP_SKIN.clean(c.look).auto, mode: m[2] } });
    else if (m[1] === 'theme') { const L = NQP_SKIN.clean(c.look), t = NQP_SKIN.models(L.saved).find(x => x.id === m[2]); if (t) c.look = NQP_SKIN.clean({ ...c.look, ...t.look }); }
    else c.look = NQP_SKIN.clean({ ...c.look, [m[1]]: m[2] });
    await put({ cfg: c });
  });
});
let menuT = 0;
chrome.storage.onChanged.addListener((ch, area) => {      // a look changed somewhere else (dashboard, panel): refresh the ticks in the menu
  if (area !== 'local' || !ch.cfg) return;
  const a = ch.cfg.oldValue || {}, b = ch.cfg.newValue || {};
  if (JSON.stringify([a.look, a.profile?.theme]) === JSON.stringify([b.look, b.profile?.theme])) return;
  clearTimeout(menuT); menuT = setTimeout(() => get().then(({ cfg }) => buildMenus(cfg)).catch(() => {}), 250);
});
get().then(({ cfg }) => buildMenus(cfg)).catch(() => {});
adoptPromptsFile(false).catch(() => {});             // first run: take the prompts from prompts.json
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name === 'pull') return pull();
  if (a.name === 'feeds') return pollFeeds().catch(() => {});
  const { cfg, q, hist, busy, pausedAt } = await get();
  if (a.name === 'tick' && !cfg.auto && pausedAt && cfg.resumeAfter > 0 && Date.now() - pausedAt >= cfg.resumeAfter * M) {
    await lock(async () => { const s = await get(); if (!s.cfg.auto && s.pausedAt) { await put({ cfg: { ...s.cfg, auto: true }, fails: 0, pausedAt: 0 }); await log('Auto-post resumed by itself after the pause.'); } });
    return;
  }
  if (a.name === 'tick' && cfg.keeper.on) keeperLoop();      // restarts the keeper link if Chrome stopped this worker
  if (a.name === 'tick') {
    const st = q.find(x => x.status === 'posting' && Date.now() - x.pAt > 4 * M);
    if (st) await lock(async () => {
      const s = await get(), x = s.q.find(y => y.id === st.id);
      if (x && x.status === 'posting') { x.status = 'failed'; x.err = 'interrupted - check X before retrying'; await put({ q: s.q }); }
    });
  }
  if (a.name !== 'tick' || !cfg.auto || Date.now() - busy < 4 * M) return;
  const due = q.filter(x => x.status === 'ready' && x.time && x.time <= Date.now()).sort((a, b) => a.time - b.time)[0];
  if (!due) return;
  if (Date.now() - due.time > 30 * M || !slotOk(Date.now(), cfg) || check(Date.now(), [], hist, cfg)) {
    return lock(async () => {
      const s = await get(), x = s.q.find(y => y.id === due.id);
      if (x) { x.time = 0; schedule(s.q, s.cfg, s.hist); await put({ q: s.q }); }
    });
  }
  run(due.id);
});

// ---------- messages from the dashboard ----------
chrome.runtime.onMessage.addListener((m, _, send) => { h(m).then(send, e => send({ error: e.message })); return true; });

function sanitize(c) {
  const n = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Number.isFinite(+v) && v !== '' ? +v : d));
  delete c.level; delete c.days;   // old Lite / Standard / Full and weekday settings are gone
  c.cap = Math.round(n(c.cap, 1, 30, 10));            // max posts per clock hour: 1-30, default 10
  c.minGap = n(c.minGap, 1, 600, 3);
  c.maxGap = n(c.maxGap, 0, 600, 0); if (c.maxGap && c.maxGap < c.minGap) c.maxGap = c.minGap;
  c.maxPerDay = n(c.maxPerDay, 0, 500, 0);
  c.spreadHours = n(c.spreadHours, 0, 336, 0); c.spreadAsk = !!c.spreadAsk;
  c.resumeAfter = n(c.resumeAfter, 0, 1440, 0);
  c.startHour = n(c.startHour, 0, 23, 8);
  c.endHour = n(c.endHour, 0, 23, 23);
  c.pullEvery = n(c.pullEvery, 5, 1440, 30);
  c.maxQueue = n(c.maxQueue, 1, 500, 60);
  c.failLimit = n(c.failLimit, 1, 20, 2);
  const ph = (a, f) => (Array.isArray(a) ? a : []).map(f).filter(x => x.t).slice(0, 50);
  c.build = {
    ...c.build, maxLen: n(c.build?.maxLen, 20, 25000, 280),
    fitMode: c.build?.fitMode === 'lead' ? 'lead' : 'title',
    leadOverflow: c.build?.leadOverflow === 'nolink' ? 'nolink' : 'trim',
    use: ph(c.build?.use, u => ({ t: String(u?.t || '').trim().slice(0, 200), at: ['start', 'beforeurl', 'end'].includes(u?.at) ? u.at : 'end' })),
    avoid: ph(c.build?.avoid, u => ({ t: String(u?.t || '').trim().slice(0, 200), mode: u?.mode === 'skip' ? 'skip' : 'remove' })),
  };
  const au = c.aiu || {}, tx = v => String(v || '').trim().slice(0, 40);
  c.aiu = { src: tx(au.src) || 'auto', dst: tx(au.dst), mode: au.mode === 'auto' ? 'auto' : 'ask', collapse: au.collapse !== false, trim: au.trim !== false, clean: au.clean !== false, draftOnly: au.draftOnly !== false, keepTitle: au.keepTitle !== false };
  c.keeper = { on: !!c.keeper?.on, url: /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test((c.keeper?.url || '').trim()) ? c.keeper.url.trim().replace(/\/+$/, '') : D.keeper.url };
  c.post = { ...c.post, foreground: !!c.post?.foreground, useOpenTab: c.post?.useOpenTab !== false, hiddenTab: c.post?.hiddenTab === 'newtab' ? 'newtab' : 'try', stall: c.post?.stall === 'front' ? 'front' : 'quiet' };
  c.look = NQP_SKIN.clean(c.look);
  delete c.ui;
  c.profile = { ...c.profile, theme: ['dim', 'dark', 'light'].includes(c.profile?.theme) ? c.profile.theme : 'dim' };
  c.media = { ...c.media, textWait: n(c.media?.textWait, 0, 60, 2), photoWait: n(c.media?.photoWait, 2, 120, 8), uploadWait: n(c.media?.uploadWait, 5, 300, 40), beforePost: n(c.media?.beforePost, 0, 60, 3), tries: Math.round(n(c.media?.tries, 1, 5, 2)), minWidth: n(c.media?.minWidth, 0, 4000, 400), count: Math.round(n(c.media?.count, 1, 4, 1)) > 1 ? 4 : 1 };
  c.sites = (c.sites || []).map(s => ({
    on: s.on !== false, url: (s.url || '').trim(), match: (s.match || '').trim(), exclude: (s.exclude || '').trim(),
    max: n(s.max, 1, 100, 5), pages: n(s.pages, 1, 20, 1), suffix: (s.suffix || '').trim(),
    articleOnly: s.articleOnly !== false, useFeed: s.useFeed !== false, render: !!s.render, loadMore: n(s.loadMore, 0, 30, 3),
    photoClass: (s.photoClass || '').trim(), datelineRx: (s.datelineRx || '').trim(),
  })).filter(s => s.url);
  return c;
}

async function h(m) {
  if (m.type === 'state') return get();
  if (m.type === 'add') {
    // many links at once: read them 3 at a time, each becomes its own post (draft = waits for your approval)
    const urls = [...new Set((m.urls || []).map(x => String(x).trim()).filter(Boolean))].slice(0, 100), report = new Array(urls.length);
    let n = 0, next = 0;
    const spread = newSpread(m.spread, (await get()).cfg);
    const worker = async () => {
      while (next < urls.length) {
        const k = next++, opt = { draft: !!m.draft, force: !!m.force, spread };
        let ok = 0;
        try {
          if (isX(urls[k]) && xPostId(urls[k])) ok = await addXPost(urls[k], opt);
          else if (isX(urls[k]) && xUser(urls[k])) opt.why = 'xaccount';
          else ok = await ingest(urls[k], {}, opt);
        } catch (e) { opt.why = 'fetch'; opt.detail = e.message; }
        n += ok; report[k] = { url: urls[k], ok: !!ok, why: ok ? '' : (opt.why || 'other'), ...(opt.detail ? { detail: opt.detail } : {}) };
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return { n, report };
  }
  if (m.type === 'addPosts') {
    // posts you write yourself (text and/or photos / one video): always drafts, they join the queue when you approve them
    return lock(async () => {
      const { cfg, q, hist } = await get();
      const posts = (m.posts || []).map(p => typeof p === 'string' ? { text: p, files: [] } : { text: p.text, files: p.files || [] })
        .map(p => ({ text: String(p.text || '').trim(), files: p.files })).filter(p => p.text || p.files.length);
      if (!posts.length) return { error: 'Write at least one post.' };
      if (posts.some(p => len(p.text) > cfg.build.maxLen)) return { error: 'A post is over ' + cfg.build.maxLen + ' characters. Nothing was added.' };
      const fe = posts.map(p => fileError([], p.files)).find(Boolean);
      if (fe) return { error: fe + ' Nothing was added.' };
      const room = cfg.maxQueue - q.length;
      if (posts.length > room) return { error: 'Only ' + Math.max(0, room) + ' more posts fit in the queue (Max items waiting = ' + cfg.maxQueue + '). Nothing was added.' };
      const spread = newSpread(m.spread, cfg);
      for (const p of posts) {
        const it = { id: crypto.randomUUID(), url: (p.text.match(/https?:\/\/[^\s]+/) || [''])[0], title: p.text.split('\n')[0].slice(0, 80) || 'Media post', text: p.text, ai: true, manual: true, info: {}, status: 'draft', time: 0 };
        if (spread) it.spread = spread;
        if (p.files.length) await storeFiles(it, p.files);
        q.push(it);
      }
      schedule(q, cfg, hist);
      await put({ q });
      return { n: posts.length };
    });
  }
  if (m.type === 'pull') return await pull();
  if (m.type === 'aiWrite') {          // the AI button on your own posts: one call, only when you press it
    let { cfg } = await get();
    const txt = String(m.text || '').trim().slice(0, 3000), sel = (cfg.prompts || []).find(x => x.id === m.promptId);
    if (sel) cfg = { ...cfg, prompt: sel.text };
    if (!txt) return { error: 'Write something first, even a rough draft or a few keywords.' };
    if (!Object.values(cfg.ai.p || {}).some(p => p && p.on)) return { error: 'No AI provider is enabled. Open the AI Writer tab, check "enable" for one, and save.' };
    // Not cut to the limit: the person sees the whole answer with the part over the limit highlighted (like X does).
    try { const r = await aiFull(cfg, txt, '', { manual: true, max: 0 }); return { text: r.text, prompt: r.prompt, via: r.via }; }
    catch (e) { return { error: e.message, prompt: e.prompt || '' }; }
  }
  if (m.type === 'feedPoll') return { n: await pollFeeds(true) };
  if (m.type === 'feedXPost') {         // a single x.com post link pasted into the feed box: it goes to the inbox like any other item
    const id = xPostId(m.url); if (!id) return { error: 'That is not a link to an x.com post.' };
    const res = await xRead(m.url, 'post', id); if (res.error) return { error: res.error };
    const its = xItems(res.posts.filter(p => p.id === id), '', {});
    if (!its.length) return { error: 'The post has no text or media to use.' };
    return lock(async () => {
      const s = await get(), k = norm(its[0].url), known = new Set([...s.q, ...s.hist, ...s.inbox, ...s.basket].map(y => norm(y.url)));
      if (known.has(k)) return { n: 0 };
      its[0].grab = true; its[0].ts = Date.now(); its[0].feedName = 'x.com/' + res.posts.find(p => p.id === id).user; s.inbox.unshift(its[0]);
      await put({ inbox: s.inbox, feedSeen: [...s.feedSeen, k].slice(-3000) }); return { n: 1 };
    });
  }
  if (m.type === 'feedPick') return lock(async () => {
    const s = await get(), set = new Set(m.ids), mv = s.inbox.filter(x => set.has(x.id) && !x.gone);
    await put({ inbox: s.inbox.filter(x => !mv.includes(x)), basket: [...mv, ...s.basket].slice(0, 200) });
    return {};
  });
  if (m.type === 'feedBring') return lock(async () => {            // an older article goes back to the top of the list
    const s = await get(), x = s.inbox.find(y => y.id === m.id); if (!x) return {};
    x.ts = Date.now(); s.inbox.sort((a, b) => b.ts - a.ts); await put({ inbox: s.inbox });
    return {};
  });
  if (m.type === 'feedBack') return lock(async () => {
    const s = await get(), x = s.basket.find(y => y.id === m.id); if (!x) return {};
    s.inbox.push(x); s.inbox.sort((a, b) => b.ts - a.ts);
    await put({ inbox: s.inbox, basket: s.basket.filter(y => y !== x) });
    return {};
  });
  if (m.type === 'feedReject' || m.type === 'feedRejectAll') {          // gone after 5 seconds, so the next article takes its place
    await lock(async () => {
      const s = await get(), g = Date.now() + 5000;
      const hit = m.type === 'feedReject' ? [...s.inbox, ...s.basket].filter(x => x.id === m.id) : s.inbox.filter(x => !x.gone);
      hit.forEach(x => { x.gone = g; s.hist.unshift({ url: x.url, at: 0 }); });
      if (hit.length) await put({ inbox: s.inbox, basket: s.basket, hist: s.hist.slice(0, 2000) });
    });
    setTimeout(sweepGone, 5300); return {};
  }
  if (m.type === 'feedApprove') { const s = await get(), it = [...s.basket, ...s.inbox].find(x => x.id === m.id); if (!it || it.gone) return {}; const e = await approveFeedItem(it); return e ? { error: e } : {}; }
  if (m.type === 'feedApproveAll') {
    let n = 0;
    for (const it of (await get()).basket.filter(x => !x.gone)) { const e = await approveFeedItem(it); if (e === 'The queue is full.') return { n, error: e }; if (!e) n++; }
    return { n };
  }
  if (m.type === 'testAI') {
    const { cfg } = await get();
    const r = await aiFull(cfg, 'City council approves new metro line', 'Officials voted on Tuesday to fund the project.');
    return { text: r.text + '\n\nAnswered by: ' + r.via + '\n\nPrompt used:\n' + r.prompt };
  }
  if (m.type === 'preview') {
    const { cfg } = await get(), b = { ...cfg.build, ...m.build };
    const info = await fetchInfo(m.url, b), url = pickUrl(info, b.urlMode, m.url);
    const out = build(b, { title: info.title, lead: info.lead, url, suffix: '' });
    const pic = await makeThumb(info.image);
    return { ...out, title: info.title, lead: info.lead, url, len: len(out.text), max: b.maxLen, info: { ...info, ...(pic ? { iw: pic.iw, ih: pic.ih } : {}) }, thumb: pic?.thumb || '' };
  }
  if (m.type === 'testSite') {
    const r = await discoverLinks(m.site);
    return { count: r.links.length, pages: r.pages, feed: r.feed, diag: r.diag, sample: r.links.slice(0, 15) };
  }
  if (m.type === 'openDashboard') { await openDashboard(m.hash); return {}; }
  if (m.type === 'setLook') return lock(async () => {      // Looks tab / panel: merge into the saved look (never overwrites other settings)
    const s = await get(), c = { ...s.cfg };
    if (m.look) c.look = NQP_SKIN.clean({ ...c.look, ...m.look });
    if (m.preview && ['auto', 'dark', 'light'].includes(m.preview)) c.profile = { ...c.profile, theme: m.preview };
    await put({ cfg: c }); return {};
  });
  if (m.type === 'openSide') {                              // popup button "Open in side panel": the x.com sidebar on x.com, Chrome's own side panel elsewhere
    const [t] = await chrome.tabs.query({ active: true, windowId: m.windowId });
    if (t && /^https:\/\/(x|twitter)\.com\//.test(t.url || '')) {
      try { await chrome.tabs.sendMessage(t.id, { type: 'nqp-sidebar', open: true }); return { where: 'x' }; } catch { /* page not ready: fall through */ }
    }
    return { where: 'chrome' };
  }
  if (m.type === 'serverStatus') return serverStatus();
  if (m.type === 'serverStart') return serverStart();
  if (m.type === 'serverStop') return serverStop();
  if (m.type === 'promptsToFile') { const { cfg } = await get(); return writePromptsFile(cfg); }
  if (m.type === 'promptsFromFile') return adoptPromptsFile(true);
  if (m.type === 'setProfile') {
    return lock(async () => {
      const { cfg } = await get(), p = cfg.profile;
      if (p.manual) return {};
      const next = { ...p };
      for (const k of ['name', 'handle', 'avatar']) if (m.profile?.[k]) next[k] = m.profile[k];
      if (JSON.stringify(next) !== JSON.stringify(p)) await put({ cfg: { ...cfg, profile: next } });
      return {};
    });
  }
  if (m.type === 'feedPhotos') {      // single / multiple photos for one RSS article, chosen before approving
    return lock(async () => {
      const s = await get(), it = [...s.inbox, ...s.basket].find(x => x.id === m.id);
      if (it) { if (m.n === 1 || m.n === 4) it.photoCount = m.n; else delete it.photoCount; await put({ inbox: s.inbox, basket: s.basket }); }
      return {};
    });
  }
  if (m.type === 'importCfg') {       // settings file from "Export settings": keys and tokens in it are ignored, yours are kept
    const imp = m.cfg;
    if (!imp || typeof imp !== 'object' || Array.isArray(imp)) return { error: 'This is not a settings file.' };
    return lock(async () => {
      const { cfg } = await get(), c = structuredClone(imp);
      stripSecrets(c);
      const deep = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? deep(a[k], b[k]) : b[k]; return o; };
      const next = sanitize(mergeCfg(deep(cfg, c)));
      next.auto = cfg.auto;                 // never switch auto-post on by importing
      await put({ cfg: next }); await alarms();
      return {};
    });
  }
  if (m.type === 'saveItem') {
    // text + photo choice for one post (from the editor in the dashboard / sidebar)
    const { cfg, q } = await get(), cur = q.find(x => x.id === m.id);
    if (!cur) return { error: 'Item not found' };
    if (len(m.text) > cfg.build.maxLen) return { error: 'Over ' + cfg.build.maxLen + ' characters' };
    const img = (m.image || '').trim();
    const pic = img && img !== (cur.info?.image || '') ? await makeThumb(img) : null;
    return lock(async () => {
      const s = await get(), it = s.q.find(x => x.id === m.id);
      if (!it) return {};
      it.text = m.text; it.ai = true;                       // hand-edited: kept when rebuilding
      if (m.media) it.media = m.media; else delete it.media;
      if (m.photos === 1 || m.photos === 4) it.photoCount = m.photos; else delete it.photoCount;
      it.info = { ...(it.info || {}) };
      if (img !== (it.info.image || '')) {
        it.info.image = img; delete it.info.iw; delete it.info.ih; delete it.thumb;
        if (pic) { it.thumb = pic.thumb; it.info.iw = pic.iw; it.info.ih = pic.ih; }
      }
      await put({ q: s.q });
      return {};
    });
  }
  if (m.type === 'testX') {
    const r = await xFetch('/2/users/me');
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status + ' ' + (j.detail || j.title || JSON.stringify(j)));
    return { text: 'Token works. Posting as @' + j.data?.username };
  }
  if (m.type === 'testHook') {
    const { cfg } = await get();
    await viaHook(cfg, { text: 'Test post from Queue Poster', title: 'Test', url: 'https://example.com', info: { lead: 'Test' } }, { 'x-nqp-test': '1' });
    return { text: 'Webhook answered OK.' };
  }
  if (m.type === 'saveCfg') {
    let changed = false, c;
    await lock(async () => {
      const { cfg } = await get();
      c = sanitize({ ...cfg, ...m.cfg });
      changed = JSON.stringify([cfg.prompts, cfg.promptId]) !== JSON.stringify([c.prompts, c.promptId]);
      await put({ cfg: c, ...(c.auto ? { fails: 0 } : {}), ...(c.auto !== cfg.auto ? { pausedAt: 0 } : {}) });
      await alarms();
      if (c.keeper.on) keeperLoop();
    });
    // prompts changed: keep prompts.json in the extension folder up to date (needs the one-time server setup)
    return changed ? { promptsFile: await writePromptsFile(c) } : {};
  }
  if (m.type === 'postNow') {
    const { cfg, q, hist, busy } = await get(), it = q.find(x => x.id === m.id);
    if (!it || it.status !== 'ready') return { error: 'Item is not ready' };
    if (Date.now() - busy < 4 * M) return { error: 'A post is already in progress' };
    const e = check(Date.now(), q.filter(x => x.status === 'ready' && x.id !== it.id).map(x => x.time), hist, cfg);
    if (e) return { error: e + '. Wait a few minutes, move a neighbor, or use ⚡ Post anyway.' };
    run(m.id);
    return { ok: 1 };
  }
  if (m.type === 'postAnyway') {            // quick post: any item (draft / ready / failed), ignores the gap, per-hour and active-hours rules
    const { q, busy } = await get(), it = q.find(x => x.id === m.id);
    if (!it) return { error: 'Item not found' };
    if (it.status === 'posting') return { error: 'This post is already being published.' };
    if (Date.now() - busy < 4 * M) return { error: 'Another post is being published right now (this can take up to a minute or two). Try again when it finishes.' };
    run(m.id);
    return { ok: 1 };
  }
  if (m.type === 'keeperPing') {
    const { cfg } = await get(), j = await keeperCall('/ping', { ...cfg, keeper: { ...cfg.keeper, url: m.url || cfg.keeper.url } });
    return j ? { ...j } : { error: 'Keeper not reachable' };
  }
  if (m.type === 'reloadEnv') { const e = await loadEnv(true); return { names: Object.keys(e) }; }
  if (m.type === 'clearLog') { await put({ log: [] }); return {}; }
  if (m.type === 'forgetRemoved') { const { hist } = await get(); const n = hist.filter(x => !x.at).length; await put({ hist: hist.filter(x => x.at) }); return { n }; }
  if (m.type === 'clearPosted') { const { hist } = await get(); const n = hist.filter(x => x.at).length; await put({ hist: hist.filter(x => !x.at) }); return { n }; }
  return lock(async () => {
    const { q, hist, cfg } = await get(), i = q.findIndex(x => x.id === m.id), it = q[i];
    switch (m.type) {
      case 'approve': if (it) { it.status = 'ready'; it.time = 0; delete it.pinned; } break;
      case 'approveAll': q.forEach(x => { if (x.status === 'draft') { x.status = 'ready'; x.time = 0; delete x.pinned; } }); break;
      case 'retry': if (it) { it.status = 'ready'; it.time = 0; delete it.pinned; delete it.err; } break;
      case 'rejectAll': { const gone = q.filter(x => x.status === 'draft'); gone.forEach(x => hist.unshift({ url: x.url, at: 0 })); q.splice(0, q.length, ...q.filter(x => x.status !== 'draft')); await dropFiles(gone); break; }
      case 'del': if (it) { q.splice(i, 1); hist.unshift({ url: it.url, at: 0 }); await dropFiles([it]); } break;
      case 'addFiles': {
        if (!it) break;
        const e = fileError(it.files || [], m.files || []);
        if (e) return { error: e };
        await storeFiles(it, m.files || []);
        break;
      }
      case 'delFile': if (it) { await fDel(m.fid).catch(() => {}); it.files = (it.files || []).filter(f => f.id !== m.fid); if (!it.files.length) delete it.files; } break;
      case 'edit':
        if (len(m.text) > cfg.build.maxLen) return { error: 'Over ' + cfg.build.maxLen + ' characters' };
        if (it) { it.text = m.text; it.ai = true; /* hand-edited: keep it on rebuild */ } break;
      case 'removeAll': { const gone = q.filter(x => x.status !== 'posting'); gone.forEach(x => hist.unshift({ url: x.url, at: 0 })); q.splice(0, q.length, ...q.filter(x => x.status === 'posting')); await dropFiles(gone); break; }
      case 'removeFailed': { const gone = q.filter(x => x.status === 'failed'); gone.forEach(x => hist.unshift({ url: x.url, at: 0 })); q.splice(0, q.length, ...q.filter(x => x.status !== 'failed')); await dropFiles(gone); break; }
      case 'rebuild': if (it) rebuildItem(cfg, it); break;
      case 'rebuildAll': q.forEach(x => { if (x.status !== 'posting') rebuildItem(cfg, x); }); break;
      case 'setTime': {
        if (!it) break;
        if (!(m.t > Date.now())) return { error: 'Pick a future time' };
        const e = check(m.t, q.filter(x => x.status === 'ready' && x !== it).map(x => x.time), hist, cfg);
        if (e) return { error: e };
        it.time = m.t; it.pinned = true;      // your time stays; neighbours that now clash are re-timed and the list re-sorts
        const n = schedule(q, cfg, hist);
        if (n) await log('Moved "' + (it.title || 'post') + '" and re-timed ' + n + ' other post' + (n === 1 ? '' : 's') + ' to keep the gap / per-hour rules.');
        await put({ q, hist });
        return { moved: n };
      }
      case 'quickTime': {
        if (!it || it.status !== 'ready') break;
        if (!cfg.maxGap) return { error: 'Set "Max gap (min)" under Schedule & security first (0 means off).' };
        const rd = q.filter(x => x.status === 'ready' && x.time), i = rd.indexOf(it), now = Date.now();
        const others = rd.filter(x => x !== it);
        let base = i > 0 ? rd[i - 1].time : Math.max(0, ...hist.map(x => x.at || 0));
        if (base + cfg.maxGap * M <= now + M) base = now;
        const lo = Math.max(base + cfg.minGap * M, now + M), hi = Math.max(lo, base + cfg.maxGap * M);
        let t = 0;
        // first try not to disturb any other post, then only respect the times you set yourself
        for (const set of [others, others.filter(x => x.pinned)]) for (let k = 0; k < 200 && !t; k++) {
          const v = rnd(lo, hi);
          if (slotOk(v, cfg) && !check(v, set.map(x => x.time), hist, cfg)) t = v;
        }
        if (!t) return { error: 'No free time within the max gap (active hours or per-hour / per-day limits). Set the time by hand.' };
        it.time = t; it.pinned = true;
        schedule(q, cfg, hist);
        await put({ q, hist });
        return {};
      }
      case 'reorder': {
        const mp = new Map(q.map(x => [x.id, x])), r = m.ids.map(d => mp.get(d)).filter(x => x && x.status === 'ready'), ts = r.map(x => x.time).sort((a, b) => a - b);
        r.forEach((x, k) => { x.time = ts[k]; delete x.pinned; });
        const rest = q.filter(x => !r.includes(x));
        q.length = 0; q.push(...r, ...rest);
      }
    }
    schedule(q, cfg, hist);
    await put({ q, hist });
    return {};
  });
}
