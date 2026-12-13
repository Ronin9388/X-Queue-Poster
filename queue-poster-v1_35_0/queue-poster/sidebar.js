// sidebar.js — the Queue Poster panel injected into x.com / twitter.com.
// Needs lib.js and preview.js (loaded before it by the manifest).
(() => {
  if (window.top !== window || /^\/intent\//.test(location.pathname) || document.getElementById('nqp-host')) return;

  const host = document.createElement('div');
  host.id = 'nqp-host';
  const root = host.attachShadow({ mode: 'open' });
  const icon = chrome.runtime.getURL('icon.png');

  root.innerHTML = `
<style>
${NQP.CSS}
${NQP_SKIN.shadowCheckCSS}
:host{all:initial}
#tab{position:fixed;right:0;top:42%;z-index:2147483000;width:42px;height:52px;border:1px solid var(--acc,#38444d);border-right:0;border-radius:12px 0 0 12px;background:#0b0f13;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:-2px 2px 10px rgba(0,0,0,.35)}
#tab img{width:26px;height:26px}
#tab .n{position:absolute;top:-6px;left:-6px;min-width:18px;height:18px;border-radius:9px;background:#e11d2e;color:#fff;font:700 11px system-ui;display:flex;align-items:center;justify-content:center;padding:0 4px}
#panel{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);z-index:2147483001;background:var(--bg);border-left:1px solid var(--line);display:flex;flex-direction:column;transform:translateX(102%);transition:transform .22s ease;box-shadow:-6px 0 24px rgba(0,0,0,.35)}
#panel.open{transform:none}
.hdr,.tools,#msg,.foot,.row input{font-family:var(--font,system-ui,sans-serif)}
.hdr{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}
.hdr img{width:22px;height:22px}.hdr b{font-size:16px}.hdr small{color:var(--sub);margin-right:auto;font-size:12px}
.hdr label{display:flex;gap:5px;align-items:center;font-size:13px;cursor:pointer}
.ib{background:transparent;color:var(--tx);border:0;cursor:pointer;border-radius:50%;width:calc(var(--bh,30px) + 2px);height:calc(var(--bh,30px) + 2px);display:inline-grid;place-items:center;padding:0}.ib:hover{background:var(--card)}
.tools{padding:10px 12px;border-bottom:1px solid var(--line);display:grid;gap:8px}
.row{display:flex;gap:6px;flex-wrap:wrap}.row .btn.ico.cap-under{flex:1 1 0}.hdr label{font-family:inherit}
.row input{flex:1;min-width:0;background:var(--card);color:var(--tx);border:1px solid var(--line);border-radius:999px;padding:7px 12px;font:14px system-ui}
.btn{background:var(--b-bg);color:var(--b-fg);border:1px solid var(--b-bd);border-radius:999px;padding:3px var(--bp,12px);cursor:pointer;font-weight:600;font-size:var(--bf,13px);font-family:var(--font,system-ui,sans-serif);min-height:var(--bh,30px);transition:background .12s,border-color .12s,transform .08s}
.btn.pri,.btn.pri:hover{--ic:var(--ink,#fff)}
.tb{align-items:center}.tb .btn.ico{width:calc((var(--bh,30px) + var(--tbd,0px))*1.618);min-width:calc((var(--bh,30px) + var(--tbd,0px))*1.618);height:calc(var(--bh,30px) + var(--tbd,0px))}.tb .btn.ico svg.ti{width:calc(var(--icos,18px) + var(--tbd,0px)*.5);height:calc(var(--icos,18px) + var(--tbd,0px)*.5)}.tb .btn:not(.ico){min-height:calc(var(--bh,30px) + var(--tbd,0px))}
.btn:hover{background:var(--b-hbg);border-color:var(--b-hbd);transform:translateY(-1px)}.btn:active{transform:scale(.97)}.btn.pri{background:var(--acc,#e11d2e);border-color:var(--acc,#e11d2e);color:var(--ink,#fff)}
#list{flex:1;overflow:auto;padding:0 12px 24px}
#msg{margin:0;padding:8px 12px;font:12px/1.4 system-ui;color:var(--sub);white-space:pre-wrap;word-break:break-word;border-bottom:1px solid var(--line);max-height:140px;overflow:auto}
.foot{padding:6px 12px;font-size:11px;color:var(--sub);border-top:1px solid var(--line)}
</style>
<button id="tab" title="Queue Poster"><img src="${icon}" alt=""><span class="n" id="cnt" hidden></span></button>
<aside id="panel" class="nqp">
  <div class="hdr"><img src="${icon}" alt=""><b>Queue Poster</b><small id="st"></small>
    <label title="Post automatically when a post is due"><input type="checkbox" id="auto"> Auto</label>
    <button class="ib" id="cog" title="Open settings">${NQP_TIPS.svg('gear')}</button><button class="ib" id="close" title="Close">${NQP_TIPS.svg('x')}</button></div>
  <div class="tools">
    <div class="row"><input id="url" placeholder="Paste an article link…"><button class="btn pri" id="add">Add</button></div>
    <div class="row tb"><button class="btn" id="pull">Pull</button><button class="btn" id="appr">Approve all</button><button class="btn" id="rebuild" title="Rebuild post texts with the current settings">Rebuild</button><button class="btn" id="rej" title="Remove every draft waiting for approval">Reject all</button><button class="btn" id="rmFailed" title="Remove every post that failed">Remove failed</button><button class="btn" id="rmAll" title="Remove every post in the queue">Remove ALL</button></div>
  </div>
  <pre id="msg" hidden></pre>
  <div id="list"></div>
  <div class="foot">Previews follow X's layout; the final look can differ slightly.</div>
</aside>`;
  document.documentElement.appendChild(host);

  const $ = s => root.querySelector(s);
  const panel = $('#panel'), listEl = $('#list');
  NQP_TIPS.init(root, { toasts: true });                                  // tooltips on every button; icons / captions follow the look (data-ibtn)
  let S = null;                       // last state from the background worker
  let open = false;
  try { open = localStorage.getItem('nqp-open') === '1'; } catch {}

  // ----- look: follow X's own theme -----
  function theme() {
    const m = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [0, 0, 0]).map(Number);
    const lum = (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000;
    return lum > 160 ? 'light' : (m[0] + m[1] + m[2] < 30 ? 'dark' : 'dim');
  }
  let sbSkin = false;                 // look setting "Sidebar colours": follow X (default) or use my own look
  function applyTheme() { panel.setAttribute('style', sbSkin ? '' : NQP.themeVars(theme())); $('#tab').setAttribute('style', ''); }

  // ----- who is posting (for the preview) -----
  function scrape() {
    const b = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (!b) return null;
    const lines = (b.innerText || '').split('\n').map(x => x.trim()).filter(Boolean);
    const handle = lines.find(x => x.startsWith('@')) || '';
    const name = lines.find(x => !x.startsWith('@') && x !== '·' && x !== '…') || '';
    const im = b.querySelector('img[src*="twimg"]');
    return { name, handle, avatar: im ? im.src.replace('_normal', '_bigger') : '' };
  }
  let tries = 0;
  const profileTimer = setInterval(() => {
    const p = scrape();
    if (p && (p.name || p.handle)) { chrome.runtime.sendMessage({ type: 'setProfile', profile: p }).catch?.(() => {}); clearInterval(profileTimer); }
    else if (++tries > 40) clearInterval(profileTimer);
  }, 1500);

  // ----- talking to the background worker -----
  const ask = async m => { try { return await chrome.runtime.sendMessage(m); } catch (e) { return { error: e.message }; } };
  const send = async m => {
    const r = await ask(m);
    if (r && r.error) alert(r.error + (explainText(r.error) ? '\n\n' + explainText(r.error) : ''));
    await load(true);
    return r;
  };
  async function load(force) { S = await ask({ type: 'state' }); if (S && !S.error) draw(force); }

  const ctx = () => ({ profile: S.cfg.profile, mode: S.cfg.media.mode, count: S.cfg.media.count, minWidth: S.cfg.media.minWidth, max: S.cfg.build.maxLen, cap: S.cfg.cap, ai: { prompts: S.cfg.prompts || [], promptId: S.cfg.promptId, mode: S.cfg.aiu?.mode, collapse: S.cfg.aiu?.collapse } });
  // Icons, captions, tick-boxes, button style / size, font, shadows and corners always follow the look (and its automatic changes).
  // The colours follow X's own light / dim / dark, unless "Sidebar colours" is set to "Use my look".
  const paint = look => { NQP_SKIN.apply(host, look, { accentOnly: !sbSkin, noZoom: true }); };
  setInterval(() => { if (S && S.cfg && S.cfg.look?.auto?.mode && S.cfg.look.auto.mode !== 'off') { paint(S.cfg.look); applyTheme(); } }, 30000);   // automatic looks change by the clock
  function draw(force) {
    if (!S || S.error) return;
    const c = S.cfg;
    $('#auto').checked = c.auto;
    $('#st').textContent = (S.fails >= c.failLimit ? 'paused · ' : '') + S.q.length + ' queued · ' + S.hist.filter(x => x.at).length + ' posted';
    const waiting = S.q.filter(x => x.status === 'ready' || x.status === 'draft').length;
    $('#cnt').hidden = !waiting; $('#cnt').textContent = waiting;
    sbSkin = c.look?.sb === 'skin';
    paint(c.look);
    applyTheme();
    if (!force) {
      const a = root.activeElement;
      if (a && listEl.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)) return;   // don't wipe what you are typing
    }
    listEl.innerHTML = NQP.list(S.q, ctx());
  }

  NQP.bind(listEl, { send, ask, root: listEl, ctx, item: id => S.q.find(x => x.id === id), redraw: () => draw(true) });

  // ----- buttons -----
  // ----- the docked sidebar, as it always was -----
  function applyMode() {
    panel.classList.toggle('open', open);
    if (open) { applyTheme(); load(); }
  }
  const setOpen = v => {
    open = v;
    try { localStorage.setItem('nqp-open', v ? '1' : '0'); } catch {}
    applyMode();
  };
  $('#tab').onclick = () => setOpen(!open);
  chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'nqp-sidebar') setOpen(m.open !== false); });   // the popup's "Open in side panel" button
  $('#close').onclick = () => setOpen(false);
  $('#cog').onclick = () => ask({ type: 'openDashboard' });
  $('#add').onclick = async () => {
    const u = $('#url').value.split(/\s+/).filter(Boolean);
    if (!u.length) return;
    $('#add').disabled = true; $('#add').textContent = 'Adding…';
    const r = await send({ type: 'add', urls: u });
    const m = $('#msg'); m.hidden = false; m.textContent = addSummary(r, false);
    const d = dupeUrls(r);
    if (d.length && confirm(d.length + ' link' + (d.length === 1 ? ' was' : 's were') + ' skipped because ' + (d.length === 1 ? 'it is' : 'they are') + ' already queued or posted:\n\n' + d.slice(0, 6).join('\n') + (d.length > 6 ? '\n…' : '') + '\n\nAdd ' + (d.length === 1 ? 'it' : 'them') + ' anyway?')) {
      const r2 = await send({ type: 'add', urls: d, force: true });
      m.textContent += '\n\nAdded anyway:\n' + addSummary(r2, false);
    }
    $('#url').value = ''; $('#add').disabled = false; $('#add').textContent = 'Add';
  };
  $('#url').addEventListener('keydown', e => { if (e.key === 'Enter') $('#add').click(); });
  $('#pull').onclick = async () => {
    const b = $('#pull'), m = $('#msg');
    b.disabled = true; b.textContent = 'Reading…'; m.hidden = false; m.textContent = 'Reading your sections…';
    const r = await ask({ type: 'pull' });
    b.disabled = false; b.textContent = 'Pull from sites';
    m.textContent = pullSummary(r);
    await load();
  };
  $('#appr').onclick = () => send({ type: 'approveAll' });
  $('#rej').onclick = () => {
    const n = S.q.filter(x => x.status === 'draft').length;
    if (!n) return alert('There are no drafts to disapprove.');
    if (confirm('Remove all ' + n + ' draft' + (n === 1 ? '' : 's') + '? They will not be pulled again.')) send({ type: 'rejectAll' });
  };
  $('#rebuild').onclick = () => send({ type: 'rebuildAll' });
  $('#rmFailed').onclick = () => {
    const n = S.q.filter(x => x.status === 'failed').length;
    if (!n) return alert('No failed posts.');
    if (confirm('Remove ' + n + ' failed post' + (n === 1 ? '' : 's') + '?')) send({ type: 'removeFailed' });
  };
  $('#rmAll').onclick = () => {
    const n = S.q.filter(x => x.status !== 'posting').length;
    if (!n) return alert('The queue is already empty.');
    if (confirm('Remove ALL ' + n + ' post' + (n === 1 ? '' : 's') + ' from the queue (drafts, ready and failed)? You can add links again afterwards.')) send({ type: 'removeAll' });
  };
  $('#auto').onchange = e => send({ type: 'saveCfg', cfg: { auto: e.target.checked } });

  // keep in sync with changes made elsewhere (background posting, dashboard)
  let t;
  chrome.storage.onChanged.addListener(() => { clearTimeout(t); t = setTimeout(load, 300); });

  applyTheme();
  applyMode();
  load();
})();
