// skins.js — the "Looks" system: Persian skin colours, colour modes, and the floating colour slide.
// Pure helpers at the top (also loaded by background.js for the right-click menu and by Node tests);
// the DOM helpers at the bottom are only called from pages.
const NQP_SKIN = (() => {
  // id, Persian name, transliteration, English, accent colour
  const PERSIAN = [
    ['blood', 'Blood moon', '#E11D2E'],
    ['p-red', 'Persian red', '#CC3333'],
    ['p-orange', 'Persian orange', '#D99058'],
    ['p-plum', 'Persian plum', '#701C1C'],
    ['p-pink', 'Persian pink', '#F77FBE'],
    ['p-rose', 'Persian rose', '#FE28A2'],
    ['p-indigo', 'Persian indigo', '#32127A'],
    ['p-blue', 'Persian blue', '#1C39BB'],
    ['p-green', 'Persian green', '#00A693'],
  ].map(([id, en, hex]) => ({ id, en, hex }));
  const DEFAULT = { skin: 'blood', custom: '#E11D2E', cbg: '', ccard: '', ctx: '', csh: '', mode: 'dark', surface: 'classic', depth: 'raised', buttons: 'soft', bsize: 'compact', icons: 'normal', font: 'system', size: 'normal', corners: 'round', density: 'comfortable',
    ibtn: 'auto', istroke: 'normal', icolor: 'text', check: 'auto', sb: 'x', tabsize: 'normal', tbsize: 'normal', hideTabs: [], hidePop: [], hideSide: [] };   // plus auto + saved, added below
  const MODES = [['dark', 'Night'], ['light', 'Day'], ['system', 'Auto']];
  const SURFACES = [['classic', 'Classic'], ['tint', 'Tinted'], ['pure', 'Pure']];   // a 4th, 'custom', is set by the Custom theme
  const DEPTH = [['flat', 'Flat'], ['raised', 'Soft'], ['deep', 'Deep']];
  const BUTTONS = [['soft', 'Soft'], ['solid', 'Tinted'], ['outline', 'Outline'], ['glass', 'Glass'], ['fill', 'Solid'], ['ghost', 'Ghost']];
  const BSIZES = [['compact', 'Compact', 30, 13, 10], ['normal', 'Normal', 36, 14, 13], ['large', 'Large', 44, 15, 16]];
  const ICONS = [['small', 'Small', 32, 16], ['normal', 'Normal', 38, 18], ['large', 'Large', 46, 22]];
  const FONTS = [['system', 'Clean', '"Segoe UI Variable","Segoe UI",system-ui,-apple-system,sans-serif'], ['soft', 'Soft', '"Nunito","Quicksand","Segoe UI Variable Display",ui-rounded,system-ui,sans-serif'], ['persian', 'Persian', '"Vazirmatn","Vazir","IRANSans","Segoe UI","Tahoma",system-ui,sans-serif']];
  const PRESETS = [
    { id: 'blood', name: 'Blood moon', look: { skin: 'blood', mode: 'dark', surface: 'classic', depth: 'raised', corners: 'round' } },
    { id: 'midnight', name: 'Midnight', look: { skin: 'p-blue', mode: 'dark', surface: 'tint', depth: 'raised', corners: 'round' } },
    { id: 'forest', name: 'Forest', look: { skin: 'p-green', mode: 'dark', surface: 'tint', depth: 'raised', corners: 'round' } },
    { id: 'oled', name: 'Black', look: { skin: 'p-rose', mode: 'dark', surface: 'pure', depth: 'flat', corners: 'square' } },
    { id: 'paper', name: 'Paper', look: { skin: 'p-blue', mode: 'light', surface: 'pure', depth: 'raised', corners: 'round' } },
    { id: 'sand', name: 'Sand', look: { skin: 'p-orange', mode: 'light', surface: 'tint', depth: 'raised', corners: 'round' } },
  ];
  // how buttons show their name: auto = as before (icons only in the small popup), text = words only everywhere,
  // icon = icon only (name on hover), under = icon with a short caption under it, beside = icon with the caption next to it
  const IBTN = [['auto', 'Automatic'], ['text', 'Words only'], ['icon', 'Icons only'], ['under', 'Caption below'], ['beside', 'Caption beside']];
  // Which tabs and toolbar buttons the small popup and the x.com sidebar show. (Looks stays visible so you can always get back.)
  const TABS = [['queue', 'Queue'], ['compose', 'Write'], ['multi', 'Links'], ['feeds', 'Feeds'], ['builder', 'Builder'], ['ai', 'AI']];
  const TOOLS = [['pull', 'Pull'], ['appr', 'Approve all'], ['rej', 'Disapprove all'], ['rebuild', 'Rebuild'], ['rmFailed', 'Remove failed'], ['rmAll', 'Remove all'], ['forget', 'Forget removed'], ['clear', 'Clear posted']];
  const SIDE_TOOLS = TOOLS.slice(0, 6);                                  // the sidebar has no Forget / Clear
  const TABSIZES = [['small', 'Small', 11, 16, 6, 46], ['normal', 'Medium', 12, 20, 10, 62], ['large', 'Large', 14, 24, 14, 78]];   // id, name, font, icon, padding, min width
  const TBSIZES = [['small', 'Small', -4], ['normal', 'Medium', 0], ['large', 'Large', 6]];                                          // toolbar buttons: extra px on the button size
  const ISTROKE = [['light', 'Thin', 1.4], ['normal', 'Normal', 1.9], ['bold', 'Bold', 2.5]];
  const ICOLOR = [['text', 'Same as text'], ['accent', 'Accent colour']];
  const CHECKS = [['auto', 'Automatic'], ['native', 'Browser (old)'], ['switch', 'Switch'], ['box', 'Rounded box'], ['round', 'Round']];
  const SIDEBAR = [['x', 'Follow X'], ['skin', 'Use my look']];                   // the panel injected into x.com
  const AUTO_MODES = [['off', 'Off'], ['daynight', 'Day & night'], ['cycle', 'Rotate']];
  const EVERY = [[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [720, '12 hours'], [1440, '1 day']];
  const AUTO_DEFAULT = { mode: 'off', every: 60, order: 'order', day: 'paper', night: 'midnight', dayFrom: 7, nightFrom: 19, pool: [] };
  // Old looks: the way the extension looked before, and X's own three themes. They set the old button / checkbox styles too.
  const OLD = [
    { id: 'o-classic', name: 'Classic', old: true, look: { skin: 'blood', mode: 'dark', surface: 'classic', depth: 'flat', corners: 'square', buttons: 'soft', ibtn: 'text', check: 'native', icolor: 'text', istroke: 'normal', font: 'system' } },
    { id: 'o-dim', name: 'X Dim', old: true, look: { skin: 'p-blue', mode: 'dark', surface: 'custom', cbg: '#15202b', ccard: '#1e2732', ctx: '#f7f9f9', csh: '#000000', depth: 'raised', corners: 'round', ibtn: 'auto', check: 'auto' } },
    { id: 'o-lights', name: 'X Lights out', old: true, look: { skin: 'p-blue', mode: 'dark', surface: 'pure', depth: 'flat', corners: 'round', ibtn: 'auto', check: 'auto' } },
    { id: 'o-light', name: 'X Light', old: true, look: { skin: 'p-blue', mode: 'light', surface: 'pure', depth: 'flat', corners: 'round', ibtn: 'auto', check: 'auto' } },
  ];
  DEFAULT.auto = { ...AUTO_DEFAULT }; DEFAULT.saved = [];
  const SIZES = [['small', 'Small', 0.92], ['normal', 'Normal', 1], ['large', 'Large', 1.12]];
  const CORNERS = [['square', 'Square', 4], ['round', 'Rounded', 14], ['pill', 'Very round', 20]];
  const DENSITY = [['compact', 'Compact'], ['comfortable', 'Normal'], ['roomy', 'Roomy']];
  const PREVIEW = [['auto', 'Match theme'], ['dark', 'Dark'], ['light', 'Light']];   // old saved 'dim' counts as Match theme
  const skinById = id => PERSIAN.find(s => s.id === id) || PERSIAN[0];
  const isHex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

  // ---------- colour maths ----------
  const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) {
      s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function hsl2hex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return rgb2hex(f(0) * 255, f(8) * 255, f(4) * 255);
  }
  const lum = hex => { const c = hex2rgb(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, t) => { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };
  const inkFor = hex => contrast(hex, '#ffffff') >= contrast(hex, '#101418') ? '#ffffff' : '#101418';
  // the accent, nudged lighter (dark surfaces) or darker (light surfaces) until it can be read as text on every surface in `bgs`
  function readable(hex, bgs, min = 4.5) {
    bgs = [].concat(bgs);
    let [h, s, l] = rgb2hsl(...hex2rgb(hex)), out = hex;
    const dark = lum(bgs[0]) < .4, ok = c => bgs.every(b => contrast(c, b) >= min);
    for (let i = 0; i < 50 && !ok(out); i++) { l += dark ? 2 : -2; out = hsl2hex(h, s, Math.max(0, Math.min(100, l))); }
    return out;
  }

  // ---------- one skin + mode -> CSS custom properties ----------
  // The user's own surface colours (Custom theme): page, cards and text; the rest is worked out from them.
  function customRaw(ex = {}) {
    const bg = isHex(ex.cbg) ? ex.cbg.toLowerCase() : '#0f1419', dark = lum(bg) < .4;
    const tx = isHex(ex.ctx) ? ex.ctx.toLowerCase() : dark ? '#e7e9ea' : '#0f1419';
    const card = isHex(ex.ccard) ? ex.ccard.toLowerCase() : mix(bg, dark ? '#ffffff' : '#000000', dark ? .06 : .04);
    return { bg, card, inp: mix(card, tx, .07), line: mix(card, tx, .2), tx, mut: mix(tx, bg, .42), light: !dark };
  }
  const isLight = (L, sysDark = true) => L.surface === 'custom' ? customRaw(L).light : resolveMode(L.mode, sysDark) === 'light';
  function palette(skinId, mode, surface = 'classic', custom = '', ex = {}) {
    const a = skinId === 'custom' && isHex(custom) ? custom.toUpperCase() : skinById(skinId).hex;
    const light = surface === 'custom' ? customRaw(ex).light : mode === 'light', [h, s0] = rgb2hsl(...hex2rgb(a)), t = Math.max(10, Math.min(26, s0 * .32));
    const SUR = {
      classic: light ? { bg: '#eef1f4', card: '#ffffff', inp: '#f4f6f8', line: '#d1d8de', tx: '#0f1419', mut: '#546270' }
                     : { bg: '#0f1419', card: '#16202a', inp: '#1b232c', line: '#2f3b46', tx: '#e7e9ea', mut: '#8899a6' },
      pure: light ? { bg: '#ffffff', card: '#f6f6f7', inp: '#eeeff1', line: '#dcdde0', tx: '#0a0a0b', mut: '#5b5e64' }
                  : { bg: '#000000', card: '#0d0d0e', inp: '#161618', line: '#2a2a2d', tx: '#f2f2f3', mut: '#8e9096' },
    };
    let raw = SUR[surface];
    if (surface === 'tint') {
      const M = light ? { bg: [t + 18, 96], card: [Math.min(40, t + 18), 99], inp: [t + 12, 93], line: [t + 6, 82], tx: [24, 12], mut: [10, 36] }
                      : { bg: [t, 7], card: [t, 11], inp: [t, 15], line: [t, 23], tx: [10, 93], mut: [8, 66] };
      raw = Object.fromEntries(Object.entries(M).map(([k, v]) => [k, hsl2hex(h, v[0], v[1])]));
    }
    if (surface === 'custom') raw = customRaw(ex);
    raw = raw || SUR.classic;
    const accT = readable(a, [raw.bg, raw.card, raw.inp]);
    const [r, g, b] = hex2rgb(a);
    return {
      raw: { ...raw, acc: a, ink: inkFor(a), accT }, vars: {
        '--acc': a, '--ink': inkFor(a), '--accT': accT, '--acc-soft': `rgba(${r},${g},${b},${light ? .12 : .18})`,
        '--bg': raw.bg, '--card': raw.card, '--in': raw.inp, '--line': raw.line, '--tx': raw.tx, '--mut': raw.mut, '--sub': raw.mut,
      },
    };
  }
  // Models you can pick for automatic looks: built-in themes, old looks, and the looks you saved
  const models = saved => [...PRESETS.map(p => ({ id: p.id, name: p.name, look: p.look })), ...OLD.map(o => ({ id: o.id, name: o.name, look: o.look, old: true })), ...(saved || []).map(v => ({ id: 's:' + v.id, name: v.name, look: v.look, saved: true }))];
  function cleanAuto(a = {}) {
    const n = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Number.isFinite(+v) && v !== '' && v != null ? +v : d)), D = AUTO_DEFAULT;
    return {
      mode: AUTO_MODES.some(m => m[0] === a.mode) ? a.mode : D.mode, every: EVERY.some(e => e[0] === +a.every) ? +a.every : D.every,
      order: a.order === 'random' ? 'random' : 'order', day: String(a.day || D.day).slice(0, 40), night: String(a.night || D.night).slice(0, 40),
      dayFrom: Math.round(n(a.dayFrom, 0, 23, D.dayFrom)), nightFrom: Math.round(n(a.nightFrom, 0, 23, D.nightFrom)),
      pool: [...new Set((Array.isArray(a.pool) ? a.pool : []).map(x => String(x).slice(0, 40)))].slice(0, 40),
    };
  }
  function cleanSaved(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(v => ({ id: String(v?.id || '').replace(/[^\w-]/g, '').slice(0, 24), name: String(v?.name || '').trim().slice(0, 40), look: core(v?.look) }))
      .filter(v => v.id && v.name && !seen.has(v.id) && seen.add(v.id)).slice(0, 24);
  }
  // ---------- Layouts: how the Looks tab arranges its settings (separate from colours, so themes and saved looks never touch it) ----------
  // cols: tiles per row · names: where a setting's name sits · ctl: strip / square (joined) or chips (separate) · box: cards, flat, or one card with lines
  // head: group heading style · h: control height · gap: space between tiles · max: page width (0 = full) · caps: capital names · share: width of the name column (%)
  const LY_KEYS = [['cols', 'Columns'], ['names', 'Names'], ['ctl', 'Controls'], ['box', 'Boxes'], ['head', 'Headings'], ['h', 'Height'], ['gap', 'Spacing'], ['max', 'Width'], ['caps', 'Capitals'], ['share', 'Name column']];
  const LY_OPTS = { cols: [[1, 'One'], [2, 'Two'], [3, 'Three']], names: [['left', 'Left'], ['top', 'Top'], ['center', 'Centre']], ctl: [['strip', 'Strip'], ['square', 'Square'], ['chips', 'Chips']],
    box: [['card', 'Cards'], ['flat', 'Flat'], ['lines', 'Lines']], head: [['line', 'Line'], ['bar', 'Bar'], ['plain', 'Plain']], h: [[26, 'Small'], [30, 'Medium'], [36, 'Large']],
    gap: [[6, 'Tight'], [10, 'Normal'], [16, 'Wide']], max: [[700, 'Narrow'], [900, 'Wide'], [0, 'Full']], caps: [[0, 'Normal'], [1, 'Capitals']], share: [[30, '30%'], [38, '38%'], [50, '50%']] };
  const LY_DEFAULT = { cols: 2, names: 'left', ctl: 'strip', box: 'card', head: 'line', h: 30, gap: 10, max: 0, caps: 0, share: 38 };
  const LAYOUTS = [
    { id: 'a', name: 'Side by side', p: { ...LY_DEFAULT } },
    { id: 'b', name: 'One column', p: { ...LY_DEFAULT, cols: 1, box: 'lines', max: 700 } },
    { id: 'c', name: 'Cards', p: { ...LY_DEFAULT, names: 'top', head: 'bar', caps: 1 } },
    { id: 'd', name: 'Buttons', p: { ...LY_DEFAULT, names: 'top', ctl: 'chips', h: 32, gap: 12 } },
    { id: 'e', name: 'Dense', p: { ...LY_DEFAULT, cols: 3, names: 'top', head: 'plain', h: 26, gap: 8, caps: 1 } },
    { id: 'f', name: 'Roomy', p: { ...LY_DEFAULT, cols: 1, ctl: 'chips', head: 'bar', h: 36, gap: 16, max: 700, share: 50 } },
    { id: 'g', name: 'Minimal', p: { ...LY_DEFAULT, ctl: 'square', box: 'flat', head: 'plain', h: 28, gap: 8, max: 900 } },
  ];
  function cleanLayoutP(p) {
    p = p || {}; const out = {};
    for (const [k] of LY_KEYS) { const o = LY_OPTS[k].find(x => String(x[0]) === String(p[k])); out[k] = o ? o[0] : LY_DEFAULT[k]; }
    return out;
  }
  function cleanLayouts(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(v => ({ id: String(v?.id || '').replace(/[^\w-]/g, '').slice(0, 24), name: String(v?.name || '').trim().slice(0, 30), p: cleanLayoutP(v?.p) }))
      .filter(v => v.id && v.name && !seen.has(v.id) && seen.add(v.id)).slice(0, 24);
  }
  // the layout in force, as saved (raw), and as it is drawn (a joined card has one column; three columns put the name on top)
  const layoutRaw = L => L.layout === 'draft' && L.ldraft ? L.ldraft : (LAYOUTS.find(x => x.id === L.layout) || L.layouts.find(x => x.id === L.layout) || LAYOUTS[0]).p;
  const layoutOf = L => { const p = { ...layoutRaw(L) }; if (p.box === 'lines') p.cols = 1; if (p.cols >= 3 && p.names === 'left') p.names = 'top'; return p; };
  // where the tabs sit (top / left / right) and how they look when they sit at the side; kept out of core like layouts
  const TAB_OPTS = { pos: [['top', 'Top'], ['left', 'Left'], ['right', 'Right']], w: [['slim', 'Slim'], ['normal', 'Medium'], ['wide', 'Wide']], label: [['auto', 'Auto'], ['icon', 'Icons'], ['text', 'Text'], ['beside', 'Both']], shape: [['line', 'Line'], ['pill', 'Pill'], ['block', 'Block']], gap: [['tight', 'Tight'], ['normal', 'Normal'], ['wide', 'Wide']] };
  const TAB_DEFAULT = { pos: 'top', w: 'normal', label: 'auto', shape: 'line', gap: 'normal' };
  const TAB_W = { slim: 64, normal: 176, wide: 232 }, TAB_GAP = { tight: 1, normal: 4, wide: 10 };
  const cleanTabs = t => { t = t || {}; const o = {}; for (const k in TAB_DEFAULT) o[k] = TAB_OPTS[k].some(x => x[0] === t[k]) ? t[k] : TAB_DEFAULT[k]; return o; };
  const tabLabel = (T, ib) => T.label !== 'auto' ? T.label : T.pos === 'top' ? ({ icon: 'icon', text: 'text', beside: 'beside' }[ib] || 'auto') : T.w === 'slim' ? 'icon' : ib === 'text' ? 'text' : ib === 'icon' ? 'icon' : 'beside';
  const clean = (l = {}) => ({ ...core(l), tabs: cleanTabs(l.tabs), auto: cleanAuto(l.auto), saved: cleanSaved(l.saved),
    layout: /^[\w-]{1,24}$/.test(String(l.layout || '')) ? String(l.layout) : 'a', layouts: cleanLayouts(l.layouts), ldraft: l.ldraft ? cleanLayoutP(l.ldraft) : null });
  function core(l = {}) {
    l = l || {};
    const has = (list, v) => list.some(x => x[0] === v);
    return {
      skin: l.skin === 'custom' || PERSIAN.some(s => s.id === l.skin) ? l.skin : DEFAULT.skin,
      custom: isHex(l.custom) ? l.custom.toUpperCase() : DEFAULT.custom,
      cbg: isHex(l.cbg) ? l.cbg.toLowerCase() : '', ccard: isHex(l.ccard) ? l.ccard.toLowerCase() : '', ctx: isHex(l.ctx) ? l.ctx.toLowerCase() : '', csh: isHex(l.csh) ? l.csh.toLowerCase() : '',
      mode: has(MODES, l.mode) ? l.mode : DEFAULT.mode,
      surface: has(SURFACES, l.surface) || l.surface === 'custom' ? l.surface : DEFAULT.surface,
      depth: has(DEPTH, l.depth) ? l.depth : DEFAULT.depth,   // (old saved 'raised' stays valid)
      buttons: has(BUTTONS, l.buttons) ? l.buttons : DEFAULT.buttons,
      bsize: has(BSIZES, l.bsize) ? l.bsize : DEFAULT.bsize,
      icons: has(ICONS, l.icons) ? l.icons : DEFAULT.icons,
      font: has(FONTS, l.font) ? l.font : DEFAULT.font,
      size: has(SIZES, l.size) ? l.size : DEFAULT.size,
      corners: has(CORNERS, l.corners) ? l.corners : DEFAULT.corners,
      density: has(DENSITY, l.density) ? l.density : DEFAULT.density,
      ibtn: has(IBTN, l.ibtn) ? l.ibtn : DEFAULT.ibtn,
      istroke: has(ISTROKE, l.istroke) ? l.istroke : DEFAULT.istroke,
      icolor: has(ICOLOR, l.icolor) ? l.icolor : DEFAULT.icolor,
      check: has(CHECKS, l.check) ? l.check : DEFAULT.check,
      sb: has(SIDEBAR, l.sb) ? l.sb : DEFAULT.sb,
      tabsize: has(TABSIZES, l.tabsize) ? l.tabsize : 'normal', tbsize: has(TBSIZES, l.tbsize) ? l.tbsize : 'normal',
      hideTabs: Array.isArray(l.hideTabs) ? TABS.map(t => t[0]).filter(k => l.hideTabs.includes(k)) : [],
      hidePop: Array.isArray(l.hidePop) ? TOOLS.map(t => t[0]).filter(k => l.hidePop.includes(k)) : [],
      hideSide: Array.isArray(l.hideSide) ? SIDE_TOOLS.map(t => t[0]).filter(k => l.hideSide.includes(k)) : [],
    };
  }
  // The look in force right now: your look, with the model that automatic looks pick (by clock or by turn) laid over it.
  // Stateless on purpose: every page (dashboard, popup, x.com panel) works out the same answer for the same minute.
  function pick(L, now = Date.now()) {
    const a = L.auto, all = models(L.saved), find = id => all.find(m => m.id === id);
    if (!a || a.mode === 'off') return null;
    if (a.mode === 'daynight') {
      const d = new Date(now), h = d.getHours() + d.getMinutes() / 60, day = a.dayFrom === a.nightFrom ? true : a.dayFrom < a.nightFrom ? h >= a.dayFrom && h < a.nightFrom : !(h >= a.nightFrom && h < a.dayFrom);
      return find(day ? a.day : a.night) || null;
    }
    const pool = (a.pool.length ? a.pool.map(find).filter(Boolean) : all.filter(m => !m.old)), n = pool.length;
    if (!n) return null;
    const slot = Math.floor(now / (a.every * 60000)), hs = k => { let x = (k * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0; };
    let i = a.order === 'random' ? hs(slot) % n : slot % n;
    if (a.order === 'random' && n > 1 && i === hs(slot - 1) % n) i = (i + 1) % n;   // never the same look twice in a row
    return pool[i];
  }
  const effective = (look, now) => { const L = clean(look), m = pick(L, now); return m ? { ...clean({ ...L, ...m.look }), auto: L.auto, saved: L.saved } : L; };
  // mode 'system' needs to know whether the computer prefers dark; pass it in (pages ask matchMedia)
  const resolveMode = (mode, systemDark) => mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  function cssVars(look, systemDark = true) {
    const L = clean(look), p = palette(L.skin, resolveMode(L.mode, systemDark), L.surface, L.custom, L).vars;
    const light = isLight(L, systemDark);
    // shadow colour: the Custom theme lets you pick it; every other theme uses black (a dark blue-grey on light themes)
    const sc = L.surface === 'custom' && L.csh ? hex2rgb(L.csh) : light ? [16, 24, 40] : [0, 0, 0], rgba = a => `rgba(${sc[0]},${sc[1]},${sc[2]},${a})`;
    const sh = L.depth === 'flat' ? 'none'
      : L.depth === 'deep' ? `0 2px 4px ${rgba(light ? .12 : .45)},0 16px 40px ${rgba(light ? .2 : .5)}`
      : `0 1px 2px ${rgba(light ? .06 : .35)},0 8px 24px ${rgba(light ? .08 : .28)}`;
    const ic = ICONS.find(i => i[0] === L.icons) || ICONS[1], bz = BSIZES.find(i => i[0] === L.bsize) || BSIZES[0];
    return { ...p, '--sh': sh, '--shc': rgba(.45), '--font': (FONTS.find(f => f[0] === L.font) || FONTS[0])[2], '--ico': ic[2] + 'px', '--bh': (bz[2] + ic[3] - 18) + 'px', '--bf': bz[3] + 'px', '--bp': bz[4] + 'px', '--icos': ic[3] + 'px', '--ist': String((ISTROKE.find(i => i[0] === L.istroke) || ISTROKE[1])[2]), '--ic': L.icolor === 'accent' && L.buttons !== 'fill' ? 'var(--accT)' : 'currentColor', '--r': (CORNERS.find(c => c[0] === L.corners) || CORNERS[1])[2] + 'px', '--tfs': (TABSIZES.find(i => i[0] === L.tabsize) || TABSIZES[1])[2] + 'px', '--tic': (TABSIZES.find(i => i[0] === L.tabsize) || TABSIZES[1])[3] + 'px', '--tpd': (TABSIZES.find(i => i[0] === L.tabsize) || TABSIZES[1])[4] + 'px', '--tmw': (TABSIZES.find(i => i[0] === L.tabsize) || TABSIZES[1])[5] + 'px', '--tbd': (TBSIZES.find(i => i[0] === L.tbsize) || TBSIZES[1])[2] + 'px', '--zoom': String((SIZES.find(z => z[0] === L.size) || SIZES[1])[2]) };
  }
  const cssText = (look, systemDark) => Object.entries(cssVars(look, systemDark)).map(([k, v]) => k + ':' + v).join(';');

  // ---------- DOM helpers (pages only) ----------
  // Sets the skin on an element (the <html> of a page, or the shadow host on x.com).
  // opts.accentOnly: only the accent colours, so the element keeps its own (X-matching) surfaces.
  function apply(el, look, opts = {}) {
    const L = effective(look), sysDark = !(typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches);
    const v = cssVars(L, sysDark);
    if (el.style && !opts.accentOnly) el.style.colorScheme = isLight(L, sysDark) ? 'light' : 'dark';   // native controls + scrollbars match
    for (const [k, val] of Object.entries(v)) {
      if (opts.accentOnly && !/^--(acc|ink|r$|bh|bf|bp|ico|ist|ic$|font|sh|tbd)/.test(k)) continue;
      if (k === '--zoom' && opts.noZoom) continue;
      el.style.setProperty(k, val);
    }
    if (el.setAttribute) { el.setAttribute('data-density', L.density); el.setAttribute('data-corners', L.corners); el.setAttribute('data-depth', L.depth); el.setAttribute('data-buttons', L.buttons); el.setAttribute('data-ibtn', L.ibtn); el.setAttribute('data-check', L.check); el.setAttribute('data-icolor', L.icolor); el.setAttribute('data-sb', L.sb); }
    if (!opts.accentOnly && el.setAttribute) {
      const p = layoutOf(L);
      el.setAttribute('data-ly-names', p.names); el.setAttribute('data-ly-ctl', p.ctl); el.setAttribute('data-ly-box', p.box); el.setAttribute('data-ly-head', p.head); el.setAttribute('data-ly-caps', String(p.caps));
      const T = L.tabs;
      el.setAttribute('data-tabpos', T.pos); el.setAttribute('data-tabshape', T.shape); el.setAttribute('data-tablab', tabLabel(T, L.ibtn));
      el.style.setProperty('--tabw', TAB_W[T.w] + 'px'); el.style.setProperty('--tabgap', TAB_GAP[T.gap] + 'px');
      for (const [k, val] of [['--lyc', p.cols], ['--lyh', p.h + 'px'], ['--lygap', p.gap + 'px'], ['--lyfr', p.share + '%'], ['--lymax', p.max ? p.max + 'px' : 'none']]) el.style.setProperty(k, val);
    }
    paintHide(el, L);
    return L;
  }
  // CSS that hides the tabs / toolbar buttons you switched off. Pages: the small popup (html.embed). Shadow host: the x.com sidebar.
  function hideCSS(L, side) {
    const out = [];
    if (side) {
      const id = { pull: '#pull', appr: '#appr', rej: '#rej', rebuild: '#rebuild', rmFailed: '#rmFailed', rmAll: '#rmAll' };
      for (const k of L.hideSide) if (id[k]) out.push(`.tools ${id[k]}{display:none!important}`);
      if (L.hideSide.length >= SIDE_TOOLS.length) out.push('.tools .tb{display:none!important}');
    } else {
      for (const k of L.hideTabs) out.push(`html.embed nav button[data-t="${k}"]{display:none!important}`);
      const id = { pull: '#pull', appr: '#appr', rej: '#rejAll', rebuild: '#rebuildAll', rmFailed: '#removeFailed', rmAll: '#removeAll', forget: '#forgetRemoved', clear: '#clearPosted' };
      for (const k of L.hidePop) out.push(`html.embed #queue ${id[k]}{display:none!important}`);
      for (const g of [['pull', 'appr', 'rej', 'rebuild'], ['rmFailed', 'rmAll'], ['forget', 'clear']]) if (g.every(k => L.hidePop.includes(k))) out.push(`html.embed #queue .bgrp:has(${id[g[0]]}){display:none!important}`);
    }
    return out.join('\n');
  }
  function paintHide(el, L) {
    try {
      const side = !!el.shadowRoot && el !== el.ownerDocument.documentElement, tgt = side ? el.shadowRoot : el.ownerDocument.head;
      if (!tgt) return;
      let st = tgt.querySelector('style[data-nqp-hide]');
      if (!st) { st = el.ownerDocument.createElement('style'); st.setAttribute('data-nqp-hide', ''); tgt.appendChild(st); }
      const css = hideCSS(L, side); if (st.textContent !== css) st.textContent = css;
    } catch {}
  }
  // Tick-box styles. `at(kind)` gives the selector prefix: html[data-check=kind] on pages, :host([data-check=kind]) inside the x.com panel.
  const checkCSS = at => {
    const c = v => at(v) + ' input[type=checkbox]', common = 'appearance:none!important;-webkit-appearance:none!important;position:relative!important;flex:none!important;cursor:pointer;vertical-align:middle;margin:0 8px 0 0!important;transition:background .18s,border-color .18s';
    const size = 'width:calc(var(--icos,18px) + 2px)!important;height:calc(var(--icos,18px) + 2px)!important;min-height:0!important;padding:0!important;background:var(--in)!important;border:2px solid var(--line)!important';
    const tick = 'content:""!important;display:block!important;position:absolute!important;left:50%!important;top:46%!important;width:28%!important;height:52%!important;background:none!important;border:solid var(--ink,#fff)!important;border-width:0 2px 2px 0!important;border-radius:0!important;box-shadow:none!important;transform:translate(-50%,-50%) rotate(45deg) scale(0)!important;transition:transform .12s!important';
    return [
      `${c('native')}{appearance:auto!important;-webkit-appearance:auto!important;width:auto!important;height:auto!important;min-height:0!important;border-radius:0!important;background:revert!important;border:revert!important;accent-color:auto!important;margin:3px 6px 3px 0!important}`,
      `${c('native')}::after{display:none!important}`,
      `${c('switch')}{${common};width:34px!important;height:20px!important;min-height:0!important;padding:0!important;border-radius:999px!important;background:var(--line)!important;border:0!important}`,
      `${c('switch')}::after{content:""!important;display:block!important;position:absolute!important;top:2px!important;left:2px!important;width:16px!important;height:16px!important;border-radius:50%!important;background:#fff!important;border:0!important;box-shadow:0 1px 3px rgba(0,0,0,.35)!important;transform:none!important;transition:transform .18s!important}`,
      `${c('switch')}:checked{background:var(--acc)!important}`, `${c('switch')}:checked::after{transform:translateX(14px)!important}`,
      `${c('box')},${c('round')}{${common};${size}}`,
      `${c('box')}{border-radius:calc(var(--r,10px)*.35)!important}`, `${c('round')}{border-radius:50%!important}`,
      `${c('box')}::after,${c('round')}::after{${tick}}`,
      `${c('box')}:checked,${c('round')}:checked{background:var(--acc)!important;border-color:var(--acc)!important}`,
      `${c('box')}:checked::after,${c('round')}:checked::after{transform:translate(-50%,-50%) rotate(45deg) scale(1)!important}`,
    ].join('\n');
  };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CSS = checkCSS(v => `html[data-check=${v}]`) + `
.skbar{margin:6px 0}
.skbar .skrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.skbar .sw{position:relative;width:30px;height:30px;padding:0;border-radius:50%;background:var(--c);border:2px solid var(--card,#fff);box-shadow:0 0 0 1px var(--line,#888);cursor:pointer;transition:transform .12s}
.skbar .sw:hover{transform:scale(1.12)}
.skbar .sw.on{box-shadow:0 0 0 2.5px var(--tx,#fff)}
.skbar .sw.cust{display:inline-block;margin:0;overflow:hidden;background:conic-gradient(#f33,#fc3,#3d6,#3cf,#63f,#f3c,#f33)}
.skbar .sw.cust.on{background:var(--c)}
.skbar .sw.cust input{position:absolute;inset:-6px;width:44px;height:44px;opacity:0;cursor:pointer;padding:0;border:0}
.skbar .skname{margin-top:8px;font-size:13px}.skbar .skname small{color:var(--mut)}`;
  // The colour bar: every Persian colour as a swatch, plus a free colour picker. onPick(skinId, customHex?) is called on a choice.
  function bar(L, onPick) {
    const d = document.createElement('div');
    d.className = 'skbar';
    const cur = clean(L), name = id => id === 'custom' ? 'Your own colour' : skinById(id).en;
    d.innerHTML = '<div class="skrow">' + PERSIAN.map(s =>
      `<button type="button" class="sw ${s.id === cur.skin ? 'on' : ''}" data-sk="${s.id}" title="${esc(s.en)}" style="--c:${s.hex}"></button>`).join('')
      + `<label class="sw cust ${cur.skin === 'custom' ? 'on' : ''}" title="Pick any colour" style="--c:${cur.custom}"><input type="color" value="${cur.custom.toLowerCase()}"></label></div>`
      + `<div class="skname"><b>${esc(name(cur.skin))}</b> <small>${cur.skin === 'custom' ? esc(cur.custom) : esc(skinById(cur.skin).hex)}</small></div>`;
    d.addEventListener('click', e => { const b = e.target.closest('button[data-sk]'); if (b) onPick(b.dataset.sk); });
    d.querySelector('input[type=color]').addEventListener('input', e => onPick('custom', e.target.value.toUpperCase()));
    return d;
  }
  return { TAB_OPTS, TAB_DEFAULT, cleanTabs, LAYOUTS, LY_KEYS, LY_OPTS, LY_DEFAULT, cleanLayoutP, layoutRaw, layoutOf, core, effective, pick, models, cleanAuto, cleanSaved, checkCSS, shadowCheckCSS: checkCSS(v => `:host([data-check=${v}])`), IBTN, TABS, TOOLS, SIDE_TOOLS, TABSIZES, TBSIZES, hideCSS, ISTROKE, ICOLOR, CHECKS, SIDEBAR, AUTO_MODES, EVERY, AUTO_DEFAULT, OLD, customRaw, isLight, PERSIAN, DEFAULT, BUTTONS, BSIZES, ICONS, FONTS, PRESETS, SURFACES, DEPTH, MODES, SIZES, CORNERS, DENSITY, PREVIEW, skinById, palette, cssVars, cssText, clean, apply, bar, CSS, contrast, readable, inkFor, hex2rgb, rgb2hsl };
})();
if (typeof module !== 'undefined') module.exports = NQP_SKIN;
