// Draws the dashboard from window.RESULTS (see scripts/build_dashboard_results.py).
// Figures are calculated in that script. This file only looks them up and draws them.
(() => {
  const { months, sources, series, notes, periods, news, docs, terminals, connections } = window.RESULTS;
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
          { type: 'line', keys: ['refinery'], colors: ['--c1'], height: 105, scaleWith: ['refinery', 'imports'] },
          { type: 'line', keys: ['imports'], colors: ['--c1'], height: 120, scaleWith: ['refinery', 'imports'] }] }] },
    { page: 'oil', title: 'Export earnings', charts: [
      { id: 'earnings', title: 'Export volume × price = export value', sub: 'Three measures on one timeline', cls: 'wide', fine: true,
        panels: [
          { type: 'bar', keys: ['exports', 'exports_3m'], colors: ['--c1', '--c1'], height: 140 },
          { type: 'line', keys: ['price'], colors: ['--c3'], height: 110 },
          { type: 'bar', keys: ['value'], colors: ['--c3'], height: 140 }] }] },
    { page: 'gas_view', title: 'Natural Gas', charts: [
      { id: 'gas_split', title: 'Gas output by use', shares: true, cls: 'wide' },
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

  const state = { tab: 'insights', page: 0, span: 12, from: LAST - 11, to: LAST, view: 'all', hover: null, tables: new Set() };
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
  function gridMonths(most) {
    const all = [...Array(state.to - state.from + 1).keys()].map(i => i + state.from);
    for (const every of [1, 3, 6, 12]) {
      const some = all.filter(i => (+months[i].slice(5) - 1) % every === 0);
      if (some.length <= most || every === 12) return some;
    }
  }

  // A month's position, and evenly spaced points on the way to the next month
  const fractions = (i, parts) => [...Array(i < state.to ? parts : 1).keys()].map(j => i + j / parts);

  // --- Chart panel --------------------------------------------------------
  function drawPanel(box, panel, chart, isLast) {
    const { from, to } = state, n = to - from + 1;
    const unit = series[panel.keys[0]].unit;
    const key = h('div', { class: 'key', style: panel.keyLines ? `min-height:${18 * panel.keyLines}px;align-content:flex-start` : '' });
    const width = Math.max(box.clientWidth, 220), labelled = isLast || chart.split;
    const top = 18, pad = 8, bottom = pad + (labelled ? 21 : 1); // pad: space between zero and the edge of the box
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
    const parts = band > 60 ? Math.min(4, Math.ceil(band / 45)) : 1; // wide months get lines in between
    for (const i of gridMonths((width - left) / 20).flatMap(m => fractions(m, parts))) s('line', { x1: x(i), x2: x(i), y1: 1, y2: base + pad, stroke: 'var(--grid)' }, svg);
    // A line halfway between the labelled ones
    for (let v = step / 2; v < ceiling; v += step) s('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), stroke: 'var(--grid)' }, svg);
    for (let v = 0; v <= ceiling + step / 1e3; v += step) {
      s('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), stroke: `var(${v ? '--grid' : '--axis'})` }, svg);
      const t = s('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg);
      const d = step % 1 ? (step * 10 % 1 ? 2 : 1) : 0;
      t.textContent = unit.startsWith('US$') ? `$${number(v, d)}${unit === 'US$bn' ? 'bn' : ''}` : unit === '%' ? `${number(v, d)}%` : number(v, d);
    }
    if (labelled) {
      const every = n > 18 ? 12 : n > 8 ? 3 : 1;
      for (const i of range) {
        const m = +months[i].slice(5) - 1;
        if (m % every) continue;
        const t = s('text', { x: x(i), y: height - 4, 'text-anchor': 'middle' }, svg);
        t.textContent = every === 12 ? months[i].slice(0, 4) : `${NAMES[m]} ’${months[i].slice(2, 4)}`;
      }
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
      const w = Math.max(Math.min(band - 2, 24), 1.5), k = panel.keys[0];
      for (const i of range) {
        const yy = y(at(k, i)), r = Math.min(4, w / 2, base - yy);
        s('path', { d: `M${x(i) - w / 2},${base}V${yy + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${base}Z`,
          fill: `var(${panel.colors[0]})`, opacity: panel.keys[1] ? .35 : .85 }, svg);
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
    box.append(key, svg);

    return i => {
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
    if (state.view !== 'all' && state.view !== section.page) { state.view = 'all'; render(); }
    const card = $(`chart-${id}`);
    card.scrollIntoView({ block: 'start' });
    card.classList.add('found');
    setTimeout(() => card.classList.remove('found'), 1600);
  }

  function sparkline(k, size) {
    const svg = s('svg', { viewBox: '0 0 200 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const pts = [];
    for (let i = state.from; i <= state.to; i++) if (at(k, i) != null) pts.push([i, at(k, i)]);
    if (!pts.length) return svg;
    const across = i => (12 + 176 * (i - state.from) / (state.to - state.from)).toFixed(1);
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

  function changeMark(ch) {
    const d = ch.unit === 'kbd' ? 0 : 1, a = +ch.amount.toFixed(d);
    const way = a > 0 ? 'up' : a < 0 ? 'down' : '';
    return h('b', { class: way }, way ? h('span', { 'aria-hidden': 'true' }, way === 'up' ? '▲ ' : '▼ ') : null,
      way ? h('span', { class: 'sr' }, `${way} `) : null, `${number(Math.abs(a), d)}${ch.unit === '%' ? '%' : ` ${ch.unit}`}`);
  }
  const changeLine = ch => ch ? h('p', { class: 'change' }, changeMark(ch), ` from ${chosen().compare}`)
    : h('p', { class: 'change' }, 'No earlier period to compare');

  // One whole split into parts, in the same colours as the chart of gas uses
  function splitCard(chart) {
    const gas = chosen().cards.find(c => c.id === 'gas').by_month[state.to], { period, parts: unsorted } = chosen().gas_split[state.to];
    const parts = [...unsorted].sort((a, b) => b.value - a.value); // largest first
    const uses = SECTIONS.flatMap(g => g.charts).find(c => c.id === 'gas_uses').panels[0];
    const color = p => `var(${uses.colors[uses.keys.indexOf(p.series)]})`;
    return h('article', { class: `card ${chart.cls}`, id: `chart-${chart.id}` },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, chart.title), h('p', { class: 'muted' }, `${period}, daily average`)),
        sourceIcon(chart.title, ['gas', ...uses.keys])),
      h('div', { class: 'total-row' },
        h('div', { class: 'lead-total' }, h('p', { class: 'figure' }, number(gas.value), h('small', {}, ' mmscfd')), changeLine(gas.change)),
        h('ul', { class: 'parts' }, ...parts.map(p => h('li', {},
          h('span', { class: 'name' }, h('i', { style: `background:${color(p)}` }), series[p.series].label),
          h('b', {}, `${number(p.share, 1)}%`), h('span', { class: 'muted' }, `${number(p.value)} mmscfd`))))),
      h('div', { class: 'plot whole', 'aria-hidden': 'true' }, ...parts.filter(p => p.value > 0).map(p =>
        h('div', { style: `flex-grow:${p.share};background:${color(p)}` }))));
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
    const seen = series[c.spark].values.slice(state.from, state.to + 1).filter(v => v != null);
    const late = r.period !== all[0].by_month[state.to].period; // gas can be published later than oil
    return h('div', { class: `metric ${size}` },
      h('div', { class: 'head' }, h('h3', {}, h('button', { type: 'button', onclick: () => goTo(c.chart) }, c.title)),
        sourceIcon(c.title, KPI_KEYS[c.id] || [c.spark])),
      h('p', { class: 'muted' }, `${BASIS[id] || 'Daily average'}${late ? `, ${r.period}` : ''}`),
      h('p', { class: 'figure' }, `${money ? '$' : ''}${number(r.value, c.decimals)}${money ? 'bn' : c.unit === '%' ? '%' : ''}`,
        bare ? null : h('small', {}, ` ${c.unit}`)),
      changeLine(r.change),
      h('div', { class: 'plot' }, sparkline(c.spark, size)),
      size === 'main' ? h('p', { class: 'ends' }, h('span', {}, name(state.from)),
        h('span', {}, `Lowest month ${number(Math.min(...seen))}, highest ${number(Math.max(...seen))}`), h('span', {}, name(state.to))) : null);
  }
  const leadCard = ({ id, size, parts }) => h('article', { class: `card kpi kpi-${id}` }, metric(id, size),
    parts.length ? h('div', { class: 'parts-of' }, ...parts.map(p => metric(p, 'part'))) : null);

  // Insights and news share one panel: two tabs, each split into pages
  function feedCard() {
    const card = h('article', { class: 'card feed' });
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
    const row = (label, v, cls = '', extra = '') => h('div', { class: `bar ${cls}`, title: `${label}: ${number(v, 1)} kbd, ${share(v)} of the total${extra}` }, h('span', {}, label),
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
        oninput: e => searchTerms(e.target.value), onkeydown: e => { if (e.key === 'Escape') clearSearch(); } }),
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
  function clearSearch() {
    $('units-search').value = '';
    if ($('units-list').classList.contains('searching')) searchTerms('');
  }

  // Point out one unit in the panel
  function showUnit(unit) {
    clearSearch();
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
    if (chart.shares) return { card: splitCard(chart), mount() {} };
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
    if (months.some((m, i) => i >= state.from && i <= state.to && noteFor(all, i))) {
      body.append(h('p', { class: 'muted marker' }, h('span', { class: 'diamond' }), 'Month with a data note. Hover over it to read more.'));
    }
    return { card, mount() { // needs the card on the page, to measure its width
      chart.panels.forEach((p, i) => updaters.push(drawPanel(boxes[i], p, chart, i === chart.panels.length - 1)));
      updaters.push(i => { month.textContent = name(i ?? end); });
    } };
  }

  // --- Connections --------------------------------------------------------
  // What the measures on a page say together. The claims and the tests they pass are in the build script.
  function connectionCard(c) {
    const dates = t => t.replaceAll(' ', '\u00a0'); // on a phone, break only after the dash
    const { title, detail, periods: [before, now], values } = chosen().connections[c.id][state.to];
    const moved = (v, d) => { const a = +v.toFixed(d); return `${a > 0 ? '+' : a < 0 ? '−' : ''}${number(Math.abs(a), d)}`; };
    return h('article', { class: 'card connection' },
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

  // --- Page ---------------------------------------------------------------
  function render() {
    updaters = [];
    const board = $('board'), mounts = [];
    const parts = [];
    if (state.view === 'all') {
      parts.push(h('section', { class: 'section top', 'aria-label': 'At a glance' },
        h('div', { class: 'kpis' }, ...LEADS.map(leadCard)), feedCard()));
    }
    const shown = SECTIONS.filter(g => state.view === 'all' || state.view === g.page);
    for (const g of shown) {
      const built = g.charts.map(chartCard);
      mounts.push(...built);
      parts.push(h('section', { class: 'section' }, h('h2', { class: shown.length > 1 ? '' : 'sr' }, g.title),
        h('div', { class: 'grid' }, ...built.flatMap((b, i) => [...connectionsBefore(g.charts[i]), b.card]))));
    }
    const page = PAGE[state.view], timed = !page.page; // does the period change anything here?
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
      h('span', {}, h('b', {}, `You are viewing the past: ${name(state.from)} to ${name(state.to)}. `), `Data is available up to ${name(LAST)}.`),
      h('button', { type: 'button', onclick: () => { setPeriod(state.span, LAST); $('end').focus({ preventScroll: true }); } }, 'Back to latest')] : []));

    $('start').textContent = `${name(state.from)} to`;
    $('end').value = state.to;
    drawMenu();
    for (const b of $('presets').children) b.setAttribute('aria-pressed', +b.dataset.n === state.span);
  }

  // --- Controls -----------------------------------------------------------
  function setPeriod(span, to) {
    Object.assign(state, { span, to, from: Math.max(0, to - span + 1) });
    render();
  }
  function setView(id) {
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
  function drawMenu() {
    const focused = document.activeElement?.dataset?.id;
    $('views').replaceChildren(...PAGES.map(g => h('div', { class: 'group' }, g.group ? h('p', { class: 'label' }, g.group) : null, ...g.items.map(p =>
        h('button', { type: 'button', class: 'item', 'data-id': p.id, title: p.title, 'aria-current': p.id === state.view ? 'page' : 'false',
          onclick: () => { closeDrawer(); setView(p.id); } }, icon(p.icon), h('span', { class: 'label' }, p.title))))));
    if (focused) $('views').querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  }

  // Wide screens fold the sidebar down to icons; small screens slide it over the page
  const small = matchMedia('(max-width: 900px)'), root = document.documentElement.classList;
  function menuState() {
    const open = small.matches ? root.contains('drawer') : !root.contains('folded');
    $('menu').setAttribute('aria-expanded', open);
    $('menu').setAttribute('aria-label', open ? 'Collapse menu' : 'Open menu');
  }
  function closeDrawer() {
    if (!root.contains('drawer')) return;
    root.remove('drawer'); menuState(); $('menu').focus({ preventScroll: true });
  }
  function remember(key, value) { try { localStorage.setItem(key, value); } catch { /* private window */ } }
  function recall(key) { try { return localStorage.getItem(key); } catch { return null; } }
  $('menu').append(icon('M3 4h14v12H3zM8 4v12'));
  if (recall('folded') === 'yes') root.add('folded');
  $('menu').addEventListener('click', () => {
    if (small.matches) {
      root.toggle('drawer');
      if (root.contains('drawer')) $('views').querySelector('[aria-current="page"]').focus({ preventScroll: true });
    } else remember('folded', root.toggle('folded') ? 'yes' : 'no');
    menuState();
  });
  $('shade').addEventListener('click', closeDrawer);
  // The line under the top bar shows only once the page slides beneath it
  const scrolled = () => root.toggle('scrolled', scrollY > 4);
  addEventListener('scroll', scrolled, { passive: true });
  scrolled();
  small.addEventListener('change', () => { root.remove('drawer'); menuState(); });
  menuState();

  // --- Ask the data ---------------------------------------------------------
  // ask.js works out the answers. This part only shows them.
  const beside = matchMedia('(min-width: 1500px)'); // wide enough for the panel to sit next to the charts
  let memory = null;
  function toggleAsk(open) {
    $('ask').hidden = !open;
    $('ask-open').setAttribute('aria-expanded', open);
    (open ? $('ask-text') : $('ask-open')).focus({ preventScroll: true });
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
  const suggestions = () => h('div', { class: 'suggest' }, ...window.ASK.SUGGESTIONS.map(q => h('button', { type: 'button', onclick: () => { ask(q); $('ask-text').focus({ preventScroll: true }); } }, q)));
  $('ask-open').append(icon('M3 4.5h14V14H9l-3.5 3v-3H3z'), h('span', {}, 'Ask the data'));
  $('ask-open').addEventListener('click', () => toggleAsk($('ask').hidden));
  $('ask').append(
    h('div', { class: 'ask-head' }, h('h2', { id: 'ask-title' }, 'Ask the data'),
      h('button', { type: 'button', class: 'menu', 'aria-label': 'Close', onclick: () => toggleAsk(false) }, icon('M5 5l10 10M15 5L5 15'))),
    h('div', { class: 'ask-log', id: 'ask-log', role: 'log', 'aria-label': 'Answers', tabindex: 0 },
      h('div', { class: 'reply' }, h('p', {}, 'Ask about the oil and gas figures on this dashboard. Every answer is looked up in its data.'), suggestions())),
    h('form', { onsubmit: e => { e.preventDefault(); ask($('ask-text').value); $('ask-text').value = ''; } },
      h('input', { id: 'ask-text', type: 'text', maxlength: 200, autocomplete: 'off', placeholder: 'Ask a question', 'aria-label': 'Your question' }),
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
    if ($('theme-menu').hidden) return closeDrawer();
    toggleThemes(false); $('theme').focus({ preventScroll: true });
  });

  $('presets').append(...periods.map(p =>
    h('button', { type: 'button', 'data-n': p.months, ...(p.months > LAST ? { id: 'all-months', title: 'Every month in the data' } : {}), onclick: () => setPeriod(p.months, state.to) }, p.label)));
  for (let i = LAST; i >= EARLIEST; i--) $('end').append(h('option', { value: i }, i === LAST ? `${name(i)} (latest)` : name(i)));
  $('end').addEventListener('change', e => setPeriod(state.span, +e.target.value));

  // Settings and theme. These icons are Lucide's, drawn on a 24-unit grid.
  const GEAR = 'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
  const SUN_MOON = 'M12 2v2M14.837 16.385a6 6 0 1 1-7.223-7.222c.624-.147.97.66.715 1.248a4 4 0 0 0 5.26 5.259c.589-.255 1.396.09 1.248.715M16 12a4 4 0 0 0-4-4M19 5l-1.256 1.256M20 12h2';
  const THEMES = [
    { id: 'system', label: 'Match system', icon: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 21h8M12 17v4' },
    { id: 'dark', label: 'Low light', icon: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401' },
    { id: 'light', label: 'Bright', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41' },
  ];
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  let theme = recall('theme-system') === 'yes' ? 'system' : recall('theme') === 'dark' ? 'dark' : 'light';
  function setTheme(id) {
    theme = id;
    const shown = id === 'system' ? (systemDark.matches ? 'dark' : 'light') : id;
    document.documentElement.dataset.theme = shown;
    // 'theme' is always light or dark, because the sign-in page reads and writes it too
    remember('theme', shown);
    remember('theme-system', id === 'system' ? 'yes' : 'no');
    for (const b of $('theme-menu').children) b.setAttribute('aria-pressed', b.dataset.theme === id);
  }
  function toggleThemes(open) {
    $('theme-menu').hidden = !open;
    $('theme').setAttribute('aria-expanded', open);
  }
  $('settings').append(icon(GEAR, 24), h('span', { class: 'label' }, 'Settings')); // there is no settings page yet
  $('theme').append(icon(SUN_MOON, 24));
  $('theme-menu').append(...THEMES.map(t => h('button', { type: 'button', class: 'item', 'data-theme': t.id,
    onclick: () => { setTheme(t.id); toggleThemes(false); $('theme').focus({ preventScroll: true }); } }, icon(t.icon, 24), h('span', {}, t.label))));
  $('theme').addEventListener('click', () => toggleThemes($('theme-menu').hidden));
  document.addEventListener('click', e => { if (!e.target.closest('#theme, #theme-menu')) toggleThemes(false); });
  systemDark.addEventListener('change', () => { if (theme === 'system') setTheme('system'); });
  setTheme(theme);

  addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true });

  let width = 0, timer;
  new ResizeObserver(([e]) => {
    if (Math.abs(e.contentRect.width - width) < 1) return;
    width = e.contentRect.width;
    clearTimeout(timer);
    // Only charts are drawn to fit the width. Redrawing other pages would reset what is open or typed there.
    timer = setTimeout(() => { if (!PAGE[state.view].page) render(); }, 80);
  }).observe($('board'));
  render();
})();
