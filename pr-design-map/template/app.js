/* PR design map renderer. The agent writes map.json; scripts/pr-files.sh writes files.json; build.sh embeds
   both in the page as JSON blocks (#files-json, #map-json), and this merges them, map over files. */
(function () {
  'use strict';
  const embedded = id => { const el = document.getElementById(id); return el ? JSON.parse(el.textContent) : {}; };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const out = { ...a }; for (const k in b) out[k] = isObj(a[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k]; return out; };
  const M = window.MAP || merge(embedded('files-json'), embedded('map-json'));
  const COLORS = { pink: '#ff4fa3', blue: '#2bb3e8', gold: '#f2b705', green: '#2fbf4a', orange: '#ff8a3d', purple: '#9b6bff', red: '#e0383e', brown: '#a0683a', gray: '#7a7f8c' };
  const CYCLE = ['pink', 'blue', 'gold', 'green', 'orange', 'purple'];
  const color = (c, i) => COLORS[c] || c || COLORS[CYCLE[(i || 0) % CYCLE.length]];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (attrs[k] == null) continue; if (k === 'html') e.innerHTML = attrs[k]; else if (k === 'style') e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); }
    for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  };
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const secId = (s, i) => s.id || slug(s.title || `section-${i}`);
  const PHONE = window.matchMedia ? window.matchMedia('(max-width:800px)') : { matches: false };

  /* ---------- theme ---------- */
  function initTheme() {
    const q = new URLSearchParams(location.search);
    let t = q.get('theme'); if (t === 'light') t = 'slate';
    let j = q.get('json');
    try { t = t || localStorage.getItem('dm-theme') || 'slate'; j = j || localStorage.getItem('dm-json') || 'cell'; } catch (e) { t = t || 'slate'; j = j || 'cell'; }
    setTheme(t); setJson(j);
  }
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('dm-theme', t); } catch (e) {} document.querySelectorAll('[data-set-theme]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setTheme === t)); }
  function setJson(j) { document.documentElement.setAttribute('data-json', j); try { localStorage.setItem('dm-json', j); } catch (e) {} document.querySelectorAll('[data-set-json]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setJson === j)); }

  /* ---------- links ---------- */
  const repo = () => `https://github.com/${M.pr.owner}/${M.pr.repo}`;
  const prUrl = () => M.pr.url || `${repo()}/pull/${M.pr.number}`;
  const fileUrl = f => `${repo()}/blob/${M.pr.head}/${f.path}`;
  const diffUrl = f => `${prUrl()}/files#diff-${f.anchor}`;
  /* A design page shows a design that has no pull request yet: files.json carries `design` facts in place of `pr` and no files.
     build.sh refuses any other mix, so FACTS is the one or the other. */
  const DESIGN = M.design || null, FACTS = DESIGN || M.pr;
  const PAGE_NOUN = DESIGN ? 'design' : 'PR';   // what the page is about, in a label
  const pageTitle = () => DESIGN ? `${M.app} Design: ${DESIGN.name}` : `${M.app} Design Map: PR #${M.pr.number}`;
  const pageTag = () => DESIGN ? DESIGN.name : `PR #${M.pr.number}`;
  const headSha = () => String(FACTS.head || '');
  const headFact = () => (headSha() ? headSha().slice(0, 7) : 'not committed') + (DESIGN && DESIGN.uncommitted ? ` · ${DESIGN.uncommitted} uncommitted` : '');
  /* what belongs to a PR map only: a design page has no changed files */
  const PR_ONLY_KEY_ROWS = ['Files', 'Links'], PR_ONLY_SECTIONS = ['file-tiles'];
  const shownSections = () => (M.sections || []).filter(s => !(DESIGN && PR_ONLY_SECTIONS.includes(s.type)));
  const pill = (href, html) => h('a', { class: 'pill', href, target: '_blank', rel: 'noopener', html: html + ' ↗' });
  const delta = f => `<span class="add">+${f.added}</span> <span class="del">−${f.removed}</span>`;
  const countPill = f => h('span', { class: 'count' }, `${f.lines} lines`);
  const changesPill = f => pill(diffUrl(f), `View changes ${delta(f)}`);
  const miniPill = f => pill(diffUrl(f), delta(f));
  const note = f => (M.notes && M.notes[f.path]) || {};
  const isNew = f => f.status === 'added';
  const isMod = f => f.status === 'modified' || f.status === 'renamed';
  const files = () => (M.files || []).filter(f => f.status !== 'deleted');
  /* a test file: a "tests" module or layer in its note, a test folder, or a test file name (FooTest, FooIT, test_foo.py, foo.test.ts, foo_test.go) */
  const TEST_PATH = /(^|\/)(src\/test|tests?|__tests__|spec)\/|(Tests?|IT|Spec)\.\w+$|(^|\/)test_[^/]+$|[._-](test|spec)\.\w+$/;
  const isTest = f => note(f).module === 'tests' || note(f).layer === 'tests' || TEST_PATH.test(f.path);

  /* ---------- code ---------- */
  const KW = new Set('and as assert async await break case catch class const continue def default del do elif else enum except export extends final finally fn for from fun func function if impl import in interface is lambda let match mod new nil none not null object or override package pass private protected public pub raise return self static struct super switch then this throw throws trait try type typeof use val var void when where while with yield yes no true false True False None'.split(' '));
  function tokenizeLine(line, lang) {
    const out = []; let i = 0; const n = line.length;
    const cmt = lang === 'python' || lang === 'ruby' || lang === 'sh' || lang === 'yaml' ? '#' : '//';
    while (i < n) {
      const rest = line.slice(i);
      let m;
      if (rest.startsWith(cmt) || rest.startsWith('/*') || (lang === 'sql' && rest.startsWith('--'))) { out.push(`<span class="cm">${esc(rest)}</span>`); break; }
      if ((m = rest.match(/^("""|'''|"|'|`)/))) { const q = m[1]; let j = rest.indexOf(q, q.length); if (j < 0) j = rest.length - q.length; const s = rest.slice(0, j + q.length); out.push(`<span class="st">${esc(s)}</span>`); i += s.length; continue; }
      if ((m = rest.match(/^\d+(\.\d+)?[a-zA-Z]*/))) { out.push(`<span class="nm">${esc(m[0])}</span>`); i += m[0].length; continue; }
      if ((m = rest.match(/^(->|=>|<-|::|\|>|>>=|&&|\|\|)/))) { out.push(`<span class="nm">${esc(m[0])}</span>`); i += m[0].length; continue; }
      if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) {
        const w = m[0]; const after = rest.slice(w.length);
        let cls = '';
        if (KW.has(w)) cls = 'kw';
        else if (/^[A-Z]/.test(w) && !/^[A-Z0-9_]+$/.test(w)) cls = 'ty';
        else if (/^\s*\(/.test(after)) cls = 'fn';
        out.push(cls ? `<span class="${cls}">${esc(w)}</span>` : esc(w)); i += w.length; continue;
      }
      out.push(esc(rest[0])); i++;
    }
    return out.join('');
  }
  /* One line of a code or JSON block. Long lines wrap inside the tile (never a sideways scroll): the leading
     indent becomes --i (in characters) and a wrapped part hangs two characters further in, so a line's
     added / changed / unknown color covers all of its text. */
  const line = (indent, html, cls) => `<span class="ln${cls ? ' ' + cls : ''}" style="--i:${indent}">${html || ' '}</span>`;
  const indentOf = l => { const m = l.match(/^[ \t]*/)[0]; return { n: m.replace(/\t/g, '    ').length, rest: l.slice(m.length) }; };
  function codeBlock(code, edge) {
    if (!code) return null;
    const lang = code.lang || '';
    const added = new Set(code.added || []), changed = new Set(code.changed || []);
    const lines = String(code.text || '').replace(/\n$/, '').split('\n');
    const html = lines.map((l, i) => { const k = i + 1; const { n, rest } = indentOf(l); return line(n, tokenizeLine(rest, lang), added.has(k) ? 'added' : changed.has(k) ? 'changed' : ''); }).join('');
    const pre = h('pre', { class: 'code', html: `<code>${html}</code>` });
    if (edge) pre.style.setProperty('--edge', color(edge));
    return pre;
  }
  function jsonBlock(value, unknown) {
    const unk = new Set(unknown || []);
    const out = [];
    const push = (ind, html, bad) => out.push(line(ind * 2, bad ? `<span class="unknown">${html}</span>` : html));
    const scalar = v => Array.isArray(v) ? '[]' : v && typeof v === 'object' ? '{}' : typeof v === 'string' ? `<span class="st">${esc(JSON.stringify(v))}</span>` : typeof v === 'number' ? `<span class="nm">${v}</span>` : `<span class="kw">${String(v)}</span>`;
    /* writes v starting on a line that begins with prefix; an unknown key marks every line of its value */
    const emit = (v, path, ind, prefix, comma, bad) => {
      const arr = Array.isArray(v) && v.length, obj = !Array.isArray(v) && v && typeof v === 'object' && Object.keys(v).length;
      if (!arr && !obj) return push(ind, prefix + scalar(v) + comma, bad);
      push(ind, prefix + (arr ? '[' : '{'), bad);
      if (arr) v.forEach((x, i) => emit(x, `${path}[${i}]`, ind + 1, '', i < v.length - 1 ? ',' : '', bad));
      else Object.keys(v).forEach((k, i, keys) => { const p = path ? `${path}.${k}` : k; emit(v[k], p, ind + 1, `<span class="ty">${esc(JSON.stringify(k))}</span>: `, i < keys.length - 1 ? ',' : '', bad || unk.has(p)); });
      push(ind, (arr ? ']' : '}') + comma, bad);
    };
    emit(value, '', 0, '', '', false);
    return h('pre', { class: 'json', html: `<code>${out.join('')}</code>` });
  }

  /* ---------- prose highlights ---------- */
  const HL = /\*\*(.+?)\*\*|\b([A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+)\b|\b([A-Z][A-Z0-9_]{2,})\b|\b([A-Z]{1,3}-[A-Z]?\d{1,4}[a-z]?|[VDOR]\d{1,4})\b|\b(\d+(?:\.\d+)?)\b/g;
  const SKIP = 'pre,code,a,h1,h2,h3,.pill,.chip,.count,.btn,.legend,.tag,svg,.tile>h3,.row>.name,.path,.grid,.topbar,.sidebar,.sheet,.summary,button,select';
  function highlightProse(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const t = n.nodeValue; if (!HL.test(t)) { HL.lastIndex = 0; continue; } HL.lastIndex = 0;
      const html = esc(t).replace(HL, (m, key, type, cst, id, num) => key ? `<span class="hl hl-key">${key}</span>` : type ? `<span class="hl hl-type">${type}</span>` : cst ? `<span class="hl hl-const">${cst}</span>` : id ? `<span class="hl hl-id">${id}</span>` : `<span class="hl hl-num">${num}</span>`);
      const span = h('span', { html }); n.replaceWith(span);
    }
  }

  /* ---------- SVG helpers ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  function svgRoot(head = 7) { const s = sv('svg'); const d = sv('defs'); d.innerHTML = Object.entries(COLORS).map(([k, v]) => `<marker id="arr-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="${head}" markerHeight="${head}" orient="auto"><path d="M0,1.5 L10,5 L0,8.5 z" fill="${v}"/></marker>`).join(''); s.append(d); return s; }
  /* viewBox fitted to what was drawn (y0..y1), so a figure carries no empty bands; aspect-ratio keeps the height in step when max-width shrinks it.
     The figure may shrink a wide diagram to 87.5% at most (16px text stays at 14px); past that it scrolls. */
  function fit(svg, w, y0, y1) { const hgt = Math.round(y1 - y0); svg.setAttribute('viewBox', `0 ${Math.round(y0)} ${w} ${hgt}`); svg.setAttribute('width', w); svg.setAttribute('height', hgt); svg.style.aspectRatio = `${w} / ${hgt}`; svg.style.minWidth = `${Math.round(w * 0.875)}px`; }
  const LINE = 2;   // px, every arrow in every diagram; an arrow head is seven times that long, five times in a flow map
  const markerFor = c => `url(#arr-${Object.keys(COLORS).find(k => COLORS[k] === c) || 'gray'})`;
  /* an arrow label over a halo: a copy stroked in the tile colour drawn first, the text on top. (One stroked text with paint-order lets
     each glyph's stroke cover its neighbour's fill in some renderers, which breaks the letters.) */
  function label(svg, x, y, text, cls, anchor) {
    const a = { x, y, 'text-anchor': anchor || 'middle' };
    svg.append(sv('text', { ...a, class: `halo ${cls || 'arrow'}`, 'aria-hidden': 'true' }, text), sv('text', { ...a, class: cls || 'arrow' }, text));
  }
  /* a box: the tile colour inside and a thin border in the box's own colour */
  function frame(svg, x, y, w, hgt, col) { svg.append(sv('rect', { x, y, width: w, height: hgt, rx: 6, class: 'box', stroke: col })); }
  function box(svg, x, y, w, hgt, title, sub, col) {
    frame(svg, x, y, w, hgt, col);
    svg.append(sv('text', { x: x + w / 2, y: y + (sub ? hgt / 2 - 6 : hgt / 2 + 8), 'text-anchor': 'middle', class: 'title' }, title));
    if (sub) svg.append(sv('text', { x: x + w / 2, y: y + hgt / 2 + 20, 'text-anchor': 'middle', class: 'sub' }, sub));
  }

  /* ---------- hub map: an actor on top, one wide hub band, groups that list their members, one wide store band ---------- */
  const HUB = {
    title: 22, sub: 16, label: 17,                       // font sizes of .title, .sub and .arrow in style.css
    edge: 20, clear: 8, gap: 24,                         // margin around the drawing; free space beside a label; least space between groups
    lane: 14, labelPad: 12, arrowLen: 92, dash: '8 6',        // an arrow's offset from the group's centre; arrow to its label; arrow length
    band: 84, topH: 70, topMin: 210, textPad: 24,        // hub and store bands; the top actor's box; room beside a box's text
    groupMin: 154, groupPad: 12, header: 48, headerSub: 70,  // group box; its header without and with a sub line
    nameAt: 34, subAt: 58, noteAt: 18, noteH: 30,        // baselines of the group's name and sub; of the note under the last pill; the note's height
    pill: 38, pillGap: 8, pillPad: 11, baseline: 6,          // member pill; a text's baseline below the middle of its row
  };
  const labelOf = v => typeof v === 'string' ? v.trim() : '';   // a label or caption is a string; true, false and nothing draw no text
  /* px width of a text, estimated per character, because the fonts load after the page is drawn, so nothing can be measured here */
  const GLYPH_EM = { widest: 0.9, wide: 0.72, narrow: 0.36, other: 0.6, boldGain: 1.05 };   // M W m w; other capitals; i l t and punctuation; the rest
  const textPx = (str, size) => {
    let em = 0;
    for (const ch of labelOf(str)) em += /[MWmw@%]/.test(ch) ? GLYPH_EM.widest : /[A-Z_&#]/.test(ch) ? GLYPH_EM.wide : /[iljtfr.,:;'|!()[\]{}\/ -]/.test(ch) ? GLYPH_EM.narrow : GLYPH_EM.other;
    return em * size;
  };
  const boldPx = (str, size) => textPx(str, size) * GLYPH_EM.boldGain;
  /* Where everything in a hub map goes: sizes in, positions out, nothing drawn. A group's labels sit left and right of its arrows, so
     two neighbours stand at least the widest right-hand label plus the widest left-hand one apart; the bands are at least as wide as
     the hub's, the store's and the top actor's own text and labels, with the row of groups centred under them. */
  function hubLayout(s) {
    const K = HUB, ownOr = (own, shared) => own == null ? shared : own, labelPx = t => boldPx(t, K.label);
    // the arrows of one box: `twoWay` when one comes back up, `linked` when it reaches the store (link is false without a store)
    const arrowsOf = (down, up, link) => ({ down: labelOf(down), up: labelOf(up), twoWay: up != null && up !== false, link: labelOf(link), linked: link !== false });
    const groups = (s.groups || []).map(group => {
      const arrows = arrowsOf(ownOr(group.down, s.down), ownOr(group.up, s.up), s.store ? ownOr(group.link, s.store.link) : false), members = group.members || [];
      return {
        group, members, arrows,
        left: arrows.twoWay ? K.lane + (arrows.down ? K.labelPad + labelPx(arrows.down) : 0) : 0,
        right: Math.max(arrows.twoWay ? K.lane + (arrows.up ? K.labelPad + labelPx(arrows.up) : 0) : (arrows.down ? K.labelPad + labelPx(arrows.down) : 0), arrows.linked && arrows.link ? K.labelPad + labelPx(arrows.link) : 0),
        text: Math.max(boldPx(group.name, K.title), textPx(group.note, K.sub), textPx(group.sub, K.sub), ...members.map(m => textPx(m, K.sub) + 2 * K.pillPad)) + 2 * K.groupPad,
        height: (group.sub ? K.headerSub : K.header) + members.length * (K.pill + K.pillGap) + (group.note ? K.noteH : 0) + K.groupPad,
      };
    });
    const largest = (measure, atLeast) => Math.max(atLeast, ...groups.map(measure));
    const groupW = Math.round(largest(placed => placed.text, K.groupMin)), left = largest(placed => placed.left, 0), right = largest(placed => placed.right, 0);
    const pitch = Math.round(Math.max(groupW + K.gap, left + right + 2 * K.clear));
    const row = Math.max(groups.length - 1, 0) * pitch + groupW;
    const top = s.top ? arrowsOf(s.top.down, s.top.up, false) : null;
    const topReach = top ? (top.twoWay ? K.lane : 0) + K.labelPad + Math.max(labelPx(top.down), labelPx(top.up)) + K.clear : 0;
    const boxText = b => b ? Math.max(boldPx(b.name, K.title), textPx(b.sub, K.sub)) + 2 * K.textPad : 0;
    const topW = s.top ? Math.round(Math.max(K.topMin, boxText(s.top))) : 0;
    const bandW = Math.round(Math.max(row, topW, 2 * topReach, boxText(s.hub), boxText(s.store)));
    const inset = (bandW - row) / 2;
    const bandX = Math.round(Math.max(K.edge, K.clear + left - groupW / 2 - inset));
    const firstX = bandX + inset, lastMiddle = firstX + row - groupW / 2;
    return { groups, groupW, groupH: largest(placed => placed.height, K.band), pitch, bandX, bandW, firstX, top, topW, mid: bandX + bandW / 2, width: Math.round(Math.max(bandX + bandW + K.edge, lastMiddle + right + K.clear)) };
  }
  /* Draws what hubLayout placed. Every arrow is vertical, in its caller's colour, its label on the outer side of it. A group reaches
     the store both ways, or reads only (dashed, store to group), or not at all (link: false). */
  function hubDiagram(s) {
    const K = HUB, L = hubLayout(s), svg = svgRoot(), hub = s.hub || {}, hubCol = color(hub.color || 'gray');
    const stroke = (x, from, to, col, dash) => svg.append(sv('path', { d: `M${x},${from} L${x},${to}`, fill: 'none', stroke: col, 'stroke-width': LINE, 'marker-end': markerFor(col), 'stroke-dasharray': dash }));
    const centred = (x, y, cls, str) => svg.append(sv('text', { x, y, 'text-anchor': 'middle', class: cls }, str));
    // one arrow down from the upper box and, with `twoWay`, one up again; a lone arrow sits on the centre, its label to the right
    const between = (x, upper, lower, cols, arrows) => {
      const lane = arrows.twoWay ? K.lane : 0, y = (upper + lower) / 2 + K.baseline;
      stroke(x - lane, upper, lower, cols.down);
      if (arrows.twoWay) stroke(x + lane, lower, upper, cols.up);
      if (arrows.down) label(svg, arrows.twoWay ? x - lane - K.labelPad : x + K.labelPad, y, arrows.down, null, arrows.twoWay ? 'end' : 'start');
      if (arrows.twoWay && arrows.up) label(svg, x + lane + K.labelPad, y, arrows.up, null, 'start');
    };
    let y = K.edge;
    if (s.top) {
      const topCol = color(s.top.color || 'gray');
      box(svg, L.mid - L.topW / 2, y, L.topW, K.topH, s.top.name, s.top.sub, topCol);
      between(L.mid, y + K.topH, y + K.topH + K.arrowLen, { down: topCol, up: hubCol }, L.top);
      y += K.topH + K.arrowLen;
    }
    box(svg, L.bandX, y, L.bandW, K.band, hub.name, hub.sub, hubCol);
    const groupY = y + K.band + K.arrowLen, groupEnd = groupY + L.groupH, storeY = groupEnd + K.arrowLen, pillW = L.groupW - 2 * K.groupPad;
    L.groups.forEach((placed, i) => {
      const g = placed.group, x = L.firstX + i * L.pitch, cx = x + L.groupW / 2, col = color(g.color, i);
      between(cx, y + K.band, groupY, { down: hubCol, up: col }, placed.arrows);
      frame(svg, x, groupY, L.groupW, L.groupH, col);
      centred(cx, groupY + K.nameAt, 'title', g.name);
      if (g.sub) centred(cx, groupY + K.subAt, 'sub', g.sub);
      let pillY = groupY + (g.sub ? K.headerSub : K.header);
      placed.members.forEach(m => { svg.append(sv('rect', { x: cx - pillW / 2, y: pillY, width: pillW, height: K.pill, rx: 8, class: 'member' })); centred(cx, pillY + K.pill / 2 + K.baseline, 'sub', m); pillY += K.pill + K.pillGap; });
      if (g.note) centred(cx, pillY + K.noteAt, 'sub', g.note);
      if (!placed.arrows.linked) return;
      if (g.readOnly) stroke(cx, storeY, groupEnd, col, K.dash); else { stroke(cx, groupEnd, storeY, col); stroke(cx, storeY, groupEnd, col); }
      if (placed.arrows.link) label(svg, cx + K.labelPad, groupEnd + K.arrowLen / 2 + K.baseline, placed.arrows.link, null, 'start');
    });
    if (s.store) box(svg, L.bandX, storeY, L.bandW, K.band, s.store.name, s.store.sub, color(s.store.color || 'brown'));
    fit(svg, L.width, 0, (s.store ? storeY + K.band : groupEnd) + K.edge);
    return svg;
  }

  /* ---------- flow map (modules, lifecycle): every box above the boxes its arrows point to; an arrow keeps to a lane of its own and its label sits in a gap in its line ---------- */
  const FLOW = {   // sizes and spacing follow a Mermaid diagram as Obsidian draws it: boxes that fit their text, about 36px apart and 60px from row to row
    title: 16, sub: 14, label: 15,                 // font sizes of .title, .sub and .arrow inside svg.flow in style.css
    boxMin: 64, boxH: 40, boxSubH: 58, textPad: 14, // a box (a module, a state): least width; height without a sub line and with one; room beside its text
    perRow: 3, maxW: 1196, phoneW: 390,            // boxes side by side at most; the width groups side by side stay within: the figure's, and on a phone the screen's, so groups stack there
    tryAll: 7,                                     // a row of this many boxes and passing lines or fewer is tried in every order (5040 at most)
    boxGap: 18, laneGap: 10, labelGap: 10,         // free space either side of a box, of a line that passes, of a label
    head: 5, stub: 12,                             // an arrow head is this many line widths long; the straight piece of an arrow at a box, long enough for the head
    corner: 6, trackGap: 10, trackClear: 5,        // an arrow turns at right angles: the radius of a turn; two arrows that run sideways in one zone are this far apart in height, and count as side by side when nearer than the last
    zone: 7,                                       // height of the zone between a box and a label when no arrow turns in it
    labelH: 22, baseline: 5, rowGap: 28,           // the row a label sits in; a text's baseline below the middle of its row; a gap no arrow passes
    port: 16, portInset: 12, portEdge: 8,          // two arrows on one side of a box are this far apart; a box is placed to keep them this far from its corners, and none comes nearer than the last
    inLine: 200, intoBox: 3, centred: 0.25,        // how hard a lane is pulled: into line with the next lane of its arrow, to within reach of the box under it, to the middle of a box; against 1 for the box above it
    passes: 200, turns: 14, firm: 20, nudge: 24,   // rounds of pulling; turns of straightening after them, in which a box holds its place this hard, and moves this many px at most to meet a long arrow straight
    widen: 16,                                     // a box this many px or fewer too narrow to meet an arrow straight grows by that much on both sides
    slant: 3,                                      // a piece of an arrow that moves sideways by fewer px than this is drawn as one straight line, without turns
    loop: 28, loopAt: 12,                          // how far a self-loop reaches right of its box; its ends below the top and above the bottom
    edge: 12, bandGap: 36,                         // margin around the drawing; space between one band of groups and the next
  };
  const px = n => Math.round(n * 10) / 10;
  /* Places a row of things, each as near the spot it wants as the least distances between neighbours allow (least squares: neighbours
     that would change places are pooled and share one spot). gap[i] is the least distance from thing i - 1 to thing i. */
  function spaced(want, gap, weight) {
    const offset = [], pools = []; let sum = 0;
    want.forEach((x, i) => {
      sum += i ? gap[i] : 0; offset.push(sum);
      let pool = { sum: (weight ? weight[i] : 1) * (x - sum), weight: weight ? weight[i] : 1, count: 1 };
      while (pools.length && pools[pools.length - 1].sum * pool.weight >= pool.sum * pools[pools.length - 1].weight) {
        const last = pools.pop(); pool = { sum: last.sum + pool.sum, weight: last.weight + pool.weight, count: last.count + pool.count };
      }
      pools.push(pool);
    });
    const xs = []; pools.forEach(pool => { for (let k = 0; k < pool.count; k++) xs.push(pool.sum / pool.weight + offset[xs.length]); });
    return xs;
  }
  /* A line down (or up) through points [x, y, turn]. Two points in line are joined straight. Two that are not are joined by a piece
     down, a piece sideways at the height `turn`, and a piece down again, with rounded corners; `turn` is kept on the lower point. */
  const cornered = points => points.map(([x, y, turn], i) => {
    if (!i) return `M${px(x)},${px(y)}`;
    const [x0, y0, turn0] = points[i - 1], side = Math.sign(x - x0), down = y > y0 ? 1 : -1, at = down > 0 ? turn : turn0;
    if (Math.abs(x - x0) < FLOW.slant) return `L${px(x)},${px(y)}`;
    const r = Math.min(FLOW.corner, Math.abs(x - x0) / 2, Math.abs(at - y0), Math.abs(y - at));
    return `L${px(x0)},${px(at - down * r)} Q${px(x0)},${px(at)} ${px(x0 + side * r)},${px(at)} L${px(x - side * r)},${px(at)} Q${px(x)},${px(at)} ${px(x)},${px(at + down * r)} L${px(x)},${px(y)}`;
  }).join(' ');
  /* Where everything in a flow map goes: boxes and arrows in, positions out, nothing drawn. The boxes are modules, with an arrow from
     a caller to what it calls, or states, with an arrow from a state to the next; the words below are those of modules.
     1. Down is from caller to callee. An arrow that would close a circle points up instead.
     2. A module's row is the one under its lowest caller. Modules joined by arrows form a group; groups stand side by side in a band.
     3. Levels alternate: a row of boxes, the gap under it, the next row. An arrow has a lane in every level between its two boxes, and
        its label is its lane in one of the gaps, so boxes, lines and labels share a level without touching.
     4. Lanes are ordered for the fewest crossings, then pulled straight. */
  function flowLayout(nodes, edges, maxW = FLOW.maxW) {
    const K = FLOW, labelPx = text => textPx(text, K.label);
    const indexOf = new Map(nodes.map((n, v) => [n.name, v]));
    const links = [], loops = nodes.map(() => []);
    (edges || []).forEach(e => {
      const a = indexOf.get(e.from), b = indexOf.get(e.to);
      if (a == null || b == null) return;
      if (a === b) loops[a].push(labelOf(e.label)); else links.push({ a, b, text: labelOf(e.label) });
    });
    const textW = nodes.map(n => Math.max(boldPx(n.name, K.title), textPx(n.sub, K.sub)) + 2 * K.textPad);
    const boxH = nodes.some(n => labelOf(n.sub)) ? K.boxSubH : K.boxH;   // one height for every box of a diagram

    // 1. which way is down, walking from the modules nothing calls
    const calls = nodes.map(() => []), isCalled = nodes.map(() => false), state = nodes.map(() => 0);   // state: 1 while a module's callees are walked, 2 after
    links.forEach(l => { calls[l.a].push(l); isCalled[l.b] = true; });
    const walk = v => { state[v] = 1; calls[v].forEach(l => { if (state[l.b] === 1) l.up = true; else if (!state[l.b]) walk(l.b); }); state[v] = 2; };
    nodes.forEach((n, v) => { if (!isCalled[v]) walk(v); });
    nodes.forEach((n, v) => { if (!state[v]) walk(v); });
    links.forEach(l => { l.top = l.up ? l.b : l.a; l.low = l.up ? l.a : l.b; });

    // 2. ranks and groups
    const over = nodes.map(() => []), under = nodes.map(() => []);
    links.forEach(l => { over[l.low].push(l.top); under[l.top].push(l.low); });
    const rank = nodes.map(() => -1);
    const rankOf = v => rank[v] >= 0 ? rank[v] : (rank[v] = over[v].length ? 1 + Math.max(...over[v].map(rankOf)) : 0);
    nodes.forEach((n, v) => rankOf(v));
    nodes.forEach((n, v) => { if (!over[v].length && under[v].length) rank[v] = Math.min(...under[v].map(w => rank[w])) - 1; });   // a module nothing calls: right above its first callee
    const group = nodes.map(() => -1); let groups = 0;
    const join = (v, g) => { group[v] = g; over[v].concat(under[v]).forEach(w => { if (group[w] < 0) join(w, g); }); };
    nodes.forEach((n, v) => { if (group[v] < 0) join(v, groups++); });

    // 3 and 4, one group at a time: x of every box and lane, measured from the group's left edge
    const layGroup = g => {
      const members = nodes.map((n, v) => v).filter(v => group[v] === g), own = links.filter(l => group[l.a] === g);
      const rowOf = {}; let rows = 0, cols = 0;
      [...new Set(members.map(v => rank[v]))].sort((p, q) => p - q).forEach(r => {   // a rank with more boxes than fit side by side takes several rows
        const same = members.filter(v => rank[v] === r), parts = Math.ceil(same.length / K.perRow), size = Math.ceil(same.length / parts);
        same.forEach((v, i) => { rowOf[v] = rows + Math.floor(i / size); });
        rows += parts; cols = Math.max(cols, size);
      });
      const levels = Array.from({ length: 2 * rows - 1 }, () => []), boxOf = {};
      const tie = (upper, lower) => { upper.downs.push(lower); lower.ups.push(upper); };
      members.forEach(v => {
        const text = loops[v].filter(Boolean).join(' · '), loop = loops[v].length ? K.loop + (text ? K.labelGap + labelPx(text) : 0) : 0;   // room for a self-loop and its label
        const busiest = Math.max(own.filter(l => l.top === v).length, own.filter(l => l.low === v).length);   // arrows on the side that has more of them
        const w = Math.round(Math.max(K.boxMin, textW[v], 2 * K.portInset + (busiest - 1) * K.port));   // as wide as its text, or as its arrows side by side
        boxOf[v] = { box: v, w, level: 2 * rowOf[v], ups: [], downs: [], left: w / 2 + K.boxGap, right: w / 2 + K.boxGap + loop };
        levels[2 * rowOf[v]].push(boxOf[v]);
      });
      own.forEach(l => {
        const first = 2 * rowOf[l.top] + 1, last = 2 * rowOf[l.low] - 1, labelLevel = first + 2 * ((last - first) >> 2);   // the label goes in the middle gap
        let upper = boxOf[l.top]; l.lanes = [];
        for (let level = first; level <= last; level++) {
          const text = level === labelLevel ? l.text : '', half = text ? labelPx(text) / 2 + K.labelGap : K.laneGap;
          const lane = { link: l, text, level, ups: [], downs: [], left: half, right: half };
          tie(upper, lane); l.lanes.push(lane); levels[level].push(lane); upper = lane;
        }
        tie(upper, boxOf[l.low]);
      });

      // order: every row of boxes and passing lanes tried in each order it can take (its neighbours staying put), from three starts,
      // for the fewest crossings and then the least sideways travel; a lane in a gap follows the order of its two ends
      const boxRows = levels.filter((row, i) => i % 2 === 0), between = levels.filter((row, i) => i % 2).map(row => row.map(lane => [lane.ups[0], lane.downs[0]]));
      const along = it => (it.at + 0.5) / boxRows[it.level / 2].length;
      const cost = gap => {
        let n = 0;
        gap.forEach((p, i) => { n += Math.abs(along(p[0]) - along(p[1])) / 100; for (let j = i + 1; j < gap.length; j++) if ((p[0].at - gap[j][0].at) * (p[1].at - gap[j][1].at) < 0) n++; });
        return n;
      };
      const around = r => (r ? cost(between[r - 1]) : 0) + (r < between.length ? cost(between[r]) : 0);
      const settle = (row, r) => {
        const take = order => order.forEach((it, i) => { row[i] = it; it.at = i; });
        const items = row.slice(); let least = around(r), found = null;
        const judge = () => { items.forEach((it, i) => { it.at = i; }); const n = around(r); if (n < least - 1e-9) { least = n; found = items.slice(); } };
        const swap = (i, j) => { const it = items[i]; items[i] = items[j]; items[j] = it; };
        const each = k => { if (k === items.length) return judge(); for (let i = k; i < items.length; i++) { swap(k, i); each(k + 1); swap(k, i); } };
        if (items.length <= K.tryAll) each(0);
        else for (let turn = 0, better = true; better && turn < 20; turn++) {   // too many orders to try: swap two neighbours while that helps
          better = false;
          for (let i = 0; i + 1 < items.length; i++) { const before = found; swap(i, i + 1); judge(); if (found === before) swap(i, i + 1); else better = true; }
        }
        take(found || row.slice());
        return !!found;
      };
      const walked = flip => {   // the rows as a walk down from the top boxes meets them
        const seen = new Set(), order = boxRows.map(() => []);
        const go = it => { if (seen.has(it)) return; seen.add(it); order[it.level / 2].push(it); const next = it.downs.map(lane => lane.downs[0]); (flip ? next.reverse() : next).forEach(go); };
        boxRows.forEach(row => row.forEach(go));
        return order;
      };
      let best = null;
      [boxRows.map(row => row.slice()), walked(false), walked(true)].forEach(start => {
        start.forEach((order, r) => order.forEach((it, i) => { boxRows[r][i] = it; it.at = i; }));
        for (let sweep = 0, moved = true; moved && sweep < 10; sweep++) { moved = false; boxRows.forEach((row, r) => { if (settle(row, r)) moved = true; }); }
        const n = between.reduce((sum, gap) => sum + cost(gap), 0);
        if (!best || n < best.n - 1e-9) best = { n, rows: boxRows.map(row => row.slice()) };
      });
      best.rows.forEach((order, r) => order.forEach((it, i) => { boxRows[r][i] = it; it.at = i; }));
      levels.forEach((row, i) => { if (i % 2) row.sort((p, q) => p.ups[0].at - q.ups[0].at || p.downs[0].at - q.downs[0].at); row.forEach((it, at) => { it.at = at; }); });

      // x: every level packed around one centre line, then each box and lane pulled toward its neighbours above and below. A lane is
      // pulled hardest into line with the next lane of its arrow, then to within reach of its box (an arrow is straight wherever it
      // meets a box between the box's corners), and weakly to the middle of the box, which also centres a box over its arrows.
      const least = row => row.map((it, i) => i ? row[i - 1].right + it.left : 0), reach = b => b.w / 2 - K.portInset;
      const near = (x, mid, by) => Math.min(mid + by, Math.max(mid - by, x));
      const pulls = (it, o) => {
        if (it.box == null && o.box == null) return [[K.inLine, o.x]];
        const boxIsLower = it.box == null ? o.level > it.level : it.level > o.level;
        return [[boxIsLower ? K.intoBox : 1, near(it.x, o.x, reach(it.box == null ? o : it))], [K.centred, o.x]];
      };
      levels.forEach(row => spaced(row.map(() => 0), least(row)).forEach((x, i) => { row[i].x = x; }));
      for (let pass = 0; pass < K.passes; pass++) (pass % 2 ? levels.slice().reverse() : levels).forEach(row => {
        const want = [], weight = [];
        row.forEach(it => {
          let sum = 0, total = 0; it.ups.concat(it.downs).forEach(o => pulls(it, o).forEach(([w, x]) => { sum += w * x; total += w; }));
          want.push(total ? sum / total : it.x); weight.push(total || 1);
        });
        spaced(want, least(row), weight).forEach((x, i) => { row[i].x = x; });
      });
      // then, in turns: every lane of a long arrow wants the arrow's middle line, and a label between two neighbouring rows wants to be
      // straight above the box it points down to, so that its arrow turns once, right under the upper box. Boxes give way to a long
      // arrow and hold against a label. Each turn ends with every level spaced out again, so nothing ever touches.
      const nudged = it => {   // a box a few px short of meeting its long arrows straight moves that far, so none of them ends in a small step
        const ends = it.ups.concat(it.downs).filter(lane => lane.link.lanes.length > 1), far = it.w / 2 - K.portEdge;
        const x = Math.min(Math.min(...ends.map(lane => lane.x + far)), Math.max(Math.max(...ends.map(lane => lane.x - far)), it.x));
        return ends.length && Math.abs(x - it.x) <= K.nudge && ends.every(lane => Math.abs(lane.x - x) <= far + 0.01) ? x : it.x;
      };
      const widen = () => members.forEach(v => {
        const b = boxOf[v], short = Math.ceil(Math.max(0, ...b.ups.concat(b.downs).map(lane => Math.abs(lane.x - b.x) - (b.w / 2 - K.portEdge)).filter(d => d <= K.widen)));
        b.w += 2 * short; b.left += short; b.right += short;
      });
      for (let turn = 0; turn < K.turns; turn++) {
        if (turn === K.turns - 6 || turn === K.turns - 3) widen();   // late, when the lanes have settled, and with turns left to space the rows out again
        own.forEach(l => {
          const mid = l.lanes.reduce((sum, lane) => sum + lane.x, 0) / l.lanes.length;
          if (l.lanes.length > 1) return l.lanes.forEach(lane => { lane.want = mid; lane.hold = K.inLine; });
          const lane = l.lanes[0], upper = lane.ups[0], lower = lane.downs[0];
          const lo = Math.max(upper.x - reach(upper), lower.x - reach(lower)), hi = Math.min(upper.x + reach(upper), lower.x + reach(lower));   // where an arrow between two neighbouring rows is straight all the way
          lane.want = lo <= hi ? near(lane.x, (lo + hi) / 2, (hi - lo) / 2) : near(lane.x, lower.x, reach(lower)); lane.hold = 1;
        });
        levels.forEach(row => spaced(row.map(it => it.box == null ? it.want : nudged(it)), least(row), row.map(it => it.box == null ? it.hold : K.firm)).forEach((x, i) => { row[i].x = x; }));
      }
      const all = levels.flat(), start = Math.min(...all.map(it => it.x - it.left));
      all.forEach(it => { it.x -= start; });

      // where each arrow meets its boxes: straight above or under its lane when the box reaches that far, side by side in lane order
      const meet = (boxItem, lanes, side) => {
        if (!lanes.length) return;
        const lo = boxItem.x - boxItem.w / 2 + K.portEdge, hi = boxItem.x + boxItem.w / 2 - K.portEdge, apart = Math.min(K.port, (hi - lo) / Math.max(lanes.length - 1, 1));
        lanes.sort((p, q) => p.at - q.at);
        const most = hi - (lanes.length - 1) * apart;   // the first arrow's rightmost spot that leaves room for the others
        const straight = o => o.x >= lo && o.x <= hi ? K.inLine : 1;   // an arrow that can be straight keeps its spot; one that bends anyway makes room
        spaced(lanes.map(o => Math.min(hi, Math.max(lo, o.x))), lanes.map(() => apart), lanes.map(straight)).forEach((x, i) => { lanes[i][side] = Math.min(most, Math.max(lo, x - i * apart)) + i * apart; });
      };
      members.forEach(v => { meet(boxOf[v], boxOf[v].downs.slice(), 'from'); meet(boxOf[v], boxOf[v].ups.slice(), 'into'); });
      // Tracks: the height at which each arrow that turns runs sideways, in the zone above a label row (`side` is above) and in the one
      // below it. Arrows that would run side by side take different tracks. Of two that go the same way the outer one turns first, so
      // they nest and do not cross. Returns how many tracks the zone needs.
      const tracks = (lanes, side, topOf, bottomOf) => {
        const turning = lanes.map(lane => ({ lane, top: topOf(lane), bottom: bottomOf(lane) })).filter(t => Math.abs(t.bottom - t.top) >= K.slant);
        const right = turning.filter(t => t.bottom > t.top).sort((p, q) => q.top - p.top), left = turning.filter(t => t.bottom < t.top).sort((p, q) => p.top - q.top);
        const placed = [];
        right.concat(left).forEach(t => {
          const lo = Math.min(t.top, t.bottom) - K.trackClear, hi = Math.max(t.top, t.bottom) + K.trackClear;
          const beside = placed.filter(o => Math.min(o.top, o.bottom) <= hi && Math.max(o.top, o.bottom) >= lo);
          t.track = Math.max(0, ...beside.filter(o => (o.bottom > o.top) === (t.bottom > t.top)).map(o => o.track + 1));
          while (beside.some(o => o.track === t.track)) t.track++;
          t.lane[side] = t.track; placed.push(t);
        });
        return Math.max(0, ...placed.map(t => t.track + 1));
      };
      const gaps = Array.from({ length: rows - 1 }, (_, i) => {
        const lanes = levels[2 * i + 1];
        return { lines: lanes.length, labels: lanes.filter(o => o.text).length, above: tracks(lanes, 'above', o => o.from == null ? o.ups[0].x : o.from, o => o.x), below: tracks(lanes, 'below', o => o.x, o => o.into == null ? o.downs[0].x : o.into) };
      });
      return { rows, cols, gaps, links: own, boxes: members.map(v => boxOf[v]), width: Math.max(...all.map(it => it.x + it.right)) };
    };
    const laid = []; for (let g = 0; g < groups; g++) laid.push(layGroup(g));
    laid.sort((p, q) => (p.links.length ? 0 : 1) - (q.links.length ? 0 : 1));   // modules no arrow touches come last, in bands of their own

    // bands: groups side by side while they hold perRow boxes or fewer across and fit maxW
    const bands = [];
    laid.forEach(grp => {
      const loose = !grp.links.length; let band = bands[bands.length - 1];
      if (!band || band.loose !== loose || band.cols + grp.cols > K.perRow || band.width + grp.width > maxW) bands.push(band = { loose, groups: [], cols: 0, width: 0 });
      band.groups.push(grp); band.cols += grp.cols; band.width += grp.width;
    });
    const inner = Math.max(0, ...bands.map(band => band.width));
    const out = { boxH, width: Math.round(inner + 2 * K.edge), boxes: [], arrows: [] };
    let y = K.edge;
    bands.forEach(band => {
      // y: one height for each gap across the band, so the rows of neighbouring groups line up; a zone is as tall as its tracks need
      const rows = Math.max(...band.groups.map(grp => grp.rows)), rowY = [y], labelY = [], labelH = [];
      for (let i = 0; i + 1 < rows; i++) {
        const used = band.groups.map(grp => grp.gaps[i]).filter(gap => gap && gap.lines);
        const zone = side => Math.max(K.zone, 2 * K.corner + (Math.max(...used.map(gap => gap[side])) - 1) * K.trackGap);
        labelH.push(used.some(gap => gap.labels) ? K.labelH : 0);   // no label in this gap: no row for one
        labelY.push(used.length ? rowY[i] + boxH + K.stub + zone('above') : null);
        rowY.push(used.length ? labelY[i] + labelH[i] + zone('below') + K.stub : rowY[i] + boxH + K.rowGap);
      }
      let left = K.edge + (inner - band.width) / 2;
      band.groups.forEach(grp => {
        grp.boxes.forEach(b => {
          const x = left + b.x - b.w / 2, top = rowY[b.level / 2];
          out.boxes.push({ node: b.box, x: px(x), y: px(top), w: b.w });
          if (!loops[b.box].length) return;
          const right = px(x + b.w), pull = px(K.loop / 0.75), y1 = px(top + K.loopAt), y2 = px(top + boxH - K.loopAt), text = loops[b.box].filter(Boolean).join(' · ');   // the curve's widest point is 3/4 of the way to its control points
          out.arrows.push({ from: b.box, paths: [`M${right},${y1} C${right + pull},${y1 - 10} ${right + pull},${y2 + 10} ${right},${y2}`], label: text ? { x: right + K.loop + K.labelGap, y: top + boxH / 2 + K.baseline, text, anchor: 'start' } : null });
        });
        grp.links.forEach(l => {
          const first = l.lanes[0], last = l.lanes[l.lanes.length - 1], parts = [[]]; let label = null;
          const add = (x, at, turn) => parts[parts.length - 1].push([left + x, at, turn]);
          const turnAt = (zoneTop, track) => zoneTop + K.corner + (track || 0) * K.trackGap;
          const leave = rowY[(first.level - 1) / 2] + boxH, arrive = rowY[(last.level + 1) / 2];
          let turn = null;   // where the arrow turns in the zone it crosses next
          add(first.from, leave); add(first.from, leave + K.stub);
          l.lanes.forEach(lane => {
            if (lane.level % 2) {   // in a gap: straight through the label row, broken where the label is
              const gap = (lane.level - 1) / 2, top = labelY[gap];
              add(lane.x, top, turnAt(rowY[gap] + boxH + K.stub, lane.above));
              if (lane.text) { label = { x: left + lane.x, y: top + K.labelH / 2 + K.baseline, text: lane.text }; parts.push([]); }
              if (labelH[gap]) add(lane.x, top + labelH[gap]);
              turn = turnAt(top + labelH[gap], lane.below);
            } else { add(lane.x, rowY[lane.level / 2] - K.stub, turn); add(lane.x, rowY[lane.level / 2] + boxH + K.stub); }   // past a row of boxes
          });
          add(last.into, arrive - K.stub, turn); add(last.into, arrive);
          if (l.up) parts.reverse().forEach(part => part.reverse());
          out.arrows.push({ from: l.a, paths: parts.map(cornered), label });
        });
        left += grp.width;
      });
      y = rowY[rows - 1] + boxH + K.bandGap;
    });
    out.height = Math.round(Math.max(2 * K.edge, y - K.bandGap + K.edge));
    return out;
  }
  /* Draws what flowLayout placed: the boxes, each arrow in its caller's colour with its head at the callee, then the labels. No line
     runs behind a label: an arrow stops above its label and goes on under it. */
  function flowDiagram(nodes, edges) {
    const K = FLOW, L = flowLayout(nodes, edges, PHONE.matches ? K.phoneW : K.maxW), svg = svgRoot(K.head), colOf = v => color(nodes[v].color, v);
    L.boxes.forEach(b => {
      const n = nodes[b.node], sub = labelOf(n.sub), mid = b.x + b.w / 2;
      frame(svg, b.x, b.y, b.w, L.boxH, colOf(b.node));
      svg.append(sv('text', { x: mid, y: b.y + (sub ? 24 : L.boxH / 2 + 5.5), 'text-anchor': 'middle', class: 'title' }, n.name));
      if (sub) svg.append(sv('text', { x: mid, y: b.y + 44, 'text-anchor': 'middle', class: 'sub' }, sub));
    });
    L.arrows.forEach(a => a.paths.forEach((d, i) => svg.append(sv('path', { d, fill: 'none', stroke: colOf(a.from), 'stroke-width': LINE, 'marker-end': i === a.paths.length - 1 ? markerFor(colOf(a.from)) : null }))));
    L.arrows.forEach(a => { if (a.label) svg.append(sv('text', { x: px(a.label.x), y: px(a.label.y), 'text-anchor': a.label.anchor || 'middle', class: 'arrow' }, a.label.text)); });
    fit(svg, L.width, 0, L.height);
    svg.setAttribute('class', 'flow');   // centred in its figure, with its own text sizes (style.css)
    return svg;
  }

  function sequenceDiagram(s) {
    const actors = s.actors || [], steps = s.steps || [];
    const LW = 210, GAP = 60, TOP = 110, STEP = 96;
    const width = actors.length * (LW + GAP) + 20, height = TOP + Math.max(steps.length - 1, 0) * STEP + 60;   // last value label plus a margin
    const svg = svgRoot();
    const cx = {};
    actors.forEach((a, i) => { const x = 20 + i * (LW + GAP); const col = color(a.color, i); cx[a.name] = x + LW / 2; box(svg, x, 16, LW, 70, a.name, a.sub, col); svg.append(sv('line', { x1: x + LW / 2, y1: 86, x2: x + LW / 2, y2: height - 16, class: 'lane' })); cx['#' + a.name] = col; });
    steps.forEach((st, i) => {
      const x1 = cx[st.from], x2 = cx[st.to]; if (x1 == null || x2 == null) return;
      const y = TOP + i * STEP; const col = cx['#' + st.from]; const dir = x2 > x1 ? 1 : -1;
      svg.append(sv('line', { x1: x1 + dir * 4, y1: y, x2: x2 - dir * 12, y2: y, stroke: col, 'stroke-width': LINE, 'marker-end': markerFor(col), 'stroke-dasharray': st.reply ? '8 6' : null }));
      const mx = (x1 + x2) / 2; label(svg, mx, y - 12, st.label || '');
      if (st.value) label(svg, mx, y + 28, st.value, 'sub');
    });
    fit(svg, width, 0, height);
    return svg;
  }

  function treeDiagram(roots) {
    let longest = 0; const measure = n => { longest = Math.max(longest, (n.name || '').length); (n.children || []).forEach(measure); }; roots.forEach(measure);
    const W = Math.max(230, longest * 12.5 + 30), H = 56, DX = W + 60, DY = 74; let leaf = 0;
    const layout = (n, depth) => { n._d = depth; if (n.children && n.children.length) { n.children.forEach(c => layout(c, depth + 1)); n._y = (n.children[0]._y + n.children[n.children.length - 1]._y) / 2; } else n._y = leaf++ * DY; };
    roots.forEach(r => { layout(r, 0); leaf += 0.4; });
    let depth = 0; const walk = (n, f) => { f(n); (n.children || []).forEach(c => walk(c, f)); };
    roots.forEach(r => walk(r, n => { depth = Math.max(depth, n._d); }));
    const svg = svgRoot(); let bottom = 0;
    roots.forEach(r => walk(r, n => {
      const x = 20 + n._d * DX, y = 20 + n._y; const col = color(n.color, n._d);
      box(svg, x, y, W, H, n.name, n.sub, col); bottom = Math.max(bottom, y + H);
      (n.children || []).forEach(c => { const cy = 20 + c._y + H / 2; svg.append(sv('path', { d: `M${x + W},${y + H / 2} L${x + W + 30},${y + H / 2} L${x + W + 30},${cy} L${x + DX},${cy}`, fill: 'none', stroke: col, 'stroke-width': LINE, 'marker-end': markerFor(col) })); });
    }));
    fit(svg, (depth + 1) * DX + 20, 0, bottom + 20);
    return svg;
  }

  /* ---------- components ---------- */
  function section(s, i) {
    const wrap = h('section', { id: secId(s, i), 'data-files': (s.files || []).join(',') });
    wrap.append(h('h2', {}, s.title || ''));
    const R = RENDER[s.type]; if (R) wrap.append(...[R(s)].flat(3).filter(Boolean)); else wrap.append(h('p', { class: 'muted' }, `unknown section type ${s.type}`));
    return wrap;
  }
  /* a tile whose full-width header bar ("<label> … Hide ▴ / Show ▾") folds its body; folded, the bar stays */
  function foldTile(label, kind, body, open = true) {
    const act = h('span', { class: 'act' }, open ? 'Hide ▴' : 'Show ▾');
    const btn = h('button', { type: 'button', class: 'fold-btn', 'aria-expanded': String(open) }, h('span', {}, label), act);
    const fold = h('div', { class: `fold bar ${kind}` + (open ? ' open' : '') }, btn, body);
    btn.onclick = () => { const now = fold.classList.toggle('open'); btn.setAttribute('aria-expanded', String(now)); act.textContent = now ? 'Hide ▴' : 'Show ▾'; };
    return fold;
  }
  /* Sections copied from the previous map (`carried: true`) show what this PR did not change. They follow the PR's own sections under
     one fold bar, closed at first; each keeps its heading, and the sidebar and the section picker list the fold as one entry.
     The file tiles are always this PR's, so a flag on them is ignored. */
  const CARRIED_ID = 'not-changed', NEVER_CARRIED = ['file-tiles'];
  const isCarried = s => !!s.carried && !NEVER_CARRIED.includes(s.type);
  const carriedTitle = () => `Not changed in this ${PAGE_NOUN}`;
  /* the fold as a list, empty when the map carries nothing, so its callers spread it and never test for it */
  function carriedFold(carried) {
    const count = `${carried.length} section${carried.length > 1 ? 's' : ''}`;
    const fold = h('section', { id: CARRIED_ID, class: 'carried-sections' }, foldTile(`${carriedTitle()} · ${count}`, 'carried', carried.map(section), false));
    return carried.length ? [fold] : [];
  }
  /* A folded section has no place on the page to scroll to: a link to the fold, or to a section inside it, opens the fold first. */
  const foldAround = el => el.querySelector(':scope > .fold.carried') || el.closest('.fold.carried');
  const openFold = fold => fold.classList.contains('open') || fold.querySelector('.fold-btn').click();
  function reveal(id) {
    const target = document.getElementById(id);
    if (!target) return;
    [foldAround(target)].filter(Boolean).forEach(openFold);
    target.scrollIntoView();
  }
  /* a diagram sits in a "Diagram" fold tile, open at first. The figure scrolls sideways at a readable size; a "Swipe sideways" line shows while it overflows.
     The section's caption, when it has one, sits under the figure and folds with it */
  const fig = (svg, caption) => {
    const f = h('figure', {}, svg), hint = h('p', { class: 'swipe' }, 'Swipe sideways to see all of it ⇆');
    const fits = () => f.classList.toggle('overflows', f.scrollWidth > f.clientWidth + 1);
    if (window.ResizeObserver) new ResizeObserver(fits).observe(f); else requestAnimationFrame(fits);
    const words = labelOf(caption);
    return foldTile('Diagram', 'diagram', [f, hint, words ? h('div', { class: 'caption' }, h('p', {}, words)) : null]);
  };
  /* "What changed": the map's short summary (a few bullets) in a fold tile under the PR facts, open at first; nothing when the map has none */
  function brief() {
    const items = [].concat(M.summary || []).filter(Boolean);
    return items.length ? foldTile('What changed', 'brief', h('ul', {}, items.map(t => h('li', {}, t)))) : null;
  }
  function table(t) {
    const cols = t.columns || [];
    const tb = h('table');
    if (cols.length) tb.append(h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c)))));
    tb.append(h('tbody', {}, (t.rows || []).map(r => h('tr', {}, r.map((c, j) => { const td = h('td', { 'data-label': cols[j] }, String(c)); if (c === '✓' || c === 'yes') td.className = 'yes'; if (c === '✗' || c === 'no') td.className = 'no'; if (j === 0) td.style.fontWeight = '700'; return td; })))));
    // a wide table scrolls inside its wrapper; with more than three columns it becomes one card per row on a phone
    return h('div', { class: 'scroll' + (cols.length > 3 ? ' cards' : '') }, tb);
  }
  function tile(t, i) {
    const el = h('div', { class: 'tile' + (t.recommended ? ' recommended' : '') });
    el.style.setProperty('--tile-color', color(t.color, i));
    const head = h('h3', {}, t.title || '');
    if (t.recommended) head.append(h('span', { class: 'tag' }, 'RECOMMENDED'));
    if (t.chip) head.append(h('span', { class: 'chip' }, t.chip));
    el.append(head);
    if (t.lines) el.append(h('ul', {}, t.lines.map(l => h('li', {}, l))));
    if (t.code) el.append(codeBlock(t.code, t.color || CYCLE[i % CYCLE.length]));
    if (t.json) el.append(jsonBlock(t.json, t.unknown));
    return el;
  }
  const moduleOf = n => (M.modules || []).find(m => m.name === n.module);
  const fileName = (f, n) => n.class || f.path.split('/').pop();
  function fileChips(f, n) {
    const out = [];
    if (isNew(f)) out.push(h('span', { class: 'chip new' }, 'NEW')); else if (isMod(f)) out.push(h('span', { class: 'chip mod' }, '✎ modified'));
    if (n.layer) out.push(h('span', { class: 'chip layer' }, n.layer));
    if (n.kind) out.push(h('span', { class: 'chip' }, n.kind));
    return out;
  }
  const filePills = f => h('span', { class: 'right' }, countPill(f), pill(fileUrl(f), 'View file'), isNew(f) || isMod(f) ? changesPill(f) : null);
  /* a file's code folds behind a "Code · n lines" button */
  function codeFold(n, mod, open) {
    const count = String(n.code.text || '').replace(/\n$/, '').split('\n').length;
    const btn = h('button', { type: 'button', class: 'fold-btn', 'aria-expanded': String(open) }, `Code · ${count} lines`);
    const fold = h('div', { class: 'fold' + (open ? ' open' : '') }, btn, codeBlock(n.code, mod && mod.color));
    btn.onclick = () => btn.setAttribute('aria-expanded', String(fold.classList.toggle('open')));
    return fold;
  }
  function fileTile(f, i) {
    const n = note(f); const mod = moduleOf(n);
    const el = h('div', { class: 'tile' + (n.code ? ' wide' : '') }); el.style.setProperty('--tile-color', color(mod && mod.color, i));
    el.append(h('h3', {}, fileName(f, n), fileChips(f, n), filePills(f)));
    el.append(h('p', { class: 'muted path' }, f.path));
    if (n.lines) el.append(h('ul', {}, n.lines.map(l => h('li', {}, l))));
    if (n.change && !n.lines) el.append(h('p', {}, n.change));
    if (n.code) el.append(codeFold(n, mod, !PHONE.matches));   // closed on a phone, open on wider screens
    return el;
  }
  /* a file as one list row: name, chips, the change note and the pills on one line; the path, note lines and code (closed) under it */
  function fileRow(f) {
    const n = note(f); const mod = moduleOf(n);
    const row = h('li', { class: 'row' });
    row.append(h('span', { class: 'name' }, fileName(f, n)), ...fileChips(f, n));
    if (n.change) row.append(h('span', { class: 'change' }, n.change));
    row.append(filePills(f), h('p', { class: 'muted path' }, f.path));
    if (n.lines) row.append(h('ul', { class: 'lines' }, n.lines.map(l => h('li', {}, l))));
    if (n.code) row.append(codeFold(n, mod, false));
    return row;
  }
  /* Tests and Other files: a fold tile of list rows at every width, folded at first, the file count in its bar */
  const fileList = (title, fs) => foldTile(`${title} · ${fs.length} file${fs.length > 1 ? 's' : ''}`, 'files', h('ul', { class: 'rows' }, fs.map(fileRow)), false);
  function filesGrid() {
    const mods = M.modules || [], layers = M.layers || [];
    const g = h('div', { class: 'grid' }); g.style.gridTemplateColumns = `150px repeat(${mods.length}, minmax(0,1fr))`;
    // a column needs 190px to be read; narrower than that (a phone, a side panel, many modules) the grid becomes a list
    const need = 150 + 190 * mods.length;
    const fitList = () => g.classList.toggle('list', g.clientWidth < need);
    if (window.ResizeObserver) new ResizeObserver(fitList).observe(g); else { window.addEventListener('resize', fitList); requestAnimationFrame(fitList); }
    g.append(h('div'));
    mods.forEach((m, i) => { const d = h('div', { class: 'head' }, m.name); d.style.setProperty('--col', color(m.color, i)); g.append(d); });
    layers.forEach(layer => {
      g.append(h('div', { class: 'side' }, layer));
      mods.forEach((m, i) => {
        const fs = files().filter(f => note(f).module === m.name && note(f).layer === layer);
        const cell = h('div', { class: 'cell' + (fs.length ? '' : ' empty'), 'data-module': m.name }); cell.style.setProperty('--col', color(m.color, i));
        if (!fs.length) cell.append(h('span', { class: 'sr' }, 'no change'));
        fs.forEach(f => { const n = note(f); const mark = isNew(f) ? '+ ' : isMod(f) ? '✎ ' : ''; cell.append(h('div', {}, `${mark}${f.path.split('/').pop()}${n.change ? ' · ' + n.change : ''}`, (isNew(f) || isMod(f)) ? miniPill(f) : null)); });
        g.append(cell);
      });
    });
    return g;
  }
  /* module · layer groups as tiles, then tables and migrations as tiles, then every test file and every other file as two folded lists */
  function groupedFileTiles() {
    const mods = M.modules || [], layers = M.layers || []; const out = []; let i = 0;
    const isTable = f => note(f).kind === 'table';
    const tests = files().filter(f => isTest(f) && !isTable(f)), seen = new Set(tests.map(f => f.path));
    mods.forEach(m => layers.forEach(layer => {
      const fs = files().filter(f => !seen.has(f.path) && note(f).module === m.name && note(f).layer === layer && !isTable(f));
      if (!fs.length) return; fs.forEach(f => seen.add(f.path));
      out.push(h('h3', {}, `${m.name} · ${layer}`), h('div', { class: 'tiles' }, fs.map(f => fileTile(f, i++))));
    }));
    const tables = files().filter(isTable);
    if (tables.length) out.push(h('h3', {}, 'Tables and migrations'), h('div', { class: 'tiles' }, tables.map(f => fileTile(f, i++))));
    const rest = files().filter(f => !seen.has(f.path) && !isTable(f));
    if (tests.length) out.push(fileList('Tests', tests));
    if (rest.length) out.push(fileList('Other files', rest));
    return out;
  }
  /* the changed-files grid is this PR's: a carried `modules` section is drawn without it, and the file tiles show the changed files */
  const changedGrid = s => (isCarried(s) || !files().length) ? null : [h('h3', {}, 'New and modified in this PR'), filesGrid()];
  const RENDER = {
    sequence: s => [fig(sequenceDiagram(s), s.caption), s.table ? table(s.table) : null],
    json: s => h('div', { class: 'tiles' + (s.stack ? ' stack' : '') }, (s.items || []).map((it, i) => tile({ title: it.title, json: it.value, unknown: it.unknown, lines: it.lines, color: it.color }, i))),
    modules: s => [fig(flowDiagram(M.modules || [], s.edges), s.caption), s.table ? table(s.table) : null, changedGrid(s)],
    hub: s => [fig(hubDiagram(s), s.caption), s.table ? table(s.table) : null],
    tree: s => fig(treeDiagram(s.roots || []), s.caption),
    table: s => table(s),
    tiles: s => h('div', { class: 'tiles' + (s.stack ? ' stack' : '') }, (s.items || []).map(tile)),
    code: s => codeBlock(s.code, s.edge),
    'file-tiles': () => files().length ? groupedFileTiles() : null,
    lifecycle: s => { const states = (s.states || []).map((st, i) => typeof st === 'string' ? { name: st, color: CYCLE[i % CYCLE.length] } : st); return fig(flowDiagram(states, s.transitions), s.caption); },
    proposal: s => [
      s.current ? [h('h3', {}, 'CURRENT'), h('div', { class: 'tiles stack' }, tile({ ...s.current, color: s.current.color || 'gray' }, 0))] : null,   // a first decision has no current design
      ...(s.options || []).map((o, i) => [h('h3', {}, `MODIFIED · ${o.title}`), h('div', { class: 'tiles stack' }, tile({ ...o, title: o.title }, i + 1))]).flat(),
      s.comparison ? table(s.comparison) : null,
      s.decisions ? h('div', { class: 'tiles' }, s.decisions.map(tile)) : null,
    ],
  };

  /* ---------- header, top bar, sidebar, panels ---------- */
  function header() {
    const fs = M.files || []; const added = fs.reduce((a, f) => a + (f.added || 0), 0), removed = fs.reduce((a, f) => a + (f.removed || 0), 0);
    const el = h('header', { class: 'top' });
    el.append(h('h1', {}, pageTitle()));
    // phones show the first three facts on one line; the rest (.sec) open with "More"
    const stat = (k, v, sec) => h('div', { class: 'stat' + (sec ? ' sec' : '') }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v));
    const summary = h('div', { class: 'summary' },
      DESIGN ? stat('Design', DESIGN.name) : stat('Pull request', pill(prUrl(), `PR #${M.pr.number}`)),
      stat('Head', h('span', { class: 'count' }, headFact())),
      DESIGN ? null : stat('Changes', h('span', { html: `${fs.length} files <b class="add">+${added}</b> <b class="del">−${removed}</b>` })),
      FACTS.branch ? stat('Branch', FACTS.branch, true) : null,   // a detached head has no branch
      stat('Date', FACTS.date || '', true),
      stat('Updated', M.updated || '', true));
    if (M.session && M.session.url) summary.append(stat('Session', pill(M.session.url, M.session.name || `session ${String(M.session.id || '').slice(0, 8)}`), true));
    const more = h('button', { class: 'more-btn', type: 'button', 'aria-expanded': 'false' }, 'More ▾');
    more.onclick = () => { const on = el.classList.toggle('show-more'); more.setAttribute('aria-expanded', on); more.textContent = on ? 'Less ▴' : 'More ▾'; };
    summary.append(more);
    el.append(summary, brief());
    return el;
  }
  const toolBtn = (text, sheetId, label) => { const b = h('button', { class: 'btn', type: 'button', 'aria-haspopup': 'dialog', 'aria-controls': sheetId, 'aria-label': label }, text); b.onclick = () => openSheet(sheetId, b); return b; };
  /* under 1400px: a sticky bar with a section picker, Key and Settings */
  function topbar(secs) {
    const sel = h('select', { class: 'jump', 'aria-label': 'Jump to section' }, h('option', { value: '' }, 'Sections'), secs.map(([id, t]) => h('option', { value: id }, t)));
    sel.onchange = () => reveal(sel.value);
    return h('div', { class: 'topbar' }, h('div', { class: 'bar-in' }, h('span', { class: 'jump-wrap' }, sel), h('span', { class: 'tools' }, toolBtn('Key', 'sheet-key'), toolBtn(h('span', { class: 'ico', 'aria-hidden': 'true' }, '⚙'), 'sheet-settings', 'Settings'))));
  }
  /* 1400px and wider: a sticky sidebar with the section list, Key and Settings */
  function sidebar(secs) {
    return h('aside', { class: 'sidebar' },
      h('div', { class: 'side-app' }, M.app || ''), h('div', { class: 'side-pr' }, pageTag()),
      h('nav', { class: 'toc', 'aria-label': 'Sections' }, secs.map(([id, t]) => h('a', { href: '#' + id, 'data-toc': id }, t))),
      h('div', { class: 'side-tools' }, toolBtn('Key', 'sheet-key'), toolBtn([h('span', { class: 'ico', 'aria-hidden': 'true' }, '⚙'), 'Settings'], 'sheet-settings')));
  }
  function settings() {
    const seg = (label, attr, opts) => h('div', { class: 'set' }, h('div', { class: 'lbl' }, label), h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([k, n, c]) => h('button', { type: 'button', [attr]: k, 'aria-pressed': 'false' }, c ? h('span', { class: 'swatch', style: `background:${c}` }) : null, n))));
    const el = h('div', {},
      seg('Background', 'data-set-theme', [['slate', 'Slate', '#d5dae3'], ['lavender', 'Lavender', '#cbc4e0'], ['sand', 'Sand', '#e3d9c6'], ['dark', 'Dark', '#171a24']]),
      seg('JSON tiles', 'data-set-json', [['cell', 'Cell type'], ['classic', 'Classic']]));
    el.querySelectorAll('[data-set-theme]').forEach(b => b.onclick = () => setTheme(b.dataset.setTheme));
    el.querySelectorAll('[data-set-json]').forEach(b => b.onclick = () => setJson(b.dataset.setJson));
    return el;
  }
  /* Key and Settings open as a panel (a bottom sheet on a phone); Esc, the backdrop or × closes it */
  let opener = null;
  function sheet(id, title, body) {
    const close = h('button', { class: 'btn', type: 'button', 'aria-label': 'Close' }, '×'); close.onclick = closeSheets;
    return h('div', { class: 'sheet', id, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, hidden: '' }, h('div', { class: 'sheet-head' }, h('h2', {}, title), close), h('div', { class: 'sheet-body' }, body));
  }
  function openSheet(id, from) {
    closeSheets(); opener = from || null;
    const s = document.getElementById(id); if (!s) return;
    document.querySelector('.backdrop').hidden = false; s.hidden = false; document.documentElement.classList.add('sheet-open');
    s.querySelector('.sheet-head .btn').focus();
  }
  function closeSheets() {
    const open = document.querySelector('.sheet:not([hidden])'); if (!open) return;
    open.hidden = true; document.querySelector('.backdrop').hidden = true; document.documentElement.classList.remove('sheet-open');
    if (opener) { opener.focus(); opener = null; }
  }
  /* the section being read is marked in the sidebar and shown in the top bar's picker */
  function spy(secs) {
    if (!window.IntersectionObserver) return;
    const sel = document.querySelector('.jump'), links = {};
    document.querySelectorAll('[data-toc]').forEach(a => { links[a.dataset.toc] = a; });
    const seen = {};
    const io = new IntersectionObserver(es => {
      es.forEach(e => { seen[e.target.id] = e.isIntersecting; });
      const cur = secs.map(([id]) => id).find(id => seen[id]); if (!cur) return;
      for (const id in links) { if (id === cur) links[id].setAttribute('aria-current', 'true'); else links[id].removeAttribute('aria-current'); }
      if (sel) sel.value = cur;
    }, { rootMargin: '-80px 0px -55% 0px' });
    secs.forEach(([id]) => { const e = document.getElementById(id); if (e) io.observe(e); });
  }
  function legend() {
    const sw = (name, c, edge) => h('span', { class: 'sw' + (edge ? ' edge' : '') }, h('i', { style: `border-color:${c};${edge ? '' : 'background:' + c}` }), name);
    const hl = (name, cls) => h('span', { class: `hl ${cls}` }, name);
    const sample = { path: 'x', anchor: '', added: 14, removed: 19, lines: 135 };
    const rows = [
      ['Modules', (M.modules || []).map((m, i) => sw(m.name, color(m.color, i), true))],
      ['Files', [h('span', { class: 'chip new' }, 'NEW'), h('span', { class: 'chip mod' }, '✎ modified'), h('span', { class: 'muted' }, 'in code: '), h('span', { class: 'codekey', html: '<span class="ln added">added line</span><span class="ln changed">changed line</span>' })]],
      ['Highlights', [hl('TypeName', 'hl-type'), hl('CONSTANT', 'hl-const'), hl('V104 · CR-P3 · IP-30', 'hl-id'), hl('42', 'hl-num'), hl('key word', 'hl-key')]],
      ['Code', [h('span', { class: 'codekey', html: '<span class="kw">keyword</span> <span class="ty">Type</span> <span class="fn">call()</span> <span class="st">"string"</span> <span class="nm">42 →</span> <span class="cm"># comment</span>' })]],
      ['Links', [countPill(sample), h('span', { class: 'muted' }, 'lines in the file'), h('span', { class: 'pill', html: 'View file ↗' }), h('span', { class: 'pill', html: `View changes ${delta(sample)} ↗` }), h('span', { class: 'muted' }, 'added · removed in this PR')]],
    ];
    const shown = rows.filter(([k]) => !(DESIGN && PR_ONLY_KEY_ROWS.includes(k)));   // only the built-in rows; the map's own rows always show
    if (M.legend) for (const k in M.legend) shown.push([k, M.legend[k].map((e, i) => sw(e.name, color(e.color, i), e.edge))]);
    const el = h('div', { class: 'legend' });
    shown.forEach(([k, v]) => el.append(h('div', { class: 'k' }, k), h('div', { class: 'v' }, v)));
    return el;
  }

  /* ---------- main ---------- */
  function main() {
    const root = document.getElementById('map'); root.innerHTML = '';
    document.documentElement.setAttribute('data-app', M.app || ''); document.documentElement.setAttribute(DESIGN ? 'data-design' : 'data-pr', DESIGN ? DESIGN.name : M.pr.number); document.documentElement.setAttribute('data-head', headSha());
    document.title = pageTitle();
    const shown = shownSections().map((s, i) => ({ ...s, id: secId(s, i) })), own = shown.filter(s => !isCarried(s)), fold = carriedFold(shown.filter(isCarried));
    const secs = own.map(s => [s.id, s.title || '']).concat(fold.map(el => [el.id, carriedTitle()]));
    root.append(header(), ...own.map(section), ...fold);
    const layout = root.parentElement; layout.insertBefore(sidebar(secs), root); layout.parentElement.insertBefore(topbar(secs), layout);
    const backdrop = h('div', { class: 'backdrop', hidden: '' }); backdrop.onclick = closeSheets;
    document.body.append(backdrop, sheet('sheet-key', 'Key', legend()), sheet('sheet-settings', 'Settings', settings()));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });
    highlightProse(root); initTheme(); spy(secs);
    window.addEventListener('hashchange', () => reveal(location.hash.slice(1))); reveal(location.hash.slice(1));
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', main) : main();
})();
