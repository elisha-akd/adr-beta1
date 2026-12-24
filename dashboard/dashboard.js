// Draws the dashboard from window.RESULTS (see scripts/build_dashboard_results.py).
// Figures are calculated in that script. This file only looks them up and draws them.
(() => {
  const { months, sources, series, notes, periods, gas_years: gasYears, news, docs, terminals, connections } = window.RESULTS;
  const LAST = months.length - 1;
  const EARLIEST = 2; // first end month offered: the shortest period is three months
  const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const UNITS = { kbd: 'In thousand barrels a day (kbd)', mmscfd: 'In million cubic feet a day (mmscfd)' };

  // Each section shows on the overview and on its own page
  const SECTIONS = [
    { page: 'oil', title: 'Oil supply and refining', charts: [
      { id: 'liquids', title: 'Crude and condensate production', sub: UNITS.kbd, pie: true,
        panels: [{ keys: ['crude', 'unblended', 'blended'], colors: ['--c1', '--c2', '--c3'] }] },
      { id: 'terminals', title: 'Production by terminal', terminals: true, cls: 'tall' },
      { id: 'refining', title: 'Refinery intake and crude imports', sub: `${UNITS.kbd}, same scale`, fine: true,
        panels: [
          { type: 'line', keys: ['refinery'], colors: ['--c1'], height: 120, scaleWith: ['refinery', 'imports'] },
          { type: 'line', keys: ['imports'], colors: ['--c1'], height: 120, scaleWith: ['refinery', 'imports'] }] }] },
    { page: 'oil', title: 'Export earnings', charts: [
      { id: 'earnings', title: 'Export volume × price = export value', sub: 'Three measures on one timeline', cls: 'wide', fine: true,
        panels: [
          { type: 'bar', keys: ['exports', 'exports_3m'], colors: ['--c1', '--c1'], height: 160 },
          { type: 'line', keys: ['price'], colors: ['--c3'], height: 130 },
          { type: 'bar', keys: ['value'], colors: ['--c3'], height: 140 }] }] },
    { page: 'gas_view', title: 'Natural Gas', charts: [
      { id: 'gas_split', yearSoFar: true, cls: 'wide',
        panels: [{ type: 'bar', keys: ['gas_volume'], colors: ['--c1'], height: 190, values: true }] },
      { id: 'gas_sources', title: 'Where gas comes from', sub: UNITS.mmscfd,
        panels: [{ type: 'stack', keys: ['nonassociated', 'associated'], colors: ['--c2', '--c1'], height: 230, keyLines: 2 }] },
      { id: 'gas_uses', title: 'Where gas goes', sub: UNITS.mmscfd,
        panels: [{ type: 'stack', keys: ['gas_exports', 'domestic', 'field_use', 'flared', 'shrinkage'],
          colors: ['--c1', '--c2', '--c3', '--c4', '--c5'], height: 230, keyLines: 2 }] },
      { id: 'flaring', title: 'Gas flaring', sub: 'Volume, and share of gas output', cls: 'wide', split: true,
        panels: [
          { type: 'line', keys: ['flared'], colors: ['--c4'], height: 150 },
          { type: 'line', keys: ['flared_share'], colors: ['--c4'], height: 150 }] }] },
  ];

  // Pages in the sidebar
  const PAGES = [
    { items: [
      { id: 'all', title: 'Overview', icon: 'M3 3h5.5v5.5H3zM11.5 3H17v5.5h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z' }] },
    { group: 'Energy', items: [
      { id: 'oil', title: 'Crude oil', icon: 'M10 2C8.9 4.8 4.1 8 4.1 12.2a5.9 5.9 0 0 0 11.8 0C15.9 8 11.1 4.8 10 2zM7.1 12.4a2.9 2.9 0 0 0 2.9 2.9' },
      { id: 'gas_view', title: 'Natural Gas', icon: 'M7 11.7a2.15 2.15 0 0 0 2.15-2.15c0-1.19-.43-1.72-.86-2.58-.92-1.84-.19-3.49 1.72-5.16.43 2.15 1.72 4.21 3.44 5.59s2.58 3.01 2.58 4.73a6.02 6.02 0 1 1-12.04 0c0-.99.37-1.97.86-2.58A2.15 2.15 0 0 0 7 11.7z' }] },
    { group: 'Reference', items: [
      { id: 'news', title: 'News', icon: 'M3 4h11v12H4.5A1.5 1.5 0 0 1 3 14.5zM14 8h3v6.5a1.5 1.5 0 0 1-3 0M6 7.5h5M6 10.5h5M6 13h3', page: newsPage },
      { id: 'docs', title: 'Documentation', page: docsPage, icon: 'M5 2.5h7l3.5 3.5v11.5H5zM12 2.5V6h3.5M7.5 10h5M7.5 13h5' }] },
  ];
  const PAGE = Object.fromEntries(PAGES.flatMap(g => g.items).map(p => [p.id, p]));

  const KPI_KEYS = { value: ['exports', 'price', 'value'] }; // cards calculated from more than one series

  const PER_PAGE = 5; // insights or headlines. style.css sets the same number of rows

  const state = { tab: 'insights', page: 0, span: 12, from: LAST - 11, to: LAST, view: 'all', hover: null, tables: new Set(), query: '' };
  const chosen = () => periods.find(p => p.months === state.span); // results for the chosen length of period
  const $ = id => document.getElementById(id);

  // --- Helpers ------------------------------------------------------------
  function h(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...kids.filter(k => k != null));
    return e;
  }
  function s(tag, attrs, parent) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.append(e);
    return e;
  }
  const name = i => `${NAMES[+months[i].slice(5) - 1]} ${months[i].slice(0, 4)}`;
  const number = (v, d = 0) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  function amount(v, unit, d) {
    if (v == null) return 'Not published';
    if (unit === 'US$bn') return `$${number(v, d)}bn`;
    if (unit === 'US$/bbl') return `$${number(v, d)}`;
    if (unit === '%') return `${number(v, d)}%`;
    return `${number(v, d)} ${unit}`;
  }
  const show = (key, i) => amount(series[key].values[i], series[key].unit, series[key].decimals);
  const at = (key, i) => series[key].values[i];
  const total = (keys, i) => keys.some(k => at(k, i) == null) ? null : keys.reduce((t, k) => t + at(k, i), 0);
  const noteFor = (keys, i) => keys.map(k => (notes[months[i]] || {})[k]).find(Boolean);
  function latest(keys) {
    for (let i = state.to; i >= state.from; i--) if (keys.every(k => at(k, i) != null)) return i;
    return state.to;
  }
  const mainKeys = panel => panel.keys.filter(k => k !== 'exports_3m');
  function niceStep(max, count) {
    const raw = max / count, p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= raw);
  }

  // Months that get a vertical grid line: as many as fit, always on whole quarters or years
  function gridMonths(most, { from, to } = state) {
    const all = [...Array(to - from + 1).keys()].map(i => i + from);
    for (const every of [1, 3, 6, 12]) {
      const some = all.filter(i => (+months[i].slice(5) - 1) % every === 0);
      if (some.length <= most || every === 12) return some;
    }
  }

  // A month's position, and evenly spaced points on the way to the next month
  const fractions = (i, parts) => [...Array(i < state.to ? parts : 1).keys()].map(j => i + j / parts);

  // --- Chart panel --------------------------------------------------------
  // chart.range sets its own months, for a chart that doesn't follow the chosen period.
  // panel.values writes each month's figure above its bar, in place of the key.
  function drawPanel(box, panel, chart) {
    const { from, to } = chart.range || state, n = to - from + 1;
    const unit = series[panel.keys[0]].unit;
    const key = h('div', { class: 'key', style: panel.keyLines ? `min-height:${18 * panel.keyLines}px;align-content:flex-start` : '' });
    const width = Math.max(box.clientWidth, 220);
    const top = panel.values ? 34 : 18, pad = 8, bottom = pad + 21; // pad: space between zero and the edge of the box. The months go below it
    const left = 46, right = 1, inset = 6, height = panel.height + 16, base = height - bottom;
    const band = (width - left - right - 2 * inset) / n;
    const x = i => left + inset + band * (i - from + .5);

    const range = [...Array(n).keys()].map(i => i + from);
    let max = 0;
    for (const i of range) {
      if (panel.type === 'stack') max = Math.max(max, total(panel.keys, i) || 0);
      else for (const k of panel.scaleWith || panel.keys) max = Math.max(max, at(k, i) || 0);
    }
    const step = niceStep(max || 1, chart.fine ? Math.round((base - top) / 22) : panel.height < 130 ? 2 : 4), ceiling = Math.ceil((max || 1) / step) * step;
    const y = v => base - (v / ceiling) * (base - top);

    const label = `${panel.keys.map(k => series[k].label).join(', ')}, ${name(from)} to ${name(to)}. Use the arrow keys to read each month.`;
    const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': label, tabindex: 0 });
    s('rect', { x: left, y: .5, width: width - left - right, height: base + pad - .5, rx: 8, class: 'frame' }, svg);
    const parts = band > 60 && !panel.values ? Math.min(4, Math.ceil(band / 45)) : 1; // wide months get lines in between
    for (const i of gridMonths((width - left) / 20, { from, to }).flatMap(m => fractions(m, parts))) s('line', { x1: x(i), x2: x(i), y1: 1, y2: base + pad, stroke: 'var(--grid)' }, svg);
    // A line halfway between the labelled ones
    for (let v = step / 2; v < ceiling; v += step) s('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), stroke: 'var(--grid)' }, svg);
    for (let v = 0; v <= ceiling + step / 1e3; v += step) {
      s('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), stroke: `var(${v ? '--grid' : '--axis'})` }, svg);
      const t = s('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg);
      const d = step % 1 ? (step * 10 % 1 ? 2 : 1) : 0;
      t.textContent = unit.startsWith('US$') ? `$${number(v, d)}${unit === 'US$bn' ? 'bn' : ''}` : unit === '%' ? `${number(v, d)}%` : number(v, d);
    }
    const every = panel.values ? 1 : n > 18 ? 12 : n > 8 ? 3 : 1;
    for (const i of range) {
      const m = +months[i].slice(5) - 1;
      if (m % every) continue;
      const edge = x(i) + 20 > width; // the last month on a phone, which would be cut off
      const t = s('text', { x: edge ? width : x(i), y: height - 4, 'text-anchor': edge ? 'end' : 'middle' }, svg);
      t.textContent = every === 12 ? months[i].slice(0, 4) : panel.values ? (band < 28 ? NAMES[m][0] : NAMES[m]) : `${NAMES[m]} ’${months[i].slice(2, 4)}`;
    }

    // Runs of months with data, so gaps stay gaps
    const runs = keys => range.reduce((out, i) => {
      if (keys.some(k => at(k, i) == null)) out.push([]);
      else out[out.length - 1].push(i);
      return out;
    }, [[]]).filter(r => r.length);
    const path = pts => pts.map(([a, b], j) => `${j ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('');

    function line(k, color, wash) {
      for (const run of runs([k])) {
        const pts = run.map(i => [x(i), y(at(k, i))]);
        if (wash) s('path', { d: `${path(pts)}L${pts.at(-1)[0]},${base}L${pts[0][0]},${base}Z`, fill: `var(${color})`, opacity: .1 }, svg);
        s('path', { d: path(pts), fill: 'none', stroke: `var(${color})`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        if (run.includes(latest([k]))) s('circle', { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: 4, fill: `var(${color})`, stroke: 'var(--surface)', 'stroke-width': 2 }, svg);
      }
    }
    if (panel.type === 'line') line(panel.keys[0], panel.colors[0], true);
    if (panel.type === 'bar') {
      const w = panel.values ? Math.min(band * .64, 64) : Math.max(Math.min(band - 2, 24), 1.5), k = panel.keys[0];
      for (const i of range) {
        const yy = y(at(k, i)), r = Math.min(4, w / 2, base - yy);
        s('path', { d: `M${x(i) - w / 2},${base}V${yy + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${base}Z`,
          fill: `var(${panel.colors[0]})`, opacity: panel.keys[1] ? .35 : .85 }, svg);
        if (panel.values) s('text', { x: x(i), y: yy - 6, 'text-anchor': 'middle', class: band < 28 ? 'value tight' : 'value' }, svg).textContent = number(at(k, i));
      }
      if (panel.keys[1]) line(panel.keys[1], panel.colors[1]);
    }
    if (panel.type === 'stack') {
      for (const run of runs(panel.keys)) {
        const floor = run.map(() => 0);
        panel.keys.forEach((k, j) => {
          const low = run.map((i, a) => [x(i), y(floor[a])]);
          run.forEach((i, a) => { floor[a] += at(k, i); });
          const high = run.map((i, a) => [x(i), y(floor[a])]);
          s('path', { d: `${path(high)}${path([...low].reverse()).replace('M', 'L')}Z`, fill: `var(${panel.colors[j]})`, opacity: .85 }, svg);
          if (j < panel.keys.length - 1) s('path', { d: path(high), fill: 'none', stroke: 'var(--surface)', 'stroke-width': 1.5 }, svg);
        });
      }
    }
    for (const i of range) {
      if (!noteFor(panel.keys, i)) continue;
      s('path', { d: `M${x(i)},5l3,3l-3,3l-3,-3Z`, fill: 'var(--surface)', stroke: 'var(--ink-2)', 'stroke-width': 1.2 }, svg);
    }
    const cross = s('line', { y1: 1, y2: base + pad, stroke: 'var(--ink-2)', 'stroke-width': 1, visibility: 'hidden' }, svg);

    // Hover and keyboard share one path, and every chart follows it
    const pick = e => {
      const r = svg.getBoundingClientRect();
      const i = from + Math.floor(((e.clientX - r.left) * width / r.width - left - inset) / band);
      setHover(Math.max(from, Math.min(to, i)), chart, e.clientX, e.clientY);
    };
    svg.addEventListener('pointermove', pick);
    svg.addEventListener('pointerdown', pick);
    svg.addEventListener('pointerleave', () => setHover(null));
    svg.addEventListener('blur', () => setHover(null));
    svg.addEventListener('keydown', e => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!move) return;
      e.preventDefault();
      const i = Math.max(from, Math.min(to, (state.hover ?? to + 1) + move)), r = svg.getBoundingClientRect();
      setHover(i, chart, r.left + x(i) * r.width / width, r.top + 40);
    });
    box.append(...(panel.values ? [] : [key]), svg);

    return i => {
      if (i < from || i > to) i = null; // another chart's month, not shown here
      const j = i ?? latest(mainKeys(panel));
      cross.setAttribute('visibility', i == null ? 'hidden' : 'visible');
      if (i != null) { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); }
      key.replaceChildren(...panel.keys.map((k, a) => h('span', {},
        panel.keys.length > 1 ? h('i', { class: panel.type === 'stack' || a === 0 ? '' : 'line',
          style: `background:var(${panel.colors[a]});${panel.type === 'bar' && a === 0 ? 'opacity:.35' : ''}` }) : null,
        h('span', { class: panel.keys.length === 1 && chart.panels.length > 1 ? 'title' : '' }, series[k].label),
        h('b', {}, panel.type === 'stack' && at(k, j) != null ? number(at(k, j)) : show(k, j)))));
    };
  }

  // --- Hover --------------------------------------------------------------
  let updaters = [];
  function setHover(i, chart, px, py) {
    state.hover = i;
    updaters.forEach(u => u(i));
    const tip = $('tip');
    tip.className = 'tip';
    tip.hidden = i == null;
    if (i == null) return;
    const rows = chart.panels.flatMap(p => {
      const list = p.keys.map((k, a) => h('div', {}, h('i', { style: `background:var(${p.colors[a]})` }), h('b', {}, show(k, i)), series[k].label));
      const sum = p.type === 'stack' ? total(p.keys, i) : null;
      if (sum != null) list.push(h('div', {}, h('i', {}), h('b', {}, amount(sum, series[p.keys[0]].unit, 0)), 'Total'));
      return list;
    });
    const text = noteFor(chart.panels.flatMap(p => p.keys), i);
    tip.replaceChildren(h('p', {}, name(i)), ...rows, ...(text ? [h('div', { class: 'caveat' }, text)] : []));
    tip.style.left = '0';
    const w = tip.offsetWidth, t = tip.offsetHeight;
    tip.style.left = `${px + 16 + w > innerWidth ? Math.max(4, px - w - 16) : px + 16}px`;
    tip.style.top = `${Math.max(4, Math.min(py + 12, innerHeight - t - 8))}px`;
  }

  // --- Source icon ---------------------------------------------------------
  function sourceIcon(title, keys, analysis = []) { // analysis: notes on a claim of our own, shown first
    const used = !keys.length ? [terminals.source] : [...new Set(keys.flatMap(k => series[k].sources))];
    const details = used.map(id => {
      // Name the measures only when a card draws on more than one source
      const mine = keys.filter(k => series[k].sources.length === 1 && series[k].sources[0] === id);
      const last = Math.max(...Object.values(series).filter(v => v.sources[0] === id && v.sources.length === 1)
        .map(v => v.values.findLastIndex(x => x != null)));
      return { ...sources[id], latest: name(last),
        used: used.length > 1 && mine.length ? `Used for: ${mine.map(k => series[k].label).join(', ')}` : '' };
    });
    const caveats = [...new Set(keys.map(k => series[k].caveat).filter(Boolean))];
    const spoken = analysis.concat(details.map(d => [d.publisher, d.dataset, d.used, `Latest figures ${d.latest}`, d.note].filter(Boolean).join('. ')), caveats).join('. ');
    const open = () => {
      const tip = $('tip'), r = button.getBoundingClientRect();
      tip.className = 'tip source';
      tip.replaceChildren(...(analysis.length ? [h('section', {}, h('p', {}, 'ADR analysis'), ...analysis.map(a => h('span', {}, a)))] : []), ...details.map(d => h('section', {}, h('p', {}, d.publisher), h('span', {}, d.dataset),
        d.used ? h('span', {}, d.used) : null, h('span', {}, `Latest figures: ${d.latest}`), d.note ? h('span', {}, d.note) : null)),
        ...(caveats.length ? [h('section', {}, h('p', {}, 'Keep in mind'), ...caveats.map(c => h('span', {}, c)))] : []));
      tip.hidden = false;
      tip.style.left = '0'; // measure at full width, not squeezed against the edge
      tip.style.left = `${Math.max(8, Math.min(r.right - tip.offsetWidth, innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${r.bottom + 8 + tip.offsetHeight > innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8}px`;
    };
    const close = () => { $('tip').hidden = true; };
    const button = h('button', { type: 'button', class: 'info', 'aria-label': `Source for ${title}: ${spoken}`,
      onpointerenter: open, onpointerleave: close, onfocus: open, onblur: close, onclick: open,
      onkeydown: e => { if (e.key === 'Escape') close(); } });
    const svg = s('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' }, button);
    s('circle', { cx: 8, cy: 8, r: 6.75, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3 }, svg);
    s('path', { d: 'M8 7.4v3.6M8 5v.1', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, svg);
    return button;
  }

  // --- Cards --------------------------------------------------------------
  function goTo(id) {
    const section = SECTIONS.find(g => g.charts.some(c => c.id === id));
    if (state.view !== 'all' && state.view !== section.page) state.view = 'all';
    pointOut(`#chart-${id}`);
  }
  // Scroll to something on the page and light it up for a moment
  function pointOut(selector) {
    clearSearch();
    render();
    const e = document.querySelector(selector);
    if (!e) return;
    e.scrollIntoView({ block: 'start' });
    e.classList.add('found');
    setTimeout(() => e.classList.remove('found'), 1600);
  }

  const across = i => (12 + 176 * (i - state.from) / (state.to - state.from)).toFixed(1); // out of 200
  function sparkline(k, size) {
    const svg = s('svg', { viewBox: '0 0 200 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const pts = [];
    for (let i = state.from; i <= state.to; i++) if (at(k, i) != null) pts.push([i, at(k, i)]);
    if (!pts.length) return svg;
    const grid = (at, cls) => s('line', { ...at, class: cls, stroke: 'var(--grid)', 'vector-effect': 'non-scaling-stroke' }, svg);
    for (const y of [2, 14, 26, 38]) grid({ x1: 0, x2: 200, y1: y, y2: y }, '');
    // Larger screens get more horizontal lines
    if (size === 'main') for (const y of [5, 8, 11, 17, 20, 23, 29, 32, 35]) grid({ x1: 0, x2: 200, y1: y, y2: y }, 'finer');
    const parts = state.span === 3 && size !== 'part' ? 4 : 1; // three months alone would leave wide gaps
    for (const i of gridMonths(size === 'part' ? 6 : 12).flatMap(m => fractions(m, parts))) grid({ x1: across(i), x2: across(i), y1: -20, y2: 60 }, '');
    const vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs);
    const d = pts.map(([i, v], j) => `${j ? 'L' : 'M'}${across(i)},${(38 - 36 * (v - lo) / (hi - lo || 1)).toFixed(1)}`).join('');
    s('path', { d, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.75, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, svg);
    // A dot on the latest month. A line of no length stays round when the drawing is stretched.
    s('path', { d: `M${d.split(/[ML]/).at(-1)}h.01`, class: 'dot', stroke: 'var(--c1)', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }, svg);
    return svg;
  }

  // The highest and lowest months, named where they happen on the line
  function extremes(k) {
    const seen = series[k].values.slice(state.from, state.to + 1), known = seen.filter(v => v != null);
    const high = Math.max(...known), low = Math.min(...known);
    if (!known.length || high === low) return [];
    return [['high', 'High', high], ['low', 'Low', low]].map(([cls, word, v]) =>
      h('span', { class: `extreme ${cls}`, style: `--x:${across(state.from + seen.indexOf(v)) / 2}%` }, `${word} ${number(v)}`));
  }

  function changeMark(ch) {
    const d = ch.unit === 'kbd' ? 0 : 1, a = +ch.amount.toFixed(d);
    const way = a > 0 ? 'up' : a < 0 ? 'down' : '';
    return h('b', { class: way }, way ? h('span', { 'aria-hidden': 'true' }, way === 'up' ? '▲ ' : '▼ ') : null,
      way ? h('span', { class: 'sr' }, `${way} `) : null, `${number(Math.abs(a), d)}${ch.unit === '%' ? '%' : ` ${ch.unit}`}`);
  }
  const changeLine = ch => ch ? h('p', { class: 'change' }, changeMark(ch), ` from ${chosen().compare}`)
    : h('p', { class: 'change' }, 'No earlier period to compare');

  const noteMarker = (keys, { from, to } = state) => months.some((m, i) => i >= from && i <= to && noteFor(keys, i))
    ? h('p', { class: 'muted marker' }, h('span', { class: 'diamond' }), 'Month with a data note. Hover over it to read more.') : null;

  // Gas produced in the year so far, month by month. Below it, the daily average for the
  // chosen period split by use, in the same colours as the chart of gas uses
  function gasCard(chart) {
    const year = gasYears[state.to], title = `Gas output in ${year.year}`;
    const gas = chosen().cards.find(c => c.id === 'gas').by_month[state.to], { period, parts: unsorted } = chosen().gas_split[state.to];
    const parts = [...unsorted].sort((a, b) => b.value - a.value); // largest first
    const uses = SECTIONS.flatMap(g => g.charts).find(c => c.id === 'gas_uses').panels[0];
    const color = p => `var(${uses.colors[uses.keys.indexOf(p.series)]})`;
    const box = h('div', { class: 'panel' });
    const card = h('article', { class: `card ${chart.cls}`, id: `chart-${chart.id}` },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, title), h('p', { class: 'muted' }, `${year.period}, total in billion cubic feet (bcf)`)),
        sourceIcon(title, ['gas_volume', 'gas', ...uses.keys])),
      h('div', { class: 'year-row' },
        h('div', { class: 'lead-total' }, h('p', { class: 'figure' }, number(year.total), h('small', {}, ' bcf')),
          year.change ? h('p', { class: 'change' }, changeMark(year.change), ` from ${year.against}`) : h('p', { class: 'change' }, 'No earlier year to compare')),
        h('div', { class: 'year-chart' }, box, noteMarker(['gas_volume'], year))),
      h('div', { class: 'second', id: 'gas-daily' }, h('h3', {}, 'Daily average by use'), h('p', { class: 'muted' }, period)),
      h('div', { class: 'total-row' },
        h('div', { class: 'daily' }, h('p', { class: 'figure' }, number(gas.value), h('small', {}, ' mmscfd')), changeLine(gas.change)),
        h('ul', { class: 'parts' }, ...parts.map(p => h('li', {},
          h('span', { class: 'name' }, h('i', { style: `background:${color(p)}` }), series[p.series].label),
          h('b', {}, `${number(p.share, 1)}%`), h('span', { class: 'muted' }, `${number(p.value)} mmscfd`))))),
      h('div', { class: 'plot whole', 'aria-hidden': 'true' }, ...parts.filter(p => p.value > 0).map(p =>
        h('div', { style: `flex-grow:${p.share};background:${color(p)}` }))));
    return { card, mount() { updaters.push(drawPanel(box, chart.panels[0], { ...chart, range: year })); } };
  }

  // A few parts of one total, for the same period as the number cards
  function pieBody(chart) {
    const { total: whole, parts } = chosen().liquids_split[state.to], { keys, colors } = chart.panels[0];
    const color = p => `var(${colors[keys.indexOf(p.series)]})`;
    const svg = s('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' });
    let start = 0;
    for (const p of parts) {
      if (p.share <= 0) continue;
      // pathLength 100 lets each slice use its share as its length, less a small gap
      const slice = s('circle', { cx: 100, cy: 100, r: 80, fill: 'none', 'stroke-width': 32, pathLength: 100, transform: 'rotate(-90 100 100)',
        'stroke-dasharray': `${Math.max(p.share - .5, .3)} 100`, 'stroke-dashoffset': -start, style: `stroke:${color(p)}` }, svg);
      s('title', {}, slice).textContent = `${series[p.series].label}: ${number(p.share, 1)}%`;
      start += p.share;
    }
    return h('div', { class: 'pie' },
      h('div', { class: 'ring' }, svg),
      h('div', {}, h('p', { class: 'muted' }, 'Total'), h('p', { class: 'figure' }, number(whole), h('small', {}, ' kbd')), h('ul', { class: 'parts' }, ...parts.map(p => h('li', { style: `--c:${color(p)}` },
        h('span', { class: 'name' }, series[p.series].label),
        h('b', {}, `${number(p.share, 1)}%`), h('span', { class: 'volume' }, number(p.value), h('small', {}, ' kbd')))))));
  }

  // The figures at the top: three lead, and related ones sit inside the card they belong to
  const LEADS = [
    { id: 'crude', size: 'main', parts: ['exports', 'refinery'] },
    { id: 'value', size: 'lead', parts: [] },
    { id: 'gas', size: 'lead', parts: ['flared_share'] },
  ];
  const BASIS = { value: 'Total', flared_share: 'Share of gas output' }; // the rest are daily averages

  function metric(id, size) {
    const all = chosen().cards, c = all.find(x => x.id === id), r = c.by_month[state.to];
    const money = c.unit === 'US$bn', bare = money || c.unit === '%';
    const late = r.period !== all[0].by_month[state.to].period; // gas can be published later than oil
    return h('div', { class: `metric ${size}`, id: `metric-${id}` },
      h('div', { class: 'head' }, h('h3', {}, h('button', { type: 'button', onclick: () => goTo(c.chart) }, c.title)),
        sourceIcon(c.title, KPI_KEYS[c.id] || [c.spark])),
      h('p', { class: 'muted' }, `${BASIS[id] || 'Daily average'}${late ? `, ${r.period}` : ''}`),
      h('p', { class: 'figure' }, `${money ? '$' : ''}${number(r.value, c.decimals)}${money ? 'bn' : c.unit === '%' ? '%' : ''}`,
        bare ? null : h('small', {}, ` ${c.unit}`)),
      changeLine(r.change),
      h('div', { class: 'plot' }, sparkline(c.spark, size), ...(size === 'main' ? extremes(c.spark) : [])),
      size === 'main' ? h('p', { class: 'ends' }, h('span', {}, name(state.from)), h('span', {}, name(state.to))) : null);
  }
  const leadCard = ({ id, size, parts }) => h('article', { class: `card kpi kpi-${id}` }, metric(id, size),
    parts.length ? h('div', { class: 'parts-of' }, ...parts.map(p => metric(p, 'part'))) : null);

  // Insights and news share one panel: two tabs, each split into pages
  function feedCard() {
    const card = h('article', { class: 'card feed', id: 'feed' });
    const draw = focus => {
      const isNews = state.tab === 'news', list = isNews ? news : window.RESULTS.alerts[state.to];
      const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
      state.page = Math.min(state.page, pages - 1);
      const tab = (id, label) => h('button', { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': 'feed-list',
        'aria-selected': state.tab === id, tabindex: state.tab === id ? 0 : -1,
        onclick: () => { state.tab = id; state.page = 0; draw(`#tab-${id}`); },
        onkeydown: e => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          state.tab = id === 'news' ? 'insights' : 'news'; state.page = 0; draw(`#tab-${state.tab}`);
        } }, label);
      const dashes = [...Array(pages).keys()].map(i => h('button', { type: 'button', id: `page-${i}`, 'aria-label': `Page ${i + 1} of ${pages}`,
        'aria-current': i === state.page ? 'page' : 'false', onclick: () => { state.page = i; draw(`#page-${i}`); } }));
      // At either end the arrow is switched off, so focus moves to the other one
      const arrow = (id, step, label, d) => {
        const to = state.page + step, off = to < 0 || to >= pages;
        const b = h('button', { type: 'button', id, class: 'arrow', 'aria-label': label, ...(off ? { disabled: '' } : {}),
          onclick: () => { state.page = to; draw(to + step < 0 || to + step >= pages ? `.arrow:not(#${id})` : `#${id}`); } });
        const svg = s('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' }, b);
        s('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
        return b;
      };
      const day = d => `${+d.slice(8)} ${NAMES[+d.slice(5, 7) - 1]}`;
      const rows = list.slice(state.page * PER_PAGE, (state.page + 1) * PER_PAGE).map(x => h('li', {}, isNews
        ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' },
          h('span', { class: 'text' }, h('span', { class: 'line' }, x.title), h('span', { class: 'muted' }, x.publisher)),
          h('span', { class: 'side-text' }, day(x.date)), h('span', { class: 'sr' }, '(opens in a new tab)'))
        : h('button', { type: 'button', onclick: () => goTo(x.chart) },
          h('span', { class: 'text' },
          h('span', { class: 'top-line' }, h('span', { class: 'line' }, x.title), h('span', { class: x.urgent ? 'level urgent' : 'level' }, x.urgent ? 'Urgent' : 'Watch')),
          h('span', { class: 'muted' }, x.detail),
          x.action ? h('span', { class: 'next' }, x.action) : null))));
      if (!rows.length) rows.push(h('li', {}, h('p', { class: 'muted' }, `Nothing needs attention in ${name(state.to)}`)));
      const saved = news.map(x => x.collected).sort().at(-1);
      const newsMonth = `${NAMES[+news[0].date.slice(5, 7) - 1]} ${news[0].date.slice(0, 4)}`;
      const note = isNews
        ? state.to < LAST ? h('b', { class: 'off' }, `Headlines from ${newsMonth}, not the period you selected`)
          : `Headlines saved ${day(saved)} ${saved.slice(0, 4)}. Not linked to the time period`
        : `${name(state.to)} against the 3 months before`;
      card.replaceChildren(
        h('div', { class: 'head' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Insights and news' }, tab('insights', 'Insights'), tab('news', 'News')),
          h('div', { class: 'pager', role: 'group', 'aria-label': 'Pages' },
            arrow('page-back', -1, 'Previous page', 'M10 3.5L5.5 8l4.5 4.5'), ...dashes,
            h('span', {}, h('b', {}, state.page + 1), ` of ${pages}`), arrow('page-next', 1, 'Next page', 'M6 3.5L10.5 8 6 12.5'))),
        h('ol', { id: 'feed-list', class: state.tab, role: 'tabpanel', 'aria-labelledby': `tab-${state.tab}` }, ...rows),
        ...(note ? [h('p', { class: 'muted note' }, note)] : []));
      if (focus) card.querySelector(focus).focus({ preventScroll: true });
    };
    draw();
    return card;
  }

  function table(headings, rows) {
    return h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Data table' }, h('table', {},
      h('thead', {}, h('tr', {}, ...headings.map(t => h('th', t === 'Note' ? { class: 'note' } : {}, t)))),
      h('tbody', {}, ...rows.map(r => h('tr', {}, ...r.map((v, i) => h('td', headings[i] === 'Note' ? { class: 'note' } : {}, v)))))));
  }

  function chartTable(chart) {
    if (chart.terminals) {
      const { rows, compared } = terminalRows();
      return table(['Terminal', 'Output in kbd', 'Share', ...(compared ? ['Change'] : [])],
        rows.map(r => [r.name, number(r.value, 1), r.share, ...(compared ? [signed(r.change)] : [])]));
    }
    const keys = chart.panels.flatMap(p => p.keys), rows = [];
    for (let i = state.to; i >= state.from; i--) {
      rows.push([name(i), ...keys.map(k => at(k, i) == null ? '–' : number(at(k, i), series[k].decimals)), noteFor(keys, i) || '']);
    }
    return table(['Month', ...keys.map(k => `${series[k].label} in ${series[k].unit}`), 'Note'], rows);
  }

  const signed = v => `${v < -.05 ? '−' : v > .05 ? '+' : ''}${number(Math.abs(v), 1)}`;

  // Each terminal's average for the chosen period, largest first, and its change in kbd
  function terminalRows() {
    const { terminals: averages, months: w } = chosen(), lag = Math.max(12, w), start = state.to - lag;
    const now = averages[state.to], then = start - w + 1 >= 0 ? averages[start] : null, sum = now.reduce((t, v) => t + v, 0);
    const rows = Object.keys(terminals.monthly).map((name, i) => ({ name, value: now[i], share: `${number(100 * now[i] / sum, 1)}%`, change: then && now[i] - then[i] }))
      .filter(r => r.value > 0 || r.change).sort((a, b) => b.value - a.value);
    return { rows, sum, compared: !!then };
  }

  function terminalBody() {
    const { rows, sum, compared } = terminalRows(), all = rows.filter(r => r.value > 0);
    const shown = all.slice(0, 14), rest = all.slice(14), restSum = rest.reduce((t, r) => t + r.value, 0);
    const share = v => `${number(100 * v / sum, 1)}%`;
    const scale = Math.max(all[0].value, restSum);
    const row = (label, v, cls = '', extra = '') => h('div', { class: `bar ${cls}`, 'data-name': label, title: `${label}: ${number(v, 1)} kbd, ${share(v)} of the total${extra}` }, h('span', {}, label),
      h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${96 * v / scale}%` })), h('b', {}, number(v)));
    const place = v => 96 * v / scale, marks = [...Array(Math.floor(scale / 100) + 1).keys()].map(i => i * 100);
    const moves = compared ? [...rows].sort((a, b) => b.change - a.change) : [], up = moves[0], down = moves.at(-1);
    const most = [up?.change > .05 ? `Biggest rise: ${up.name}, ${signed(up.change)} kbd` : '', down?.change < -.05 ? `Biggest fall: ${down.name}, ${signed(down.change)} kbd` : ''].filter(Boolean);
    return [h('div', { class: 'bars', style: `--every:${place(50)}%` },
      ...shown.map(r => row(r.name, r.value, '', compared ? `, ${signed(r.change)} kbd from ${chosen().compare}` : '')), row(`${rest.length} other terminals`, restSum, 'rest'),
      h('div', { class: 'bar scale', 'aria-hidden': 'true' }, h('span', {}), h('div', {}, ...marks.map(v => h('span', { style: `left:${place(v)}%` }, number(v)))))),
    most.length ? h('p', { class: 'muted moves' }, `${most.join('. ')}. Compared with ${chosen().compare}.`) : null].filter(Boolean);
  }

  // --- Reference pages --------------------------------------------
  function newsPage() {
    const day = d => `${+d.slice(8)} ${NAMES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
    return h('article', { class: 'card feed page' }, h('ol', {}, ...news.map(x => h('li', {},
      h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'text' }, h('span', { class: 'line' }, x.title), h('span', { class: 'muted' }, x.publisher)),
        h('span', { class: 'side-text' }, day(x.date)), h('span', { class: 'sr' }, '(opens in a new tab)'))))),
      h('p', { class: 'muted note' }, `Headlines saved ${day(news.map(x => x.collected).sort().at(-1))}. Articles use their own sources, so their figures can differ from the dashboards.`));
  }

  const DOC_PARTS = [['sources', 'Data sources'], ['sums', 'How figures are calculated'], ['compare', 'How periods are compared'], ['care', 'Data to treat with care']];
  function docsPage() {
    const block = (id, title, ...body) => h('section', { id: `doc-${id}`, class: 'doc', tabindex: -1 }, h('h2', {}, title), ...body);
    const cell = (label, cls, ...body) => h('div', { class: cls }, h('span', { class: 'cap' }, label), ...body);

    const dates = news.map(x => x.date).sort(), day = d => `${+d.slice(8)} ${NAMES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
    const sourceRows = docs.sources.map(d => {
      const src = sources[d.id];
      return h('article', { class: 'source-row' },
        h('div', {}, h('h3', {}, src.dataset), h('p', { class: 'muted' }, src.publisher),
          h('a', { href: src.url, target: '_blank', rel: 'noopener noreferrer' }, 'Visit publisher', h('span', { 'aria-hidden': 'true' }, ' ↗'), h('span', { class: 'sr' }, ' (opens in a new tab)'))),
        cell('Supplies', '', h('p', {}, d.supplies.map((x, i) => i ? x[0].toLowerCase() + x.slice(1) : x).join(', ')), src.note ? h('p', { class: 'muted' }, src.note) : null),
        cell('Covers', '', h('p', {}, d.covers)),
        cell('Unit', '', unitButton(d.unit)));
    });
    sourceRows.push(h('article', { class: 'source-row' },
      h('div', {}, h('h3', {}, 'News articles'), h('p', { class: 'muted' }, 'Various publishers, saved list'), h('button', { type: 'button', class: 'link', onclick: () => setView('news') }, 'See the articles')),
      cell('Supplies', '', h('p', {}, `${news.length} headlines from ${[...new Set(news.map(x => x.publisher))].join(', ')}`), h('p', { class: 'muted' }, 'Not used in any calculation')),
      cell('Covers', '', h('p', {}, `${day(dates[0])} to ${day(dates.at(-1))}`))));

    const example = e => h('article', { class: 'card sum' }, h('h3', {}, e.title), h('p', { class: 'muted' }, `Example: ${e.when}`),
      h('div', { class: 'terms' }, ...e.terms.map((t, i) => typeof t === 'string' ? h('span', { class: 'sign' }, t)
        : h('div', { class: i === e.terms.length - 1 ? 'term result' : 'term' }, h('span', {}, t[0]), h('b', {}, t[1])))),
      h('p', { class: 'why' }, e.note));

    const care = x => h('article', { class: 'care-row' },
      h('h3', {}, x.marked ? h('span', { class: 'diamond', title: 'Marked on the charts' }) : null, x.issue),
      h('div', {}, x.months ? h('p', { class: 'when' }, x.months) : null, h('p', {}, x.meaning)),
      cell('Affects', '', h('p', {}, x.affects)));

    const compare = table(['Period', 'Shows', 'Compared with', 'Why'], docs.comparisons.map(c => [c.label, c.shows, c.against || 'Nothing', c.why]));
    compare.classList.add('compare');

    const parts = [
      ['sources', 'Data sources', h('div', { class: 'card rows' }, ...sourceRows)],
      ['sums', 'How figures are calculated', h('div', { class: 'grid' }, ...docs.examples.map(example))],
      ['compare', 'How periods are compared', h('div', { class: 'card' }, compare,
        h('p', { class: 'why' }, 'If the earlier figure is below 50 kbd, the change is shown in kbd, because a percentage of a tiny number is misleading.'))],
      ['care', 'Data to treat with care',
        h('h3', { class: 'sub' }, 'Particular months'), h('div', { class: 'card rows' }, ...docs.care.some.map(care)),
        h('p', { class: 'muted marker' }, h('span', { class: 'diamond' }), 'These months are marked on the charts.'),
        h('h3', { class: 'sub' }, 'Every month'), h('div', { class: 'card rows' }, ...docs.care.every.map(care))],
    ];
    const jump = [...parts.map(([id, title]) => [`doc-${id}`, title]), ['units', 'Dictionary']];
    return h('div', { class: 'docs' },
      h('div', {},
        h('nav', { class: 'doc-nav', 'aria-label': 'On this page' }, h('p', { class: 'cap' }, 'On this page'),
          h('div', {}, ...jump.map(([id, title]) => h('button', { type: 'button', class: `link to-${id}`, onclick: () => {
            const e = $(id); e.focus({ preventScroll: true }); e.scrollIntoView();
          } }, title)))),
        ...parts.map(([id, title, ...body]) => block(id, title, ...body))),
      unitsPanel());
  }

  const unitButton = u => h('button', { type: 'button', class: 'unit', title: `What ${u} means`, onclick: () => showUnit(u) }, u);

  // Dictionary panel: units, then terms. One group is open at a time and its
  // entries scroll inside it, so both headings stay in view.
  function unitsPanel() {
    const { units, terms } = window.DOCS;
    const entry = (term, under, text, ...lines) => h('div', { class: 'entry', 'data-term': term, 'data-search': `${term} ${text}`.toLowerCase() },
      h('dt', {}, term, under), h('dd', {}, ...lines));
    const group = (title, open, entries) => h('section', { class: 'group-of', 'data-group': title },
      h('h3', {}, h('button', { type: 'button', 'aria-expanded': open, 'aria-controls': `list-${title}`, onclick: e => toggleGroup(e.currentTarget) },
        title, h('span', { class: 'count' }, entries.length))),
      h('dl', { id: `list-${title}`, ...(open ? {} : { hidden: '' }) }, ...entries));

    return h('aside', { class: 'card units', id: 'units', tabindex: -1, 'aria-labelledby': 'units-title' },
      h('h2', { id: 'units-title' }, 'Dictionary'),
      h('input', { type: 'search', id: 'units-search', placeholder: 'Search units and terms', 'aria-label': 'Search the dictionary', autocomplete: 'off', spellcheck: 'false',
        oninput: e => searchTerms(e.target.value), onkeydown: e => { if (e.key === 'Escape') clearTerms(); } }),
      h('p', { class: 'muted', id: 'units-count', role: 'status' }),
      h('div', { id: 'units-list' },
        group('Units', true, units.map(([unit, name, definition, example]) => entry(unit, null, `${name} ${definition}`,
          h('b', {}, name), h('p', {}, definition), h('p', { class: 'eg' }, example)))),
        group('Terms', false, terms.map(([term, unit, definition]) =>
          entry(term, unit ? h('span', { class: 'in' }, 'in ', unitButton(unit)) : null, definition, h('p', {}, definition))))));
  }

  const groupButtons = () => [...$('units-list').querySelectorAll('h3 button')];
  function setGroup(button, open) {
    button.setAttribute('aria-expanded', open);
    $(button.getAttribute('aria-controls')).hidden = !open;
  }
  function toggleGroup(button) {
    const open = button.getAttribute('aria-expanded') !== 'true';
    if (open && !$('units-search').value.trim()) for (const b of groupButtons()) setGroup(b, false);
    setGroup(button, open);
  }

  // Show only entries whose term, full name or definition contains every word typed
  function searchTerms(text) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean), list = $('units-list');
    // Remember which group was open, to go back to it afterwards
    if (words.length && !list.classList.contains('searching')) {
      list.dataset.open = groupButtons().find(b => b.getAttribute('aria-expanded') === 'true')?.getAttribute('aria-controls') || '';
    }
    list.classList.toggle('searching', words.length > 0);
    let found = 0;
    for (const button of groupButtons()) {
      const group = button.closest('section'), entries = [...group.querySelectorAll('.entry')];
      for (const e of entries) e.hidden = !words.every(w => e.dataset.search.includes(w));
      const n = entries.filter(e => !e.hidden).length;
      group.hidden = !n;
      button.querySelector('.count').textContent = n;
      setGroup(button, words.length ? n > 0 : button.getAttribute('aria-controls') === list.dataset.open);
      found += n;
    }
    $('units-count').textContent = !words.length ? '' : found ? `${found} ${found === 1 ? 'result' : 'results'}` : `Nothing matches “${text.trim()}”`;
    list.scrollTop = 0;
  }
  function clearTerms() {
    $('units-search').value = '';
    if ($('units-list').classList.contains('searching')) searchTerms('');
  }

  // Point out one unit in the panel
  function showUnit(unit) {
    clearTerms();
    $('units-list').querySelector('.found')?.classList.remove('found');
    const button = groupButtons()[0];
    if (button.getAttribute('aria-expanded') !== 'true') toggleGroup(button);
    button.focus({ preventScroll: true });
    const row = [...$('list-Units').children].find(e => e.dataset.term === unit);
    if (!row) return $('units').scrollIntoView({ block: 'nearest' });
    row.classList.add('found');
    row.scrollIntoView({ block: 'nearest' });
  }

  function chartCard(chart) {
    if (chart.yearSoFar) return gasCard(chart);
    const asTable = state.tables.has(chart.id);
    const month = h('span', { class: `month ${asTable ? 'covered' : ''}` });
    const keys = chart.terminals ? [] : chart.panels.flatMap(mainKeys);
    const toggle = h('button', { type: 'button', onclick: () => {
      asTable ? state.tables.delete(chart.id) : state.tables.add(chart.id);
      render();
      document.querySelector(`#chart-${chart.id} .tools button`).focus({ preventScroll: true });
    } }, asTable ? 'View chart' : 'View table');
    const card = h('article', { class: `card ${chart.cls || ''}`, id: `chart-${chart.id}` },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, chart.title),
        h('p', { class: 'muted' }, chart.terminals ? `Crude and condensate in kbd. ${chosen().liquids_split[state.to].period}, daily average`
          : chart.pie ? `${chosen().liquids_split[state.to].period}, daily average` : chart.sub)),
        h('div', { class: 'tools' }, chart.terminals || chart.pie ? null : month, toggle,
          sourceIcon(chart.title, keys))));
    // The chart always sets the size of the card. A table lies over it and scrolls, so no other card moves.
    const body = h('div', { class: `body ${asTable ? 'covered' : ''}`, ...(asTable && { inert: '' }) });
    card.append(h('div', { class: 'swap' }, body, asTable ? chartTable(chart) : null));
    if (chart.terminals) {
      body.append(...terminalBody());
      return { card, mount() {} };
    }
    const end = latest(keys);
    if (chart.pie) { body.append(pieBody(chart)); return { card, mount() {} }; }
    const holder = h('div', { class: chart.split ? 'split' : '' });
    const boxes = chart.panels.map(() => h('div', { class: 'panel' }));
    holder.append(...boxes);
    body.append(holder);
    const all = chart.panels.flatMap(p => p.keys);
    const marker = noteMarker(all);
    if (marker) body.append(marker);
    return { card, mount() { // needs the card on the page, to measure its width
      chart.panels.forEach((p, i) => updaters.push(drawPanel(boxes[i], p, chart)));
      updaters.push(i => { month.textContent = name(i ?? end); });
    } };
  }

  // --- Connections --------------------------------------------------------
  // What the measures on a page say together. The claims and the tests they pass are in the build script.
  function connectionCard(c) {
    const dates = t => t.replaceAll(' ', '\u00a0'); // break only after the dash
    const { title, detail, periods: [before, now], values } = chosen().connections[c.id][state.to];
    const moved = (v, d) => { const a = +v.toFixed(d); return `${a > 0 ? '+' : a < 0 ? '−' : ''}${number(Math.abs(a), d)}`; };
    return h('article', { class: 'card connection', id: `link-${c.id}` },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, title), h('p', {}, detail)), sourceIcon(title, c.series, [c.basis, `What would change our mind: ${c.doubt}`])),
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'sr' }, 'Measure')), h('th', {}, dates(before)), h('th', {}, dates(now)), h('th', {}, 'Change'))),
        h('tbody', {}, ...c.rows.map(([label, unit, d], i) => h('tr', {}, h('th', { scope: 'row' }, label, h('small', {}, ` in\u00a0${unit}`)),
          h('td', {}, number(values[i][0], d)), h('td', {}, number(values[i][1], d)), h('td', {}, moved(values[i][1] - values[i][0], d)))))));
  }
  // The ones that hold for this period, placed just before the chart they help explain
  const LEAD_INTO = { earnings: 'oil', flaring: 'gas_view' };
  function connectionsBefore(chart) {
    const page = LEAD_INTO[chart.id];
    if (!page || state.view !== page) return [];
    const cards = connections[page].filter(c => chosen().connections[c.id][state.to]).map(connectionCard);
    if (cards.length === 1) cards[0].classList.add('wide');
    return cards;
  }

  // --- Search ---------------------------------------------------------------
  // While something is typed in the search bar, the results take the place of the page.
  // search.js matches the words. Averages come from ask.js, so they follow the same rules.
  const { figure, terminalFigure, ranked, span: spanName } = window.ASK;
  const MEASURED = Object.keys(window.SEARCH.NAMES_FOR);
  const HEADLINE = ['crude', 'exports', 'price', 'value', 'refinery', 'gas']; // for a date on its own
  const MOST = 6; // figures shown before "Show all"

  // Opening a result keeps the date searched for
  function open(view, selector, period) {
    if (period && period.to >= EARLIEST) {
      const length = period.to - period.from + 1, span = periods.some(p => p.months === length) ? length : state.span;
      Object.assign(state, { span, to: period.to, from: Math.max(0, period.to - span + 1) });
    }
    state.view = view;
    if (selector) return pointOut(selector);
    clearSearch();
    setView(view);
  }

  function searchItems() {
    const items = [], page = id => PAGE[id].title;
    const card = (view, title, selector, words, where = page(view), more = {}) => items.push({ kind: 'card', title, words, where, ...more, go: p => open(view, selector, p) });
    for (const g of PAGES) for (const p of g.items) card(p.id, p.title, null, 'page', 'Page');
    for (const c of chosen().cards) card('all', c.title, `#metric-${c.id}`, series[c.spark].label);
    card('all', 'Insights', '#feed', 'alerts urgent watch', page('all'));
    for (const g of SECTIONS) {
      for (const c of g.charts) {
        const keys = c.terminals || c.yearSoFar ? [] : c.panels.flatMap(p => p.keys);
        const title = c.yearSoFar ? `Gas output in ${gasYears[state.to].year}` : c.title;
        card(g.page, title, `#chart-${c.id}`, c.terminals ? 'locations places fields' : c.yearSoFar ? 'year so far total monthly bcf' : keys.map(k => series[k].label).join(' '));
        if (c.yearSoFar) card(g.page, 'Daily average by use', '#gas-daily', 'gas output split share');
      }
      for (const c of connections[g.page] || []) {
        const now = chosen().connections[c.id][state.to];
        if (now && !items.some(x => x.title === now.title)) card(g.page, now.title, `#link-${c.id}`, 'analysis', page(g.page), { claim: true });
      }
    }
    for (const [id, title] of DOC_PARTS) card('docs', title, `#doc-${id}`, 'documentation');
    for (const k of MEASURED) items.push({ kind: 'measure', key: k, title: window.ASK.label(k), words: `${series[k].label} ${window.SEARCH.NAMES_FOR[k]}` });
    for (const [t] of ranked({ from: state.from, to: state.to })) items.push({ kind: 'place', title: t, words: `terminal ${window.SEARCH.places[t].join(' ')}` }); // largest first
    const { units, terms } = window.DOCS;
    for (const [term, full, text] of units) items.push({ kind: 'term', title: term, words: full, text, shown: `${full}. ${text}` });
    for (const [term, , text] of terms) items.push({ kind: 'term', title: term, text, shown: text });
    for (const x of news) items.push({ kind: 'news', title: x.title, words: `${x.publisher} ${x.topic}`, url: x.url, by: x.publisher, date: x.date });
    return items;
  }

  // Every month in the data as one line, with the period in question shaded
  function history(values, { from, to }) {
    const svg = s('svg', { viewBox: '0 0 200 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const seen = values.filter(v => v != null), lo = Math.min(...seen), hi = Math.max(...seen);
    const across = i => 4 + 192 * i / LAST, up = v => 36 - 32 * (v - lo) / (hi - lo || 1), half = 96 / LAST;
    months.forEach((m, i) => { if (m.endsWith('-01')) s('line', { x1: across(i), x2: across(i), y1: -20, y2: 60, stroke: 'var(--grid)', 'vector-effect': 'non-scaling-stroke' }, svg); });
    s('rect', { x: across(from) - half, width: across(to) - across(from) + 2 * half, y: -20, height: 80, class: 'chosen' }, svg);
    let pen = 'M';
    const d = values.map((v, i) => { if (v == null) { pen = 'M'; return ''; } const p = `${pen}${across(i).toFixed(1)},${up(v).toFixed(1)}`; pen = 'L'; return p; }).join('');
    s('path', { d, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 1.75, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, svg);
    return h('div', { class: 'plot' }, svg);
  }

  // The same rule as the number cards: the same months a year earlier, or the period just before if longer
  function before(p) {
    const w = p.to - p.from + 1, lag = Math.max(12, w);
    return p.from - lag < 0 ? null : { from: p.from - lag, to: p.to - lag };
  }

  function resultCard(title, go, p, value, unit, decimals, change, extra, values) {
    const money = unit === 'US$bn' || unit === 'US$/bbl', tail = unit === 'US$bn' ? 'bn' : unit === '%' ? '%' : '', small = unit === 'US$/bbl' ? 'a barrel' : tail ? '' : unit;
    const then = before(p);
    return h('article', { class: 'card result' },
      h('h3', {}, h('button', { type: 'button', class: 'hit', onclick: go }, title)),
      h('p', { class: 'muted' }, `${spanName(p.from, p.to)}${unit === 'US$bn' ? ', total' : p.from === p.to || unit === '%' ? '' : ', average'}`),
      value == null ? h('p', { class: 'figure none' }, 'Not published yet')
        : h('p', { class: 'figure' }, `${money ? '$' : ''}${number(value, decimals)}${tail}`, small ? h('small', {}, ` ${small}`) : null),
      value == null ? null : h('p', { class: 'change' }, ...(change ? [changeMark(change), ` from ${spanName(then.from, then.to)}`] : ['No earlier period to compare']), extra ? h('span', { class: 'extra' }, extra) : null),
      history(values, p),
      h('p', { class: 'ends' }, h('span', {}, name(0)), h('span', {}, name(LAST))));
  }
  function changeFrom(now, then, unit) {
    if (now == null || !then) return null;
    if (unit === '%') return { amount: now - then, unit: 'pp' };
    return unit === 'kbd' && then < 50 ? { amount: now - then, unit: 'kbd' } : { amount: 100 * (now / then - 1), unit: '%' };
  }

  function measureCard(k, asked) {
    const { unit, decimals, values } = series[k];
    let p = asked || { from: state.from, to: state.to };
    if (!asked) { // like the number cards, fall back to the latest months published
      const end = Math.min(p.to, values.findLastIndex(v => v != null));
      p = { from: Math.max(0, end - (p.to - p.from)), to: end };
    }
    const f = figure(k, p), shown = f ? { from: f.from, to: f.to } : p, then = f && before(shown);
    const chart = window.ASK.CHART[k], view = SECTIONS.find(g => g.charts.some(c => c.id === chart)).page;
    return resultCard(window.ASK.label(k), () => open(view, `#chart-${chart}`, asked), shown, f?.v, unit, decimals,
      then && changeFrom(f.v, figure(k, then)?.v, unit), null, values);
  }

  function placeCard(t, asked) {
    const p = asked || { from: state.from, to: state.to }, v = terminalFigure(t, p), then = before(p);
    const all = ranked(p).filter(r => r[1] > 0), sum = all.reduce((n, r) => n + r[1], 0), rank = all.findIndex(r => r[0] === t) + 1;
    const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
    return resultCard(t, () => { open('oil', '#chart-terminals', asked); pointOutBar(t); }, p, v, 'kbd', v && v < 10 ? 1 : 0,
      then && changeFrom(v, terminalFigure(t, then), 'kbd'),
      v ? `${number(100 * v / sum, 1)}% of the national total, ${rank === 1 ? 'the largest' : `${nth(rank)} largest`} of ${all.length} terminals` : 'No output in this period', terminals.monthly[t]);
  }
  function pointOutBar(t) {
    const bar = [...document.querySelectorAll('.bar')].find(b => b.dataset.name === t);
    bar?.classList.add('found');
  }

  function resultsPage() {
    const query = state.query.trim(), r = window.SEARCH.find(query, searchItems());
    const dated = r.periods.length > 0, asked = dated ? r.periods.slice(0, 3) : [null];
    if (dated) r.hits = r.hits.filter(x => !x.claim); // findings are about the period chosen above, not the date typed
    const of = (...kinds) => r.hits.filter(x => kinds.includes(x.kind));
    const onlyDate = dated && !r.words.length;
    const figures = onlyDate ? HEADLINE.map(k => ({ kind: 'measure', key: k })) : of('measure', 'place');
    const cards = figures.flatMap(x => asked.map(p => () => x.kind === 'place' ? placeCard(x.title, p) : measureCard(x.key, p)));
    const shown = state.showAll ? cards : cards.slice(0, MOST);
    const when = dated ? asked.map(p => spanName(p.from, p.to)).join(' and ') : '';
    const row = (title, detail, props, tag = 'button') => h('li', {}, h(tag, { ...(tag === 'button' ? { type: 'button' } : {}), class: 'hit', ...props },
      h('span', { class: 'text' }, h('span', { class: 'line' }, title), h('span', { class: 'muted' }, detail))));
    const list = (title, rows) => rows.length ? h('article', { class: 'card hits' }, h('h3', {}, title), h('ul', {}, ...rows)) : null;

    // Cards and pages to go straight to, first on the page
    const jump = onlyDate ? ['all', 'oil', 'gas_view'].map(v => ({ title: `${PAGE[v].title} at ${spanName(asked[0].from, asked[0].to)}`, go: p => open(v, null, p) })) : of('card').slice(0, 8);
    const places = jump.map(x => h('button', { type: 'button', class: 'hit', onclick: () => x.go(asked[0]) }, x.title, x.where ? h('span', { class: 'muted' }, x.where) : null));
    const inMonths = x => asked.some(p => x.date.slice(0, 7) >= months[p.from] && x.date.slice(0, 7) <= months[p.to]);
    const headlines = onlyDate ? news.filter(inMonths).map(x => ({ ...x, by: x.publisher })) : of('news');
    const day = d => `${+d.slice(8)} ${NAMES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
    const lists = [list('Dictionary', of('term').slice(0, 5).map(x => row(x.title, x.shown, { onclick: () => openTerm(x.title) }))),
      list('News', headlines.slice(0, 5).map(x => row(x.title, `${x.by}, ${day(x.date)}`, { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, 'a')))].filter(Boolean);

    const notesFor = [r.corrected ? `Nothing matches “${query}” exactly, so these are results for “${r.corrected}”.` : '',
      r.outside ? `Some of those dates are outside the data, which runs from ${name(0)} to ${name(LAST)}.` : '',
      r.missing ? `Not in this data: ${r.missing}.` : '',
      r.loose && r.hits.length ? 'Nothing matches every word, so these match some of them.' : ''].filter(Boolean);
    const count = cards.length + places.length + lists.length;
    // Enter opens the best match. A card is preferred to a figure with the same name.
    const best = onlyDate ? { ...jump[0], kind: 'card' } : r.hits.filter(x => x.kind !== 'news').sort((a, b) => b.score - a.score || (b.kind === 'card') - (a.kind === 'card'))[0];
    // Figures are drawn best first, so the best figure is the first result on the page
    state.enter = () => best?.kind === 'card' ? best.go(asked[0]) : best?.kind === 'term' ? openTerm(best.title) : board.querySelector('.result .hit')?.click();

    const head = h('div', { class: 'results-head' },
      h('div', { role: 'status' }, h('h2', {}, count ? `Results for “${query}”` : `Nothing found for “${query}”`),
        ...notesFor.map(t => h('p', { class: 'muted' }, t)),
        count ? h('p', { class: 'muted' }, best ? h('span', { class: 'enter' }, 'Press ', h('kbd', {}, 'Enter'), ` to open ${best.title}. `) : null,
          figures.length ? (dated ? `Figures are for ${when}, from your search.` : `Figures are for the selected period unless you add a date to the query, for example “${r.corrected || query} 2024”.`) : null) : null),
      h('button', { type: 'button', class: 'ask-this', onclick: () => { if (!asking) toggleAsk(true); ask(query); } }, 'Ask the data this'));
    const tries = count ? null : h('div', { class: 'suggest' }, ...['Bonny', 'Gas flared 2025', 'March 2026', 'Export value', 'Condensate'].map(t => h('button', { type: 'button', onclick: () => { $('search-text').value = t; search(t); $('search-text').focus(); } }, t)));
    return h('section', { class: 'results', 'aria-label': 'Search results' }, head, tries,
      places.length ? h('div', { class: 'jump', role: 'group', 'aria-label': 'Go to' }, h('span', { class: 'muted' }, 'Go to'), ...places) : null,
      shown.length ? h('div', { class: 'result-grid' }, ...shown.map(f => f())) : null,
      cards.length > shown.length ? h('button', { type: 'button', class: 'show-all', onclick: () => { state.showAll = true; render(); board.querySelectorAll('.result .hit')[MOST]?.focus(); } }, `Show all ${cards.length} figures`) : null,
      lists.length ? h('div', { class: 'result-lists' }, ...lists) : null);
  }
  const board = $('board');

  function openTerm(term) {
    open('docs', '#units');
    $('units-search').value = term;
    searchTerms(term);
  }

  function search(text) {
    const was = !!state.query, now = !!text.trim();
    if (!was && now) state.back = scrollY;
    state.query = now ? text : '';
    if (now) showSearch(true); // also when a wide window with a search in it is made narrow
    state.showAll = false;
    if (was || now) render();
    if (now) scrollTo({ top: 0, behavior: 'instant' });
    else if (was) scrollTo({ top: state.back, behavior: 'instant' }); // back to where the reader was
  }
  function clearSearch() {
    state.query = '';
    $('search-text').value = '';
    clearTimeout(typing);
    showSearch(false);
  }
  // On phones the search box opens over the page, under the top bar. On wider screens it is always in the bar
  function showSearch(open) {
    root.toggle('search-on', open);
    $('search-open').setAttribute('aria-expanded', open);
  }
  function closeSearch() {
    clearTimeout(typing);
    $('search-text').value = '';
    search('');
    showSearch(false);
    $('search-open').focus({ preventScroll: true });
  }
  let typing;

  // --- Page ---------------------------------------------------------------
  function render() {
    updaters = [];
    const mounts = [], searching = !!state.query;
    const parts = [];
    if (searching) parts.push(resultsPage());
    else if (state.view === 'all') {
      parts.push(h('section', { class: 'section top', 'aria-label': 'At a glance' },
        h('div', { class: 'kpis' }, ...LEADS.map(leadCard)), feedCard()));
    }
    const shown = searching ? [] : SECTIONS.filter(g => state.view === 'all' || state.view === g.page);
    for (const g of shown) {
      const built = g.charts.map(chartCard);
      mounts.push(...built);
      parts.push(h('section', { class: 'section' }, h('h2', { class: shown.length > 1 ? '' : 'sr' }, g.title),
        h('div', { class: 'grid' }, ...built.flatMap((b, i) => [...connectionsBefore(g.charts[i]), b.card]))));
    }
    const page = searching ? { title: 'Search' } : PAGE[state.view], timed = !page.page; // does the period change anything here?
    if (page.page) parts.push(page.page());
    board.replaceChildren(...parts);
    mounts.forEach(m => m.mount());
    setHover(null);

    // Looking at the past stays obvious until the user goes back
    const past = timed && state.to < LAST;
    $('time').hidden = !timed;
    $('page-title').textContent = page.title;
    document.documentElement.classList.toggle('in-past', past);
    document.title = `${past ? `${name(state.to)} · ` : ''}Nigeria oil and gas dashboard`;
    $('past').replaceChildren(...(past ? [
      // Phones get the short wording. style.css shows one or the other
      h('span', { class: 'wide-only' }, h('b', {}, `You are viewing the past: ${name(state.from)} to ${name(state.to)}. `), `Data is available up to ${name(LAST)}.`),
      h('span', { class: 'phone-only' }, `Viewing ${name(state.from)} to ${name(state.to)}`),
      h('button', { type: 'button', onclick: () => { setPeriod(state.span, LAST); $('end').focus({ preventScroll: true }); } }, h('span', { class: 'wide-only' }, 'Back to latest'), h('span', { class: 'phone-only' }, 'Latest'))] : []));

    $('start').textContent = `${name(state.from)} to`;
    $('end').value = state.to;
    drawMenu();
    for (const b of $('presets').children) b.setAttribute('aria-pressed', +b.dataset.n === state.span);
    $('span').textContent = spanTitle(state.span);
    for (const b of $('switcher').querySelectorAll('button')) b.setAttribute('aria-disabled', !stepPeriod(+b.dataset.step));
  }

  // --- Controls -----------------------------------------------------------
  function setPeriod(span, to) {
    Object.assign(state, { span, to, from: Math.max(0, to - span + 1) });
    render();
  }
  // Phones step through the same periods with arrows. The one before or after the period shown, if there is one
  const stepPeriod = by => periods[periods.findIndex(p => p.months === state.span) + by];
  const spanTitle = n => n > LAST ? 'All months' : n < 12 ? `${n} months` : n === 12 ? '1 year' : `${n / 12} years`;
  function setView(id) {
    clearSearch();
    state.view = id;
    render();
    const top = $('board').offsetTop - $('toolbar').offsetHeight - 16; // back to the top of the new view
    if (scrollY > top) scrollTo({ top, behavior: 'instant' });
  }

  // --- Sidebar --------------------------------------------------------------
  function icon(d, grid = 20) {
    const svg = s('svg', { viewBox: `0 0 ${grid} ${grid}`, width: 18, height: 18, 'aria-hidden': 'true' });
    s('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 * grid / 20, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    return svg;
  }
  const QUESTION = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01'; // Lucide's, on a 24-unit grid
  function drawMenu() {
    const focused = document.activeElement?.dataset?.id;
    $('views').replaceChildren(...PAGES.map(g => h('div', { class: 'group' }, g.group ? h('p', { class: 'label' }, g.group) : null, ...g.items.map(p =>
        h('button', { type: 'button', class: 'item', 'data-id': p.id, title: p.title, 'aria-current': p.id === state.view && !state.query ? 'page' : 'false',
          onclick: () => { closeDrawer(); setView(p.id); } }, icon(p.icon), h('span', { class: 'label' }, p.title))),
      g.group === 'Reference' ? h('button', { type: 'button', class: 'item', id: 'help-row' }, icon(QUESTION, 24), h('span', { class: 'label' }, 'Help center')) : null)));
    if (focused) $('views').querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  }

  // Wide screens fold the sidebar down to icons; on small screens it is a page of its own
  const small = matchMedia('(max-width: 900px)'), root = document.documentElement.classList;
  function menuState() {
    const open = small.matches ? root.contains('drawer') : !root.contains('folded');
    document.querySelector('.content').inert = small.matches && open;
    $('menu').replaceChildren(icon(small.matches ? 'M3 5h14M3 10h14M3 15h14' : 'M3 4h14v12H3zM8 4v12')); // three lines on small screens, a sidebar on wide ones
    $('menu').setAttribute('aria-expanded', open);
    $('menu').setAttribute('aria-label', open ? 'Collapse menu' : 'Open menu');
  }
  function closeDrawer() {
    if (!root.contains('drawer')) return;
    root.remove('drawer'); menuState(); $('menu').focus({ preventScroll: true });
  }
  function remember(key, value) { try { localStorage.setItem(key, value); } catch { /* private window */ } }
  function recall(key) { try { return localStorage.getItem(key); } catch { return null; } }
  if (recall('folded') === 'yes') root.add('folded');
  // The transition is on only while folding, so nothing glides when the page loads or the window changes size
  let moving;
  $('menu').addEventListener('click', () => {
    if (small.matches) {
      root.toggle('drawer');
      if (root.contains('drawer')) ($('views').querySelector('[aria-current="page"]') || $('views').querySelector('.item')).focus({ preventScroll: true });
    } else {
      root.add('moving');
      clearTimeout(moving);
      moving = setTimeout(() => root.remove('moving'), 320);
      remember('folded', root.toggle('folded') ? 'yes' : 'no');
    }
    menuState();
  });
  $('menu-close').append(icon('M5 5l10 10M15 5L5 15'));
  $('menu-close').addEventListener('click', closeDrawer);
  document.addEventListener('click', e => { if (!e.composedPath().some(x => x === $('side') || x === $('menu'))) closeDrawer(); });
  // The line under the top bar shows only once the page slides beneath it
  const scrolled = () => root.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', scrolled, { passive: true });
  scrolled();
  small.addEventListener('change', () => { root.remove('drawer'); menuState(); });
  menuState();

  // The search bar. Arrow keys move through the results, Enter opens the best one, Esc goes back.
  $('search').querySelector('label').append(icon('M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l4 4'));
  $('search-text').addEventListener('input', e => {
    clearTimeout(typing);
    typing = setTimeout(() => search(e.target.value), e.target.value ? 90 : 0);
  });
  $('search').addEventListener('submit', e => {
    e.preventDefault();
    clearTimeout(typing);
    if (state.query !== $('search-text').value) search($('search-text').value);
    if (state.query) { $('search-text').blur(); state.enter(); }
  });
  $('search-open').append(icon('M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l4 4'));
  $('search-open').addEventListener('click', () => {
    if (root.contains('search-on')) return closeSearch();
    showSearch(true);
    $('search-text').focus({ preventScroll: true });
  });
  $('search-close').append(icon('M5 5l10 10M15 5L5 15'));
  $('search-close').addEventListener('click', closeSearch);
  // An empty box closes when the page is tapped
  document.addEventListener('click', e => {
    if (root.contains('search-on') && !$('search-text').value && !e.composedPath().some(x => x === $('search') || x === $('search-open'))) showSearch(false);
  });
  const phone = matchMedia('(max-width: 800px)');
  function moveThrough(e) {
    if (e.key === 'Escape' && phone.matches) { e.preventDefault(); e.stopPropagation(); return closeSearch(); }
    if (!state.query) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('search-text').value = ''; search(''); return $('search-text').focus({ preventScroll: true }); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    const all = [$('search-text'), ...board.querySelectorAll('.hit')], i = all.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, i + step))].focus();
  }
  $('search').addEventListener('keydown', moveThrough);
  board.addEventListener('keydown', moveThrough);
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea')) return;
    e.preventDefault();
    showSearch(true);
    $('search-text').focus();
    $('search-text').select();
  });

  // --- Ask the data ---------------------------------------------------------
  // ask.js works out the answers. This part only shows them.
  const beside = matchMedia('(min-width: 1500px)'); // wide enough for the panel to sit next to the charts
  const BUBBLE = 'M3 4.5h14V14H9l-3.5 3v-3H3z', CROSS = 'M5 5l10 10M15 5L5 15';
  let memory = null;
  // While the panel is open, the button in the top bar closes it
  function askButton(open) {
    $('ask-open').replaceChildren(icon(open ? CROSS : BUBBLE), h('span', {}, open ? 'Close' : 'Ask the data'));
    $('ask-open').setAttribute('aria-expanded', open);
  }
  // The panel slides in and out like the sidebar. Beside the charts, the page makes room as it comes; elsewhere it
  // glides over the page. It is hidden only once it has left, and a click halfway turns it round from where it is.
  let asking = false, slide = null;
  function slideAsk(open) {
    const panel = $('ask'), away = panel.hidden;
    panel.hidden = false;
    panel.inert = !open;
    const now = getComputedStyle(panel), property = beside.matches ? 'marginRight' : 'transform';
    const out = beside.matches ? `-${panel.offsetWidth}px` : 'translateX(100%)', shown = beside.matches ? '0px' : 'none';
    const start = away ? out : now[property];
    slide?.cancel();
    slide = panel.animate({ [property]: [start, open ? shown : out] },
      { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240, easing: 'cubic-bezier(.3, 0, .1, 1)', fill: 'forwards' });
    slide.onfinish = () => { panel.hidden = !open; slide.cancel(); slide = null; };
  }
  // On small screens the panel is a full page. A phone's keyboard slides over the page without making it shorter, so the
  // panel is kept to the part still in view, with its title and text box both showing.
  const view = window.visualViewport;
  function fitAsk() {
    const panel = $('ask'), covered = asking && small.matches && view && view.scale === 1 && innerHeight - view.height > 80;
    panel.style.height = covered ? `${view.height}px` : '';
    panel.style.top = covered ? `${view.offsetTop}px` : '';
  }
  view?.addEventListener('resize', fitAsk);
  view?.addEventListener('scroll', fitAsk);
  small.addEventListener('change', fitAsk);
  function toggleAsk(open) {
    if (open !== asking) slideAsk(open);
    asking = open;
    root.toggle('ask-on', open);
    fitAsk();
    askButton(open);
    // On small screens the text box waits for a tap, so the keyboard doesn't cover the suggestions
    (open ? $(small.matches ? 'ask-log' : 'ask-text') : small.matches ? $('menu') : $('ask-open')).focus({ preventScroll: true });
  }
  function ask(question) {
    if (!question.trim()) return;
    const r = window.ASK.answer(question, { from: state.from, to: state.to }, memory), log = $('ask-log');
    if (r.memory) memory = r.memory;
    const leave = fn => () => { if (!beside.matches) toggleAsk(false); fn(); };
    const more = r.chart ? h('button', { type: 'button', class: 'link', onclick: leave(() => goTo(r.chart)) }, 'Show the chart')
      : r.page ? h('button', { type: 'button', class: 'link', onclick: leave(() => setView(r.page)) }, r.page === 'news' ? 'Open News' : 'Open Documentation') : null;
    const from = r.sources.map(id => sources[id].publisher.replace(/.*\((.+)\)$/, '$1')).join(', ');
    const reply = h('div', { class: 'reply' }, h('p', {}, r.text),
      r.table ? table(r.table.head, r.table.rows) : null,
      r.links ? h('ul', {}, ...r.links.map(x => h('li', {}, h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title, h('span', { class: 'sr' }, ' (opens in a new tab)')), h('span', { class: 'muted' }, x.by)))) : null,
      ...r.notes.map(t => h('p', { class: 'muted' }, t)),
      r.suggest ? suggestions() : null,
      from || more ? h('div', { class: 'foot' }, h('span', { class: 'muted' }, from ? `Source: ${from}` : ''), more) : null);
    const asked = h('p', { class: 'asked' }, h('span', { class: 'sr' }, 'You asked: '), question.trim());
    log.append(asked, reply);
    log.scrollTop = asked.offsetTop - log.offsetTop - 12; // the start of the answer, even when it is long
  }
  // Ready for the next question, except on small screens, where the keyboard makes way for the answer
  const afterAsking = () => small.matches ? $('ask-log').focus({ preventScroll: true }) : $('ask-text').focus({ preventScroll: true });
  const suggestions = () => h('div', { class: 'suggest' }, ...window.ASK.SUGGESTIONS.map(q => h('button', { type: 'button', onclick: () => { ask(q); afterAsking(); } }, q)));
  askButton(false);
  $('ask-open').addEventListener('click', () => toggleAsk(!asking));
  // On small screens the button is in the menu instead
  $('ask-side').append(icon(BUBBLE), h('span', {}, 'Ask the data'));
  $('ask-side').addEventListener('click', () => { closeDrawer(); toggleAsk(true); });
  $('ask').append(
    h('div', { class: 'ask-head' }, h('h2', { id: 'ask-title' }, icon(BUBBLE), 'Ask the data'),
      h('button', { type: 'button', class: 'menu', 'aria-label': 'Close', onclick: () => toggleAsk(false) }, icon(CROSS))),
    h('div', { class: 'ask-log', id: 'ask-log', role: 'log', 'aria-label': 'Answers', tabindex: 0 },
      h('div', { class: 'reply' }, h('p', {}, 'Ask about the oil and gas figures on this dashboard. Every answer is looked up in its data.'), suggestions())),
    h('form', { onsubmit: e => { e.preventDefault(); if (!$('ask-text').value.trim()) return; ask($('ask-text').value); $('ask-text').value = ''; if (small.matches) afterAsking(); } },
      h('input', { id: 'ask-text', type: 'text', maxlength: 200, autocomplete: 'off', enterkeyhint: 'send', placeholder: 'Ask a question', 'aria-label': 'Your question' }),
      h('button', { type: 'submit' }, 'Ask')));
  $('ask').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); toggleAsk(false); } });

  // This is a sample profile, not an authenticated session.
  let demoProfile = null;
  try {
    const saved = JSON.parse(sessionStorage.getItem('adr-demo-profile'));
    if (saved?.username === 'jiggy.bola' && saved.name === 'Jiggy Bola' && saved.role === 'Presidency') demoProfile = saved;
  } catch { /* Browsing the dashboard still works without session storage. */ }
  $('profile').append(h('span', { class: 'avatar' }, icon('M10 10a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3.8 17c.6-3 3-4.7 6.2-4.7s5.6 1.7 6.2 4.7')),
    h('span', { class: 'label' }, h('b', {}, demoProfile ? demoProfile.name : 'Your account'),
      h('span', { class: 'muted' }, demoProfile ? `${demoProfile.role} · Demo` : 'Not signed in')));
  // The sign-in page is dormant: nothing links to it, and the dashboard opens without it.
  if (demoProfile) $('profile').after(h('a', { class: 'item', href: 'login.html', style: 'text-decoration:none', onclick: () => {
    try { sessionStorage.removeItem('adr-demo-profile'); } catch { /* Storage may be unavailable. */ }
  } }, icon('M8 3H4v14h4M10 10h7m-3-3 3 3-3 3'), h('span', { class: 'label' }, 'Sign out of demo')));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeDrawer();
  });

  $('presets').append(...periods.map(p =>
    h('button', { type: 'button', 'data-n': p.months, ...(p.months > LAST ? { id: 'all-months', title: 'Every month in the data' } : {}), onclick: () => setPeriod(p.months, state.to) }, p.label)));
  const arrow = (step, label, d) => h('button', { type: 'button', 'data-step': step, 'aria-label': label, onclick: () => {
    const next = stepPeriod(step);
    if (next) setPeriod(next.months, state.to);
  } }, icon(d));
  $('switcher').append(arrow(-1, 'Shorter period', 'M12 5l-5 5 5 5'), h('span', { id: 'span', 'aria-live': 'polite' }), arrow(1, 'Longer period', 'M8 5l5 5-5 5'));
  for (let i = LAST; i >= EARLIEST; i--) $('end').append(h('option', { value: i }, name(i)));
  $('end').addEventListener('change', e => setPeriod(state.span, +e.target.value));

  // Help, settings and theme. These icons are Lucide's, drawn on a 24-unit grid.
  const GEAR = 'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
  // The button shows the theme it switches to
  const THEME_ICON = {
    dark: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
    light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  };
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const systemTheme = () => systemDark.matches ? 'dark' : 'light';
  function showTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = theme === 'dark' ? 'light' : 'dark', label = `Switch to ${next} mode`;
    $('theme').replaceChildren(icon(THEME_ICON[next], 24));
    $('theme').title = label;
    $('theme').setAttribute('aria-label', label);
  }
  // There is no help or settings page yet
  $('help').append(icon(QUESTION, 24));
  $('settings').append(icon(GEAR, 24));
  $('theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    // Going back to the system's own theme follows the system again. The sign-in page shares this key.
    remember('theme-choice', next === systemTheme() ? '' : next);
    showTheme(next);
  });
  systemDark.addEventListener('change', () => { if (!recall('theme-choice')) showTheme(systemTheme()); });
  showTheme(document.documentElement.dataset.theme); // already set in the page head

  addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true });

  let width = 0, timer;
  new ResizeObserver(([e]) => {
    if (Math.abs(e.contentRect.width - width) < 1) return;
    width = e.contentRect.width;
    clearTimeout(timer);
    // Only charts are drawn to fit the width. Redrawing other pages would reset what is open or typed there.
    timer = setTimeout(() => { if (!PAGE[state.view].page && !state.query) render(); }, 80);
  }).observe($('board'));
  render();
})();
