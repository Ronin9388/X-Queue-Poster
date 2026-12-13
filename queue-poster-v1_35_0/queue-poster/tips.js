// tips.js — every button gets a small tooltip (its name + what it does) in every mode, and in the small popup the
// text buttons turn into line icons that match the rest of the design (the name shows when the mouse is over them).
const NQP_TIPS = (() => {
  const P = {   // 24x24 line icons (stroke only)
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    cloud: '<path d="M12 13v8l-4-4"/><path d="m12 21 4-4"/><path d="M4.39 15.27A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.44 8.28"/>',
    checks: '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
    eraser: '<path d="M21 21H8a2 2 0 0 1-1.42-.59l-4-4a2 2 0 0 1 0-2.82l10-10a2 2 0 0 1 2.83 0l6 6a2 2 0 0 1 0 2.82L12.83 21"/><path d="m5.08 11.09 8.83 8.83"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
    pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    ccw: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    play: '<path d="M6 3 20 12 6 21Z"/>',
    stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    flask: '<path d="M10 2v7.53a2 2 0 0 1-.21.9L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.07-10.13a2 2 0 0 1-.21-.9V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    list: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    rss: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  };
  // key -> [name, icon, description]. Keys: "#id", or "attr:value" for buttons that have no id.
  const T = {
    '#add': ['Add', 'plus', 'Fetch each pasted link and add it to the queue as a post to approve'],
    '#pull': ['Pull', 'cloud', 'Look for new articles on your sites right now'],
    '#appr': ['Approve all', 'checks', 'Mark every draft as approved, so it can be posted'],
    '#rejAll': ['Reject all', 'ban', 'Remove every draft that is waiting for approval'],
    '#rej': ['Reject all', 'ban', 'Remove every draft that is waiting for approval'],
    '#rebuildAll': ['Rebuild', 'refresh', 'Re-create the text of queued posts with the current Post builder settings'],
    '#rebuild': ['Rebuild texts', 'refresh', 'Re-create the text of queued posts with the current settings'],
    '#rebuildAll2': ['Rebuild queue', 'refresh', 'Re-create queued posts with these settings (hand-edited posts are kept)'],
    '#removeFailed': ['Remove failed', 'alert', 'Remove every post that failed'], '#rmFailed': ['Remove failed', 'alert', 'Remove every post that failed'],
    '#removeAll': ['Remove all', 'trash', 'Remove every post in the queue (drafts, ready and failed)'], '#rmAll': ['Remove all', 'trash', 'Remove every post in the queue'],
    '#forgetRemoved': ['Forget removed', 'history', 'Links you removed are remembered so Pull does not bring them back; this forgets them'],
    '#clearPosted': ['Clear posted', 'eraser', 'Forget which links were already posted, so they can be queued again'],
    '#boxGo': ['Add to queue', 'send', 'Add every box above to the queue as a draft'],
    '#addBox': ['Add a box', 'plus', 'Add one more empty post box'],
    '#manyGo': ['Add all', 'send', 'Turn every pasted link into a post'],
    '#addSite': ['Add section', 'plus', 'Add a site section to pull articles from'],
    '#bulkAdd': ['Add sections', 'plus', 'Add all the listed sections at once'],
    '#addAvoid': ['Add a word to avoid', 'plus', 'Add a word or phrase the post must not contain'],
    '#addUse': ['Add a word to use', 'plus', 'Add a word or phrase to insert'],
    '#feedAdd': ['Add feed', 'rss', 'Add a feed to watch for new articles'],
    '#feedAppAll': ['Approve all', 'checks', 'Approve every item in the list'],
    '#feedRejAll': ['Reject all', 'ban', 'Reject every item in the list'],
    '#feedPickAll': ['Check all', 'list', 'Tick every item'],
    '#feedPoll': ['Save & check', 'refresh', 'Save the feeds and look for new items now'],
    '#feedToBasket': ['To approval', 'send', 'Send the ticked items to the approval list'],
    '#pullNow': ['Save & pull', 'cloud', 'Save the sites and pull articles now'],
    '#save': ['Save settings', 'save', 'Save all changes on this page'],
    '#expCfg': ['Export settings', 'down', 'Download all your settings as a file'], '#impCfg': ['Import settings', 'up', 'Load settings from a file'],
    '#keeperTest': ['Check keeper', 'flask', 'Test the connection to the server'],
    '#srvStart': ['Start server', 'play', 'Start the helper server'], '#srvStop': ['Stop server', 'stop', 'Stop the helper server'],
    '#start': ['Start server', 'play', 'Start the helper server'], '#stop': ['Stop', 'stop', 'Stop the helper server'],
    '#test': ['Save & test', 'flask', 'Save and run a test'], '#testHook': ['Send test', 'flask', 'Save and send a test message'], '#testX': ['Verify token', 'shield', 'Save and check that the X token works'],
    '#pv': ['Preview', 'eye', 'Show how the post will look'],
    '#promptAdd': ['Add prompt', 'plus', 'Add a new prompt'], '#promptDel': ['Delete prompt', 'trash', 'Delete the selected prompt'],
    '#promptExport': ['Download prompts', 'down', 'Download your prompts as a JSON file'], '#promptImport': ['Upload prompts', 'up', 'Load prompts from a JSON file'],
    '#promptToFile': ['Save to disk', 'save', 'Write your prompts to prompts.json in the extension folder now'],
    '#promptFromFile': ['Load from disk', 'refresh', 'Read your prompts back from prompts.json'],
    '#reloadEnv': ['Reload .env', 'refresh', 'Read the .env file again'], '#clearLog': ['Clear log', 'trash', 'Empty the log'],
    '#side': ['Open in side panel', null, ''], '#full': ['Open full dashboard', null, 'All settings in a full page'], '#close': ['Close', null, ''], '#cog': ['Open settings', null, 'All settings in a full page'],
    'a:approve': ['Approve', 'check', 'Approve this post so it can be posted'],
    'a:postNow': ['Post now', 'send', 'Post now, but only if the spacing rules allow it'],
    'a:postAnyway': ['Post anyway', 'zap', 'Post right now, ignoring the schedule, the gap, per-hour limits and the approval step'],
    'a:retry': ['Retry', 'ccw', 'Try posting this one again'],
    'a:save': ['Save', 'save', 'Save the changes to this post'], 'a:cancel': ['Cancel', 'x', 'Leave without saving'], 'a:edit': ['Edit', 'pencil', 'Edit the text of this post'],
    'a:del': ['Remove', 'trash', 'Remove this post from the queue'], 'a:pick': ['Photo / video', 'clip', 'Add up to 4 photos or one video from this computer'],
    'a:ai': ['Rewrite with AI', 'sparkles', 'Rewrite the text with AI, using the prompt chosen in the AI Writer tab'],
    'a:aiuse': ['Use', 'check', 'Use the AI text'], 'a:aino': ['Discard', 'x', 'Throw the AI text away'], 'a:aire': ['Regenerate', 'refresh', 'Ask the AI again'], 'a:aiundo': ['Undo', 'undo', 'Put back the text from before the AI changed it'],
    'fa:feedApprove': ['Approve', 'check', 'Approve this item'], 'fa:feedReject': ['Reject', 'x', 'Reject this item'], 'fa:feedBack': ['Back', 'back', 'Put it back in the list'], 'fa:feedBring': ['Bring back', 'undo', 'Bring this item back'],
    'x:data-ai': ['Rewrite with AI', 'sparkles', 'Rewrite this post with AI, using the prompt from the AI Writer tab'], 'x:data-aiuse': ['Use', 'check', 'Use the AI text'], 'x:data-aino': ['Discard', 'x', 'Throw the AI text away'],
    'x:data-aire': ['Regenerate', 'refresh', 'Ask the AI again'], 'x:data-aiundo': ['Undo', 'undo', 'Undo the last AI replace'],
    'x:data-pick': ['Photo / video', 'clip', 'Add up to 4 photos or one video'], 'x:data-rm': ['Remove', 'x', 'Remove'], 'x:data-rmbox': ['Remove box', 'x', 'Remove this box'], 'x:data-rmph': ['Remove', 'x', 'Remove'], 'x:data-fdel': ['Remove feed', 'trash', 'Remove this feed'], 'x:data-test': ['Test', 'flask', 'Test this one'],
  };
  const keyOf = b => {
    if (b.id && T['#' + b.id]) return '#' + b.id;
    const a = b.getAttribute('data-a'); if (a && T['a:' + a]) return 'a:' + a;
    const tk = b.getAttribute('data-tk'); if (tk && T[tk]) return tk;
    const f = b.getAttribute('data-fa'); if (f && T['fa:' + f]) return 'fa:' + f;
    for (const k of ['data-ai', 'data-aiuse', 'data-aino', 'data-aire', 'data-aiundo', 'data-pick', 'data-rm', 'data-rmbox', 'data-rmph', 'data-fdel', 'data-test']) if (b.hasAttribute(k)) return 'x:' + k;
    return null;
  };
  const CSS = `
.nqp-tip{position:fixed;z-index:2147483647;max-width:min(320px,86vw);padding:6px 10px 7px;border-radius:9px;background:#14181d;color:#fff;font:12px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45);pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .12s,transform .12s;text-align:left;white-space:normal}
.nqp-tip.on{opacity:1;transform:none}.nqp-tip b{display:block;font-size:12.5px;font-weight:650}.nqp-tip span{display:block;opacity:.72;margin-top:1px}
#nqp-toasts,.nqp-toasts{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483646;display:grid;gap:8px;width:min(92vw,380px);pointer-events:none}
.nqp-toast{pointer-events:auto;display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:12px;background:#14181d;color:#fff;font:13px/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);border-left:4px solid var(--acc,#e11d2e);white-space:pre-wrap;overflow-wrap:anywhere;animation:nqpt .22s cubic-bezier(.2,.8,.2,1);cursor:pointer;max-height:40vh;overflow:auto}
.nqp-toast.err{border-left-color:#f4212e}.nqp-toast.ok{border-left-color:#2ecc71}
.nqp-toast.out{opacity:0;transform:translateY(8px);transition:opacity .18s,transform .18s}
@keyframes nqpt{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.nqp-toast{animation:none}}
button.ico,.btn.ico{display:inline-grid;place-items:center;width:calc(var(--bh,30px)*1.618);min-width:calc(var(--bh,30px)*1.618);height:var(--bh,30px);padding:0}
button.ico svg.ti,.btn.ico svg.ti{width:var(--icos,18px);height:var(--icos,18px);fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
button.ico .tx,.btn.ico .tx{display:none}
button.ico svg.ti,.btn.ico svg.ti{stroke:var(--ic,currentColor);stroke-width:var(--ist,1.9)}
button.ico.cap-under,.btn.ico.cap-under{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:auto;min-width:calc(var(--bh,30px) + 14px);height:auto;min-height:var(--bh,30px);padding:4px 8px}
button.ico.cap-under .tx,.btn.ico.cap-under .tx{display:block;font-size:10.5px;line-height:1.15;font-weight:600;max-width:8.5em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button.ico.cap-beside,.btn.ico.cap-beside{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:auto;height:auto;min-height:var(--bh,30px);padding:3px var(--bp,10px)}
button.ico.cap-beside .tx,.btn.ico.cap-beside .tx{display:inline;white-space:nowrap}
.ib svg.ti{width:var(--icos,18px);height:var(--icos,18px);fill:none;stroke:var(--ic,currentColor);stroke-width:var(--ist,1.9);stroke-linecap:round;stroke-linejoin:round;pointer-events:none}`;

  function init(scope, opts = {}) {
    const doc = scope.ownerDocument || scope, host = scope.body || scope;
    const st = doc.createElement('style'); st.textContent = CSS; (scope.head || scope).appendChild(st);
    const tip = doc.createElement('div'); tip.className = 'nqp-tip'; host.appendChild(tip);
    const icons = () => !!opts.icons && opts.icons();
    // how buttons show their name: from the look (data-ibtn on the page / panel host); 'auto' keeps the old rule (icons in the small popup only)
    const lookEl = scope.host || doc.documentElement;
    const modeOf = () => { const m = lookEl.getAttribute('data-ibtn') || 'auto'; return m === 'auto' ? (icons() ? 'icon' : 'text') : m; };
    function one(b) {
      if (b.closest('.nqp-tip')) return;
      const k = keyOf(b), e = k && T[k];
      let name = e ? e[0] : '', desc = b.dataset.tipd ?? (b.getAttribute('title') || (e ? e[2] : ''));
      if (!e) {                                    // not in the list: its own text is its name
        const lab = b.querySelector(':scope > .l');   // tabs hold a long and a short label: read one, never both
        name = b.dataset.tip || (b.getAttribute('aria-label') || (lab || b).textContent || '').replace(/\s+/g, ' ').trim();
        if (!name || name.length > 70) name = b.getAttribute('title') || ''; if (!name) return;
        if (desc === name) desc = '';
      } else if (b.hasAttribute('title') && !b.dataset.tipd) desc = b.getAttribute('title');
      if (desc === name) desc = '';
      b.dataset.tip = name; if (desc) b.dataset.tipd = desc; else delete b.dataset.tipd;
      b.removeAttribute('title');
      if (!b.hasAttribute('aria-label') || b.dataset.tipa) { b.setAttribute('aria-label', name); b.dataset.tipa = '1'; }
      if (b.matches('[data-v],.pb,.psi,nav button,.ib')) return;
      let cap; const m = modeOf(), want = !!(e && e[1] && P[e[1]]) && (m !== 'text' || b.hasAttribute('data-ico')), cap0 = m === 'under' ? 'cap-under' : m === 'beside' ? 'cap-beside' : '';
      cap = cap0;
      const has = b.querySelector(':scope > svg.ti');
      if (want && !has) {                                                  // words -> icon (+ caption)
        const txt = b.textContent.replace(/\s+/g, ' ').trim();
        b.dataset.orig = txt; b.textContent = ''; b.classList.add('ico');
        const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ti'); s.innerHTML = P[e[1]];
        const t = doc.createElement('span'); t.className = 'tx'; t.textContent = /[\p{L}\p{N}]/u.test(txt) ? txt : '';   // a lone ✕ / ✓ is the icon's twin: no caption
        b.append(s, t);
      } else if (!want && has && b.querySelector(':scope > .tx')) {                                           // look changed back to words: put the words back
        const t = b.querySelector(':scope > .tx'); b.textContent = b.dataset.orig || (t ? t.textContent : name); b.classList.remove('ico', 'cap-under', 'cap-beside');
      }
      const noCap = b.classList.contains('ico') && !(b.querySelector(':scope > .tx') || {}).textContent;   // glyph-only button: icon alone
      if (noCap) cap = '';
      if (b.classList.contains('ico')) { b.classList.toggle('cap-under', cap === 'cap-under'); b.classList.toggle('cap-beside', cap === 'cap-beside'); }
    }
    function scan() { scope.querySelectorAll('button, .btn').forEach(one); }
    new MutationObserver(() => scan()).observe(lookEl, { attributes: true, attributeFilter: ['data-ibtn'] });   // the look changed
    let raf = 0;
    new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; scan(); }); }).observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    // the tooltip itself
    let timer = 0, cur = null;
    const hide = () => { clearTimeout(timer); cur = null; tip.classList.remove('on'); };
    function show(b) {
      tip.innerHTML = '<b></b><span></span>'; tip.firstChild.textContent = b.dataset.tip;
      const d = tip.lastChild; if (b.dataset.tipd) d.textContent = b.dataset.tipd; else d.remove();
      tip.style.left = '0px'; tip.style.top = '0px'; tip.classList.add('on');
      // Text size is a CSS zoom on <html>: rectangles from getBoundingClientRect are on screen, but left / top are in zoomed units.
      const z = parseFloat(getComputedStyle(doc.documentElement).zoom) || 1, vw = (doc.defaultView || window).innerWidth, vh = (doc.defaultView || window).innerHeight;
      const r = b.getBoundingClientRect(), t = tip.getBoundingClientRect(), w = t.width, h = t.height;
      let top = r.top - h - 8; if (top < 4) top = Math.min(vh - h - 4, r.bottom + 8);
      tip.style.left = Math.max(4, Math.min(vw - w - 4, r.left + r.width / 2 - w / 2)) / z + 'px'; tip.style.top = Math.max(4, top) / z + 'px';
    }
    scope.addEventListener('mouseover', e => {
      const b = e.target.closest && e.target.closest('[data-tip]'); if (b === cur) return;
      hide(); if (!b) return; cur = b; timer = setTimeout(() => cur && show(cur), 280);
    });
    scope.addEventListener('mousedown', hide, true); scope.addEventListener('scroll', hide, true);
    scope.addEventListener('mouseleave', hide); doc.addEventListener && doc.addEventListener('mouseleave', hide);
    // toasts: a calmer replacement for alert() (it does not block, and it goes away by itself)
    const box = doc.createElement('div'); box.className = 'nqp-toasts'; host.appendChild(box);
    function toast(msg, ms) {
      const m = String(msg ?? ''); if (!m) return;
      const bad = /^(failed|error|could not|cannot|that is not|x allows|.*too large|.*is over)|error|failed|not found/i.test(m.split('\n')[0]);
      const good = /^(ok\b|✓|forgot|saved|done|\d+ prompt)/i.test(m);
      const el = doc.createElement('div'); el.className = 'nqp-toast' + (bad ? ' err' : good ? ' ok' : ''); el.textContent = m;
      const gone = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
      el.onclick = gone; box.appendChild(el);
      while (box.children.length > 4) box.firstChild.remove();
      setTimeout(gone, ms || (bad ? 9000 : Math.min(9000, 3200 + m.length * 25)));
    }
    if (opts.toasts) (scope.defaultView || window).alert = toast;
    scan();
    return { scan, toast };
  }
  const svg = k => `<svg class="ti" viewBox="0 0 24 24" aria-hidden="true">${P[k] || ''}</svg>`;
  return { init, T, P, svg };
})();
