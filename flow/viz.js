'use strict';
// flow/viz.js: draws the steps of an algorithm and the state of a simulated system (docs/FLOW-CONTENT.md). What stays keeps its place
// and its element, so only what changed moves. All text goes in as text, never as markup.
(function (G) {
 const D = document, NS = 'http://www.w3.org/2000/svg';
 // h('button', {class: 'x', onclick: f}, 'text', child): an element. s(...) the same for SVG.
 const fill = (e, a, kids) => { for (const [k, v] of Object.entries(a || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? e.style.setProperty(p, x) : e.style[p] = x; else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c); return e; };
 const h = (t, a, ...kids) => fill(D.createElement(t), a, kids), s = (t, a, ...kids) => fill(D.createElementNS(NS, t), a, kids);
 const set = (e, v) => { v = String(v); if (e.textContent !== v) e.textContent = v; };
 const cls = (e, v) => { if (e.className !== v) e.className = v; };
 // Keeps one element per key: makes the new ones, drops the ones that are gone.
 function keep(box, map, keys, make) { for (const [k, e] of map) if (!keys.includes(k)) { e.remove(); map.delete(k); } return keys.map(k => { let e = map.get(k); if (!e) { e = make(k); map.set(k, e); box.append(e); } return e; }); }

 function board() {
  const root = h('div', { class: 'fv' }), graphBox = h('div', { class: 'fv-graph', hidden: true }), svg = s('svg', { 'aria-hidden': 'true' }), gridBox = h('div', { class: 'fv-grid', hidden: true }), rowsBox = h('div', { class: 'fv-rows' }), vars = h('dl', { class: 'fv-vars', hidden: true }); graphBox.append(svg); root.append(graphBox, gridBox, rowsBox, vars);
  const nodes = new Map(), lines = new Map(), edges = new Map(); let last = null, size = [0, 0], box = null;
  const ro = new ResizeObserver(() => { const r = [graphBox.clientWidth, graphBox.clientHeight]; if (last && r[0] && (r[0] !== size[0] || r[1] !== size[1])) { size = r; drawGraph(last); } }); ro.observe(graphBox);
  function drawGraph(g) {
   last = g; graphBox.hidden = !g; if (!g) return; const W = graphBox.clientWidth, H = graphBox.clientHeight, sys = g.nodes.some(n => n.kind); graphBox.classList.toggle('fv-sys', sys);
   // The drawing fills its room: the part of the board ever used is spread over it, and it is only as high as it needs to be.
   box ||= [100, 0, 100, 0]; for (const n of g.nodes) box = [Math.min(box[0], n.x), Math.max(box[1], n.x), Math.min(box[2], n.y), Math.max(box[3], n.y)]; const [x0, x1_, y0, y1_] = box, rx = x1_ - x0, ry = y1_ - y0, fx = x => rx < 1 ? 50 : sys || rx > 60 ? (x - x0) * 100 / rx : 50 + (x - (x0 + x1_) / 2) * 1.3, fy = y => ry < 1 ? 50 : (y - y0) * 100 / ry; graphBox.style.setProperty('--high', Math.round((sys ? 64 : 46) + ry * (g.nodes.some(n => n.fields) ? 3.6 : sys ? 2.9 : 2.5)) + 'px'); if (!W || !H) return; size = [W, H];
   // A box is as wide as its nearest neighbour at about the same height allows.
   const wide = n => { let gap = 46; for (const m of g.nodes) if (m !== n && Math.abs(m.y - n.y) < 17) gap = Math.min(gap, Math.abs(fx(m.x) - fx(n.x))); return Math.max(46, Math.min(n.kind === 'class' ? 150 : 104, gap * (W - 96) / 100 - 8)); };
   const pad = sys ? 48 : 22, top = sys ? (g.nodes.some(n => n.fields) ? 44 : 26) : 22, X = n => pad + fx(n.x) * (W - 2 * pad) / 100, Y = n => top + fy(n.y) * (H - 2 * top) / 100, by = new Map(g.nodes.map(n => [n.id, n]));
   const els = keep(graphBox, nodes, g.nodes.map(n => n.id), () => h('div', { class: 'fv-node' }, h('i'), h('b'), h('small'), h('ul')));
   g.nodes.forEach((n, i) => { const e = els[i], [lv, b, sm, ul] = e.children; cls(e, 'fv-node ' + (n.kind ? 'k-' + n.kind + ' l-' + (n.state || 'ok') : 'm-' + (g.marks?.[n.id] || ''))); e.style.transform = `translate(${X(n).toFixed(1)}px,${Y(n).toFixed(1)}px) translate(-50%,-50%)`; e.style.width = n.kind ? wide(n) + 'px' : ''; set(b, n.label); set(sm, n.sub ?? ''); sm.hidden = !n.sub; lv.style.transform = `scaleY(${n.load > 0 ? Math.min(1, n.load).toFixed(3) : 0})`; const f = n.fields || []; ul.hidden = !f.length; if (ul.dataset.f !== f.join('|')) { ul.dataset.f = f.join('|'); ul.replaceChildren(...f.map(x => h('li', null, x))); } });
   const list = (g.edges || []).map((e, i) => ({ ...e, key: [e.a, e.b].sort().join('~') + '#' + g.edges.slice(0, i).filter(x => [x.a, x.b].sort().join() === [e.a, e.b].sort().join()).length })), lens = keep(svg, edges, list.map(e => e.key), () => s('g', null, s('path', { class: 'fv-wire' }), s('path', { class: 'fv-run' }), s('path', { class: 'fv-tip' }), s('text')));
   list.forEach((e, i) => {
    const [wire, run, tip, label] = lens[i].children, a = by.get(e.a), b = by.get(e.b); if (!a || !b) return; let x1 = X(a), y1 = Y(a), x2 = X(b), y2 = Y(b); const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    // The line ends at the edge of the box or circle, not under it.
    const cut = n => { const el = nodes.get(n.id), w = (n.kind ? el.offsetWidth : 34) / 2 + 3, t = (n.kind ? el.offsetHeight : 34) / 2 + 3; return n.kind ? Math.min(len / 2.2, 1 / Math.max(Math.abs(dx / len) / w, Math.abs(dy / len) / t)) : 20; }, ca = cut(a), cb = cut(b), ux = dx / len, uy = dy / len;
    const back = (g.edges || []).some(o => o.a === e.b && o.b === e.a) ? 9 : 0; x1 += ux * ca - uy * back / 2; y1 += uy * ca + ux * back / 2; x2 -= ux * cb + uy * back / 2; y2 -= uy * cb - ux * back / 2;
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`, st = e.state ? ' s-' + e.state : ''; lens[i].setAttribute('class', 'fv-edge' + st); wire.setAttribute('d', d); run.setAttribute('d', d); run.style.display = e.flow > 0 && e.state !== 'down' ? '' : 'none'; run.style.animationDuration = (1.6 - 1.2 * Math.min(1, e.flow || 0)).toFixed(2) + 's'; run.style.strokeWidth = (1.5 + 2.5 * Math.min(1, e.flow || 0)).toFixed(1);
    const dir = e.dir === true || e.dir === undefined && !sys && false; tip.setAttribute('d', dir ? `M${(x2 - ux * 8 - uy * 4.5).toFixed(1)} ${(y2 - uy * 8 + ux * 4.5).toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}L${(x2 - ux * 8 + uy * 4.5).toFixed(1)} ${(y2 - uy * 8 - ux * 4.5).toFixed(1)}` : 'M0 0'); set(label, e.label && Math.hypot(x2 - x1, y2 - y1) > (Math.abs(ux) > .7 ? String(e.label).length * 6.6 : 24) ? e.label : ''); // no room, no label label.setAttribute('x', ((x1 + x2) / 2 + Math.abs(uy) * 5).toFixed(1)); label.setAttribute('y', ((y1 + y2) / 2 - 5 * Math.abs(ux) + 2).toFixed(1)); label.setAttribute('text-anchor', Math.abs(ux) > .7 ? 'middle' : 'start');
   });
  }
  function drawRows(l) {
   const els = keep(rowsBox, lines, l.map((r, i) => i + ':' + (r.label || '')), () => h('div', { class: 'fv-row' }, h('span', { class: 'fv-name' }), h('div', { class: 'fv-cells' }, h('i', { class: 'fv-win' }), h('div', { class: 'fv-line' }), h('div', { class: 'fv-ptrs' }))));
   l.forEach((r, i) => {
    const [name, box] = els[i].children, [win, line, ptrs] = box.children, n = Math.max(1, r.cells.length); set(name, r.label || ''); name.hidden = !r.label; box.style.setProperty('--n', n); while (line.children.length > r.cells.length) line.lastChild.remove(); while (line.children.length < r.cells.length) line.append(h('b'));
    r.cells.forEach((c, k) => { const e = line.children[k]; set(e, c === '' || c === null || c === undefined ? '\u00a0' : c); cls(e, 'm-' + (r.marks?.[k] || '') + (String(c).length > 4 ? ' long' : '')); }); win.hidden = !r.window || r.window[1] < r.window[0]; if (r.window) { win.style.left = 100 * r.window[0] / n + '%'; win.style.width = 100 * (r.window[1] - r.window[0] + 1) / n + '%'; }
    const P = Object.entries(r.ptr || {}).filter(([, at]) => at >= 0 && at <= r.cells.length); ptrs.hidden = !P.length; while (ptrs.children.length > P.length) ptrs.lastChild.remove(); while (ptrs.children.length < P.length) ptrs.append(h('em'));
    P.forEach(([k, at], j) => { const e = ptrs.children[j], same = P.slice(0, j).filter(p => p[1] === at).length; set(e, k); e.style.left = 100 * (Math.min(at, n - .5) + .5) / n + '%'; e.style.top = same * 17 + 'px'; }); ptrs.style.height = P.length ? 20 + 17 * Math.max(0, ...P.map((p, j) => P.slice(0, j).filter(q => q[1] === p[1]).length)) + 'px' : '0';
   });
  }
  function drawGrid(g) {
   gridBox.hidden = !g; if (!g) return; const cols = Math.max(...g.cells.map(r => r.length)), head = g.cols ? 1 : 0, side = g.rows ? 1 : 0, want = []; gridBox.style.setProperty('--cols', cols + side);
   if (head) { if (side) want.push(['', 'fv-h']); for (let c = 0; c < cols; c++) want.push([g.cols[c] ?? '', 'fv-h']); } g.cells.forEach((r, y) => { if (side) want.push([g.rows[y] ?? '', 'fv-h']); for (let c = 0; c < cols; c++) want.push([r[c] ?? '', 'm-' + (g.marks?.[y + ',' + c] || '')]); });
   while (gridBox.children.length > want.length) gridBox.lastChild.remove(); while (gridBox.children.length < want.length) gridBox.append(h('b')); want.forEach(([t, c], i) => { const e = gridBox.children[i]; set(e, t === '' ? '\u00a0' : t); cls(e, c); });
  }
  function draw(f) { drawGraph(f.graph || (f.nodes ? { nodes: f.nodes, edges: f.edges } : null)); drawGrid(f.grid); drawRows(f.rows || []); const v = Object.entries(f.vars || {}); vars.hidden = !v.length; vars.replaceChildren(...v.map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, Array.isArray(x) ? x.join(', ') : String(x))))); }
  return { el: root, draw, end: () => ro.disconnect() };
 }
 G.AfterhoursFlowViz = Object.freeze({ h, s, set, board });
})(window);
