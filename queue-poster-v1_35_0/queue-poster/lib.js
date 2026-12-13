// Shared helpers: page parsing, dateline stripping, short-link choice and the
// X-length "fit" logic. Loaded by background.js, dashboard.html, and Node tests.

// ---------- X character counting (weighted; every link counts as 23) ----------
const W = c => {
  const n = c.codePointAt(0);
  return n <= 4351 || (n >= 8192 && n <= 8205) || (n >= 8208 && n <= 8223) || (n >= 8242 && n <= 8247) ? 1 : 2;
};
const len = t => {
  let n = 0;
  for (const c of String(t).replace(/https?:\/\/\S+/g, 'x'.repeat(23))) n += W(c);
  return n;
};

// Index (UTF-16) where the text goes over `max`, counted exactly like len(): every link is 23, wide characters 2.
// -1 when it all fits. A link that straddles the limit is highlighted whole, like X does.
function overflowAt(t, max) {
  t = String(t); max = +max || 280;
  let n = 0, i = 0;
  const re = /https?:\/\/\S+/y;
  while (i < t.length) {
    re.lastIndex = i;
    const m = re.exec(t);
    if (m) { if (n + 23 > max) return i; n += 23; i += m[0].length; continue; }
    const c = String.fromCodePoint(t.codePointAt(i)), w = W(c);
    if (n + w > max) return i;
    n += w; i += c.length;
  }
  return -1;
}

// ---------- HTML helpers ----------
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
const dec = s => (s || '')
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    return ENT[e.toLowerCase()] ?? m;
  })
  .replace(/\s+/g, ' ').trim();

const attrs = tag => {
  const o = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) o[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return o;
};
const meta = (h, ...names) => {
  const tags = (h.match(/<meta\b[^>]*>/gi) || []).map(attrs);
  for (const n of names) {
    const t = tags.find(a => (a.property || a.name || '').toLowerCase() === n && a.content);
    if (t) return dec(t.content);
  }
  return '';
};
const linkRel = (h, ...rels) => {
  for (const m of h.match(/<link\b[^>]*>/gi) || []) {
    const a = attrs(m), r = (a.rel || '').toLowerCase().split(/\s+/);
    if (a.href && rels.some(x => r.includes(x))) return dec(a.href);
  }
  return '';
};
// HTTP header  Link: <https://site/?p=12>; rel=shortlink
const headerShort = v => {
  const m = (v || '').match(/<([^>]+)>\s*;\s*rel=["']?shortlink["']?/i);
  return m ? m[1] : '';
};
const abs = (u, base) => { try { return u ? new URL(u, base).href : ''; } catch { return ''; } };
const norm = u => {
  try {
    const x = new URL(u);
    x.hash = '';
    [...x.searchParams.keys()].filter(k => /^(utm_|fbclid$|gclid$|mc_)/.test(k)).forEach(k => x.searchParams.delete(k));
    return x.href.replace(/\/$/, '');
  } catch { return u; }
};

// ---------- dateline removal ----------
const MON = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
// CAIRO, Nov 21 (Reuters) -   |   WASHINGTON —   |   LONDON (AP) —
const R_CITY = new RegExp(`^\\s*[A-Z][A-Z\\s.'’]{2,35}(?:,\\s*[A-Za-z .]{2,25})?(?:,?\\s*${MON}\\s*\\d{1,2}(?:,?\\s*\\d{4})?)?\\s*(?:\\([^)]{1,30}\\)\\s*)?[-–—:]\\s+`);
// (Reuters) -
const R_AGENCY = /^\s*\([^)]{1,25}\)\s*[-–—:]?\s+/;
// Nov 21, 2026 -   |   21 November 2026 —   |   2026-11-21 | 14:05
const R_DATE = new RegExp(`^\\s*(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\\s+)?(?:\\d{1,2}\\s+${MON}(?:,?\\s*\\d{4})?|${MON}\\s*\\d{1,2}(?:,?\\s*\\d{4})?|\\d{1,4}[\\/.-]\\d{1,2}[\\/.-]\\d{1,4})(?:,?\\s*\\d{1,2}:\\d{2}(?:\\s*[ap]m)?(?:\\s*[A-Z]{2,4})?)?\\s*[-–—:|,·•]\\s+`, 'i');
// Short Arabic / parenthesised dateline:  القاهرة (رويترز) -   |   القاهرة -
const R_SHORT = /^\s*([^\n]{2,40}?)\s+[-–—]\s+(?=\S)/;
const DATELINE_RULES = [
  t => (t.match(R_CITY) || [''])[0].length,
  t => (t.match(R_AGENCY) || [''])[0].length,
  t => (t.match(R_DATE) || [''])[0].length,
  t => {
    const m = t.match(R_SHORT);
    if (!m) return 0;
    const p = m[1];
    if (/[.!?؟:;]/.test(p) || p.trim().split(/\s+/).length > 6) return 0;
    return /[؀-ۿ]|\(/.test(p) ? m[0].length : 0;
  },
];
function stripDateline(s, customRx) {
  let t = (s || '').trim();
  if (customRx) {                                    // per-site pattern, e.g. "^[A-Z ]+, [A-Za-z]+ \\d+ - "
    try { const u = t.replace(new RegExp(customRx, 'i'), '').trim(); if (u.length >= 20) t = u; } catch {}
  }
  for (let i = 0; i < 3; i++) {
    let cut = 0;
    for (const f of DATELINE_RULES) { cut = f(t); if (cut) break; }
    if (!cut || t.length - cut < 20) break; // never strip the lead down to nothing
    t = t.slice(cut).trim();
  }
  return t;
}

// ---------- reading an article page ----------
const cleanLead = s => dec(s)
  .replace(/\s*(?:read more|continue reading|read the full (?:story|article))\b.*$/i, '')
  .replace(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|…|\.\.\.)\s*$/, '')
  .trim();

function firstParagraph(h) {
  h = h.replace(/<(script|style|nav|header|footer|aside|form|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const art = (h.match(/<article\b[\s\S]*?<\/article>/i) || [h])[0];
  for (const m of art.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = dec(m[1].replace(/<[^>]+>/g, ' '));
    if (t.length >= 60 && !/^(photo|image|copyright|advertisement|subscribe|sign up|follow us)/i.test(t)) return t;
  }
  return '';
}

// ---------- article photo candidates ----------
// Turns thumbnail URLs into the full-size file: photo-300x200.jpg -> photo.jpg, ?w=300 -> removed
function upgradeImageUrl(raw) {
  try {
    const u = new URL(raw);
    for (const k of ['w', 'width', 'h', 'height', 'resize', 'fit', 'crop', 'size', 'quality']) {
      const v = u.searchParams.get(k);
      if (v !== null && (/^\d+$/.test(v) ? +v < 1000 : /^\d+[,x]\d+$/i.test(v))) u.searchParams.delete(k);
    }
    u.pathname = u.pathname.replace(/-(\d{2,4})x(\d{2,4})(?=\.(?:jpe?g|png|webp|gif)$)/i, '');
    return u.href;
  } catch { return raw; }
}
const bestFromSrcset = ss => {
  let best = '', bw = -1;
  for (const e of (ss || '').split(',')) {
    const [u, d] = e.trim().split(/\s+/);
    if (!u) continue;
    const w = /^(\d+)w$/i.test(d || '') ? +d.slice(0, -1) : 1;
    if (w >= bw) { bw = w; best = u; }
  }
  return best;
};
function jsonLdImages(h) {
  const out = [];
  for (const m of h.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const stack = Array.isArray(data) ? [...data] : [data];
    while (stack.length) {
      const n = stack.pop();
      if (!n || typeof n !== 'object') continue;
      if (Array.isArray(n['@graph'])) stack.push(...n['@graph']);
      const img = n.image || n.thumbnailUrl;
      for (const i of Array.isArray(img) ? img : [img]) {
        if (typeof i === 'string') out.push(i); else if (i && i.url) out.push(i.url);
      }
    }
  }
  return out;
}
const BAD_IMG = /(logo|icon|avatar|sprite|badge|emoji|tracking|pixel|1x1|blank|placeholder|spinner|loader|adserver|doubleclick|favicon)/i;
// All plausible article photos, best first. The caller checks real sizes after downloading.
function imageCandidates(h, pageUrl, rule = {}) {
  const c = [];
  const imgTags = h.match(/<img\b[^>]*>/gi) || [];
  const src = a => bestFromSrcset(a.srcset || a['data-srcset']) || a['data-src'] || a['data-lazy-src'] || a['data-original'] || a.src;
  if (rule.photoClass) {
    for (const t of imgTags) {
      const a = attrs(t);
      if ((a.class || '').split(/\s+/).includes(rule.photoClass.replace(/^\./, '')) && src(a)) c.push([src(a), 130]);
    }
  }
  for (const u of jsonLdImages(h)) c.push([u, 108]);
  for (const k of ['og:image:secure_url', 'og:image', 'twitter:image:src', 'twitter:image']) { const v = meta(h, k); if (v) c.push([v, 100]); }
  const scope = (h.match(/<article\b[\s\S]*?<\/article>/i) || h.match(/<main\b[\s\S]*?<\/main>/i) || [h])[0];
  for (const t of scope.match(/<img\b[^>]*>/gi) || []) {
    const a = attrs(t), u = src(a);
    if (!u || /^data:/i.test(u)) continue;
    const w = +(a.width || 0), ht = +(a.height || 0);
    if ((w && w < 300) || (ht && ht < 180)) continue;
    let sc = 60;
    if (w >= 600 || ht >= 350) sc += 45;
    if (/hero|lead|featured|article|main|cover/i.test(t)) sc += 20;
    c.push([u, sc]);
  }
  const seen = new Set(), out = [];
  for (const [u, sc] of c) {
    const abs1 = abs(dec(u), pageUrl);
    if (!/^https?:\/\//i.test(abs1)) continue;
    const full = upgradeImageUrl(abs1);
    if (seen.has(full)) continue;
    seen.add(full);
    out.push([full, sc - (BAD_IMG.test(full) ? 55 : 0)]);
    if (full !== abs1 && !seen.has(abs1)) { seen.add(abs1); out.push([abs1, sc - 5 - (BAD_IMG.test(abs1) ? 55 : 0)]); }   // original as fallback if the upgraded one 404s
  }
  return out.sort((x, y) => y[1] - x[1]).map(x => x[0]).slice(0, 6);
}

function parsePage(h, pageUrl, linkHeader, b = {}, rule = {}) {
  const raw = meta(h, 'og:title', 'twitter:title') || dec((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  let title = raw;
  if (b.cleanTitle !== false && title) {
    const site = meta(h, 'og:site_name');
    if (site) {
      const esc = site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      title = title.replace(new RegExp(`\\s*[|–—:-]\\s*${esc}\\s*$`, 'i'), '').trim() || title;
    } else if (!meta(h, 'og:title')) {
      const parts = title.split(/\s+[|–—]\s+/);
      if (parts.length > 1 && parts[parts.length - 1].length <= 30) title = parts.slice(0, -1).join(' | ');
    }
  }
  const metaLead = meta(h, 'og:description', 'description', 'twitter:description');
  const para = firstParagraph(h);
  const lead = cleanLead(b.leadSource === 'paragraph' ? para || metaLead : metaLead || para);
  const jsonShort = (h.match(/"(?:shortUrl|short_url|shortlink)"\s*:\s*"(https?:\\?\/\\?\/[^"]+)"/i) || [])[1];
  const images = imageCandidates(h, pageUrl, rule);
  return {
    title,
    lead,
    short: abs(headerShort(linkHeader) || linkRel(h, 'shortlink', 'shorturl'), pageUrl),
    canonical: abs(linkRel(h, 'canonical'), pageUrl),
    ogUrl: abs(meta(h, 'og:url'), pageUrl),
    jsonShort: jsonShort ? jsonShort.replace(/\\\//g, '/') : '',
    image: images[0] || '',
    images,
    card: meta(h, 'twitter:card').toLowerCase(),     // summary_large_image | summary | ''
    site: meta(h, 'og:site_name'),
  };
}

// Which link goes into the post. 'shortlink' = the shortest link the site itself provides
// (shortlink tag, og:url, canonical, short URL in its data), never longer than the link you gave.
const sameHost = (a, b) => { try { return new URL(a).host.replace(/^www\./, '') === new URL(b).host.replace(/^www\./, ''); } catch { return false; } };
const notRoot = u => { try { const x = new URL(u); return x.pathname.length > 1 || x.search.length > 1; } catch { return false; } };
function pickUrl(info, mode, original) {
  const o = norm(original), c = info.canonical ? norm(info.canonical) : '';
  if (mode === 'original') return o;
  if (mode === 'canonical') return c || o;
  const all = [];
  for (const u of [info.short, info.jsonShort]) if (u && notRoot(u)) all.push(norm(u));                          // explicit short links: any host
  for (const u of [info.ogUrl, c]) if (u && notRoot(u) && sameHost(u, o)) all.push(norm(u));                    // page's own address: same site only
  all.sort((x, y) => x.length - y.length);
  return all.length && all[0].length <= o.length ? all[0] : o;
}

// Which photo treatment a post gets. want = per-post choice or the global default.
//   attach: the article photo is uploaded with the post and shows big
//   card:   no upload; X builds its link card from the page (large or small)
// c: {mode, minWidth}
function mediaPlan(it, c = {}) {
  if (it.files && it.files.length) return { mode: 'files' };
  if (it.manual) return { mode: 'card' };
  const info = it.info || {}, want = it.media || c.mode || 'attach';
  if (want !== 'attach') return { mode: 'card' };
  if (!info.image) return { mode: 'card', why: 'no photo found in the article' };
  if (info.iw && info.iw < (c.minWidth || 0)) return { mode: 'card', why: 'the photo is only ' + info.iw + 'px wide' };
  return { mode: 'attach' };
}



// ---------- what an error means ----------
// Each entry: rx matches the raw message; what / why / fix explain it in plain words.
const ERR_GUIDE = [
  { rx: /no-button/i, title: 'no-button',
    what: "The extension opened X's compose window but X's blue \"Post\" button never became clickable (or never appeared) within 40 seconds, so nothing was posted.",
    why: "Most common causes: (1) the X tab ran in the background and Chrome throttled it, so X's page did not finish loading; (2) x.com showed a pop-up, cookie banner, \"unusual activity\" check or account chooser on top of the composer; (3) the post is over X's limit or empty, so X keeps the button disabled (the detail after \"no-button\" says which); (4) a photo was still uploading; (5) X changed its page, so the button can no longer be found; (6) the page was slow or blocked (VPN / filter).",
    fix: "The extension now retries once automatically with the X tab in front. If it still fails: open x.com yourself in this Chrome, make sure you are logged in and no pop-up is showing, check \"Open the X tab in front\" in Publishing, then press Retry. If it keeps failing, switch Publishing to the X API or a webhook, which do not depend on X's web page." },
  { rx: /logged-out/i, title: 'logged-out', what: "x.com asked for a login, so the post could not be sent.", why: "You are logged out of X in this Chrome profile, or X is asking you to verify your account.", fix: "Open x.com in this Chrome, log in, then turn Auto-post back on and press Retry." },
  { rx: /unconfirmed/i, title: 'unconfirmed', what: "The Post button was clicked but the extension could not see X confirm it.", why: "Most often X did post it, but the page kept the compose box open, so the check could not tell. Less often X refused it (duplicate text, rate limit, a pop-up).", fix: "Check your X profile first. If the post is there, remove this item here; if not, press Retry. Version 1.8.2 confirms by checking that the compose box emptied, which works in any X language." },
  { rx: /inpage-typefail|inpage-nocompose|inpage-busy/i, title: "open X tab problem", what: "The extension could not type into X's compose pop-up in the tab you have open.", why: "X changed its page, the compose pop-up did not open, or you were already writing something there.", fix: "Close any open compose box in that X tab and retry, or untick “Post inside the x.com tab I already have open” in Publishing to use a new tab instead." },
  { rx: /not-attached|no-file-input/i, title: 'photo not attached', what: "The photo or video could not be put into X's composer.", why: "X changed its upload box, the file is too large or an unsupported type, or the page was slow.", fix: "Set \"If the photo can't be attached\" to \"Post anyway\" (Post builder), or use the X API method which uploads photos directly." },
  { rx: /duplicate content/i, title: 'duplicate post', what: "X refused the post because you already posted exactly the same text.", why: "X does not allow two identical posts close together.", fix: "Edit the text a little (for example add an ending text) and retry." },
  { rx: /token refresh failed|access token missing|expired token/i, title: 'X token problem', what: "The X API token is missing, expired or wrong.", why: "Access tokens expire after about 2 hours unless a refresh token and client ID are saved too.", fix: "In Publishing add the refresh token and client ID (or paste a new access token), or put them in the .env file, then press \"Save & verify token\"." },
  { rx: /CreditsDepleted|\b402\b/i, title: 'X API credits', what: "X refused because your API plan has no credits or does not allow posting.", why: "Posting through the X API needs a plan with write access and credits.", fix: "Check your plan in the X developer portal, or use the Browser method." },
  { rx: /photo upload|media failed|photo failed|video (start|upload|finish)|could not process the video|Photo skipped|not an image|photo HTTP|is missing, add it again/i, title: 'photo / video problem', what: "The photo or video for this post could not be downloaded or uploaded.", why: "The site blocks image downloads, the link is dead, the file is not a real image, or X rejected it (size / format / missing media.write scope).", fix: "Open the card and click Edit to give another photo link, or choose \"Link card only\". For X API make sure the token has the media.write scope." },
  { rx: /interrupted/i, title: 'interrupted', what: "The post was in progress when Chrome or the extension stopped.", why: "Chrome was closed, the computer slept, or the extension was reloaded while posting.", fix: "Check X to see whether it went out, then press Retry only if it did not." },
  { rx: /Failed to fetch|NetworkError|Load failed|net::ERR/i, title: 'Failed to fetch', what: "The browser could not reach the website at all. No answer came back, not even an error page.", why: "No internet; a VPN, proxy, firewall or national filter blocking that site (or blocking all sites except through the VPN); the site is down; a typo in the link; a security certificate problem; or the site blocks automated requests.", fix: "Open the same link in a normal Chrome tab. If it does not open there either, the cause is your connection or VPN: fix that and retry. If it opens normally, turn on \"Read like a browser\" for that section (Feeds tab, Sites section), or add the link again later." },
  { rx: /timeout|timed out|aborted/i, title: 'timeout', what: "The site did not answer within 20 seconds, so the extension gave up.", why: "Slow site, slow VPN or connection, or the site is overloaded.", fix: "Retry in a few minutes. If it is always slow, add fewer links at once." },
  { rx: /HTTP 401|HTTP 403|\b403\b|forbidden|\b401\b|unauthorized/i, title: 'refused (401 / 403)', what: "The server understood the request but refused it.", why: "For article sites: they block automated visitors or need a login or a particular country. For the X API: the token lacks permission (scopes) or the app has no write access. For AI providers: wrong API key.", fix: "Sites: turn on \"Read like a browser\" for that section. X API: re-create the token with tweet.write, users.read, offline.access, media.write. AI: check the key in .env or in the AI Writer tab." },
  { rx: /HTTP 404|HTTP 410|\b404\b/i, title: 'not found (404)', what: "The page does not exist at that address.", why: "The article was removed or the link is wrong or cut off.", fix: "Open the link in a tab to check, then add the correct one." },
  { rx: /HTTP 429|\b429\b|too many requests|rate limit/i, title: 'too many requests (429)', what: "The server says you are sending too many requests.", why: "A free AI plan, X, or the news site limits how often you may ask.", fix: "Wait a few minutes (X can need up to 15), lower \"New per check\", or raise the time between checks." },
  { rx: /HTTP 5\d\d|\b50[0-9]\b/i, title: 'server error (5xx)', what: "The other side had an error; it is not a problem on your computer.", why: "The site or API is overloaded or down for a moment.", fix: "Retry later." },
  { rx: /empty reply|AI \w+ failed|set the model|set the URL|no provider enabled/i, title: 'AI writer', what: "The AI provider did not give back a usable post, so the normal builder text was used instead.", why: "Wrong or missing API key, model name wrong, free limit reached, or no provider is enabled.", fix: "AI Writer tab → press \"Save & test\" to see the exact reason. Keys can live in the .env file." },
  { rx: /set the webhook URL|webhook/i, title: 'webhook', what: "The webhook URL is empty or answered with an error.", why: "URL not set, wrong body format, or the service rejected the request.", fix: "Publishing → webhook: check the URL and press \"Save & send test\"." },
  { rx: /Too close to another post|already has \d+ posts/i, title: 'spacing rule', what: "The time you chose breaks your own spacing rules (minimum gap or maximum posts per hour).", why: "the Security tab setss the minimum minutes between posts and the maximum per hour.", fix: "Pick another time, or use ⚡ Post anyway which ignores the spacing rules." },
  { rx: /Over \d+ characters|too long/i, title: 'too long', what: "The text is longer than the limit.", why: "X counts every link as 23 characters and some symbols as 2.", fix: "Shorten it, or raise Max length in Post builder if your account allows longer posts." },
  { rx: /Extension context invalidated|Receiving end does not exist|Could not establish connection/i, title: 'extension reloaded', what: "This page lost contact with the extension.", why: "The extension was reloaded or updated while this page stayed open.", fix: "Refresh the page (F5)." },
  { rx: /Cannot read properties|is not defined|is not a function|SyntaxError|Unexpected token/i, title: 'program error', what: "An unexpected problem inside the extension or the page it read.", why: "The page had an unusual layout the extension did not expect.", fix: "Retry. If it repeats for one site, tell the developer which link it was." },
];
function explainError(msg) { const s = String(msg || ''); return ERR_GUIDE.find(e => e.rx.test(s)) || null; }
const explainText = msg => { const e = explainError(msg); return e ? 'What it means: ' + e.what + '\nWhy: ' + e.why + '\nWhat to do: ' + e.fix : ''; };

// ---------- readable results for "Pull" and "Test" ----------
const WHY = { known: 'already queued or posted', queued: 'already in the queue', posted: 'already posted', removed: 'you removed it earlier', avoided: 'it contains a word or phrase you told it to avoid', full: 'the queue is full (raise "Max items waiting" in Schedule & Safety)', fetch: "couldn't open the article", notitle: 'no headline found', section: 'looked like a section page', xaccount: 'that is an x.com account link. Paste it in the Feeds box to follow the account', xerr: "couldn't read the x.com post", time: 'stopped to stay within the time limit', other: 'skipped' };
// What the section page looked like and what to try
function siteHints(d, found) {
  if (!d) return '';
  const rs = d.reasons || {};
  if (d.status && d.status >= 400) return 'The site refused the request (HTTP ' + d.status + '). Turn on "Read like a browser" for this section.';
  if (!found && d.anchors < 5 && !d.rendered && !d.feedGiven) return 'The page has almost no links in its HTML, so its articles are probably loaded by JavaScript. Turn on "Read like a browser" for this section.';
  if (!found && d.anchors >= 5) {
    const top = Object.entries(rs).sort((a, b) => b[1] - a[1])[0];
    const txt = { othersection: 'belong to other sections', subsection: 'look like sub-section pages (untick "Only take article links" if these are articles)', nomatch: 'do not contain your "Only links containing" text', tag: 'are tag or page links', offsite: 'point to other websites' };
    const alt = d.alt && d.alt.length ? ' Links that looked like articles but sit in another path, e.g. ' + d.alt.slice(0, 3).join(' , ') + ' . Put their shared part (such as /news/) into "Only links containing".' : '';
    return 'The page has ' + d.anchors + ' links but none counted as articles under this section' + (top ? '; most of them ' + (txt[top[0]] || top[0]) : '') + '.' + alt;
  }
  return '';
}
const relaxNote = d => d && d.relaxed ? ' (articles are under ' + d.relaxed + ' , not the section path; set "Only links containing" to ' + d.relaxed + ' to lock this in)' : '';
function pullLine(r) {
  if (r.error) { const ex = explainError(r.error); return 'error: ' + r.error + (ex ? ' → ' + ex.what + ' ' + ex.fix : ''); }
  const why = Object.entries(r.why || {}).map(([k, v]) => v + ' ' + (WHY[k] || k)).join(', ');
  let t = 'found ' + r.found + ' article link' + (r.found === 1 ? '' : 's') + ', added ' + r.added + (r.limit ? ' (limit reached; raise "New per check")' : '') + (why ? '; skipped: ' + why : '');
  const hint = r.found ? '' : siteHints(r.diag, 0);
  const fe = r.fetchErr && explainError(r.fetchErr);
  return t + relaxNote(r.diag) + (hint ? '. ' + hint : '') + (r.fetchErr ? '\n   Why articles could not be opened: ' + r.fetchErr + (fe ? ' → ' + fe.what + ' ' + fe.fix : '') : '');
}
// result of the "add links" message -> readable text, and which links were skipped as duplicates
function addSummary(r, draft) {
  if (!r || r.error) return 'Error: ' + (r && r.error || 'no answer');
  return r.report.map(x => (x.ok ? '✓ ' : '✗ ') + x.url + (x.ok ? '' : ': ' + (WHY[x.why] || x.why) + (x.detail ? ' (' + x.detail + ')' + (explainError(x.detail) ? '\n    → ' + explainError(x.detail).what + ' ' + explainError(x.detail).fix : '') : ''))).join('\n')
    + '\n\nAdded ' + r.n + ' of ' + r.report.length + (r.n ? ' as ' + (draft ? 'drafts, ready for you to approve.' : 'posts.') : '.');
}
const dupeUrls = r => ((r && r.report) || []).filter(x => !x.ok && (x.why === 'queued' || x.why === 'posted' || x.why === 'known')).map(x => x.url);
function pullSummary(res) {
  if (!res) return '';
  if (res.error) return 'Error: ' + res.error;
  if (res.none) return 'No sections to read yet. Open the Feeds tab (Sites section), add a section link, press "Save settings", then pull again.';
  return (res.report || []).map(r => (r.error || (!r.added && r.found === 0) ? '✗ ' : '✓ ') + r.url + ': ' + pullLine(r)).join('\n') + '\nTotal added: ' + res.n;
}

// ---------- building the post text ----------
// b: {layout, maxLen, dateline: always|long|never, fitMode: title|lead, leadOverflow: trim|nolink}   p: {title, lead, url, suffix}
// Order of attempts (first that fits X's limit wins):
//   1. title + lead      2. title + lead without dateline
//   fitMode 'title' (default): 3. lead cut at a sentence / word, with …  (headline kept)  4. lead only  5. lead cut
//   fitMode 'lead': the lead is never cut while it can fit. The headline is dropped FIRST (link kept), then the dateline.
//      Only if the lead + link still can't fit: leadOverflow 'trim' cuts the lead, 'nolink' drops the link instead.
// the first "skip the article" phrase found in the headline or lead ('' = none)
const avoidHit = (b, ...texts) => {
  const hay = texts.join(' \n ').toLowerCase();
  const h = (b.avoid || []).find(a => a && a.t && a.mode === 'skip' && hay.includes(String(a.t).trim().toLowerCase()));
  return h ? h.t : '';
};
function build(b, p) {
  const max = +b.maxLen || 280;
  let L = b.layout || '{title}\n\n{lead}\n\n{url}';
  if (p.suffix && !L.includes('{suffix}')) L += '\n{suffix}';
  // words / phrases you want in every post (start, just before the link, or end)
  for (const u of (b.use || []).filter(u => u && u.t)) {
    const t = String(u.t).trim();
    if (!t) continue;
    if (u.at === 'start') L = t + '\n' + L;
    else if (u.at === 'beforeurl' && L.includes('{url}')) L = L.replace('{url}', () => t + '\n{url}');
    else L += '\n' + t;
  }
  const R = (t, l, noUrl) => L
    .replace(/\{(title|lead|url|suffix)\}/g, (_, k) => ({ title: t, lead: l, url: noUrl ? '' : p.url, suffix: p.suffix || '' })[k])
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const fits = s => len(s) <= max;

  // words / phrases to keep out of the post text
  const rm = (b.avoid || []).filter(a => a && a.t && a.mode !== 'skip').map(a => new RegExp(String(a.t).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'));
  const scrub = s => rm.reduce((t, r) => t.replace(r, ''), s || '').replace(/\(\s*\)|\[\s*\]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s:;,|·•–—-]+/, '').trim();
  const title = scrub(p.title);
  let raw = scrub(p.lead);
  if (raw && title && raw.toLowerCase() === title.toLowerCase()) raw = '';
  const clean = stripDateline(raw, p.datelineRx);
  const mode = b.dateline || 'long';
  const first = mode === 'always' ? clean : raw;     // used for the first attempt
  const stripped = mode === 'never' ? raw : clean;   // used once the post is too long

  // Cuts `base` as little as possible (at a sentence end, else a word, with …) so mk(cut) still fits.
  const trimFit = (base, mk) => {
    let cut = '';
    for (const ch of base) { if (!fits(mk(cut + ch + '…'))) break; cut += ch; }
    if (cut.length < base.length) {
      const sent = [...cut.matchAll(/[.!?؟。]["”’)]?(?=\s|$)/g)].pop();
      if (sent && sent.index + sent[0].length >= cut.length * 0.6) {
        cut = cut.slice(0, sent.index + sent[0].length);
      } else {
        const sp = cut.lastIndexOf(' ');
        if (sp >= cut.length * 0.6) cut = cut.slice(0, sp);
        cut = cut.replace(/[\s,;:–—-]+$/, '') + '…';
      }
    }
    return cut;
  };

  const tries = [];
  if (title && first) tries.push(['title + lead', R(title, first)]);
  if (title && stripped && stripped !== first) tries.push(['title + lead (dateline removed)', R(title, stripped)]);
  const hit = tries.find(([, s]) => fits(s));
  if (hit) return { text: hit[1], how: hit[0] };

  // Lead-first mode: keep the whole lead, give up the headline (the link stays), then the dateline.
  if (b.fitMode === 'lead' && (first || stripped)) {
    for (const [how, l, noUrl] of [['lead only', first, 0], ['lead only (dateline removed)', stripped, 0], ['lead + suffix, no link', stripped, 1]]) {
      if (!l || (how === 'lead only (dateline removed)' && l === first)) continue;
      if (noUrl && b.leadOverflow !== 'nolink') continue;
      const s = R('', l, noUrl);
      if (fits(s)) return { text: s, how: noUrl ? 'lead only, link dropped' : how };
    }
    // The lead cannot fit whole: cut it (link kept), keeping the link inside the limit.
    const mk = x => R('', x);
    return { text: mk(trimFit(stripped || first, mk)), how: 'lead trimmed' };
  }

  // Too long. The headline is the most important part, so it is kept: shorten the LEAD to what is left.
  // Only when hardly any room is left for a lead (under ~40 characters) is the headline given up for the lead alone.
  if (title && stripped) {
    const cut = trimFit(stripped, x => R(title, x));
    if (fits(R(title, cut)) && (cut.length >= Math.min(40, stripped.length) || !fits(R('', stripped)))) {
      if (cut.length >= Math.min(40, stripped.length)) return { text: R(title, cut), how: 'title + lead trimmed' };
    }
  }
  if (stripped) {
    const only = R('', stripped);
    if (fits(only)) return { text: only, how: 'lead only' };
  }
  if (!raw) {
    const t = R(title, '');
    if (fits(t)) return { text: t, how: 'title only' };
  }
  const base = stripped || title, mk = x => (stripped ? R('', x) : R(x, ''));
  return { text: mk(trimFit(base, mk)), how: stripped ? 'lead trimmed' : 'title trimmed' };
}

if (typeof module !== 'undefined') module.exports = { overflowAt, avoidHit, addSummary, dupeUrls, explainError, explainText, ERR_GUIDE, W, len, dec, meta, linkRel, norm, stripDateline, parsePage, pickUrl, build, firstParagraph, mediaPlan, imageCandidates, upgradeImageUrl, abs, pullLine, pullSummary, siteHints, relaxNote };
