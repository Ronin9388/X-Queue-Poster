// preview.js — X-style post preview + queue card. Shared by dashboard.html and the
// sidebar injected into x.com. Needs lib.js (len, mediaPlan) loaded first.
const NQP = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const editing = new Set();
  const aiSt = new Map();   // per queued post while editing: { pid, prev, res, err, busy }

  const THEMES = {
    dark:  '--bg:#000;--card:#0b0b0b;--tx:#e7e9ea;--sub:#71767b;--line:#2f3336',
    dim:   '--bg:#15202b;--card:#1a2633;--tx:#f7f9f9;--sub:#8b98a5;--line:#38444d',
    light: '--bg:#fff;--card:#f7f9f9;--tx:#0f1419;--sub:#536471;--line:#cfd9de',
  };
  // 'auto' (and the old 'dim' on the dashboard): no override, so the cards use the page's own theme colours
  const themeVars = t => THEMES[t] || (t === 'auto' || t == null ? '' : THEMES.dim);
  const pvTheme = t => t === 'dark' || t === 'light' ? t : 'auto';

  const CSS = `
.nqp{color:var(--tx);font:15px/1.3 -apple-system,"Segoe UI",Roboto,system-ui,sans-serif}
.nqp *{box-sizing:border-box}
.nqp .q{background:var(--card);border:1px solid var(--line);border-radius:var(--r,14px);margin:10px 0;overflow:hidden;max-width:600px}
.nqp .q{position:relative;border-color:transparent;box-shadow:var(--sh,0 1px 2px rgba(0,0,0,.3))}
.nqp .q::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--st,var(--sub))}
.nqp .q.draft{--st:#e0a020}.nqp .q.ready{--st:#2ecc71}.nqp .q.failed{--st:#f4212e}.nqp .q.posting{--st:var(--acc,#e11d2e)}
.nqp .q.nw{animation:qin .26s cubic-bezier(.2,.8,.2,1)}
@keyframes qin{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.nqp .q.nw{animation:none}}
.nqp .qh .stt{font-size:10.5px;font-weight:700;letter-spacing:.06em;padding:2px 8px;border-radius:999px;color:var(--st);background:color-mix(in srgb,var(--st) 16%,transparent);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nqp .qh .src{display:inline-flex;align-items:center;gap:5px;min-width:0}
.nqp .qh .src i{font-style:normal;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:700;background:var(--acc-soft,rgba(225,29,46,.18));color:var(--accT,#ff6b76);flex:none}
.nqp .empty.big{display:grid;justify-items:center;gap:6px;text-align:center;padding:26px 12px;color:var(--sub)}
.nqp .empty.big svg{width:84px;height:84px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;opacity:.75}
.nqp .empty.big svg .a{stroke:var(--acc,#e11d2e);opacity:1}
.nqp .empty.big b{color:var(--tx);font-size:15px}.nqp .empty.big span{font-size:13px;max-width:280px}
.nqp .qh{display:flex;gap:8px;align-items:center;padding:8px 12px;font-size:12px;color:var(--sub);flex-wrap:wrap;border-bottom:1px solid var(--line)}
.nqp .qh b{color:var(--tx);letter-spacing:.03em}.nqp .qh .hd{cursor:grab;font-size:16px;color:var(--sub)}
.nqp .qh input{background:var(--bg);color:var(--tx);border:1px solid var(--line);border-radius:6px;padding:2px 6px;font:12px system-ui}
.nqp .pv{background:var(--bg);padding:12px;display:flex;gap:10px}
.nqp .av{width:40px;height:40px;border-radius:50%;background:#536471;flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff}
.nqp .av img{width:100%;height:100%;object-fit:cover;display:block}
.nqp .xm{min-width:0;flex:1}
.nqp .xh{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nqp .xh b{font-weight:700}.nqp .xh span{color:var(--sub)}
.nqp .xt{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:2px}
.nqp .lk{color:#1d9bf0}
.nqp .media{margin-top:12px;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--card)}
.nqp .media img{display:block;width:100%;object-fit:cover}
.nqp .media.g2,.nqp .media.g3,.nqp .media.g4{display:grid;gap:2px;grid-template-columns:1fr 1fr}
.nqp .media.g2 img,.nqp .media.g3 img,.nqp .media.g4 img{aspect-ratio:1;height:100%}
.nqp .media.g3 img:first-child{grid-row:span 2;aspect-ratio:auto}
.nqp .media.vid{padding:26px 12px;text-align:center;background:#000;color:#fff}
.nqp .vb{font-size:34px;line-height:1}.nqp .vn{font-size:13px;opacity:.8;margin-top:4px;overflow-wrap:anywhere}
.nqp .fl{display:flex;flex-wrap:wrap;gap:6px;padding:6px 12px;border-top:1px solid var(--line);font-size:12px}
.nqp .fl span{border:1px solid var(--line);border-radius:999px;padding:2px 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nqp .fl b{cursor:pointer;margin-left:6px;color:#f4212e}
.nqp .cd{margin-top:12px;border:1px solid var(--line);border-radius:16px;overflow:hidden}
.nqp .cd .ci{position:relative;background:var(--card)}
.nqp .cd.big img{display:block;width:100%;aspect-ratio:1.91;object-fit:cover}
.nqp .cd.big .ct{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);background:rgba(0,0,0,.65);color:#fff;padding:1px 6px;border-radius:4px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nqp .cd.big .cf{color:var(--sub);font-size:13px;padding:8px 12px}
.nqp .cd.small{display:flex;min-height:130px}
.nqp .cd.small .ci{width:130px;flex:none;border-right:1px solid var(--line)}
.nqp .cd.small .ci img{display:block;width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
.nqp .cd.small .cb{padding:10px 12px;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px}
.nqp .cd .cf{color:var(--sub);font-size:13px}
.nqp .cd .cb .ctt{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.nqp .cd .cb .cdd{color:var(--sub);font-size:13px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.nqp .acts{display:flex;justify-content:space-between;color:var(--sub);margin-top:12px;max-width:400px}
.nqp .acts svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.nqp .qx{padding:6px 12px;font-size:12px;color:var(--sub);border-top:1px solid var(--line)}.nqp .qx summary{cursor:pointer;color:#e0a020}.nqp .qx p{margin:4px 0;white-space:pre-wrap}
.nqp .qa button.zap{border-color:#e0a020;color:#e0a020}
.nqp .qn{padding:6px 12px;font-size:12px;color:var(--sub);border-top:1px solid var(--line)}
.nqp .qn.warn{color:#e0a020}.nqp .qn.over{color:#f4212e}
.nqp .ed{padding:10px 12px;border-top:1px solid var(--line);display:grid;gap:6px}
.nqp .ed label{font-size:12px;color:var(--sub);margin:0}
.nqp .ed textarea,.nqp .ed input,.nqp .ed select{width:100%;background:var(--bg);color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:6px 8px;font:14px system-ui}
.nqp .ed textarea{min-height:96px;resize:vertical}
.nqp .ai{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.nqp .ai select{flex:1;min-width:120px;width:auto}
.nqp .ai button,.nqp .aip button{background:transparent;color:var(--tx);border:1px solid var(--line);border-radius:999px;padding:4px 12px;cursor:pointer;font:600 12px system-ui}
.nqp .ai button.go{border-color:var(--acc,#8b5cf6);color:var(--accT,#a78bfa)}.nqp .ai button:disabled{opacity:.5;cursor:wait}
.nqp .aip{border:1px solid var(--line);border-radius:8px;padding:8px;display:grid;gap:6px}
.nqp .aip .em{color:#f4212e;white-space:pre-wrap;font-size:13px}.nqp .aip .ab{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.nqp .aip .pc{margin-left:auto;font-size:12px;color:var(--sub)}.nqp .aip .pc.over{color:#f4212e}
.nqp .qa{display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--line);flex-wrap:wrap}
.nqp .qa button{background:transparent;color:var(--tx);border:1px solid var(--line);border-radius:999px;padding:5px 14px;cursor:pointer;font:600 13px system-ui}
.nqp .qa button:hover,.nqp .ai button:hover,.nqp .aip button:hover{border-color:var(--acc,#e11d2e)}
.nqp .qa button.pri{background:var(--acc,#e11d2e);border-color:var(--acc,#e11d2e);color:var(--ink,#fff)}
.nqp .qa .sp{flex:1}
.nqp .empty{color:var(--sub);padding:12px 4px}
.hlw{position:relative;border-radius:8px}.nqp .hlw{background:var(--bg)}
.hlw>textarea{position:relative;z-index:1;display:block;background:transparent!important}
.nqp .hl,.hlw .hl{position:absolute;inset:0;z-index:0;box-sizing:border-box;overflow:hidden;white-space:pre-wrap;overflow-wrap:break-word;color:transparent;pointer-events:none;border:1px solid transparent}
.nqp .hl mark,.hlw .hl mark{background:rgba(244,33,46,.42);color:transparent;border-radius:3px}
.nqp .aiu{margin:2px 0}.nqp .aiu summary{cursor:pointer;color:var(--sub);font-size:12px}.nqp .aiu pre{margin:4px 0 0;max-height:180px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:12px/1.4 ui-monospace,Consolas,monospace;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:6px 8px;color:var(--tx)}
.nqp .aip .ok{color:var(--accT,#7ee787);font-size:13px}
.nqp .qn.over,.nqp .ovr{color:#f4212e}
.nqp h4.hr{margin:14px 0 0;color:var(--sub);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}

.nqp,#panel{--b-bg:color-mix(in srgb,var(--tx) 10%,var(--card));--b-bd:transparent;--b-hbg:color-mix(in srgb,var(--tx) 17%,var(--card));--b-hbd:transparent;--b-fg:var(--tx)}
[data-buttons=solid] .nqp,:host([data-buttons=solid]) .nqp,:host([data-buttons=solid]) #panel{--b-bg:color-mix(in srgb,var(--acc,#e11d2e) 24%,var(--card));--b-hbg:color-mix(in srgb,var(--acc,#e11d2e) 40%,var(--card))}
[data-buttons=outline] .nqp,:host([data-buttons=outline]) .nqp,:host([data-buttons=outline]) #panel{--b-bg:transparent;--b-bd:var(--line);--b-hbg:transparent;--b-hbd:var(--acc,#e11d2e)}
[data-buttons=glass] .nqp,:host([data-buttons=glass]) .nqp,:host([data-buttons=glass]) #panel{--b-bg:color-mix(in srgb,var(--tx) 7%,transparent);--b-bd:color-mix(in srgb,var(--tx) 18%,transparent);--b-hbg:color-mix(in srgb,var(--tx) 14%,transparent);--b-hbd:color-mix(in srgb,var(--tx) 30%,transparent)}
.nqp .qa button,.nqp .ai button,.nqp .aip button{background:var(--b-bg);border:1px solid var(--b-bd);color:var(--b-fg);font-weight:600;transition:background .12s,border-color .12s,transform .08s;min-height:var(--bh,30px);padding:3px var(--bp,12px);font-size:var(--bf,13px)}
.nqp .qa button:hover,.nqp .ai button:hover,.nqp .aip button:hover{background:var(--b-hbg);border-color:var(--b-hbd);transform:translateY(-1px)}
.nqp .qa button:active,.nqp .ai button:active,.nqp .aip button:active{transform:scale(.97)}
.nqp .qh button.gap{display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:20px;height:20px;min-width:0;min-height:0;margin:0;padding:0;border:1px solid transparent;border-radius:5px;background:transparent;box-shadow:none;color:var(--acc,#e11d2e);cursor:pointer;transition:background .12s,box-shadow .12s,transform .08s}
.nqp .qh button.gap:hover{background:var(--b-hbg,rgba(128,128,128,.16));border-color:var(--b-hbd,var(--acc,#e11d2e));box-shadow:0 2px 7px rgba(0,0,0,.28);transform:translateY(-1px)}
.nqp .qh button.gap:active{box-shadow:inset 0 1px 3px rgba(0,0,0,.35);transform:scale(.92)}
.nqp .qa button.pri{background:var(--acc,#e11d2e);border-color:var(--acc,#e11d2e);color:var(--ink,#fff);box-shadow:0 3px 10px color-mix(in srgb,var(--acc,#e11d2e) 30%,transparent)}
.nqp .qa button.pri:hover{background:var(--acc,#e11d2e);filter:brightness(1.08)}
.nqp .qa button.zap{background:color-mix(in srgb,#e0a020 15%,var(--card));border-color:transparent;color:#e0a020}
.nqp .ai button.go{background:color-mix(in srgb,var(--acc,#8b5cf6) 18%,var(--card));border-color:transparent;color:var(--accT,#a78bfa)}
.nqp button.pri,.nqp .qa button.pri{--ic:var(--ink,#fff)}
.nqp .qa button[data-a=del]{background:transparent;border-color:transparent;color:var(--sub);min-width:32px;padding:5px 8px}
.nqp .qa button[data-a=del]:hover{background:color-mix(in srgb,#f4212e 18%,transparent);color:#ff6b74}
[data-buttons=fill] .nqp,:host([data-buttons=fill]) .nqp,:host([data-buttons=fill]) #panel{--b-bg:var(--acc,#e11d2e);--b-bd:transparent;--b-hbg:color-mix(in srgb,var(--acc,#e11d2e) 82%,var(--tx));--b-hbd:transparent;--b-fg:var(--ink,#fff)}
[data-buttons=ghost] .nqp,:host([data-buttons=ghost]) .nqp,:host([data-buttons=ghost]) #panel{--b-bg:transparent;--b-bd:transparent;--b-hbg:color-mix(in srgb,var(--tx) 10%,transparent);--b-hbd:transparent}
/* icon buttons (Looks > Buttons show): icon only, or with a caption under / beside it */
.nqp button.ico{padding:0;width:var(--bh,30px)}
.nqp button.ico.cap-under{padding:4px 8px;width:auto}
.nqp button.ico.cap-beside{padding:3px var(--bp,12px);width:auto}
`;

  const IC = {
    reply: '<path d="M4 5h16v11H9l-5 4z"/>',
    repost: '<path d="M4 10l3-3 3 3M7 7v8a3 3 0 003 3h4M20 14l-3 3-3-3M17 17V9a3 3 0 00-3-3h-4"/>',
    like: '<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.5-7 10-7 10z"/>',
    views: '<path d="M5 20v-8M12 20V4M19 20v-5"/>',
    mark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5M5 14v6h14v-6"/>',
  };
  const acts = ['reply', 'repost', 'like', 'views', 'mark', 'share'].map(k => `<svg viewBox="0 0 24 24">${IC[k]}</svg>`).join('');

  // text -> html, coloured like X: links (shortened like X shows them), #tags, @mentions
  function rich(t) {
    let out = '', last = 0, m;
    const re = /(https?:\/\/\S+)|(^|[\s(])([#@][\p{L}\p{N}_]+)/gu;
    while ((m = re.exec(t))) {
      if (m[1]) {
        out += esc(t.slice(last, m.index));
        const x = m[1].replace(/^https?:\/\/(www\.)?/, '');
        out += `<span class="lk">${esc(x.length > 23 ? x.slice(0, 23) + '…' : x)}</span>`;
      } else {
        out += esc(t.slice(last, m.index + m[2].length)) + `<span class="lk">${esc(m[3])}</span>`;
      }
      last = m.index + m[0].length;
    }
    return out + esc(t.slice(last));
  }
  // ---- text boxes that show the part over X's limit highlighted, like X itself ----
  const hlHtml = (text, max) => {
    const t = String(text ?? ''), i = overflowAt(t, max || 280);
    return (i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i)) + '</mark>') + '\u200b';
  };
  // wrapper markup: the backdrop first, the real textarea (given as html) after it
  const hlBox = (areaHtml, text, max) => `<div class="hlw"><div class="hl" aria-hidden="true">${hlHtml(text, max)}</div>${areaHtml}</div>`;
  // redraw the backdrop of one textarea so it matches the text, scroll position and width exactly
  function hl(ta, max) {
    const b = ta && ta.previousElementSibling;
    if (!b || !b.classList.contains('hl')) return;
    const cs = getComputedStyle(ta), px = k => parseFloat(cs[k]) || 0;
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textTransform', 'tabSize', 'textAlign', 'direction']) b.style[k] = cs[k];
    b.style.borderWidth = cs.borderTopWidth + ' ' + cs.borderRightWidth + ' ' + cs.borderBottomWidth + ' ' + cs.borderLeftWidth;
    b.style.borderRadius = cs.borderTopLeftRadius;
    const bar = Math.max(0, ta.offsetWidth - ta.clientWidth - px('borderLeftWidth') - px('borderRightWidth'));
    b.style.padding = cs.paddingTop + ' ' + (px('paddingRight') + bar) + 'px ' + cs.paddingBottom + ' ' + cs.paddingLeft;
    const key = max + '|' + ta.value;
    if (b._k !== key) { b._k = key; b.innerHTML = hlHtml(ta.value, max); }   // unchanged text: do not touch the DOM (the observer in bind() would loop)
    b.scrollTop = ta.scrollTop;
  }
  const hlAll = (root, max) => root.querySelectorAll('.hlw > textarea').forEach(t => hl(t, max));
  const hostOf = it => { try { return new URL(it.info?.short || it.url).host.replace(/^www\./, ''); } catch { return ''; } };

  // The post as it will look on X. c: {profile, mode, minWidth, max}
  function post(it, c = {}) {
    const info = it.info || {}, p = c.profile || {}, plan = mediaPlan(it, c);
    const img = it.thumb || info.image || '', host = hostOf(it);
    let text = it.text || '', media = '', note = '';
    if (plan.mode === 'files') {
      const fl = it.files, v = fl.find(f => f.mime.startsWith('video/'));
      media = v ? `<div class="media vid"><div class="vb">▶</div><div class="vn">${esc(v.name)} · ${(v.size / 1048576).toFixed(1)} MB</div></div>`
        : `<div class="media g${Math.min(4, fl.length)}">${fl.slice(0, 4).map(f => `<img src="${esc(f.thumb || '')}" alt="">`).join('')}</div>`;
      note = v ? 'Your video is uploaded with the post.' : fl.length + ' photo' + (fl.length === 1 ? '' : 's') + ' from your computer ' + (fl.length === 1 ? 'is' : 'are') + ' uploaded with the post.';
    } else if (plan.mode === 'attach') {
      const r = info.iw && info.ih ? Math.min(2, Math.max(.8, info.iw / info.ih)) : 1.78;
      media = `<div class="media"><img src="${esc(img)}" alt="" style="aspect-ratio:${r}"></div>`;
      note = 'The article photo is attached to the post and shows big.' + ((it.photoCount === 1 ? 1 : it.photoCount > 1 ? 4 : c.count) > 1 && (info.images || []).length > 1 ? ' Up to 4 photos from the article are attached (the preview shows the first).' : '');
    } else if (info.title || img) {
      const big = info.card === 'summary_large_image' && img;
      text = text.replace(/\s*https?:\/\/\S+\s*$/, '');      // X hides the link that becomes the card
      media = big
        ? `<div class="cd big"><div class="ci"><img src="${esc(img)}" alt=""><div class="ct">${esc(info.title)}</div></div><div class="cf">From ${esc(host)}</div></div>`
        : `<div class="cd small"><div class="ci">${img ? `<img src="${esc(img)}" alt="">` : ''}</div><div class="cb"><div class="cf">${esc(host)}</div><div class="ctt">${esc(info.title)}</div><div class="cdd">${esc(info.lead)}</div></div></div>`;
      note = big ? 'Link card with a big photo (the site asks X for it).'
        : 'Small link card: this site does not ask X for the big photo card' + (img ? '. Choose “Attach article photo” to show it big.' : ' and has no photo.');
    }
    if (plan.mode === 'card' && !it.manual && !/https?:\/\//.test(it.text || '')) { media = ''; note = 'No link in the post, so X shows no link card and nothing is attached. Choose “Attach the article photo” to show the photo.'; }
    else if (it.manual && plan.mode !== 'files') note = 'Written by you. Use 📎 to add photos or a video.';
    else if (plan.why) note = 'Showing the link card instead: ' + plan.why + '.';
    const name = p.name || 'Your name', handle = (p.handle || '@yourhandle').replace(/^@?/, '@');
    const av = p.avatar ? `<img src="${esc(p.avatar)}" alt="">` : esc(name.trim().charAt(0).toUpperCase());
    return {
      note,
      html: `<div class="av">${av}</div><div class="xm"><div class="xh"><b>${esc(name)}</b> <span>${esc(handle)} · now</span></div><div class="xt">${rich(text)}</div>${media}<div class="acts">${acts}</div></div>`,
    };
  }

  const counter = (it, c, text) => {
    const n = len(text), max = c.max || 280;
    return `<span class="${n > max ? 'over' : ''}">${n}/${max}</span>`;
  };

  // One queue card: header + preview + (editor) + buttons
  const seen = new Set();
  function card(it, c = {}) {
    const p = post(it, c), ed = editing.has(it.id), st = it.status;
    const when = st === 'ready' && it.time ? `<button class="gap" data-a="quickTime" title="Set a time within the max gap after the previous post" aria-label="Set a time within the max gap"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></button><input type="datetime-local" data-ch="time" value="${tv(it.time)}">${it.spread?.by && it.time > it.spread.by ? '<small>after your range</small>' : ''}` : '';
    const label = st === 'failed' ? 'FAILED' + (it.err ? ': ' + esc(it.err) : '') : st.toUpperCase();
    const fresh = !seen.has(it.id); seen.add(it.id);
    let h = `<div class="q ${st}${fresh && seen.size > 1 ? ' nw' : ''}" data-id="${it.id}"><div class="qh">${st === 'ready' ? '<span class="hd" title="drag to reorder">⠿</span>' : ''}<b class="stt">${label}</b>${when}<span class="src"><i>${hostOf(it) ? esc(hostOf(it).replace(/^www\./, '').charAt(0).toUpperCase()) : '✎'}</i>${esc(hostOf(it) || 'written by you')}</span><span style="margin-left:auto" data-cnt>${counter(it, c, it.text)}</span></div>`;
    h += `<div class="pv" data-pv>${p.html}</div>`;
    if (it.files && it.files.length) h += '<div class="fl">' + it.files.map(f => `<span>${f.mime.startsWith('video/') ? '🎬' : '🖼'} ${esc(f.name)}<b data-a="rmfile" data-fid="${f.id}" title="Remove">✕</b></span>`).join('') + '</div>';
    if (st === 'failed' && it.err) {
      const ex = explainError(it.err);
      h += `<details class="qx"><summary>What does this error mean?</summary>` + (ex
        ? `<p><b>What it means:</b> ${esc(ex.what)}</p><p><b>Why it happens:</b> ${esc(ex.why)}</p><p><b>What to do:</b> ${esc(ex.fix)}</p>`
        : `<p>${esc(it.err)}</p><p>No specific explanation for this one. Press Retry; if it repeats, open x.com in this Chrome, check you are logged in, and try ⚡ Post anyway.</p>`) + '</details>';
    }
    if (p.note) h += `<div class="qn" data-note>${esc(p.note)}</div>`;
    if (ed) {
      const m = it.media || '', ai = aiSt.get(it.id) || {};
      h += `<div class="ed"><label>Post text <small>(anything over the limit is highlighted, like on X)</small></label>${hlBox(`<textarea data-f="text">${esc(it.text)}</textarea>`, it.text, c.max)}
<div class="ai"><button class="go" data-a="ai" title="Rewrite the text above with AI, using the prompt chosen here">✨ AI</button><select data-ai="pid" title="Prompt used by the AI button">${(c.ai?.prompts || []).map(x => `<option value="${esc(x.id)}" ${x.id === (ai.pid || c.ai?.promptId) ? 'selected' : ''}>${esc(x.title)}</option>`).join('') || '<option value="">(default prompt)</option>'}</select><button data-a="aiundo" ${ai.prev == null ? 'hidden' : ''} title="Put back the text from before the AI changed it">↩ Undo</button></div>
${ai.res != null || ai.err || ai.applied ? `<div class="aip" data-aip>${ai.err ? `<div class="em">${esc(ai.err)}</div>` : ai.applied ? '<div class="ok">✓ The AI text was put in the box above. ↩ Undo brings your text back.</div>' : hlBox(`<textarea data-ai="res">${esc(ai.res)}</textarea>`, ai.res, c.max)}${ai.prompt ? `<details class="aiu"><summary>Prompt used for this answer${ai.via ? ' · ' + esc(ai.via) : ''}</summary><pre>${esc(ai.prompt)}</pre></details>` : ''}<div class="ab">${ai.err || ai.applied ? '' : '<button data-a="aiuse">Use</button>'}<button data-a="aire">${ai.err ? 'Try again' : 'Regenerate'}</button><button data-a="aino">${ai.applied ? 'Close' : 'Discard'}</button>${ai.err || ai.applied ? '' : `<span class="pc" data-aipc>${counter(it, c, ai.res)}</span>`}</div></div>` : ''}
<label>Photo</label><select data-f="media">
<option value="" ${m === '' ? 'selected' : ''}>Default from settings</option>
<option value="attach" ${m === 'attach' ? 'selected' : ''}>Attach the article photo (shows big)</option>
<option value="card" ${m === 'card' ? 'selected' : ''}>Link card only (no upload)</option></select>
${(it.info?.images || []).length > 1 && !(it.files && it.files.length) ? `<label>Photos in this post (this article has ${it.info.images.length})</label><select data-f="photos"><option value="" ${!it.photoCount ? 'selected' : ''}>Default from settings</option><option value="1" ${it.photoCount === 1 ? 'selected' : ''}>Single photo</option><option value="4" ${it.photoCount === 4 ? 'selected' : ''}>Multiple (up to 4)</option></select>` : ''}
<label>Photo link (change it to use another photo)</label><input data-f="image" value="${esc(it.info?.image || '')}" placeholder="https://…/photo.jpg"></div>`;
    }
    h += '<div class="qa">';
    if (st === 'posting') h += '<small>Posting…</small>';
    else {
      h += ed ? '<button class="pri" data-a="save">Save</button><button data-a="cancel">Cancel</button>' : '<button data-a="edit">Edit</button>';
      if (!ed) {
        if (st === 'ready') h += '<button class="pri" data-a="postNow" title="Post now, but only if the spacing rules allow it">Post now</button>';
        if (st === 'draft') h += '<button class="pri" data-a="approve">Approve</button>';
        if (st === 'failed') h += '<button class="pri" data-a="retry">Retry</button>';
        h += '<button class="zap" data-a="postAnyway" title="Post this right now, ignoring the schedule, the gap and per-hour limits, and the approval step">⚡ Post anyway</button>';
      }
      h += '<button data-a="pick" title="Add photos (up to 4) or one video from this computer">📎 Photo / video</button><input type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime">';
      h += '<span class="sp"></span><button data-a="del" title="Remove">✕</button>';
    }
    return h + '</div></div>';
  }
  const tv = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

  // The whole list. items: queue items; c: context; header per hour for ready posts
  function list(items, c = {}) {
    if (!items.length) return `<div class="empty big"><svg viewBox="0 0 64 64"><rect x="10" y="14" width="44" height="36" rx="6"/><path d="M10 34h13l3 5h12l3-5h13"/><path class="a" d="M32 8v10M27 13l5-5 5 5"/></svg><b>Nothing in the queue</b><span>Paste article links above, or add a site in Settings and press Pull.</span></div>`;
    const rd = items.filter(x => x.status === 'ready'), oth = items.filter(x => x.status !== 'ready');
    const hk = t => { const d = new Date(t); return d.toDateString() + d.getHours(); };
    let h = '', last = '';
    oth.forEach(x => { h += card(x, c); });
    rd.forEach(x => {
      const k = hk(x.time);
      if (k !== last) { last = k; h += `<h4 class="hr">${new Date(x.time).toLocaleString([], { weekday: 'short', hour: 'numeric' })} hour · ${rd.filter(y => hk(y.time) === k).length}/${c.cap || 10}</h4>`; }
      h += card(x, c);
    });
    return h;
  }


  // ---- AI button inside the editor: one call per press, never automatic ----
  async function aiAct(api, q, id, a) {
    const st = aiSt.get(id) || {}, ta = q.querySelector('[data-f=text]'), ask = api.ask || api.send;
    aiSt.set(id, st);
    const setText = v => { ta.value = v; ta.dispatchEvent(new Event('input', { bubbles: true })); };   // refreshes the live preview + counter
    const undo = q.querySelector('[data-a=aiundo]');
    if (a === 'aiundo') { if (st.prev != null) setText(st.prev); st.prev = null; if (undo) undo.hidden = true; return; }
    if (a === 'aino') { st.res = st.err = null; st.applied = false; return api.redraw(); }
    if (a === 'aiuse') {
      const r = q.querySelector('[data-ai=res]'); if (!r) return;
      st.prev = ta.value; setText(r.value); st.res = st.err = null; st.applied = false;
      if (api.ctx().ai?.collapse !== false) { q.querySelector('[data-aip]')?.remove(); } if (undo) undo.hidden = false;
      return;
    }
    // 'ai' or 'aire'
    if (st.busy) return;
    if (!ta.value.trim()) return alert('Write something first, even a rough draft or a few keywords.');
    const sel = q.querySelector('[data-ai=pid]'), btn = q.querySelector('[data-a=ai]');
    st.pid = sel ? sel.value : st.pid; st.busy = true;
    if (btn) { btn.disabled = true; btn.textContent = 'AI…'; }
    const r = await ask({ type: 'aiWrite', text: ta.value, promptId: st.pid || undefined }) || { error: 'No answer from the extension.' };
    st.prompt = r.prompt || ''; st.via = r.via || '';
    st.busy = false;
    const cur = api.root?.querySelector?.(`[data-id="${id}"]`) || document.querySelector(`[data-id="${id}"]`) || q;   // the card may have been redrawn meanwhile
    const b2 = cur.querySelector('[data-a=ai]'); if (b2) { b2.disabled = false; b2.textContent = '✨ AI'; }
    if (!editing.has(id)) return;
    if (!r.error && api.ctx().ai?.mode === 'auto') {
      const t2 = cur.querySelector('[data-f=text]'); if (!t2) return;
      st.prev = t2.value; t2.value = r.text; t2.dispatchEvent(new Event('input', { bubbles: true }));
      const u = cur.querySelector('[data-a=aiundo]'); if (u) u.hidden = false;
      st.err = ''; st.res = null; st.applied = true;
    } else { st.applied = false; st.err = r.error || ''; st.res = r.error ? null : r.text; }
    const t = cur.querySelector('[data-f=text]'), keep = t ? t.value : null;
    // draw just this card's AI panel, without redrawing the list (keeps unsaved edits)
    const old = cur.querySelector('[data-aip]'); if (old) old.remove();
    const tmp = document.createElement('div'); tmp.innerHTML = card({ ...(api.item(id) || {}), id, text: keep ?? '' }, { ...api.ctx(), }); 
    const nw = tmp.querySelector('[data-aip]'); if (nw) { cur.querySelector('.ai')?.after(nw); hlAll(nw, api.ctx().max); }
  }

  // Events. root: element holding the list. api: { send(msg), ctx(), item(id), redraw() }
  function bind(root, api, o = {}) {
    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const q = b.closest('[data-id]'), id = q.dataset.id, a = b.dataset.a;
      if (a === 'pick') { q.querySelector('input[type=file]').click(); return; }
      if (a === 'rmfile') { api.send({ type: 'delFile', id, fid: b.dataset.fid }); return; }
      if (a.startsWith('ai')) return aiAct(api, q, id, a);
      if (a === 'edit') { editing.add(id); return api.redraw(); }
      if (a === 'cancel') { editing.delete(id); aiSt.delete(id); return api.redraw(); }
      if (a === 'save') {
        const f = k => q.querySelector(`[data-f=${k}]`), lim = api.ctx().max || 280;
        if (overflowAt(f('text').value, lim) >= 0) return alert('This post is over ' + lim + ' characters. Shorten the highlighted part first (X would not post it either).');
        const r = await api.send({ type: 'saveItem', id, text: f('text').value, media: f('media').value, image: f('image').value, photos: f('photos') ? +f('photos').value || 0 : (api.item(id)?.photoCount || 0) });
        if (!r || !r.error) { editing.delete(id); aiSt.delete(id); }
        return api.redraw();
      }
      if (a === 'del') { editing.delete(id); aiSt.delete(id); }
      api.send({ type: a, id });
    });
    const setClock = el => {
      delete el.dataset.typing;
      const id = el.closest('[data-id]').dataset.id, t = new Date(el.value).getTime();
      if (!t || el.value === el.defaultValue) return;
      el.defaultValue = el.value;
      el.blur();                                     // so the list can redraw and the post moves to its new place
      return api.send({ type: 'setTime', id, t });
    };
    const isClock = e => e.target.dataset?.ch === 'time';
    root.addEventListener('keydown', e => {
      if (!isClock(e)) return;
      if (e.key === 'Enter') { e.preventDefault(); setClock(e.target); }
      else if (/^(\d|Arrow(Up|Down)|Backspace|Delete)$/.test(e.key)) e.target.dataset.typing = '1';
    });
    root.addEventListener('pointerdown', e => { if (isClock(e)) delete e.target.dataset.typing; });
    root.addEventListener('focusout', e => { if (isClock(e) && e.target.dataset.typing) setClock(e.target); });
    root.addEventListener('change', async e => {
      if (e.target.type === 'file') {
        const q = e.target.closest('[data-id]'), fs = [...e.target.files];
        e.target.value = '';
        if (!q || !fs.length) return;
        const big = fs.find(f => f.size > (f.type.startsWith('video/') ? 30 : 5) * 1048576);
        if (big) return alert('"' + big.name + '" is too large (photos up to 5 MB, videos up to 30 MB).');
        const rd = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
        const files = [];
        for (const f of fs) files.push({ name: f.name, mime: f.type || (/\.mp4$/i.test(f.name) ? 'video/mp4' : ''), b64: await rd(f) });
        return api.send({ type: 'addFiles', id: q.dataset.id, files });
      }
      if (e.target.dataset.ch === 'time' && !e.target.dataset.typing) return setClock(e.target);
    });
    // live preview while typing / changing the photo option
    const live = e => {
      if (e.target.dataset.ai === 'res') { const c0 = api.ctx(), pc = e.target.closest('[data-id]').querySelector('[data-aipc]'); if (pc) pc.innerHTML = counter({}, c0, e.target.value); hl(e.target, c0.max); return; }
      const q = e.target.closest('[data-id]');
      if (!q || !e.target.dataset.f) return;
      const it = api.item(q.dataset.id);
      if (!it) return;
      const f = k => q.querySelector(`[data-f=${k}]`);
      const c = api.ctx(), t = { ...it, text: f('text').value, media: f('media').value || undefined, photoCount: f('photos') ? +f('photos').value || undefined : it.photoCount, info: { ...(it.info || {}), image: f('image').value || it.info?.image } };
      const p = post(t, c);
      q.querySelector('[data-pv]').innerHTML = p.html;
      const n = q.querySelector('[data-note]'); if (n) n.textContent = p.note;
      q.querySelector('[data-cnt]').innerHTML = counter(t, c, t.text);
      if (e.target.dataset.f === 'text') hl(e.target, c.max);
    };
    root.addEventListener('input', live);
    root.addEventListener('change', live);
    root.addEventListener('scroll', e => { if (e.target.matches?.('.hlw > textarea')) hl(e.target, api.ctx().max); }, true);
    new MutationObserver(() => hlAll(root, api.ctx().max)).observe(root, { childList: true, subtree: true });   // a redraw / new panel: line the backdrops up
    if (o.drag) {
      let drag;
      root.addEventListener('mousedown', e => { if (e.target.classList.contains('hd')) e.target.closest('.q').draggable = true; });
      root.addEventListener('dragstart', e => { drag = e.target.closest('.q'); });
      root.addEventListener('dragover', e => {
        e.preventDefault();
        const t = e.target.closest('.q.ready');
        if (t && drag && t !== drag) { const r = t.getBoundingClientRect(); t.parentNode.insertBefore(drag, e.clientY > r.top + r.height / 2 ? t.nextSibling : t); }
      });
      root.addEventListener('dragend', () => {
        if (drag) drag.draggable = false;
        api.send({ type: 'reorder', ids: [...root.querySelectorAll('.q.ready')].map(x => x.dataset.id) });
      });
    }
  }
  const busy = root => { const a = root.activeElement || document.activeElement; return !!(a && root.contains && root.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName)); };

  return { CSS, themeVars, pvTheme, post, card, list, bind, busy, editing, esc, hl, hlHtml, hlBox, hlAll };
})();
if (typeof module !== 'undefined') module.exports = NQP;
