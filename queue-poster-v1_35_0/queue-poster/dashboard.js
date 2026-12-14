document.getElementById('nqpcss').textContent = NQP.CSS;
document.getElementById('skincss').textContent = NQP_SKIN.CSS;
// Skin: colours, text size and corners for the whole page. The last skin is cached so the next open has no flash.
function applySkin(c) {
  NQP_SKIN.apply(document.documentElement, c.look);
  if (!document.getElementById('skincss')) { const st = document.createElement('style'); st.id = 'skincss'; st.textContent = NQP_SKIN.CSS; document.head.appendChild(st); }
  try { localStorage.setItem('nqp-skin', document.documentElement.getAttribute('style') || ''); } catch {}
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => CFG && applySkin(CFG));
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const getp = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const setp = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => a = a[k] ??= {}); a[ks.at(-1)] = v; };
const tv = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

let CFG = null, filled = false, filledOnce = false;

// ---------- talking to the background worker ----------
const send = async m => {
  let r;
  try { r = await chrome.runtime.sendMessage(m); } catch (e) { alert(e.message); return null; }
  if (r && r.error) alert(r.error + (explainText(r.error) ? '\n\n' + explainText(r.error) : ''));
  render(true);
  return r;
};
const ask = async m => {            // like send, but no re-render, and returns {error}
  try { return await chrome.runtime.sendMessage(m); } catch (e) { return { error: e.message }; }
};

// ---------- settings fields (data-c="a.b.c") ----------
const fillFields = (c, onlyClean) => $$('[data-c]').forEach(e => {
  if (onlyClean && (e.dataset.dirty || e === document.activeElement)) return;   // never wipe what you are typing / have changed and not saved
  const v = getp(c, e.dataset.c);
  if (e.type === 'checkbox') e.checked = !!v; else e.value = v ?? '';
});
// A field you changed is "dirty" until you press Save. Other windows (panel, Start server, right-click menu) can change the
// settings meanwhile; clean fields follow them, so a later Save can no longer overwrite those changes with stale values.
for (const ev of ['input', 'change']) document.addEventListener(ev, e => { if (e.target.matches?.('[data-c]')) e.target.dataset.dirty = '1'; });
const readFields = c => $$('[data-c]').forEach(e => {
  let v;
  if (e.type === 'checkbox') v = e.checked;
  else if (e.type === 'number') v = e.value === '' ? getp(c, e.dataset.c) : +e.value;
  else v = e.value;
  setp(c, e.dataset.c, v);
});

// ---------- sites ----------
const siteRow = (s = {}) => `<div class="site">
  <div class="top"><input type="checkbox" data-k="on" ${s.on !== false ? 'checked' : ''} title="enabled">
    <input data-k="url" placeholder="Section page or feed link, e.g. https://news-site.com/en/world" value="${esc(s.url)}">
    <button data-test>Test</button><button data-rm title="remove">✕</button></div>
  <div class="g">
    <div><label>New per check</label><input data-k="max" type="number" min="1" max="100" value="${s.max || 5}"></div>
    <div><label>Pages to read</label><input data-k="pages" type="number" min="1" max="20" value="${s.pages || 1}"></div>
    <div><label>Only links containing</label><input data-k="match" placeholder="/news/, /politics/" value="${esc(s.match)}"></div>
    <div><label>Skip links containing</label><input data-k="exclude" placeholder="/video/, /photo-" value="${esc(s.exclude)}"></div>
    <div><label>Ending text</label><input data-k="suffix" placeholder="#hashtag or via @site" value="${esc(s.suffix)}"></div>
  </div>
  <details><summary>More options</summary>
    <label class="ck2"><input type="checkbox" data-k="articleOnly" ${s.articleOnly !== false ? 'checked' : ''}> Only take article links (skip sub-section pages inside this section)</label>
    <label class="ck2"><input type="checkbox" data-k="useFeed" ${s.useFeed !== false ? 'checked' : ''}> Also read the section's RSS feed when the page has one</label>
    <label class="ck2"><input type="checkbox" data-k="render" ${s.render ? 'checked' : ''}> Read like a browser (for pages that load articles with JavaScript, or have a “Load more” button)</label>
    <div class="g" style="grid-template-columns:1fr 1fr"><div><label>“Load more” presses (browser mode)</label><input data-k="loadMore" type="number" min="0" max="30" value="${s.loadMore ?? 3}"></div></div>
    <div class="g" style="grid-template-columns:1fr 1fr">
      <div><label>Main photo: image CSS class (optional)</label><input data-k="photoClass" placeholder="hero-image" value="${esc(s.photoClass)}"></div>
      <div><label>Dateline pattern to remove (regex, optional)</label><input data-k="datelineRx" placeholder="^[A-Z ]+, [A-Za-z]+ \\d+ [-–] " value="${esc(s.datelineRx)}"></div>
    </div>
  </details>
  <div class="res" data-res></div></div>`;
const rowData = r => {
  const g = k => r.querySelector(`[data-k=${k}]`);
  return {
    on: g('on').checked, url: g('url').value.trim(), match: g('match').value.trim(), exclude: g('exclude').value.trim(),
    max: +g('max').value || 5, pages: +g('pages').value || 1, suffix: g('suffix').value.trim(),
    articleOnly: g('articleOnly').checked, useFeed: g('useFeed').checked, render: g('render').checked, loadMore: +g('loadMore').value || 0,
    photoClass: g('photoClass').value.trim(), datelineRx: g('datelineRx').value.trim(),
  };
};
const readSites = () => $$('#siteList .site').map(rowData).filter(s => s.url);
$('#addSite').onclick = () => { $('#siteList').insertAdjacentHTML('beforeend', siteRow()); $('#siteList .site:last-child [data-k=url]').focus(); };
$('#bulkAdd').onclick = () => {
  const u = $('#bulkSites').value.split('\n').map(x => x.trim()).filter(Boolean);
  const have = new Set(readSites().map(s => s.url));
  $$('#siteList .site').forEach(r => { if (!r.querySelector('[data-k=url]').value.trim()) r.remove(); });
  u.filter(x => !have.has(x)).forEach(x => $('#siteList').insertAdjacentHTML('beforeend', siteRow({ url: x })));
  $('#bulkSites').value = '';
};
$('#siteList').onclick = async e => {
  const row = e.target.closest('.site');
  if (!row) return;
  if (e.target.closest('[data-rm]')) return row.remove();
  if (e.target.closest('[data-test]')) {
    const out = row.querySelector('[data-res]'), site = rowData(row);
    if (!site.url) { out.textContent = 'Enter a link first.'; return; }
    out.textContent = site.render ? 'Opening the page in a background tab (this takes a while)…' : 'Reading the section…';
    const r = await ask({ type: 'testSite', site });
    if (r.error) { out.textContent = 'Error: ' + r.error + (explainText(r.error) ? '\n' + explainText(r.error) : ''); return; }
    const d = r.diag || {};
    out.textContent = 'Found ' + r.count + ' article links over ' + r.pages + ' page' + (r.pages === 1 ? '' : 's') + (r.feed ? ' (+ feed)' : '') + '.'
      + '\nPage: HTTP ' + d.status + ', ' + d.bytes + ' bytes, ' + d.anchors + ' links on it' + (d.rendered ? ' (read like a browser)' : '') + '.'
      + relaxNote(d)
      + (r.count ? '' : '\n' + (siteHints(d, 0) || 'None matched. Try “Only links containing”, or untick “Only take article links”.'))
      + (r.count ? '\n' + r.sample.join('\n') + (r.count > r.sample.length ? '\n…' : '') : '');
  }
};

// ---------- AI providers ----------
const aiCfg = () => ({
  on: $('#aiOn').checked,
  p: Object.fromEntries($$('#prov .pr').map(r => [r.dataset.id, Object.fromEntries([...r.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : i.value.trim()]))])),
});

// ---------- save ----------
async function collect() {
  const c = structuredClone(CFG);
  readFields(c);
  c.sites = readSites();
  c.ai = aiCfg();
  keepPrompt(); c.prompts = PROMPTS; c.promptId = PSEL; c.prompt = $('#prompt').value;
  c.feeds = readFeedRows();
  c.build = { ...c.build, use: readPhrases('#useList'), avoid: readPhrases('#avoidList') };
  return c;
}
async function saveAll(quiet) {
  const r = await ask({ type: 'saveCfg', cfg: await collect() });
  if (r && r.error) { alert(r.error); return false; }
  $$('[data-dirty]').forEach(e => delete e.dataset.dirty);
  if (r && r.promptsFile) promptFileNote(r.promptsFile);
  if (!quiet) { $('#saved').textContent = 'Saved ' + new Date().toLocaleTimeString(); setTimeout(() => $('#saved').textContent = '', 4000); }
  await render(true);
  return true;
}
$('#save').onclick = () => saveAll();
// ---------- export / import settings (API keys and tokens are never written to the file) ----------
const settingsJson = () => {
  const cfg = structuredClone(CFG); delete cfg.auto;
  for (const p of Object.values(cfg.ai?.p || {})) if (p) delete p.key;
  for (const k of ['accessToken', 'refreshToken', 'clientId', 'clientSecret']) if (cfg.post?.xapi) delete cfg.post.xapi[k];
  if (cfg.post?.hook) delete cfg.post.hook.headerValue;
  return JSON.stringify({ app: 'queue-poster', version: chrome.runtime.getManifest().version, exported: new Date().toISOString(), cfg }, null, 2);
};
$('#expCfg').onclick = async () => {
  if (!await saveAll(true)) return;
  const a = document.createElement('a'); a.download = 'queue-poster-settings.json';
  a.href = URL.createObjectURL(new Blob([settingsJson()], { type: 'application/json' }));
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  sfInfo('Exported to your Downloads folder as queue-poster-settings.json (no API keys inside).');
};
$('#impCfg').onclick = () => { sfInfo(''); $('#impFile').click(); };
// Inline yes / no (browser pop-up questions can be blocked, which looked like "nothing happens")
const sfAsk = q => new Promise(res => {
  const el = $('#sfInfo'); el.innerHTML = '';
  const t = document.createElement('span'); t.textContent = q + ' ';
  const y = document.createElement('button'), n = document.createElement('button');
  y.textContent = 'Yes, replace'; y.className = 'primary'; n.textContent = 'Cancel';
  y.onclick = () => { el.textContent = ''; res(true); }; n.onclick = () => { el.textContent = ''; res(false); };
  el.append(t, y, ' ', n);
});
async function importFromText(text) {
  sfInfo('Reading the file…');
  let j; try { j = JSON.parse(text); } catch { return sfInfo('This file could not be read. Choose a settings file made by Export settings.'); }
  if (!j || j.app !== 'queue-poster' || !j.cfg) return sfInfo('This is not a Queue Poster settings file.');
  if (!await sfAsk('Replace your current settings with the ones in this file? (API keys, queue and history are kept; Auto-post stays as it is now.)')) return sfInfo('Import cancelled.');
  sfInfo('Importing…');
  const r = await ask({ type: 'importCfg', cfg: j.cfg });
  if (r?.error) return sfInfo('Import failed: ' + r.error);
  location.reload();
}
$('#impFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFromText(await f.text()); };

const sfInfo = t => { $('#sfInfo').textContent = t; };

// ---------- on/off checks that open and close the settings under them ----------
function syncBoxes() {
  const pairs = [['[data-c="keeper.on"]', '#keeperBox'], ['#aiOn', '#aiArt']];     // the AI box stays (the AI button on your own posts needs it); the article-only settings follow the switch
  for (const [t, b] of pairs) { const cb = $(t), box = $(b); if (cb && box) box.hidden = !cb.checked; }
}
document.addEventListener('change', e => { if (e.target.matches('[data-c="keeper.on"], #aiOn')) syncBoxes(); });

// ---------- rendering ----------
async function render(force) {
  const s = await ask({ type: 'state' }), c = s && s.cfg;
  if (!s || s.error || !s.cfg) return;
  c.media.count = c.media.count > 1 ? 4 : 1;   // older versions allowed 2 or 3
  CFG = c; STATE = s;
  applySkin(c); drawLooks();
  $('#auto').checked = c.auto;
  $('#st').textContent = (s.fails >= c.failLimit ? 'paused after failures · ' : '') + 'via ' + c.post.method + ' · posted ' + s.hist.filter(x => x.at).length;
  { const q = s.q || [], n = st => q.filter(x => x.status === st).length, now = Date.now();
    const nx = q.filter(x => x.status === 'ready' && x.time).map(x => x.time).sort((a, b) => a - b)[0];
    const mins = nx ? Math.max(0, Math.round((nx - now) / 6e4)) : null;
    const parts = [[n('ready'), 'ready', 'ok'], [n('draft'), 'draft' + (n('draft') === 1 ? '' : 's'), 'wait'], [n('failed'), 'failed', 'bad']].filter(x => x[0]).map(x => `<span class="chip ${x[2]}"><i></i>${x[0]} ${x[1]}</span>`);
    if (mins != null) parts.push(`<span class="chip nx">next post ${mins < 1 ? 'now' : mins < 60 ? 'in ' + mins + ' min' : 'at ' + new Date(nx).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`);
    $('#sum').innerHTML = parts.join('') || '<span class="chip nx">Queue is empty</span>'; }

  if (!filled) {
    filled = true;
    fillFields(c);
    $('#siteList').innerHTML = (c.sites.length ? c.sites : [{}]).map(siteRow).join('');
    $('#aiOn').checked = c.ai.on;
    syncBoxes();
    initPrompts(c);
    FEEDS = (c.feeds || []).map(normFeed); feedFilled = true;
    $('#prov').innerHTML = Object.entries(PRESETS).map(([id, p]) => {
      const v = c.ai.p[id] || {};
      return `<div class="pr" data-id="${id}"><label class="ck"><input type="checkbox" data-k="on" ${v.on ? 'checked' : ''}> <span><b>${p.n}</b><br><small>${p.note}</small></span></label><input data-k="key" type="password" placeholder="${(s.envNames || []).includes(p.env) ? 'key found in .env (leave empty)' : 'API key' + (p.nokey ? ' (not needed)' : '')}" value="${esc(v.key)}"><input data-k="model" placeholder="${esc(p.model || 'model')}" value="${esc(v.model)}"><input data-k="url" placeholder="${esc(p.url || 'base URL')}" value="${esc(v.url)}"></div>`;
    }).join('');
    showMethod();
    $('#useList').innerHTML = (c.build.use || []).map(phRow).join('');
    $('#avoidList').innerHTML = (c.build.avoid || []).map(avRow).join('');
    if (!$$('#postBoxes .pbox').length) { addBox(); addBox(); addBox(); }
  }
  if (filledOnce) { fillFields(c, true); syncBoxes(); showMethod(); } filledOnce = true;
  const names = s.envNames || [], envKeys = Object.values(PRESETS).map(p => p.env).filter(Boolean);
  $$('[data-env]').forEach(e => e.innerHTML = names.length
    ? '.env found. Keys read from it: <b>' + names.filter(n => /KEY|TOKEN|SECRET|URL|ID/.test(n)).map(esc).join(', ') + '</b>'
    : '.env: no keys found (file missing or empty). Known names: ' + envKeys.concat(['X_ACCESS_TOKEN', 'X_REFRESH_TOKEN', 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'WEBHOOK_URL']).join(', '));
  renderFeeds(s);
  $('#dupInfo').textContent = s.hist.filter(x => !x.at).length + ' removed · ' + s.hist.filter(x => x.at).length + ' posted remembered';

  $('#logs').innerHTML = '<p class="row"><button id="clearLog" class="danger">Clear log</button><small>Click “what does this mean?” next to an error to read it in plain words.</small></p><div class="lg">'
    + (s.log.map(l => { const ex = explainError(l.m); return `<div><small>${new Date(l.t).toLocaleString()}</small> ${esc(l.m)}` + (ex ? ` <details><summary>what does this mean?</summary><div class="ex"><b>What it means:</b> ${esc(ex.what)}\n<b>Why:</b> ${esc(ex.why)}\n<b>What to do:</b> ${esc(ex.fix)}</div></details>` : '') + '</div>'; }).join('') || '<p><small>Nothing logged yet.</small></p>')
    + '</div><details class="gfold" data-fk="guide"' + (foldGet('guide', 'guide', false) ? ' open' : '') + '><summary>Error guide</summary><div class="guide">' + ERR_GUIDE.map(e => `<details><summary>${esc(e.title)}</summary><p><b>What it means:</b> ${esc(e.what)}</p><p><b>Why:</b> ${esc(e.why)}</p><p><b>What to do:</b> ${esc(e.fix)}</p></details>`).join('') + '</div></details>';

  const a = document.activeElement;
  if (!force && a && $('#list').contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) return;   // don't wipe what you are typing
  $('#list').setAttribute('style', NQP.themeVars(NQP.pvTheme(c.profile.theme)));
  $('#list').innerHTML = NQP.list(s.q, ctx());
}

// The Auto-post checkbox in the header: it used to have no handler at all, so it never saved.
$('#auto').onchange = async e => {
  const on = e.target.checked, r = await ask({ type: 'saveCfg', cfg: { auto: on } });
  if (r && r.error) { alert(r.error); e.target.checked = !on; }
  render(true);
};

// ---------- Looks ----------
// Short names on the buttons (so every cell can be a neat golden rectangle); the full name and what it does show on hover.
const SHORT = { 'Automatic': 'Auto', 'Words only': 'Words', 'Icons only': 'Icons', 'Caption below': 'Below', 'Caption beside': 'Beside', 'Same as text': 'Text', 'Accent colour': 'Accent', 'Browser (old)': 'Native', 'Rounded box': 'Box', 'Follow X': 'As X', 'Use my look': 'Mine', 'Very round': 'Pill', 'Rounded': 'Round', 'Match theme': 'Match', 'Day & night': 'Day/night' };
const SDESC = { 'Automatic': 'Picks the best choice for you', 'Words only': 'Buttons show words, never icons', 'Icons only': 'Buttons show icons; the name shows when you point at one', 'Caption below': 'Icon with a short caption under it', 'Caption beside': 'Icon with a short caption next to it', 'Same as text': 'Icons take the text colour', 'Accent colour': 'Icons take the accent colour', 'Browser (old)': 'The browser’s own tick-boxes', 'Rounded box': 'Square tick-boxes with soft corners', 'Follow X': 'The panel matches X’s own light / dim / dark colours', 'Use my look': 'The panel uses the colours of your look', 'Very round': 'Fully rounded, pill-shaped corners', 'Rounded': 'Softly rounded corners', 'Match theme': 'Post previews follow your theme', 'Day & night': 'Changes look by the time of day' };
const segHtml = (list, cur) => list.map(([v, name]) => `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}" data-tip="${esc(name)}"${SDESC[name] ? ` data-tipd="${esc(SDESC[name])}"` : ''}>${esc(SHORT[name] || name)}</button>`).join('');
function drawLooks() {
  if (!CFG) return;
  const L = NQP_SKIN.clean(CFG.look), sb = $('#skinBar'), key = L.skin + L.custom;
  if (sb && sb.dataset.cur !== key) {                              // the colour bar (not redrawn while the colour picker is being dragged)
    if (!(document.activeElement && sb.contains(document.activeElement) && L.skin === 'custom' && sb.dataset.cur)) {
      sb.dataset.cur = key; sb.innerHTML = '';
      sb.appendChild(NQP_SKIN.bar(L, (id, hex) => setLook(hex ? { skin: 'custom', custom: hex } : { skin: id })));
    } else sb.dataset.cur = key;
  }
  $('#lkIcons').innerHTML = segHtml(NQP_SKIN.ICONS.map(x => [x[0], x[1]]), L.icons);
  $('#lkIbtn').innerHTML = segHtml(NQP_SKIN.IBTN, L.ibtn);
  $('#lkIstroke').innerHTML = segHtml(NQP_SKIN.ISTROKE.map(x => [x[0], x[1]]), L.istroke);
  $('#lkIcolor').innerHTML = segHtml(NQP_SKIN.ICOLOR, L.icolor);
  $('#lkCheck').innerHTML = segHtml(NQP_SKIN.CHECKS, L.check);
  $('#lkSb').innerHTML = segHtml(NQP_SKIN.SIDEBAR, L.sb);
  drawModels(L);
  drawLayouts(L);
  drawTabs(L);
  $('#lkBsize').innerHTML = segHtml(NQP_SKIN.BSIZES.map(x => [x[0], x[1]]), L.bsize);
  $('#lkTabsize').innerHTML = segHtml(NQP_SKIN.TABSIZES.map(x => [x[0], x[1]]), L.tabsize);
  $('#lkTbsize').innerHTML = segHtml(NQP_SKIN.TBSIZES.map(x => [x[0], x[1]]), L.tbsize);
  const hv = (id, list, hidden, key) => { const el = $(id); if (el.contains(document.activeElement)) return; el.innerHTML = list.map(([k, n]) => `<label data-tip="${esc(n)}" data-tipd="Tick to show it, untick to hide it"><input type="checkbox" data-hv="${key}" value="${k}"${hidden.includes(k) ? '' : ' checked'}> ${esc(n)}</label>`).join(''); };
  hv('#hvTabs', NQP_SKIN.TABS, L.hideTabs, 'hideTabs'); hv('#hvPop', NQP_SKIN.TOOLS, L.hidePop, 'hidePop'); hv('#hvSide', NQP_SKIN.SIDE_TOOLS, L.hideSide, 'hideSide');
  $('#lkButtons').innerHTML = segHtml(NQP_SKIN.BUTTONS, L.buttons);
  $('#lkFont').innerHTML = segHtml(NQP_SKIN.FONTS.map(x => [x[0], x[1]]), L.font);
  const chip = (t, on) => { const pl = NQP_SKIN.palette(t.look.skin, t.look.mode || 'dark', t.look.surface || 'classic', t.look.custom || '', t.look).raw;
    return `<button type="button" class="theme ${on ? 'on' : ''}" data-th="${esc(t.id)}" style="--tb:${pl.bg};--tc:${pl.card};--ta:${pl.acc};--tt:${pl.tx}"><i><b></b><b></b></i>${esc(t.name)}</button>`; };
  const isOn = t => Object.keys(t.look).every(k => L[k] === t.look[k]);
  $('#lkOld').innerHTML = NQP_SKIN.OLD.map(t => chip(t, isOn(t))).join('');
  $('#lkThemes').innerHTML = NQP_SKIN.PRESETS.map(t => chip(t, isOn(t) && L.surface !== 'custom')).join('')
    + (() => { const cr = NQP_SKIN.customRaw(L), acc = NQP_SKIN.palette(L.skin, 'dark', 'classic', L.custom).raw.acc;
      return `<button type="button" class="theme ${L.surface === 'custom' ? 'on' : ''}" data-th="custom" style="--tb:${cr.bg};--tc:${cr.card};--ta:${acc};--tt:${cr.tx}"><i><b></b><b></b></i>Custom</button>`; })();
  drawCustom(L);
  $('#lkSurface').innerHTML = segHtml(NQP_SKIN.SURFACES, L.surface);
  $('#lkDepth').innerHTML = segHtml(NQP_SKIN.DEPTH, L.depth);
  $('#lkMode').innerHTML = segHtml(NQP_SKIN.MODES, L.mode);
  $('#lkSize').innerHTML = segHtml(NQP_SKIN.SIZES.map(x => [x[0], x[1]]), L.size);
  $('#lkCorners').innerHTML = segHtml(NQP_SKIN.CORNERS.map(x => [x[0], x[1]]), L.corners);
  $('#lkDensity').innerHTML = segHtml(NQP_SKIN.DENSITY, L.density);
  $('#lkPreview').innerHTML = segHtml(NQP_SKIN.PREVIEW, NQP.pvTheme(CFG.profile.theme));
}
// The Custom theme: every colour is yours. Accent, page, cards, text and the shadow colour.
const CUSTOM_FIELDS = [['custom', 'Accent'], ['cbg', 'Page'], ['ccard', 'Cards'], ['ctx', 'Text'], ['csh', 'Shadow']];
function drawCustom(L) {
  const box = $('#lkCustom'); if (!box) return;
  box.hidden = L.surface !== 'custom';
  if (box.hidden || box.contains(document.activeElement)) return;   // not while a colour is being picked
  const cr = NQP_SKIN.customRaw(L), cur = { custom: L.custom, cbg: cr.bg, ccard: cr.card, ctx: cr.tx, csh: L.csh || '#000000' };
  box.innerHTML = CUSTOM_FIELDS.map(([k, n]) => `<div class="tile" data-tip="${n} colour" data-tipd="${k === 'csh' ? 'The colour of the shadows under cards and boxes. Turn Shadows on (Soft or Deep) to see it.' : 'Pick any colour for the ' + n.toLowerCase() + '.'}"><label>${n}</label><span class="cc"><code>${cur[k].toUpperCase()}</code><input type="color" data-ck="${k}" value="${cur[k].toLowerCase()}"></span></div>`).join('')
    + '<div class="tile"><button id="lkCustomReset" data-tip="Reset colours" data-tipd="Work the page, card, text and shadow colours out from the accent again.">Reset colours</button></div>';
}
$('#lkCustom').addEventListener('input', e => { const i = e.target.closest('[data-ck]'); if (!i) return; i.previousElementSibling.textContent = i.value.toUpperCase(); setLook({ [i.dataset.ck]: i.value }); });
$('#lkCustom').addEventListener('click', e => { if (e.target.closest('#lkCustomReset')) { $('#lkCustom').innerHTML = ''; setLook({ cbg: '', ccard: '', ctx: '', csh: '' }); } });
$('#lkReset').onclick = () => setLook({ size: 'normal', icons: 'normal', bsize: 'normal', density: 'comfortable', corners: 'round' });
$('#lkResetAll').onclick = () => { const D = NQP_SKIN.core({}); setLook({ ...D, auto: NQP_SKIN.cleanAuto({}) }); };
// ----- layouts: ready-made, and the ones you make -----
// a tiny drawing of a layout: names (grey) and controls (accent) in the boxes it would use
function lyThumb(raw) {
  const c = raw.box === 'lines' ? 1 : raw.cols, left = raw.names === 'left' && c < 3, rows = c === 1 ? 4 : c === 2 ? 3 : 4, W = 92, H = 56, gx = 4, gy = 4;
  const cw = (W - gx * (c - 1)) / c, ch = (H - gy * (rows - 1)) / rows; let out = '';
  for (let r = 0; r < rows; r++) for (let k = 0; k < c; k++) {
    const x = k * (cw + gx), y = r * (ch + gy);
    if (raw.box === 'card') out += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="3" fill="none" stroke="currentColor" stroke-opacity=".35"/>`;
    if (raw.box === 'lines' && r) out += `<line x1="${x}" x2="${x + cw}" y1="${y - gy / 2}" y2="${y - gy / 2}" stroke="currentColor" stroke-opacity=".3"/>`;
    const nameW = left ? cw * .3 : cw * .5, ny = left ? y + ch / 2 - 1 : y + 3;
    out += `<rect x="${x + 3}" y="${ny}" width="${nameW}" height="2" rx="1" fill="currentColor" opacity=".55"/>`;
    const cx = left ? x + 3 + cw * .38 : x + 3, cwid = left ? cw * .58 - 3 : cw - 6, cy = left ? y + ch / 2 - 2.5 : y + ch - 8;
    out += `<rect x="${cx}" y="${cy}" width="${cwid}" height="5" rx="${raw.ctl === 'square' ? 1 : 2.5}" fill="var(--acc)" opacity="${raw.ctl === 'chips' ? .55 : .9}"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${out}</svg>`;
}
function drawLayouts(L) {
  const raw = NQP_SKIN.layoutRaw(L), pick = $('#lyPick');
  if (pick) {
    const all = [...NQP_SKIN.LAYOUTS.map(x => ({ ...x, own: false })), ...L.layouts.map(x => ({ ...x, own: true }))];
    if (L.layout === 'draft' && L.ldraft) all.push({ id: 'draft', name: 'Draft (not saved)', p: L.ldraft, own: false });
    pick.innerHTML = all.map(x => `<div class="lyw"><button type="button" class="ly ${x.id === L.layout ? 'on' : ''}" data-ly="${esc(x.id)}" data-tip="${esc(x.name)}" data-tipd="${esc(x.own ? 'Your layout' : 'Ready-made layout')}">${lyThumb(x.p)}<span>${esc(x.name)}</span></button>${x.own ? `<button type="button" class="lyx" data-lyx="${esc(x.id)}" data-tip="Delete layout" data-tipd="Removes “${esc(x.name)}” from the list">×</button>` : ''}</div>`).join('');
  }
  const ed = $('#lyEditor');
  if (ed) ed.innerHTML = NQP_SKIN.LY_KEYS.map(([k, n]) => `<div class="tile col"><label>${n}</label><div class="seg" data-lk="${k}">${segHtml(NQP_SKIN.LY_OPTS[k], raw[k])}</div></div>`).join('');
}
$('#lyPick').addEventListener('click', e => {
  const L = NQP_SKIN.clean(CFG.look), d = e.target.closest('[data-lyx]');
  if (d) return setLook({ layouts: L.layouts.filter(x => x.id !== d.dataset.lyx), ...(L.layout === d.dataset.lyx ? { layout: 'a' } : {}) });
  const b = e.target.closest('[data-ly]'); if (b) setLook({ layout: b.dataset.ly, ldraft: b.dataset.ly === 'draft' ? L.ldraft : null });
});
$('#lyEditor').addEventListener('click', e => {
  const b = e.target.closest('[data-v]'), g = b && b.closest('[data-lk]'); if (!g) return;
  const L = NQP_SKIN.clean(CFG.look), p = { ...NQP_SKIN.layoutRaw(L) }; p[g.dataset.lk] = b.dataset.v;
  setLook({ layout: 'draft', ldraft: NQP_SKIN.cleanLayoutP(p) });
});
$('#lySave').onclick = () => {
  const name = $('#lyName').value.trim(); if (!name) { $('#lyName').focus(); return; }
  const L = NQP_SKIN.clean(CFG.look), p = NQP_SKIN.cleanLayoutP(NQP_SKIN.layoutRaw(L));
  const same = L.layouts.find(v => v.name.toLowerCase() === name.toLowerCase()), id = same ? same.id : 'u' + Date.now().toString(36);
  const layouts = same ? L.layouts.map(v => v === same ? { ...v, p } : v) : [...L.layouts, { id, name, p }];
  $('#lyName').value = ''; setLook({ layouts, layout: id, ldraft: null });
};

// ----- where the tabs sit -----
const TAB_NAMES = { pos: ['Tabs', 'Where the tab buttons sit on this page.'], w: ['Side width', 'How wide the side tab column is. Slim shows icons only.'], label: ['Tab labels', 'Auto: icons and names beside each other at the side. Or choose icons only, names only, or both.'], shape: ['Tab style', 'How the tab you are on is marked: an underline or edge line, a pill, or a solid block.'], gap: ['Tab spacing', 'Space between tab buttons.'] };
function drawTabs(L) {
  const ed = $('#tabEditor'); if (!ed) return;
  ed.innerHTML = Object.keys(NQP_SKIN.TAB_OPTS).map(k => `<div class="tile col" data-tip="${esc(TAB_NAMES[k][0])}" data-tipd="${esc(TAB_NAMES[k][1])}"><label>${TAB_NAMES[k][0]}</label><div class="seg" data-tk="${k}">${segHtml(NQP_SKIN.TAB_OPTS[k], L.tabs[k])}</div></div>`).join('');
}
$('#tabEditor').addEventListener('click', e => {
  const b = e.target.closest('[data-v]'), g = b && b.closest('[data-tk]'); if (!g) return;
  setLook({ tabs: NQP_SKIN.cleanTabs({ ...NQP_SKIN.clean(CFG.look).tabs, [g.dataset.tk]: b.dataset.v }) });
});

// ----- folding groups: the open / closed state of each one is remembered -----
const FOLDKEY = ns => 'nqp-fold-' + ns;
function foldGet(ns, key, def) { try { const v = JSON.parse(localStorage.getItem(FOLDKEY(ns)) || '{}')[key]; return v === undefined ? def : v; } catch { return def; } }
function foldSet(ns, key, val) { try { const o = JSON.parse(localStorage.getItem(FOLDKEY(ns)) || '{}'); o[key] = val; localStorage.setItem(FOLDKEY(ns), JSON.stringify(o)); } catch { /* storage blocked: not remembered */ } }
function makeFold(root, headSel, ns, defOpen, withBar) {
  const heads = [...root.querySelectorAll(headSel)].filter(h => !(document.documentElement.classList.contains('embed') && h.matches('section>h2:first-child')));
  const all = [];
  heads.forEach(h => {
    const body = document.createElement('div'); body.className = 'lkbody';
    for (let n = h.nextElementSibling; n && !n.matches(headSel); n = h.nextElementSibling) body.appendChild(n);
    h.after(body); h.classList.add('fh');
    const key = h.textContent.trim(); h.setAttribute('role', 'button'); h.tabIndex = 0;
    const set = open => { h.setAttribute('aria-expanded', open); body.hidden = !open; };
    set(foldGet(ns, key, defOpen));
    const flip = () => { const open = body.hidden; set(open); foldSet(ns, key, open); };
    h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
    all.push([h, body, key]);
  });
  if (withBar && all.length) {
    const bar = document.createElement('div'); bar.className = 'lkfold';
    bar.innerHTML = '<button type="button" data-all="1" data-tip="Open all" data-tipd="Open every group on this tab">Open all</button><button type="button" data-all="0" data-tip="Close all" data-tipd="Fold up every group on this tab">Close all</button>';
    bar.onclick = e => { const b = e.target.closest('[data-all]'); if (!b) return; const open = b.dataset.all === '1'; all.forEach(([h, body, key]) => { h.setAttribute('aria-expanded', open); body.hidden = !open; foldSet(ns, key, open); }); };
    all[0][0].before(bar);
  }
}
makeFold($('#looks'), '.lkgrp', 'looks', true, true);          // Looks: open until you close them
makeFold($('#builder'), 'h2', 'builder', false, true);          // Post builder: closed until you open them
$('#logs').addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.fk) foldSet('guide', d.dataset.fk, d.open); }, true);

// ----- saved looks, and automatic looks -----
const mname = id => (NQP_SKIN.models(NQP_SKIN.clean(CFG.look).saved).find(m => m.id === id) || {}).name || '(missing look)';
function drawModels(L) {
  const now = NQP_SKIN.pick(L), box = $('#lkNow');
  box.hidden = !now;
  if (now) box.textContent = 'Automatic looks are on: showing “' + now.name + '” right now. What you change on this tab is your own look, used when Automatic looks are off (a saved look changes everything it holds).';
  $('#lkSaved').innerHTML = L.saved.length ? L.saved.map(v => `<span class="mdl"><b>${esc(v.name)}</b><button type="button" data-sv="use" data-id="${esc(v.id)}">Use</button><button type="button" data-sv="del" data-id="${esc(v.id)}" class="danger">Delete</button></span>`).join('') : '<small>Nothing saved yet. Set the look you like, type a name above and press “Save this look”.</small>';
  drawAuto(L);
}
function drawAuto(L) {
  const box = $('#lkAuto'), a = L.auto, act = document.activeElement;
  if (!box || (act && box.contains(act) && act.matches('input[type=number]'))) return;
  const all = NQP_SKIN.models(L.saved), opt = (sel) => all.map(m => `<option value="${esc(m.id)}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}${m.old ? ' (old)' : m.saved ? ' (mine)' : ''}</option>`).join('');
  const hrs = (v) => `<input type="number" min="0" max="23" step="1" value="${v}" style="width:70px">`;
  let h = `<div class="tiles"><div class="tile col"><label>Automatic looks</label><div class="seg" id="lkAutoMode">${segHtml(NQP_SKIN.AUTO_MODES, a.mode)}</div></div></div>`;
  if (a.mode === 'daynight') h += `<div class="tiles">
    <div class="tile col"><label>Day look</label><select data-ak="day">${opt(a.day)}</select></div>
    <div class="tile col"><label>Night look</label><select data-ak="night">${opt(a.night)}</select></div>
    <div class="tile col" data-tip="Day starts" data-tipd="Hour of the day (0 to 23) when the day look begins."><label>Day starts at (hour)</label>${hrs(a.dayFrom).replace('<input', '<input data-ak="dayFrom"')}</div>
    <div class="tile col" data-tip="Night starts" data-tipd="Hour of the day (0 to 23) when the night look begins."><label>Night starts at (hour)</label>${hrs(a.nightFrom).replace('<input', '<input data-ak="nightFrom"')}</div></div>`;
  if (a.mode === 'cycle') h += `<div class="tiles">
    <div class="tile col"><label>Change every</label><select data-ak="every">${NQP_SKIN.EVERY.map(([v, n]) => `<option value="${v}" ${v === a.every ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="tile col"><label>Order</label><select data-ak="order"><option value="order" ${a.order === 'order' ? 'selected' : ''}>One after another</option><option value="random" ${a.order === 'random' ? 'selected' : ''}>Random</option></select></div></div>
    <label>Looks to rotate <small>(tick the ones you want; none ticked = all built-in themes and your saved looks)</small></label>
    <div class="mpool">${all.map(m => `<label><input type="checkbox" data-pool="${esc(m.id)}" ${a.pool.includes(m.id) ? 'checked' : ''}> ${esc(m.name)}${m.old ? ' (old)' : m.saved ? ' (mine)' : ''}</label>`).join('')}</div>`;
  box.innerHTML = h;
}
const setAuto = part => setLook({ auto: { ...NQP_SKIN.clean(CFG.look).auto, ...part } });
$('#lkAuto').addEventListener('click', e => { const b = e.target.closest('#lkAutoMode [data-v]'); if (b) setAuto({ mode: b.dataset.v }); });
$('#lkAuto').addEventListener('change', e => {
  const t = e.target, k = t.dataset.ak, p = t.dataset.pool;
  if (k) return setAuto({ [k]: t.type === 'number' ? +t.value : t.value });
  if (p) { const a = NQP_SKIN.clean(CFG.look).auto, pool = new Set(a.pool); t.checked ? pool.add(p) : pool.delete(p); setAuto({ pool: [...pool] }); }
});
$('#lkSave').onclick = () => {
  const name = $('#lkSaveName').value.trim(); if (!name) { $('#lkSaveName').focus(); return; }
  const L = NQP_SKIN.clean(CFG.look), look = NQP_SKIN.core(NQP_SKIN.effective(CFG.look));
  const same = L.saved.find(v => v.name.toLowerCase() === name.toLowerCase());
  const saved = same ? L.saved.map(v => v === same ? { ...v, look } : v) : [...L.saved, { id: 'v' + Date.now().toString(36), name, look }];
  $('#lkSaveName').value = ''; setLook({ saved });
};
$('#lkSaved').addEventListener('click', e => {
  const b = e.target.closest('[data-sv]'); if (!b) return;
  const L = NQP_SKIN.clean(CFG.look), v = L.saved.find(x => x.id === b.dataset.id); if (!v) return;
  if (b.dataset.sv === 'use') return setLook({ ...v.look });
  setLook({ saved: L.saved.filter(x => x !== v), auto: { ...L.auto, pool: L.auto.pool.filter(x => x !== 's:' + v.id) } });
});
setInterval(() => { if (CFG && CFG.look?.auto?.mode && CFG.look.auto.mode !== 'off') { applySkin(CFG); drawLooks(); } }, 30000);   // automatic looks change by the clock
async function setLook(part, preview) {
  if (part) CFG.look = { ...CFG.look, ...part };
  if (preview) CFG.profile = { ...CFG.profile, theme: preview };
  applySkin(CFG); drawLooks();                                   // at once, before the round trip
  await ask({ type: 'setLook', look: part, preview });
}
$('#lkThemes').onclick = e => {
  const b = e.target.closest('[data-th]'); if (!b) return;
  if (b.dataset.th === 'custom') {                  // start from what you see now, so nothing jumps
    const L = NQP_SKIN.clean(CFG.look), cur = NQP_SKIN.palette(L.skin, NQP_SKIN.isLight(L, true) ? 'light' : 'dark', L.surface, L.custom, L);
    const r = L.surface === 'custom' ? NQP_SKIN.customRaw(L) : cur.raw;
    return setLook({ skin: 'custom', surface: 'custom', custom: cur.raw.acc, cbg: r.bg, ccard: r.card, ctx: r.tx, csh: L.csh || '#000000' });
  }
  const t = [...NQP_SKIN.PRESETS, ...NQP_SKIN.OLD].find(t => t.id === b.dataset.th);
  if (t) setLook(t.look);
};
$('#lkOld').onclick = $('#lkThemes').onclick;
for (const [id, key] of [['#lkMode', 'mode'], ['#lkIbtn', 'ibtn'], ['#lkIstroke', 'istroke'], ['#lkIcolor', 'icolor'], ['#lkCheck', 'check'], ['#lkSb', 'sb'], ['#lkSurface', 'surface'], ['#lkFont', 'font'], ['#lkButtons', 'buttons'], ['#lkBsize', 'bsize'], ['#lkIcons', 'icons'], ['#lkDepth', 'depth'], ['#lkSize', 'size'], ['#lkCorners', 'corners'], ['#lkDensity', 'density']])
  $(id).onclick = e => { const b = e.target.closest('[data-v]'); if (b) setLook({ [key]: b.dataset.v }); };
for (const [id, key] of [['#lkTabsize', 'tabsize'], ['#lkTbsize', 'tbsize']]) $(id).onclick = e => { const b = e.target.closest('[data-v]'); if (b) setLook({ [key]: b.dataset.v }); };
for (const id of ['#hvTabs', '#hvPop', '#hvSide']) $(id).onchange = e => {          // ticked = shown; the unticked ones are saved as hidden
  const c = e.target.closest('[data-hv]'); if (!c) return;
  setLook({ [c.dataset.hv]: [...$(id).querySelectorAll('input:not(:checked)')].map(i => i.value) });
};
$('#lkPreview').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setLook(null, b.dataset.v); };

// ---------- queue interactions ----------
const ctx = () => ({ profile: CFG.profile, mode: CFG.media.mode, count: CFG.media.count, minWidth: CFG.media.minWidth, max: CFG.build.maxLen, cap: CFG.cap, ai: { prompts: CFG.prompts || [], promptId: CFG.promptId, mode: CFG.aiu?.mode, collapse: CFG.aiu?.collapse } });
let STATE = null;
NQP.bind($('#list'), { send, ask, root: $('#list'), ctx, item: id => STATE?.q.find(x => x.id === id), redraw: () => render(true) }, { drag: true });

// ---------- ready-made post layouts ----------
const LAYOUTS = [
  ['Headline + lead + link (default)', '{title}\n\n{lead}\n\n{url}', true],
  ['Headline + link', '{title}\n\n{url}', true],
  ['Lead + link', '{lead}\n\n{url}', true],
  ['Headline, link, then lead', '{title}\n{url}\n\n{lead}', true],
  ['Headline + lead + link + ending text', '{title}\n\n{lead}\n\n{url}\n{suffix}', true],
  ['🔴 Breaking style', '🔴 {title}\n\n{lead}\n\n{url}', true],
  ['▪️ Marker + headline + lead + link', '▪️ {title}\n{lead}\n{url}', true],
  ['Headline + lead (no link)', '{title}\n\n{lead}', false],
  ['Headline only (no link)', '{title}', false],
  ['Lead only (no link)', '{lead}', false],
];
$('#layoutPreset').innerHTML += LAYOUTS.map((l, i) => `<option value="${i}">${esc(l[0])}${l[2] ? '' : ' ⚠'}</option>`).join('');
$('#layoutPreset').onchange = e => {
  const l = LAYOUTS[e.target.value];
  if (!l) return;
  $('[data-c="build.layout"]').value = l[1];
  e.target.value = '';
};

// ---------- adding many links ----------
const linksIn = t => [...new Set((String(t).match(/https?:\/\/[^\s<>"'،]+/g) || []).map(x => x.replace(/[).,;]+$/, '')))];
// Range for the posts being added. Empty box = the default from Schedule & security (returns undefined), null = cancelled.
const spreadBox = {};
for (const b of ['add', 'manyGo', 'boxGo']) {
  const l = document.createElement('label');
  l.innerHTML = 'Spread over (hours) <input type="number" min="0" max="336" step="0.5" placeholder="default" style="width:8em">';
  l.title = 'Leave empty to use the default from Schedule & security. 0 = no spreading.';
  $('#' + b).closest('.row').after(l); spreadBox[b] = l.querySelector('input');
}
function askSpread(key) {
  const v = spreadBox[key].value;
  if (!CFG?.spreadAsk) return Promise.resolve(v === '' ? undefined : +v);
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = '<form method="dialog"><p>Spread these posts over how many hours? (0 = no spreading)</p><input type="number" min="0" max="336" step="0.5" required> <button value="ok">Add</button> <button value="no" formnovalidate>Cancel</button></form>';
    const i = d.querySelector('input'); i.value = v === '' ? CFG.spreadHours || 0 : v;
    d.onclose = () => { d.remove(); res(d.returnValue === 'ok' ? +i.value : null); };
    document.body.append(d); d.showModal(); i.select();
  });
}
async function addLinks(text, draft, out, btn, key) {
  const urls = linksIn(text);
  out.hidden = false;
  if (!urls.length) { out.textContent = 'No links found. Links must start with http:// or https://'; return false; }
  if (urls.length > 100) { out.textContent = 'That is ' + urls.length + ' links. Please add at most 100 at a time.'; return false; }
  const free = CFG.maxQueue - (STATE?.q.length || 0);
  if (urls.length > free && !confirm('WARNING: the queue has room for only ' + Math.max(0, free) + ' more posts (Max items waiting = ' + CFG.maxQueue + ', see the Security tab). The rest will be skipped.\n\nContinue?')) return false;
  if (urls.length > 30 && !confirm('WARNING: ' + urls.length + ' links will be opened one after another. This can take a few minutes, and some sites block visitors that load many pages quickly. Posts appear in the queue as they are read.\n\nContinue?')) return false;
  const spread = await askSpread(key);
  if (spread === null) { out.hidden = true; return false; }
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Reading ' + urls.length + ' links…';
  out.textContent = 'Reading the links, 3 at a time. The posts show up in the Queue tab as they are ready…';
  const r = await ask({ type: 'add', urls, draft, spread });
  btn.disabled = false; btn.textContent = label;
  if (!r || r.error) { out.textContent = 'Error: ' + (r?.error || 'no answer'); return false; }
  out.textContent = addSummary(r, draft);
  let added = r.n;
  const d = dupeUrls(r);
  if (d.length && confirm(d.length + ' link' + (d.length === 1 ? ' was' : 's were') + ' skipped because ' + (d.length === 1 ? 'it is' : 'they are') + ' already in the queue or already posted:\n\n' + d.slice(0, 8).join('\n') + (d.length > 8 ? '\n…' : '') + '\n\nAdd ' + (d.length === 1 ? 'it' : 'them') + ' anyway?')) {
    const r2 = await ask({ type: 'add', urls: d, draft, force: true, spread });
    out.textContent += '\n\nAdded anyway:\n' + addSummary(r2, draft);
    added += (r2 && r2.n) || 0;
  }
  render(true);
  return added > 0;
}
$('#add').onclick = async e => {
  if (await addLinks($('#urls').value, false, $('#addMsg'), e.target, 'add')) $('#urls').value = '';
};
$('#manyUrls').oninput = () => { const n = linksIn($('#manyUrls').value).length; $('#manyCnt').textContent = n + ' link' + (n === 1 ? '' : 's') + ' found' + (n > 100 ? ' (max 100 at a time)' : ''); };
$('#manyGo').onclick = async e => {
  if (await addLinks($('#manyUrls').value, $('#manyDraft').checked, $('#manyMsg'), e.target, 'manyGo')) { $('#manyUrls').value = ''; $('#manyUrls').oninput(); }
};

// ---------- writing several posts at once ----------
function boxCount() {
  const max = CFG?.build.maxLen || 280;
  let filled = 0;
  $$('#postBoxes .pbox').forEach((b, i) => {
    b.querySelector('b').textContent = 'Post ' + (i + 1);
    const t = b.querySelector('textarea').value, n = len(t), c = b.querySelector('.cn');
    c.textContent = n + '/' + max; c.classList.toggle('over', n > max);
    NQP.hl(b.querySelector('textarea'), max);            // the part over the limit is highlighted, like on X
    if (t.trim() || b._files?.length) filled++;
  });
  $('#boxCnt').textContent = filled + ' post' + (filled === 1 ? '' : 's') + ' written';
  $('#boxGo').textContent = filled ? 'Add ' + filled + ' post' + (filled === 1 ? '' : 's') + ' to the queue' : 'Add posts to the queue';
}
function addBox(v = '') {
  const hb = (area) => '<div class="hlw"><div class="hl" aria-hidden="true"></div>' + area + '</div>';
  $('#postBoxes').insertAdjacentHTML('beforeend', '<div class="pbox"><div class="pbh"><b></b><span class="cn"></span><button data-ai title="Rewrite this post with AI, using the prompt from the AI Writer tab">AI</button><button data-aiundo hidden title="Undo the last AI replace">↩</button><button data-pick title="Add photos (up to 4) or one video">📎 Photo / video</button><button data-rmbox title="Remove this box">✕</button></div>'
    + hb('<textarea placeholder="Write the post… (anything over the limit is highlighted, like on X. You can paste a photo with Ctrl+V)"></textarea>')
    + '<details class="aip" hidden><summary>✨ AI result</summary><div class="em"></div><div class="okmsg">✓ The AI text was put in the box above. ↩ brings your text back.</div>' + hb('<textarea></textarea>')
    + '<details class="aiu"><summary>Prompt used for this answer</summary><pre></pre></details><div class="ab"><button data-aiuse>Use</button><button data-aire>Regenerate</button><button data-aino>Discard</button><span class="pc"></span></div></details><div class="pfl"></div><input type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime"></div>');
  const box = $('#postBoxes .pbox:last-child');
  box._files = [];
  box.querySelector('textarea').value = v;
  boxCount();
}
const boxDraw = box => {
  box.querySelector('.pfl').innerHTML = box._files.map((f, i) => `<span class="pf">${f.url ? `<img src="${f.url}" alt="">` : '🎬'} ${esc(f.name)} · ${(f.file.size / 1048576).toFixed(1)} MB<b data-rmfile="${i}" title="Remove">✕</b></span>`).join('');
  boxCount();
};
function boxAdd(box, list, pasted) {
  const add = [];
  for (const f of list) {
    const mime = f.type || (/\.mp4$/i.test(f.name) ? 'video/mp4' : ''), vid = mime.startsWith('video/');
    if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|quicktime))$/.test(mime)) return alert('"' + f.name + '": only JPG, PNG, WebP, GIF photos and MP4 / MOV videos are supported.');
    if (f.size > (vid ? 30 : 5) * 1048576) return alert('"' + f.name + '" is too large (photos up to 5 MB, videos up to 30 MB).');
    const ext = mime.split('/')[1].replace('jpeg', 'jpg').replace('quicktime', 'mov');
    add.push({ file: f, mime, name: pasted || !f.name ? 'pasted-' + Date.now() + '-' + add.length + '.' + ext : f.name, url: vid ? '' : URL.createObjectURL(f) });
  }
  const all = [...box._files, ...add];
  if (all.some(x => x.mime.startsWith('video/')) && all.length > 1) return alert('X allows either one video, or up to 4 photos, not both. Remove the others first.');
  if (all.length > 4) return alert('X allows up to 4 photos per post.');
  box._files.push(...add);
  boxDraw(box);
}
$('#addBox').onclick = () => addBox();
// ---- AI button on a post box: one call per press, never automatic ----
const aiCount = box => { const p = box.querySelector('.aip'), ta = p.querySelector('textarea'), n = len(ta.value), max = CFG?.build.maxLen || 280, c = p.querySelector('.pc'); c.textContent = n + '/' + max; c.classList.toggle('over', n > max); NQP.hl(ta, max); };
const aiShut = box => { const p = box.querySelector('.aip'); p.open = false; p.hidden = true; };
function aiApply(box, text) {
  const ta = box.querySelector('textarea');
  box._prev = ta.value; ta.value = text;
  box.querySelector('[data-aiundo]').hidden = false;
  boxCount();
}
async function aiRun(box, pid) {
  if (box._aiBusy) return;
  const ta = box.querySelector('textarea'), p = box.querySelector('.aip'), btn = box.querySelector('[data-ai]');
  if (!ta.value.trim()) return alert('Write something first, even a rough draft or a few keywords.');
  box._aiBusy = true; btn.disabled = true; btn.textContent = 'AI…';
  const r = await ask({ type: 'aiWrite', text: ta.value, promptId: pid || undefined }) || { error: 'No answer from the extension.' };
  box._aiBusy = false; btn.disabled = false; btn.textContent = 'AI';
  // the exact prompt that was sent for this answer (also when it failed, to help find the cause)
  const pu = p.querySelector('.aiu'); pu.hidden = !r.prompt; pu.open = false;
  pu.querySelector('pre').textContent = r.prompt || '';
  pu.querySelector('summary').textContent = 'Prompt used for this answer' + (r.via ? ' · ' + r.via : '');
  const auto = !r.error && CFG?.aiu?.mode === 'auto';
  if (auto) aiApply(box, r.text);
  p.hidden = false; p.open = true; p.classList.toggle('err', !!r.error); p.classList.toggle('applied', auto);
  p.querySelector('.em').textContent = r.error || '';
  p.querySelector('textarea').value = r.error || auto ? '' : r.text;
  aiCount(box);
}
$('#postBoxes').oninput = e => { boxCount(); const p = e.target.closest?.('.aip'); if (p) aiCount(p.closest('.pbox')); };
$('#postBoxes').onclick = e => {
  const box = e.target.closest('.pbox');
  if (!box) return;
  if (e.target.closest('[data-ai],[data-aire]')) { if (e.target.closest('[data-ai]')) box._pid = null; return aiRun(box, box._pid); }
  if (e.target.closest('[data-aiuse]')) { box.querySelector('.aip').classList.remove('applied'); aiApply(box, box.querySelector('.aip textarea').value); if (CFG?.aiu?.collapse !== false) aiShut(box); return; }
  if (e.target.closest('[data-aino]')) return aiShut(box);
  if (e.target.closest('[data-aiundo]')) { box.querySelector('textarea').value = box._prev ?? ''; box._prev = null; e.target.closest('[data-aiundo]').hidden = true; return boxCount(); }
  if (e.target.closest('[data-pick]')) return box.querySelector('input[type=file]').click();
  const rf = e.target.closest('[data-rmfile]');
  if (rf) { const [x] = box._files.splice(+rf.dataset.rmfile, 1); if (x?.url) URL.revokeObjectURL(x.url); return boxDraw(box); }
  if (!e.target.closest('[data-rmbox]')) return;
  if ((box.querySelector('textarea').value.trim() || box._files.length) && !confirm('Remove this box and its content?')) return;
  box._files.forEach(x => x.url && URL.revokeObjectURL(x.url));
  box.remove();
  if (!$$('#postBoxes .pbox').length) addBox();
  boxCount();
};
$('#postBoxes').addEventListener('change', e => {
  if (e.target.type !== 'file') return;
  const box = e.target.closest('.pbox'), fs = [...e.target.files];
  e.target.value = '';
  if (box && fs.length) boxAdd(box, fs, false);
});
$('#postBoxes').addEventListener('paste', e => {
  const fs = [...(e.clipboardData?.files || [])].filter(f => /^(image|video)\//.test(f.type)), box = e.target.closest('.pbox');
  if (!box || !fs.length) return;                       // plain text pastes normally
  e.preventDefault(); boxAdd(box, fs, true);
});
$('#postBoxes').addEventListener('dragover', e => { const b = e.target.closest('.pbox'); if (b && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); b.classList.add('drag'); } });
$('#postBoxes').addEventListener('dragleave', e => e.target.closest('.pbox')?.classList.remove('drag'));
$('#postBoxes').addEventListener('drop', e => {
  const b = e.target.closest('.pbox');
  if (!b || !e.dataTransfer?.files.length) return;
  e.preventDefault(); b.classList.remove('drag'); boxAdd(b, [...e.dataTransfer.files], false);
});
$('#boxGo').onclick = async e => {
  const out = $('#boxMsg'), max = CFG?.build.maxLen || 280;
  const boxes = $$('#postBoxes .pbox').map((b, i) => ({ i: i + 1, t: b.querySelector('textarea').value.trim(), f: b._files })).filter(x => x.t || x.f.length);
  out.hidden = false;
  if (!boxes.length) { out.textContent = 'Write at least one post first.'; return; }
  const bad = boxes.find(x => len(x.t) > max);
  if (bad) { out.textContent = 'Post ' + bad.i + ' is over ' + max + ' characters (' + len(bad.t) + '). Shorten it first. Nothing was added.'; return; }
  const free = CFG.maxQueue - (STATE?.q.length || 0);
  if (boxes.length > free) { out.textContent = 'WARNING: the queue has room for only ' + Math.max(0, free) + ' more posts (Max items waiting = ' + CFG.maxQueue + ', see the Security tab). Nothing was added.'; return; }
  const bytes = boxes.reduce((n, x) => n + x.f.reduce((m, y) => m + y.file.size, 0), 0);
  if (bytes > 40 * 1048576) { out.textContent = 'WARNING: the photos and videos total ' + (bytes / 1048576).toFixed(0) + ' MB. Add at most about 40 MB at a time, then add the rest in a second round. Nothing was added.'; return; }
  const spread = await askSpread('boxGo');
  if (spread === null) { out.hidden = true; return; }
  e.target.disabled = true; out.textContent = bytes ? 'Reading your files…' : '';
  const rd = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
  const posts = [];
  for (const x of boxes) posts.push({ text: x.t, files: await Promise.all(x.f.map(async y => ({ name: y.name, mime: y.mime, b64: await rd(y.file) }))) });
  const r = await ask({ type: 'addPosts', posts, spread });
  e.target.disabled = false;
  if (!r || r.error) { out.textContent = 'Error: ' + (r?.error || 'no answer'); return; }
  out.textContent = 'Added ' + r.n + ' post' + (r.n === 1 ? '' : 's') + ' as drafts. Open the Queue tab to approve them.';
  $$('#postBoxes .pbox').forEach(b => b._files.forEach(x => x.url && URL.revokeObjectURL(x.url)));
  $('#postBoxes').innerHTML = ''; addBox(); addBox(); addBox();
  render(true);
};

// ---------- post builder preview ----------
$('#pv').onclick = async () => {
  const url = $('#pvUrl').value.trim();
  if (!url) return;
  const c = structuredClone(CFG); readFields(c);
  c.build = { ...c.build, use: readPhrases('#useList'), avoid: readPhrases('#avoidList') };
  const out = $('#pvOut'); out.hidden = false; out.textContent = 'Fetching…';
  const r = await ask({ type: 'preview', url, build: c.build });
  if (r.error) { out.textContent = 'Error: ' + r.error + (explainText(r.error) ? '\n' + explainText(r.error) : ''); $('#pvBox').hidden = true; return; }
  const it = { text: r.text, url, thumb: r.thumb, info: { ...r.info, title: r.title, lead: r.lead, short: r.url } };
  const cx = { profile: c.profile, mode: c.media.mode, minWidth: c.media.minWidth, max: c.build.maxLen };
  const p = NQP.post(it, cx);
  $('#pvBox').setAttribute('style', NQP.themeVars(NQP.pvTheme(c.profile.theme))); $('#pvBox').hidden = false;
  $('#pvPost').innerHTML = p.html; $('#pvNote').textContent = p.note;
  out.textContent = 'Length: ' + r.len + '/' + r.max + '   Built as: ' + r.how + '\nTitle: ' + r.title + '\nLead: ' + (r.lead || '(none found)') + '\nLink: ' + r.url + '\nPhoto: ' + (r.info.image || '(none found)') + '   Card: ' + (r.info.card || 'not set by the site');
};

// ---------- publishing ----------
function showMethod() {
  const m = $('#method').value;
  ['browser', 'xapi', 'webhook'].forEach(k => $('#g-' + k).style.display = k === m ? 'block' : 'none');
}
$('#method').onchange = showMethod;
$('#testX').onclick = async () => {
  if (!await saveAll(true)) return;
  const r = await ask({ type: 'testX' });
  alert(r.error ? 'Failed: ' + r.error + (explainText(r.error) ? '\n\n' + explainText(r.error) : '') : r.text);
  render(true);
};
$('#testHook').onclick = async () => {
  if (!confirm('Send one test payload to your webhook now?')) return;
  if (!await saveAll(true)) return;
  const r = await ask({ type: 'testHook' });
  alert(r.error ? 'Failed: ' + r.error : r.text);
};

// ---------- AI ----------
$('#test').onclick = async () => {
  if (!await saveAll(true)) return;
  const r = await ask({ type: 'testAI' });
  alert(r.error ? 'Failed: ' + r.error + (explainText(r.error) ? '\n\n' + explainText(r.error) : '') : 'OK:\n' + r.text);
};

// ---------- words and phrases ----------
const selOpts = (opts, cur) => opts.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
const phRow = (u = {}) => `<div class="ph"><input data-p="t" placeholder="e.g. #Breaking  or  Follow us" value="${esc(u.t)}"><select data-p="at">${selOpts([['start', 'At the start of the post'], ['beforeurl', 'Just before the link'], ['end', 'At the end of the post']], u.at || 'end')}</select><button data-rmph title="Remove">✕</button></div>`;
const avRow = (u = {}) => `<div class="ph"><input data-p="t" placeholder="e.g. World news, avion, propon  (separate several with commas)" value="${esc(u.t)}"><select data-p="mode">${selOpts([['remove', 'Remove it from the post'], ['skip', 'Skip the whole article']], u.mode || 'remove')}</select><button data-rmph title="Remove">✕</button></div>`;
const readPhrases = sel => $$(sel + ' .ph').flatMap(r => r.querySelector('[data-p=t]').value.split(/[,\n;،]+/).map(t => ({ t: t.trim(), at: r.querySelector('[data-p=at]')?.value, mode: r.querySelector('[data-p=mode]')?.value }))).filter(x => x.t);   // "a, b, c" in one box = three phrases
$('#addUse').onclick = () => { $('#useList').insertAdjacentHTML('beforeend', phRow()); $('#useList .ph:last-child input').focus(); };
$('#addAvoid').onclick = () => { $('#avoidList').insertAdjacentHTML('beforeend', avRow()); $('#avoidList .ph:last-child input').focus(); };
for (const id of ['#useList', '#avoidList']) $(id).onclick = e => { if (e.target.closest('[data-rmph]')) e.target.closest('.ph').remove(); };

// ---------- queue buttons (pull, approve, remove …) ----------
const confirmSend = (msg, m) => confirm(msg) && send(m);
$('#appr').onclick = () => send({ type: 'approveAll' });
$('#rejAll').onclick = () => {
  const n = (STATE?.q || []).filter(x => x.status === 'draft').length;
  if (!n) return alert('There are no drafts to disapprove.');
  confirmSend('Remove all ' + n + ' draft' + (n === 1 ? '' : 's') + '?', { type: 'rejectAll' });
};
$('#removeFailed').onclick = () => {
  const n = (STATE?.q || []).filter(x => x.status === 'failed').length;
  if (!n) return alert('No failed posts.');
  confirmSend('Remove ' + n + ' failed post' + (n === 1 ? '' : 's') + '?', { type: 'removeFailed' });
};
$('#removeAll').onclick = () => {
  const n = (STATE?.q || []).filter(x => x.status !== 'posting').length;
  if (!n) return alert('The queue is already empty.');
  confirmSend('Remove ALL ' + n + ' post' + (n === 1 ? '' : 's') + ' from the queue (drafts, ready and failed)?\n\nYou can add the links again afterwards.', { type: 'removeAll' });
};
$('#forgetRemoved').onclick = async () => { const r = await ask({ type: 'forgetRemoved' }); alert('Forgot ' + (r.n || 0) + ' removed link' + (r.n === 1 ? '' : 's') + '. "Pull" may bring them back now.'); render(true); };
$('#clearPosted').onclick = () => confirm('Forget the list of already posted links? They could then be queued and posted again.') && ask({ type: 'clearPosted' }).then(r => { alert('Cleared ' + (r.n || 0) + '.'); render(true); });
$('#rebuildAll').onclick = () => send({ type: 'rebuildAll' });
$('#rebuildAll2').onclick = async () => { if (await saveAll(true)) send({ type: 'rebuildAll' }); };
async function doPull(btn, out) {
  if (!await saveAll(true)) return;
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Reading…'; out.hidden = false; out.textContent = 'Reading your sections…';
  const r = await ask({ type: 'pull' });
  btn.disabled = false; btn.textContent = label;
  out.textContent = pullSummary(r);
  render(true);
}
$('#pull').onclick = e => doPull(e.target, $('#pullMsg'));
$('#pullNow').onclick = e => doPull(e.target, $('#sitesMsg'));
$('#keeperTest').onclick = async () => {
  const out = $('#keeperRes'); out.textContent = 'Checking…';
  const r = await ask({ type: 'keeperPing', url: $('[data-c="keeper.url"]').value.trim() });
  out.textContent = r.error ? 'Keeper not reachable. Is start-keeper.bat running?'
    : 'Keeper v' + r.keeper + ' is running. This extension is connected: ' + (r.extension ? 'yes' : 'not yet (check "Use the keeper", press Save, wait 20 s, then check again)') + ' · x.com tabs seen: ' + r.xTabs + ' · asleep: ' + r.discarded + '.';
};
async function drawServer() {
  const st = await ask({ type: 'serverStatus' }) || {};
  $('#srvDot').className = 'dot ' + (st.running ? 'on' : 'off');
  $('#srvTxt').textContent = st.running ? 'Server running' : 'Server stopped';
  $('#srvStart').hidden = !!st.running; $('#srvStop').hidden = !st.running;
}
$('#srvStart').onclick = async e => {
  e.target.disabled = true; $('#srvTxt').textContent = 'Starting…';
  const r = await ask({ type: 'serverStart' });
  e.target.disabled = false;
  if (r && r.error) { $('#keeperRes').textContent = r.error + (r.log ? '\n' + r.log : ''); }
  await drawServer(); render(true);
};
$('#srvStop').onclick = async () => { await ask({ type: 'serverStop' }); await drawServer(); render(true); };
setInterval(drawServer, 4000); drawServer();
$('#reloadEnv').onclick = async () => { const r = await ask({ type: 'reloadEnv' }); alert(r.names?.length ? '.env loaded: ' + r.names.join(', ') : '.env not found or empty.'); render(true); };
$('#logs').onclick = async e => { if (e.target.id === 'clearLog') { await ask({ type: 'clearLog' }); render(true); } };

// ---------- tabs ----------
if (new URLSearchParams(location.search).get('embed')) { const lk = document.querySelector('nav [data-t=looks]'); if (lk) lk.remove(); }   // Looks is not in the small popup
function showTab(t) {
  const b = $('nav [data-t="' + t + '"]');
  if (!b) return;
  $$('nav [data-t]').forEach(x => x.classList.toggle('on', x === b));
  $$('section').forEach(s => s.classList.toggle('on', s.id === t));
  $('#bar').classList.toggle('on', $('#' + t).hasAttribute('data-s'));
  try { localStorage.setItem('nqp-tab', t); } catch {}
}
$$('nav [data-t]').forEach(b => b.onclick = () => { showTab(b.dataset.t); history.replaceState(null, '', '#' + b.dataset.t); });
addEventListener('hashchange', () => showTab(location.hash.slice(1)));     // the right-click menu opens #looks
showTab(location.hash.slice(1) || 'queue');

chrome.storage.onChanged.addListener(() => render());
render();

// ---------- prompt library ----------
let PROMPTS = [], PSEL = '';
function drawBoxes() {       // the prompt library as boxes you click to choose
  $('#promptBoxes').innerHTML = PROMPTS.map(p => `<button type="button" class="pb ${p.id === PSEL ? 'on' : ''}" data-pid="${esc(p.id)}"><b>${esc(p.title)}</b><span>${esc(p.text)}</span></button>`).join('');
}
function drawPrompts() {
  $('#promptSel').innerHTML = PROMPTS.map(p => `<option value="${esc(p.id)}" ${p.id === PSEL ? 'selected' : ''}>${esc(p.title)}</option>`).join('');
  const p = PROMPTS.find(x => x.id === PSEL); $('#prompt').value = p ? p.text : '';
  drawBoxes();
}
$('#promptBoxes').onclick = e => { const b = e.target.closest('[data-pid]'); if (!b) return; keepPrompt(); PSEL = b.dataset.pid; drawPrompts(); };
$('#prompt').addEventListener('input', () => { keepPrompt(); drawBoxes(); });
// prompts.json in the extension folder
function promptFileNote(r) {
  const el = $('#promptFileInfo'); if (!el) return;
  el.textContent = r?.ok ? 'Saved to prompts.json in the extension folder (' + r.n + ' prompt' + (r.n === 1 ? '' : 's') + ').'
    : r?.needSetup ? 'Not saved to a file yet: run setup-server.bat once (Publishing tab explains it).' : (r?.message || r?.error || 'Not saved to a file.');
}
$('#promptToFile').onclick = async () => { if (!await saveAll(true)) return; promptFileNote(await ask({ type: 'promptsToFile' })); };
$('#promptFromFile').onclick = async () => {
  const r = await ask({ type: 'promptsFromFile' });
  if (r?.missing) return ($('#promptFileInfo').textContent = 'prompts.json was not found or has no prompts in it.');
  await render(true); initPrompts(CFG); $('#promptFileInfo').textContent = 'Loaded ' + (r?.n || 0) + ' prompt(s) from prompts.json.';
};
function keepPrompt() { const p = PROMPTS.find(x => x.id === PSEL); if (p) p.text = $('#prompt').value; }
function initPrompts(c) {
  PROMPTS = structuredClone(c.prompts || []);
  if (!PROMPTS.length) PROMPTS = [{ id: 'default', title: 'Default', text: c.prompt }];
  PSEL = PROMPTS.some(p => p.id === c.promptId) ? c.promptId : PROMPTS[0].id;
  drawPrompts();
}
$('#promptSel').onchange = () => { keepPrompt(); PSEL = $('#promptSel').value; drawPrompts(); };
$('#promptAdd').onclick = () => {
  const t = $('#promptNew').value.trim(); if (!t) return alert('Type a title or subject first.');
  keepPrompt(); const id = 'p' + Date.now(); PROMPTS.push({ id, title: t, text: $('#prompt').value }); PSEL = id; $('#promptNew').value = ''; drawPrompts();
};
$('#promptDel').onclick = () => {
  if (PROMPTS.length < 2) return alert('Keep at least one prompt.');
  if (!confirm('Delete the prompt "' + (PROMPTS.find(p => p.id === PSEL)?.title || '') + '"?')) return;
  PROMPTS = PROMPTS.filter(p => p.id !== PSEL); PSEL = PROMPTS[0].id; drawPrompts();
};
$('#promptExport').onclick = () => {
  keepPrompt();
  const a = document.createElement('a'); a.download = 'nqp-prompts.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ promptId: PSEL, prompts: PROMPTS }, null, 2)], { type: 'application/json' }));
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('#promptImport').onclick = () => $('#promptFile').click();
$('#promptFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()), arr = Array.isArray(j) ? j : j.prompts;
    if (!Array.isArray(arr)) throw 0;
    keepPrompt(); let n = 0;
    for (const x of arr) {
      if (!x || typeof x.title !== 'string' || typeof x.text !== 'string' || !x.title.trim()) continue;
      const old = PROMPTS.find(p => p.title === x.title.trim());
      if (old) old.text = x.text; else PROMPTS.push({ id: 'p' + Date.now() + n, title: x.title.trim(), text: x.text });
      n++;
    }
    drawPrompts(); alert(n + ' prompt(s) loaded. Press Save to keep them.');
  } catch { alert('That file is not a prompt list.'); }
};
// right-click the AI button: pick a prompt from a resizable slide
const closeSlide = () => document.getElementById('pslide')?.remove();
$('#postBoxes').addEventListener('contextmenu', e => {
  const btn = e.target.closest('[data-ai]'); if (!btn) return;
  e.preventDefault(); closeSlide();
  const box = btn.closest('.pbox'), list = CFG?.prompts || [], d = document.createElement('div');
  d.id = 'pslide';
  d.innerHTML = '<div class="psh">Prompt for this post (drag the corner to resize)</div>' + (list.length
    ? list.map(p => `<button class="psi ${p.id === CFG.promptId ? 'on' : ''}" data-pid="${esc(p.id)}">${esc(p.title)}</button>`).join('')
    : '<small>No saved prompts yet. Add some in the AI Writer tab and press Save.</small>');
  document.body.appendChild(d);
  const r = btn.getBoundingClientRect(), h = d.offsetHeight;
  d.style.left = Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8)) + 'px';
  d.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
  d.onclick = ev => { const b = ev.target.closest('[data-pid]'); if (!b) return; closeSlide(); box._pid = b.dataset.pid; aiRun(box, box._pid); };
});
document.addEventListener('mousedown', e => { if (!e.target.closest('#pslide')) closeSlide(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSlide(); });
// ---------- feeds ----------
let FEEDS = [], feedFilled = false, feedDrawn = false;   // feedDrawn: the rows exist on the page, so they can be read back
const normFeed = f => typeof f === 'string' ? { url: f, name: '', on: true, every: 10, unit: 'min' } : { name: '', on: true, every: 10, unit: 'min', media: true, ...f };
const hostOf = u => { try { return new URL(u).host; } catch { return u; } };
function drawFeedRows(st = {}) {
  $('#feedRows').innerHTML = FEEDS.map((f, i) => { const h = st[f.url] || {};
    return `<div class="frow" data-i="${i}"><div class="fr1"><input data-f="name" placeholder="${esc(h.title || hostOf(f.url))}" value="${esc(f.name)}"> <label><input type="checkbox" data-f="on" ${f.on ? 'checked' : ''}> on</label> <button data-fdel="${i}" class="danger">✕</button></div>
    <div class="fr2">Read every <input type="number" min="1" data-f="every" value="${+f.every || 10}" style="width:70px"> <select data-f="unit"><option value="min" ${f.unit !== 'h' ? 'selected' : ''}>minutes</option><option value="h" ${f.unit === 'h' ? 'selected' : ''}>hours</option></select>
    <label><input type="checkbox" data-f="media" ${f.media !== false ? 'checked' : ''}> attach the post's photos / video</label>${/^https?:\/\/x\.com\//i.test(f.url) ? ` <label><input type="checkbox" data-f="onlyMedia" ${f.onlyMedia ? 'checked' : ''}> only posts with a photo, video or link</label>` : ''} <small>${h.last ? 'checked ' + new Date(h.last).toLocaleTimeString() + (h.err ? ' · <b>' + esc(h.err) + '</b>' : ' · ' + h.n + ' items') : 'not checked yet'}</small></div><small class="fu">${esc(f.url)}</small></div>`; }).join('') || '<small>No feeds yet. Add one above.</small>';
}
function readFeedRows() {
  return $$('#feedRows .frow').map(r => { const f = { ...FEEDS[+r.dataset.i] };
    r.querySelectorAll('[data-f]').forEach(i => { f[i.dataset.f] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Math.max(1, +i.value || 10) : i.value.trim(); });
    return f; });
}
const picked = root => [...root.querySelectorAll('.fc:not(.gone) .fpick:checked')].map(i => i.closest('[data-fid]').dataset.fid);
function renderFeeds(s) {
  const c = s.cfg, now = Date.now(), show = Math.max(1, +c.feedShow || 20);
  const live = (s.inbox || []).filter(x => !x.gone || x.gone > now), vis = live.slice(0, show), older = live.slice(show), bk = (s.basket || []).filter(x => !x.gone || x.gone > now);
  const card = (x, m) => `<div class="fc ${x.gone ? 'gone' : ''}" data-fid="${esc(x.id)}">${x.gone ? '' : '<input type="checkbox" class="fpick">'}${x.img ? `<img src="${esc(x.img)}" loading="lazy">` : ''}<div><b>${esc(x.title)}</b><br><small>${esc(x.feedName || x.feed)}${x.date ? ' · ' + esc(x.date) : ''}</small><p>${esc(x.desc)}</p>${x.media && x.media.length ? `<small>${x.media.filter(y => y.t === 'image').length} photo(s), ${x.media.filter(y => y.t === 'video').length} video(s) in the post</small>` : ''}${!x.gone && !x.tg && x.media && x.media.filter(y => y.t === 'image').length > 1 ? `<br><small>Photos: <select data-fpc><option value="" ${!x.photoCount ? 'selected' : ''}>Default (${c.media.count > 1 ? 'multiple' : 'single'})</option><option value="1" ${x.photoCount === 1 ? 'selected' : ''}>Single photo</option><option value="4" ${x.photoCount === 4 ? 'selected' : ''}>Multiple (up to 4)</option></select></small>` : ''}<a href="${esc(x.url)}" target="_blank" rel="noopener">open</a>${x.gone ? ' <small>Rejected. Removing…</small>' : `<div class="row">${m === 'b' ? '<button data-fa="feedApprove">Approve</button> <button data-fa="feedBack">Back</button>' : m === 'o' ? '<button data-fa="feedBring">Bring back</button> ' : ''}<button data-fa="feedReject" class="danger">Reject</button></div>`}</div></div>`;
  const keep = new Set([...picked($('#feedInbox')), ...picked($('#feedOlder'))]);
  $('#feedInbox').innerHTML = vis.map(x => card(x, 'l')).join('') || '<p><small>Nothing waiting. New articles appear here.</small></p>';
  $('#feedOlder').innerHTML = older.map(x => card(x, 'o')).join('') || '<small>Nothing older yet.</small>';
  $('#feedOlderCount').textContent = older.length ? '(' + older.length + ')' : '';
  $$('#feedInbox .fc, #feedOlder .fc').forEach(el => { if (keep.has(el.dataset.fid)) el.querySelector('.fpick').checked = true; });
  $('#feedBasket').innerHTML = bk.map(x => card(x, 'b')).join('') || '<p><small>Check articles above and press “Add checked to Approval”.</small></p>';
  { const n = bk.length ? ' (' + bk.length + ')' : ''; $('[data-t="feeds"] .l').textContent = 'Feeds' + n; $('[data-t="feeds"] .s').textContent = 'Feeds' + n; }
  $('#feedCount').textContent = vis.length + ' shown · ' + older.length + ' older (kept below)';
  const g = [...(s.inbox || []), ...(s.basket || [])].filter(x => x.gone && x.gone > now).map(x => x.gone);
  clearTimeout(window._fg); if (g.length) window._fg = setTimeout(() => render(true), Math.min(...g) - now + 150);
  if (!$('#feedRows').contains(document.activeElement)) { if (feedFilled && feedDrawn) FEEDS = readFeedRows(); drawFeedRows(s.feedState || {}); feedDrawn = true; }
}
$('#feedInbox').onchange = $('#feedBasket').onchange = $('#feedOlder').onchange = async e => {
  const s = e.target.closest('[data-fpc]'); if (!s) return;
  await ask({ type: 'feedPhotos', id: s.closest('[data-fid]').dataset.fid, n: +s.value || 0 });
};
$('#feedInbox').onclick = $('#feedBasket').onclick = $('#feedOlder').onclick = async e => {
  const b = e.target.closest('[data-fa]'); if (!b) return; b.disabled = true;
  const r = await ask({ type: b.dataset.fa, id: b.closest('[data-fid]').dataset.fid });
  if (r?.error) alert(r.error); render(true);
};
$('#feedRows').onclick = async e => {
  const d = e.target.closest('[data-fdel]'); if (!d) return;
  FEEDS = readFeedRows(); FEEDS.splice(+d.dataset.fdel, 1); drawFeedRows(STATE?.feedState); await saveAll(true);
};
$('#feedAdd').onclick = async () => {
  let u = $('#feedNew').value.trim();
  const tg = u.match(/^(?:https?:\/\/)?(?:www\.)?t\.me\/(?:s\/)?([A-Za-z]\w{3,31})/i) || u.match(/^@([A-Za-z]\w{3,31})$/);
  if (tg) u = 'https://t.me/s/' + tg[1];
  const xm = u.match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(\/status\/\d+)?/i);
  if (xm && !/^(home|i|search|explore|intent|hashtag|share|settings|messages|notifications|compose|login|signup)$/i.test(xm[1])) {
    if (xm[2]) {                                       // one post: straight to the inbox
      $('#feedInfo').textContent = 'Reading the post…';
      const r = await ask({ type: 'feedXPost', url: 'https://x.com/' + xm[1] + xm[2] });
      if (!r?.error) $('#feedNew').value = '';
      $('#feedInfo').textContent = r?.error || (r?.n ? 'Added to the inbox' : 'Already in the queue, inbox or history');
      if (r?.error) alert('Could not read that x.com post.\n\n' + r.error); return render(true);
    }
    u = 'https://x.com/' + xm[1];                      // an account: becomes a feed
  }
  if (!/^https?:\/\//i.test(u)) return alert('Paste a feed link that starts with http, a Telegram channel such as t.me/name or @name, or an x.com post or account link.');
  FEEDS = readFeedRows(); if (FEEDS.some(f => f.url === u)) return alert('That feed is already added.');
  FEEDS.unshift(normFeed(u)); $('#feedNew').value = ''; drawFeedRows(STATE?.feedState);
  await saveAll(true); $('#feedInfo').textContent = 'Checking…';
  const r = await ask({ type: 'feedPoll' }); $('#feedInfo').textContent = r?.error || ('Found ' + (r?.n || 0) + ' new'); render(true);
  if (/^https:\/\/x\.com\//.test(u)) { const e = (await ask({ type: 'state' }))?.feedState?.[u]?.err; if (e) { $('#feedInfo').textContent = e; alert('Could not read that x.com account.\n\n' + e); } }
};
$('#feedPoll').onclick = async () => {
  await saveAll(true); $('#feedInfo').textContent = 'Checking…';
  const r = await ask({ type: 'feedPoll' }); $('#feedInfo').textContent = r?.error || ('Found ' + (r?.n || 0) + ' new'); render(true);
};
$('#feedPickAll').onclick = () => $$('#feedInbox .fpick').forEach(i => i.checked = true);
$('#feedToBasket').onclick = async () => {
  const ids = [...picked($('#feedInbox')), ...picked($('#feedOlder'))]; if (!ids.length) return alert('Tick some articles first.');
  await ask({ type: 'feedPick', ids }); render(true);
};
$('#feedAppAll').onclick = async () => {
  if (!confirm('Approve every article in Approval and send them to the queue?')) return;
  const r = await ask({ type: 'feedApproveAll' }); if (r?.error) alert(r.error); render(true);
};
$('#feedRejAll').onclick = async () => { if (confirm('Reject every article in the list?')) { await ask({ type: 'feedRejectAll' }); render(true); } };

NQP_TIPS.init(document, { toasts: true, icons: () => document.documentElement.classList.contains('embed') });   // tooltips everywhere; icon buttons in the small popup
