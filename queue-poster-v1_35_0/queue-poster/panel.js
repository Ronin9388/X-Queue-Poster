// panel.js — the small panel: the pull-up Start server sheet, the posting tabs (an embedded dashboard.html),
// the server light, "Open in side panel", and a resize grip. Used as the toolbar popup and in Chrome's side panel.
const $ = s => document.querySelector(s);
const ask = async m => { try { return await chrome.runtime.sendMessage(m); } catch (e) { return { error: e.message }; } };
const root = document.documentElement, sheet = $('#sheet'), app = $('#app');
let CFG = null, RUN = null, starting = false, dismissed = false, first = true;

function applySkin(cfg) {
  NQP_SKIN.apply(root, cfg.look, { noZoom: true });
  try { localStorage.setItem('nqp-skin', root.getAttribute('style') || ''); } catch {}
}
setInterval(() => { if (CFG && CFG.look?.auto?.mode && CFG.look.auto.mode !== 'off') applySkin(CFG); }, 30000);   // automatic looks change by the clock
async function load() {
  const s = await ask({ type: 'state' });
  if (!s || s.error) return;
  CFG = s.cfg; applySkin(CFG);
  $('#ver').textContent = 'v' + chrome.runtime.getManifest().version;
}

// ---- the sheet: slides up by itself when the server runs, and can be pulled up / down with the mouse ----
function setUp(up, instant) {
  sheet.classList.toggle('drag', false);
  if (instant) sheet.style.transition = 'none';
  sheet.style.transform = '';
  sheet.classList.toggle('up', up);
  app.classList.toggle('sheet-open', !up);
  if (instant) { void sheet.offsetWidth; sheet.style.transition = ''; }
}
const isUp = () => sheet.classList.contains('up');
function dragSheet(startEvent, fromUp) {
  const h = sheet.offsetHeight, y0 = startEvent.clientY; let moved = 0, curY = fromUp ? -h : 0, last = 0, lastT = performance.now(), v = 0;
  sheet.classList.add('drag'); app.classList.add('dragging');            // the page below must not swallow the mouse
  const base = fromUp ? -h : 0;
  const move = e => {
    const dy = e.clientY - y0; moved = Math.max(Math.abs(dy), moved);
    const y = Math.max(-h, Math.min(0, base + dy));
    sheet.style.transform = `translateY(${y}px)`; curY = y;
    const now = performance.now(); v = (e.clientY - last) / Math.max(1, now - lastT); last = e.clientY; lastT = now;
    return y;
  };
  last = y0;
  const up = e => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    const shown = (h + curY) / h;                  // 1 = fully showing, 0 = fully hidden
    sheet.classList.remove('drag'); app.classList.remove('dragging');
    const goUp = v < -0.4 ? true : v > 0.4 ? false : shown < .6;
    if (moved >= 4) { dismissed = goUp; setUp(goUp); } else setUp(fromUp);   // a plain click changes nothing here
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
sheet.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button, #srvhelp')) return; e.preventDefault(); try { sheet.setPointerCapture(e.pointerId); } catch {} dragSheet(e, false); });
$('#pull').addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  const x0 = e.clientY, tap = () => { dismissed = false; setUp(false); };
  // a click shows the sheet; a drag down pulls it
  let moved = false;
  const m = ev => { if (Math.abs(ev.clientY - x0) > 4 && !moved) { moved = true; removeEventListener('pointermove', m); removeEventListener('pointerup', u); sheet.style.transform = 'translateY(-100%)'; void sheet.offsetWidth; dragSheet(ev, true); } };
  const u = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); if (!moved) tap(); };
  addEventListener('pointermove', m); addEventListener('pointerup', u);
});

// ---- server light + Start / Stop ----
function showStatus(st) {
  const was = RUN; RUN = !!st.running;
  $('#dot').className = 'dot ' + (starting ? 'wait' : RUN ? 'on' : '');
  $('#srvtxt').textContent = starting ? 'Starting the server…' : RUN ? 'Server running' + (st.on === false ? ' · not connected: tick “Use the keeper” in Publishing' : '') : 'Server stopped';
  $('#stop').hidden = !RUN;
  if (RUN) { $('#srvhelp').hidden = true; if (first || was !== true) { dismissed = false; setUp(true, first); } }
  else if (!starting && was === true) { dismissed = false; setUp(false); }                   // the server stopped: the first page comes back
  else if (!starting && first && !dismissed) setUp(false, true);
  else if (first) setUp(dismissed, true);
  if (first) { first = false; sheet.classList.remove('init'); }
}
async function refreshStatus() { if (!starting) showStatus(await ask({ type: 'serverStatus' }) || {}); }
$('#start').onclick = async () => {
  starting = true; $('#start').disabled = true; $('#start').textContent = 'Starting…'; showStatus({ running: false });
  const r = await ask({ type: 'serverStart' });
  starting = false; $('#start').disabled = false; $('#start').textContent = 'Start server';
  const help = $('#srvhelp');
  if (r && r.error) {
    help.hidden = false;
    if (r.needSetup) {
      help.innerHTML = '<b>One-time setup needed.</b> Chrome cannot start a program by itself, so run a small setup file once (no admin needed):<ol><li>Open the <code>queue-poster-keeper</code> folder.</li><li>Double-click <code>setup-server.bat</code>.</li><li>Come back here and press Start server again.</li></ol>'
        + '<small>If the setup asks for an ID: <code>' + chrome.runtime.id + '</code></small>';
    } else {
      help.textContent = r.error + (r.log ? '\n' + r.log : ''); help.style.whiteSpace = 'pre-wrap';
    }
  } else help.hidden = true;
  refreshStatus();
};
$('#stop').onclick = async () => { await ask({ type: 'serverStop' }); refreshStatus(); };
setInterval(refreshStatus, 3000);

// ---- header buttons ----
$('#side').onclick = async () => {
  let win = null; try { win = await chrome.windows.getCurrent(); } catch {}
  const r = await ask({ type: 'openSide', windowId: win?.id });
  if (r && r.where === 'chrome' && chrome.sidePanel?.open && win) { try { await chrome.sidePanel.open({ windowId: win.id }); } catch (e) { return alert('Could not open the side panel: ' + e.message); } }
  if (root.classList.contains('top') && !root.classList.contains('side')) window.close();
};
$('#full').onclick = async () => { await ask({ type: 'openDashboard' }); if (root.classList.contains('top') && !root.classList.contains('side')) window.close(); };

// ---- resize grip: the popup grows and shrinks with the mouse; everything inside follows (Chrome allows up to 800 x 600) ----
$('#grip').addEventListener('pointerdown', e => {
  e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
  const sx = e.screenX, sy = e.screenY, w0 = innerWidth, h0 = innerHeight;
  const mv = ev => {
    root.style.width = Math.max(320, Math.min(800, w0 + ev.screenX - sx)) + 'px';
    root.style.height = Math.max(360, Math.min(600, h0 + ev.screenY - sy)) + 'px';
  };
  const up = () => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
    try { localStorage.setItem('nqp-psize', JSON.stringify({ w: parseInt(root.style.width), h: parseInt(root.style.height) })); } catch {}
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

chrome.storage.onChanged.addListener(() => load());
let tab = 'queue'; try { tab = localStorage.getItem('nqp-tab') || 'queue'; } catch {}
if (/^(publish|schedule|logs|looks)$/.test(tab)) tab = 'queue';       // those live in the full dashboard
$('#dash').src = 'dashboard.html?embed=1#' + tab;
load(); refreshStatus();
NQP_TIPS.init(document, { toasts: true });
