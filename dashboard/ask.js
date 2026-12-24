// Answers questions typed into "Ask the data", from the figures the dashboard shows.
// Fixed rules, no language model: it finds the measure, the period and the kind of
// question in the words typed, then looks the answer up in window.RESULTS.
// It says so when it ignored a word, and turns down questions the data can't answer.
//
// window.ASK.answer(question, { from, to }, last) returns
//   { text, table: { head, rows }, notes: [], sources: [], chart, memory }
// from and to are the months selected on the dashboard, used when the question names none.
// Pass memory back as last, so "what about 2024?" can follow on.
(() => {
  const { months, sources, series, notes, news, docs, terminals } = window.RESULTS;
  const LAST = months.length - 1;
  const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const days = months.map(m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate());

  const SUGGESTIONS = [
    'Which terminals produce the most?',
    'Why did production change?',
    'Compare refinery intake in 2024 and 2025',
    'When was flaring highest?',
    'What does condensate mean?',
  ];

  // --- Words for each measure, most specific first --------------------------
  const MEASURES = [
    ['value', /(value|worth) of (the )?(crude |oil )?exports?|(crude |oil )?exports? (value|earnings?|worth|income)|export earnings/],
    ['gas_exports', /gas exports?|exports? of (natural )?gas|gas (is |was )?exported|\blng\b( exports?)?/],
    ['imports', /(crude |oil )*(imports?|imported)( of (crude|oil))?/],
    ['flared_share', /flar\w* (share|rate|percent\w*)|(share|percent\w*|proportion|how much) of (the |our )?gas (output |production )?(that )?(is |was |gets |got )?(being )?flared/],
    ['flared', /gas flar\w*|flar\w*( gas)?/],
    ['domestic', /domestic (gas )?(sales?|supply|use|market)|gas (is |was )?sold (in|inside|within) nigeria/],
    ['field_use', /field use|gas used (in|at) (the )?fields?/],
    ['shrinkage', /shrinkage/],
    ['nonassociated', /non[- ]?associated( gas)?/],
    ['associated', /associated( gas)?/],
    ['gas', /(natural |total )?gas( output| production| produced)?/],
    ['price', /bonny light( crude)?( oil)?( prices?)?|(crude |oil )+prices?|prices? of (crude|oil|bonny light)( oil)?|prices?/],
    ['refinery', /refiner(y|ies)('s)?( crude)? (intake|input|demand|throughput)|crude intake|refiner(y|ies)|refin(ing|ed)/],
    ['exports', /(crude |oil )*(exports?|exported)( of (crude|oil))?( oil)?/],
    ['unblended', /unblended( condensate)?/],
    ['blended', /blended( condensate)?/],
    ['condensate', /condensates?/],
    ['liquids', /total liquids?|liquids|total (oil )?(production|output)|(crude|oil) and condensate/],
    ['crude', /(crude |oil )+(production|output|produced)|(production|output) of (crude|oil)( oil)?|crude( oil)?|\boil\b|production|output|produc(e|es|ed|ing)/],
  ];
  const CHART = { value: 'earnings', exports: 'earnings', price: 'earnings', imports: 'refining', refinery: 'refining',
    crude: 'liquids', liquids: 'liquids', condensate: 'liquids', blended: 'liquids', unblended: 'liquids',
    gas: 'gas_split', gas_exports: 'gas_uses', domestic: 'gas_uses', field_use: 'gas_uses', shrinkage: 'gas_uses',
    associated: 'gas_sources', nonassociated: 'gas_sources', flared: 'flaring', flared_share: 'flaring' };
  const LABEL = { crude: 'Crude production', liquids: 'Total liquids production', condensate: 'Condensate production',
    blended: 'Blended condensate', unblended: 'Unblended condensate', flared: 'Gas flared', field_use: 'Gas used in the field',
    domestic: 'Domestic gas sales', flared_share: 'Share of gas flared', shrinkage: 'Gas shrinkage' };
  const label = k => LABEL[k] || series[k].label;
  const was = k => /(exports|imports|sales)$/.test(label(k)) ? 'were' : 'was';
  const lower = t => /^(Bonny|US)/.test(t) ? t : t[0].toLowerCase() + t.slice(1);

  // Things people may well ask for that are not in the data. Better to say so than to answer something else.
  const MISSING = [
    [/\b(petrol|pms|fuel|diesel|ago|kerosene|gasoline|jet fuel|pump)\b/, 'petrol, diesel or other fuels'],
    [/\bgas prices?\b|\bprices? of (natural )?gas\b/, 'gas prices'],
    [/\bbrent\b|\bwti\b/, 'Brent or WTI prices. The only price here is Bonny Light'],
    [/\b(revenues?|tax(es)?|royalt\w+|faac|budget|profits?|earn(s|ed)?|money|naira|gdp|penalt\w+|fines?)\b/, 'government revenue, taxes or naira amounts. The closest figure here is export value, an estimate of what exports were worth'],
    [/\b(reserves?|rigs?|wells?|drilling)\b/, 'reserves, rigs or wells'],
    [/\b(theft|stolen|vandal\w*|spills?|sabotage)\b/, 'theft, spills or vandalism'],
    [/\b(opec|quota|targets?)\b/, 'OPEC quotas or production targets'],
    [/\b(dangote|port harcourt|warri|kaduna)\b/, 'individual refineries. Refinery intake here is a national total'],
    [/\b(shell|chevron|exxon\w*|mobil|total ?energies|eni|agip|seplat|oando|nnpc\w*|compan(y|ies)|operators?)\b/, 'individual companies'],
    [/\b(jobs?|employ\w*|investments?|electricity|power|emissions?|carbon|solid minerals?|mining|gold|coal|lithium)\b/, 'that subject'],
    [/\b(ghana|angola|libya|algeria|saudi\w*|russia\w*|china|india|america\w*|usa|world|global\w*|africa\w*|countr(y|ies))\b/, 'other countries, or where exports go'],
    [/\b(states?|rivers state|delta state|bayelsa|akwa ibom|lagos|ondo)\b/, 'individual states. Oil is split by terminal instead'],
  ];

  const INTENT = {
    forecast: /\b(forecast\w*|predict\w*|projections?|projected|future|outlook|will|going to|next (month|year|quarter|week)|tomorrow|expect\w*)\b/,
    news: /\b(news|headlines?|articles?|stories)\b/,
    source: /\b(sources?|who publish\w*|come from|comes from|came from|where do you get)\b/,
    care: /\b(reliab\w*|accura\w*|trust\w*|caveats?|provisional|missing|quality|limitations?)\b/,
    define: /\b(mean|means|meaning|definition|define|stand for|stands for|explain)\b/,
    why: /\b(why|caus\w+|reasons?|dr(i|o)v\w+|behind|responsible)\b/,
    jump: /\b(biggest|largest|sharpest|steepest|worst|most) (monthly )?(rises?|increases?|jumps?|gains?|drops?|falls?|declines?|decreases?|changes?|fell|rose|dropped|declined|increased|changed|grew)\b/,
    yearly: /\b((each|every|per|by) year|yearly|annual\w*|year by year|over time|over the years|trends?|history)\b/,
    monthly: /\b((each|every|per|by) month|monthly|month by month)\b/,
    low: /\b(lowest|least|minimum|min|smallest|worst|bottom)\b/,
    high: /\b(highest|most|maximum|max|peak\w*|records?|best|largest|biggest|top|main|rank\w*)\b/,
    change: /\b(chang\w+|compar\w+|vs|versus|differ\w*|r(i|o)se\w*|rising|f(a|e)ll\w*|drop\w*|gr(e|o)w\w*|increas\w+|decreas\w+|declin\w+|up|down|higher|lower|more|less|than|better)\b/,
  };
  const FALLING = /\b(drops?|dropped|falls?|fell|declin\w+|decreas\w+)\b/, RISING = /\b(rises?|rose|increas\w+|jumps?|gains?|grew)\b/;
  const FILLER = new Set(('a an the is are was were be been am do does did doing done has have had having it its this that these those there here what whats which who when where '
    + 'how much many of in on at for from to by with and or as per me my we our us i you your show tell give list find get see know want need would could can please about '
    + 'level levels figure figures number numbers data amount total average averages mean daily day days month months year years period quarter latest recent current currently now so far '
    + 'produce produces produced producing production may '
    + 'nigeria nigerian nigerias country national terminal terminals barrels barrel bbl kbd bpd mmscfd volume volumes rate share percentage percent happened happen happening if then also just '
    + 'any all each every only between during within over across since until out into not no than going did good long time made make making went go gone come one two both same much s t re ok okay thanks thank hello hi hey').split(' '));

  // --- Figures --------------------------------------------------------------
  const at = (k, i) => series[k].values[i];
  const name = i => `${NAMES[+months[i].slice(5) - 1]} ${months[i].slice(0, 4)}`;
  const span = (a, b) => a === b ? name(a)
    : months[a].slice(5) === '01' && months[b].slice(5) === '12' && months[a].slice(0, 4) === months[b].slice(0, 4) ? months[a].slice(0, 4)
    : `${months[a].slice(0, 4) === months[b].slice(0, 4) ? NAMES[+months[a].slice(5) - 1] : name(a)}–${name(b)}`;
  const range = p => [...Array(p.to - p.from + 1).keys()].map(i => i + p.from);
  const number = (v, d = 0) => v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
  function amount(v, unit) {
    if (unit === 'US$bn') return `$${number(v, 2)}bn`;
    if (unit === 'US$/bbl') return `$${number(v, 2)} a barrel`;
    if (unit === '%') return `${number(v, 1)}%`;
    return `${number(v, v !== 0 && Math.abs(v) < 10 ? 1 : 0)} ${unit}`;
  }
  const weighted = (values, list) => list.reduce((t, i) => t + values[i] * days[i], 0) / list.reduce((t, i) => t + days[i], 0);

  // One figure for a period, the way the dashboard works it out: volumes are averages
  // weighted by days, export value is a sum, flared share is total flared over total gas
  function figure(k, p) {
    const list = range(p).filter(i => at(k, i) != null);
    if (!list.length) return null;
    const v = k === 'value' ? list.reduce((t, i) => t + at(k, i), 0)
      : k === 'price' ? list.reduce((t, i) => t + at(k, i), 0) / list.length
      : k === 'flared_share' ? 100 * weighted(series.flared.values, list) / weighted(series.gas.values, list)
      : weighted(series[k].values, list);
    return { v, from: list[0], to: list.at(-1), months: list.length, cut: list.length < p.to - p.from + 1 };
  }
  const terminalFigure = (t, p) => weighted(terminals.monthly[t], range(p));
  const ranked = p => Object.keys(terminals.monthly).map(t => [t, terminalFigure(t, p)]).sort((a, b) => b[1] - a[1]);

  // The period to compare with: the month before for one month, otherwise the dashboard's own rule
  function earlier(p) {
    const w = p.to - p.from + 1, lag = w === 1 ? 1 : Math.max(12, w);
    return p.from - lag < 0 ? null : { from: p.from - lag, to: p.to - lag };
  }
  function moved(now, then, unit) {
    const diff = now - then;
    if (Math.abs(diff) < (unit === '%' ? .05 : unit === 'US$bn' || unit === 'US$/bbl' ? .005 : .05)) return { word: 'was unchanged', by: '' };
    const word = diff > 0 ? 'rose' : 'fell', small = unit === 'kbd' && then < 50; // as on the dashboard
    return { word, by: unit === '%' ? `${number(Math.abs(diff), 1)} percentage points`
      : small ? amount(Math.abs(diff), unit) : `${number(Math.abs(100 * diff / then), 1)}%` };
  }

  // --- Reading the period ---------------------------------------------------
  const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const POINT = `(?:${MONTH}\\s*(20\\d\\d)?|(20\\d\\d))`;
  const COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, nine: 9, twelve: 12 };

  function readPeriods(text) {
    const found = [];
    let rest = text, outside = null;
    const index = (y, m) => (y - +months[0].slice(0, 4)) * 12 + m - (+months[0].slice(5) - 1);
    const push = (from, to, where) => {
      if (to < 0 || from > LAST) { outside = true; return; }
      found.push({ from: Math.max(0, from), to: Math.min(LAST, to), where, clipped: from < 0 });
    };
    const month = t => NAMES.findIndex(n => n.toLowerCase() === t.slice(0, 3));
    // A month without a year is the most recent one in the data
    const guess = m => { let i = LAST; while (+months[i].slice(5) - 1 !== m) i--; return i; };
    const point = (m, y1, y2, fallbackYear) => {
      if (y2) return [index(+y2, 0), index(+y2, 11)];
      const i = y1 || fallbackYear ? index(+(y1 || fallbackYear), month(m)) : guess(month(m));
      return [i, i];
    };
    const take = (source, fn) => { rest = rest.replace(new RegExp(source, 'g'), (...a) => { const r = fn(...a); return r === false ? a[0] : ' '; }); };
    const offset = a => a.find((x, i) => i > 0 && typeof x === 'number');

    take(`\\b(from |between )?${POINT}\\s*(?:-|–|to|until|through|and)\\s*${POINT}\\b`, (...a) => {
      const [, lead, m1, y1, Y1, m2, y2, Y2] = a;
      // "2024 and 2025" are two periods to compare; "between 2024 and 2025" and "2024 to 2025" are one
      if (/\band\b/.test(a[0]) && !/between/.test(lead || '')) return false;
      const start = point(m1, y1, Y1, y2), end = point(m2, y2, Y2);
      push(Math.min(start[0], end[0]), Math.max(start[1], end[1]), offset(a));
    });
    take(`\\bsince ${POINT}\\b`, (...a) => push(point(a[1], a[2], a[3])[0], LAST, offset(a)));
    take('\\b(?:q([1-4])|(first|second|third|fourth) quarter(?: of)?)\\s*(20\\d\\d)', (...a) => {
      const q = a[1] ? +a[1] - 1 : ['first', 'second', 'third', 'fourth'].indexOf(a[2]);
      push(index(+a[3], q * 3), index(+a[3], q * 3 + 2), offset(a));
    });
    take('\\b(?:h([12])|(first|second) half(?: of)?)\\s*(20\\d\\d)', (...a) => {
      const half = a[1] ? +a[1] - 1 : a[2] === 'first' ? 0 : 1;
      push(index(+a[3], half * 6), index(+a[3], half * 6 + 5), offset(a));
    });
    take('\\b(?:last|past|latest|previous) (\\d+|two|three|four|five|six|nine|twelve) (months?|years?)\\b', (...a) => {
      const n = (COUNT[a[1]] || +a[1]) * (a[2].startsWith('y') ? 12 : 1);
      push(LAST - n + 1, LAST, offset(a));
    });
    take('\\b(last|previous) year\\b', (...a) => { const y = +months[LAST].slice(0, 4) - 1; push(index(y, 0), index(y, 11), offset(a)); });
    take('\\b(this year|year to date|so far this year)\\b', (...a) => push(index(+months[LAST].slice(0, 4), 0), LAST, offset(a)));
    take('\\b(ever|all[- ]time|on record|full history|whole (period|history))\\b', (...a) => push(0, LAST, offset(a)));
    take(`\\b(${MONTH})\\s*(20\\d\\d)\\b`, (...a) => { const [i] = point(a[2], a[3]); push(i, i, offset(a)); });
    // "may" and "march" are ordinary words too, so a month alone needs a word such as "in" before it
    take(`\\b(in|for|during|and|of|with|to|about|than) ${MONTH}\\b`, (...a) => { const [i] = point(a[2]); push(i, i, offset(a)); });
    take('\\b(20\\d\\d|19\\d\\d)\\b', (...a) => push(index(+a[1], 0), index(+a[1], 11), offset(a)));
    let latest = false;
    take('\\b(latest|most recent|last|this|current) month\\b|\\b(latest|currently|current|right now|now|today)\\b', () => { latest = true; });
    if (latest && !found.length) found.push({ latest: true, where: 0 });
    return { found: found.sort((a, b) => a.where - b.where), rest, outside };
  }

  // --- Reading the question -------------------------------------------------
  const TERMINALS = Object.keys(terminals.monthly).map(t => {
    const words = t.toLowerCase().replace(/[()]/g, '').split(/\s*\/\s*/);
    const plain = t.toLowerCase().replace(/\s*\(.*\)|\s*\/.*/g, '');
    const alias = { 'Odudu (Amenam Blend)': ['amenam'], 'Ugo Ocha (Jones Creek)': ['jones creek'], 'Tulja-Okwuibome': ['tulja okwuibome', 'tulja', 'okwuibome'],
      'Sea Eagle (EA)': ['sea eagle'], 'Anyala Madu (CJ Blend)': ['anyala', 'cj blend'], 'Qua Iboe': ['qua ibo', 'quaiboe'] }[t] || [];
    return [t, [plain, ...words, ...alias].sort((a, b) => b.length - a.length)];
  });

  function read(question) {
    const clean = question.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!.,;:"“”]+(?=\s|$)/g, ' ').replace(/'s\b/g, '').replace(/\s+/g, ' ').trim();
    const missing = MISSING.find(([re]) => re.test(clean));
    const time = readPeriods(clean);
    let rest = time.rest;
    const intents = new Set(Object.keys(INTENT).filter(k => INTENT[k].test(rest)));
    const allTerminals = /\bterminals?\b/.test(rest);
    const places = [];
    for (const [t, words] of TERMINALS) for (const w of words) {
      const re = new RegExp(`\\b${w.replace(/[-/]/g, '[-/ ]?')}\\b${w === 'bonny' ? '(?! light)' : ''}`);
      if (re.test(rest)) { places.push([rest.search(re), t]); rest = rest.replace(re, ' '); break; }
    }
    const measures = [];
    let left = rest;
    for (const [k, re] of MEASURES) {
      const m = re.exec(left);
      if (m) { measures.push([m.index, k, m[0].trim()]); left = left.replace(re, m => ' '.repeat(m.length)); }
    }
    // In "how much crude was exported", crude only says what was exported
    const bare = words => /^(crude ?|oil ?|natural gas|gas)+$/.test(words), others = k => measures.some(m => m[1] !== k && !/^(gas|crude)$/.test(m[1])
      && (k === 'gas' ? series[m[1]].unit === 'mmscfd' || m[1] === 'flared_share' : ['exports', 'imports', 'refinery', 'value'].includes(m[1])));
    const named = measures.filter(([, k, words]) => !(/^(gas|crude)$/.test(k) && bare(words) && others(k)));
    const spare = [...new Set(Object.values(INTENT).reduce((t, re) => t.replace(new RegExp(re, 'g'), ' '), left)
      .split(/[^a-z0-9']+/).filter(w => w.length > 1 && !FILLER.has(w) && !/^\d$/.test(w)))];
    const order = list => list.sort((a, b) => a[0] - b[0]).map(x => x[1]);
    return { clean, missing, periods: time.found, outside: time.outside, intents, allTerminals,
      places: order(places), measures: order(named), spare, followOn: /^(and|what about|how about|ok|so|then|same)\b/.test(clean) };
  }

  // --- Answers --------------------------------------------------------------
  const covers = `The figures here run from ${name(0)} to ${name(LAST)}.`;
  const say = (text, more = {}) => ({ text, notes: [], sources: [], ...more });
  const sourceIds = keys => [...new Set(keys.flatMap(k => series[k].sources))];

  function dataNotes(keys, ps) {
    const out = new Set(), hit = {};
    const unbalanced = keys.filter(k => ['exports', 'imports', 'refinery'].includes(k));
    if (unbalanced.length) {
      // The general caution and the flagged months say the same thing, so give them as one note
      const flagged = [...new Set(ps.flatMap(range))].filter(i => (notes[months[i]] || {}).exports).sort((a, b) => a - b).map(name);
      out.add(`Treat this as approximate: the crude figures don't fully add up in the source data${!flagged.length ? '' : `, with the largest gap${flagged.length > 1 ? 's' : ''} in ${flagged.length > 1 ? `${flagged.slice(0, -1).join(', ')} and ${flagged.at(-1)}` : flagged[0]}`}.`);
    }
    for (const k of keys) {
      if (unbalanced.includes(k)) continue;
      if (series[k].caveat) out.add(`${series[k].caveat}.`);
      for (const p of ps) for (const i of range(p)) {
        const text = (notes[months[i]] || {})[k];
        if (text) (hit[text] ||= new Set()).add(i);
      }
    }
    for (const [text, set] of Object.entries(hit)) {
      const list = [...set].sort((a, b) => a - b);
      out.add(`${text.replace('for this month ', '').replace('this month', 'some figures')} (${list.length > 4 ? `${list.length} months` : list.map(name).join(', ')}).`);
    }
    return [...out];
  }
  const isAverage = k => !['value', 'flared_share'].includes(k);
  const over = (k, f) => f.from === f.to ? `in ${name(f.from)}` : `${k === 'value' ? 'in total over' : isAverage(k) ? 'on average over' : 'over'} ${span(f.from, f.to)}`;
  const shortfall = (k, p, f) => f.cut ? [`${label(k)} ${was(k) === 'were' ? 'are' : 'is'} published only to ${name(series[k].values.findLastIndex(v => v != null))}, so later months are left out.`] : [];
  const notYet = (k, p) => say(`${label(k)} ${was(k) === 'were' ? 'have' : 'has'} not been published for ${span(p.from, p.to)}. The latest figure is for ${name(series[k].values.findLastIndex(v => v != null))}.`,
    { sources: sourceIds([k]), chart: CHART[k] });

  function valueAnswer(k, p) {
    const f = figure(k, p), unit = series[k].unit;
    if (!f) return notYet(k, p);
    const before = earlier(f), then = before && figure(k, before);
    const text = [`${label(k)} ${was(k)} ${amount(f.v, unit)} ${over(k, f)}.`];
    if (then && !then.cut) {
      const m = moved(f.v, then.v, unit);
      const it = was(k) === 'were' ? 'They' : 'It';
      text.push(m.by ? `${it} ${m.word} ${m.by} from ${span(before.from, before.to)} (${amount(then.v, unit)}).` : `That is unchanged from ${span(before.from, before.to)}.`);
      if (f.from === f.to && f.from >= 12) {
        const y = moved(f.v, at(k, f.from - 12), unit);
        text.push(y.by ? `Against a year earlier, ${it.toLowerCase()} ${y.word} ${y.by}.` : 'There is no change from a year earlier.');
      }
    }
    return say(text.join(' '), { notes: [...shortfall(k, p, f), ...dataNotes([k], [f])], sources: sourceIds([k]), chart: CHART[k] });
  }

  function compareAnswer(k, ps) {
    const unit = series[k].unit, fs = ps.map(p => figure(k, p));
    if (fs.some(f => !f)) return notYet(k, ps[fs.findIndex(f => !f)]);
    const order = fs.map((f, i) => [f, ps[i]]).sort((a, b) => a[0].from - b[0].from), [a] = order[0], [b] = order.at(-1);
    const m = moved(b.v, a.v, unit);
    const extra = k === 'value' && a.months !== b.months ? [`These periods have different lengths (${a.months} and ${b.months} months), so the totals are not like for like.`] : [];
    return say(`${label(k)} ${m.word}${m.by ? ` ${m.by}` : ''}, from ${amount(a.v, unit)} in ${span(a.from, a.to)} to ${amount(b.v, unit)} in ${span(b.from, b.to)}.`, {
      table: order.length > 2 ? { head: ['Period', `${series[k].label} in ${unit}`], rows: order.map(([f]) => [span(f.from, f.to), amount(f.v, unit)]) } : null,
      notes: [...extra, ...order.flatMap(([f, p]) => shortfall(k, p, f)).slice(0, 1), ...dataNotes([k], fs)], sources: sourceIds([k]), chart: CHART[k] });
  }

  function sideBySide(keys, p) {
    const rows = keys.map(k => [k, figure(k, p)]);
    const more = { notes: [...rows.flatMap(([k, f]) => f ? shortfall(k, p, f) : []).slice(0, 1), ...dataNotes(keys, [p])], sources: sourceIds(keys), chart: CHART[keys[0]] };
    // The months the figures really cover, when every measure stops at the same one
    const ends = rows.map(([, f]) => f?.to), when = span(p.from, ends[0] != null && ends.every(e => e === ends[0]) ? ends[0] : p.to), single = /^(\w+ )?\d{4}$/.test(when);

    // Two measures in the same unit: lead with the smaller as a share of the larger
    if (rows.length === 2 && rows.every(([k, f]) => f?.v && series[k].unit !== '%') && series[keys[0]].unit === series[keys[1]].unit) {
      const [[small, x], [large, y]] = [...rows].sort((m, n) => m[1].v - n[1].v), unit = series[small].unit;
      const share = (m, n) => { const v = 100 * m.v / n.v; return `${number(v, v < 10 ? 1 : 0)}%`; };
      const now = share(x, y), before = x.cut || y.cut ? null : earlier(p), then = before && [figure(small, before), figure(large, before)];
      const last = then && then.every(f => f?.v && !f.cut) ? share(...then) : null;
      return say(`${label(small)} equalled ${now} of ${lower(label(large))} ${single ? 'in' : 'over'} ${when}: ${amount(x.v, unit)} against ${amount(y.v, unit)}${p.from === p.to ? '' : ', on average'}.`
        + (!last ? '' : last === now ? ` The share was the same in ${span(before.from, before.to)}.` : ` That is ${parseFloat(now) > parseFloat(last) ? 'up' : 'down'} from ${last} in ${span(before.from, before.to)}.`), more);
    }
    const parts = rows.map(([k, f]) => f ? `${lower(label(k))} ${was(k)} ${amount(f.v, series[k].unit)}` : `${lower(label(k))} ${was(k) === 'were' ? 'are' : 'is'} not published yet`);
    return say(`${single ? 'In' : 'Over'} ${when}, ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`, more);
  }

  function extremeAnswer(k, p, low) {
    const list = range(p).filter(i => at(k, i) != null).sort((a, b) => low ? at(k, a) - at(k, b) : at(k, b) - at(k, a)), unit = series[k].unit;
    if (!list.length) return notYet(k, p);
    const [first] = list, ties = list.filter(i => at(k, i) === at(k, first));
    const text = ties.length > 1 ? `${label(k)} ${was(k)} at ${was(k) === 'were' ? 'their' : 'its'} ${low ? 'lowest' : 'highest'}, ${amount(at(k, first), unit)}, in ${ties.length} months of ${span(p.from, p.to)}.`
      : `${label(k)} ${was(k)} ${low ? 'lowest' : 'highest'} in ${name(first)}, at ${amount(at(k, first), unit)}. That is out of ${list.length} months, ${span(Math.min(...list), Math.max(...list))}.`;
    return say(text, { table: ties.length > 1 ? null : { head: [low ? 'Lowest months' : 'Highest months', series[k].label], rows: list.slice(0, 5).map(i => [name(i), amount(at(k, i), unit)]) },
      notes: dataNotes([k], list.slice(0, 5).map(i => ({ from: i, to: i }))), sources: sourceIds([k]), chart: CHART[k] });
  }

  function jumpAnswer(k, p, falling, rising) {
    const steps = range(p).filter(i => i > 0 && at(k, i) != null && at(k, i - 1) != null).map(i => [i, at(k, i) - at(k, i - 1)]);
    const pool = steps.filter(([, d]) => falling ? d < 0 : rising ? d > 0 : d).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    if (!pool.length) return say(`${label(k)} had no month like that in ${span(p.from, p.to)}.`, { sources: sourceIds([k]), chart: CHART[k] });
    const [i, d] = pool[0], unit = series[k].unit, size = x => unit === '%' ? `${number(Math.abs(x), 1)} points` : amount(Math.abs(x), unit);
    return say(`The biggest monthly ${falling ? 'fall' : rising ? 'rise' : 'change'} in ${lower(label(k))} was in ${name(i)}, when ${was(k) === 'were' ? 'they' : 'it'} ${d < 0 ? 'fell' : 'rose'} by ${size(d)}, from ${amount(at(k, i - 1), unit)} to ${amount(at(k, i), unit)}.`, {
      table: { head: ['Month', 'Change from month before'], rows: pool.slice(0, 5).map(([j, x]) => [name(j), `${x < 0 ? '−' : '+'}${size(x)}`]) },
      notes: dataNotes([k], pool.slice(0, 5).map(([j]) => ({ from: j, to: j }))), sources: sourceIds([k]), chart: CHART[k] });
  }

  function yearlyAnswer(k, p) {
    const years = [...new Set(range(p).map(i => months[i].slice(0, 4)))], unit = series[k].unit;
    const rows = years.map(y => [y, figure(k, { from: Math.max(p.from, months.findIndex(m => m.startsWith(y))), to: Math.min(p.to, months.findLastIndex(m => m.startsWith(y))) })]).filter(r => r[1]);
    if (rows.length < 2) return valueAnswer(k, p);
    const a = rows[0][1], b = rows.at(-1)[1], part = rows.filter(([, f]) => f.months < 12);
    return say(`${label(k)} went from ${amount(a.v, unit)} in ${rows[0][0]} to ${amount(b.v, unit)} in ${rows.at(-1)[0]}.`, {
      table: { head: ['Year', `${series[k].label}${isAverage(k) ? ', average' : k === 'value' ? ', total' : ''}`], rows: rows.map(([y, f]) => [f.months < 12 ? `${y} (${f.months} months)` : y, amount(f.v, unit)]) },
      notes: [...(k === 'value' && part.length ? ['A year with fewer than 12 months is not comparable with a full one.'] : []), ...dataNotes([k], [p])], sources: sourceIds([k]), chart: CHART[k] });
  }

  function bestYear(k, p, low) {
    const a = yearlyAnswer(k, p), f = y => figure(k, { from: Math.max(p.from, months.findIndex(m => m.startsWith(y))), to: Math.min(p.to, months.findLastIndex(m => m.startsWith(y))) });
    const years = [...new Set(range(p).map(i => months[i].slice(0, 4)))].map(y => [y, f(y)]).filter(r => r[1]).sort((x, y) => low ? x[1].v - y[1].v : y[1].v - x[1].v);
    const [y, best] = years[0];
    a.text = `${label(k)} ${was(k)} ${low ? 'lowest' : 'highest'} in ${y}, at ${amount(best.v, series[k].unit)}${isAverage(k) ? ' on average' : ''}${best.months < 12 ? `, counting only its ${best.months} published months` : ''}.`;
    return a;
  }

  function monthlyAnswer(k, p) {
    const list = range(p).slice(-24), unit = series[k].unit;
    return say(`${label(k)} by month, ${span(list[0], list.at(-1))}${list.length < p.to - p.from + 1 ? ' (the last 24 months)' : ''}.`, {
      table: { head: ['Month', series[k].label], rows: list.reverse().map(i => [name(i), at(k, i) == null ? 'Not published' : amount(at(k, i), unit)]) },
      notes: dataNotes([k], [{ from: list.at(-1), to: list[0] }]), sources: sourceIds([k]), chart: CHART[k] });
  }

  // Terminals
  const T = { sources: [terminals.source], chart: 'terminals' };
  const INCLUDES = 'Terminal figures include crude oil and condensate.';

  function topTerminals(p, low) {
    const all = ranked(p).filter(r => r[1] > 0), sum = all.reduce((t, r) => t + r[1], 0), share = v => `${number(100 * v / sum, 1)}%`;
    const list = low ? [...all].reverse().slice(0, 5) : all.slice(0, 8), five = all.slice(0, 5).reduce((t, r) => t + r[1], 0);
    return say(low ? `${list[0][0]} produced the least of the ${all.length} terminals with output in ${span(p.from, p.to)}, averaging ${amount(list[0][1], 'kbd')}.`
      : `${list[0][0]} produced the most in ${span(p.from, p.to)}, averaging ${amount(list[0][1], 'kbd')}, or ${share(list[0][1])} of the total. The top five of ${all.length} terminals made up ${share(five)}.`,
    { table: { head: ['Terminal', 'Output in kbd', 'Share'], rows: list.map(([t, v]) => [t, number(v, 1), share(v)]) }, notes: [INCLUDES], ...T });
  }

  function countTerminals(p) {
    const all = ranked(p), n = all.filter(r => r[1] > 0).length;
    return say(`${n} terminals produced oil in ${span(p.from, p.to)}, of ${all.length} with any output since ${name(0)}.`, { notes: [INCLUDES], ...T });
  }

  function terminalAnswer(t, p) {
    const v = terminalFigure(t, p), all = ranked(p), sum = all.reduce((n, r) => n + r[1], 0), rank = all.findIndex(r => r[0] === t) + 1;
    if (!v) {
      const last = terminals.monthly[t].findLastIndex(x => x > 0);
      return say(`${t} reported no production in ${span(p.from, p.to)}. Its last month with output was ${name(last)}.`, { notes: [INCLUDES], ...T });
    }
    const before = earlier(p), then = before && terminalFigure(t, before), m = before && moved(v, then, 'kbd');
    return say(`${t} produced ${amount(v, 'kbd')}${p.from === p.to ? ' in' : ' on average over'} ${span(p.from, p.to)}. That is ${number(100 * v / sum, 1)}% of the national total, ranking ${rank} of ${all.filter(r => r[1] > 0).length}.`
      + (before ? m.by ? ` It ${m.word} ${m.by} from ${span(before.from, before.to)} (${amount(then, 'kbd')}).` : ` That is unchanged from ${span(before.from, before.to)}.` : ''),
    { notes: [INCLUDES], ...T });
  }

  function terminalExtreme(t, p, low) {
    const v = terminals.monthly[t], list = range(p).sort((a, b) => low ? v[a] - v[b] : v[b] - v[a]);
    return say(`${t} was ${low ? 'lowest' : 'highest'} in ${name(list[0])}, at ${amount(v[list[0]], 'kbd')}. That is out of ${list.length} months, ${span(p.from, p.to)}.`,
      { table: { head: [low ? 'Lowest months' : 'Highest months', 'Output in kbd'], rows: list.slice(0, 5).map(i => [name(i), number(v[i], 1)]) }, notes: [INCLUDES], ...T });
  }

  function terminalsCompared(names, ps) {
    const signed = d => `${d < -.05 ? '−' : d > .05 ? '+' : ''}${number(Math.abs(d), 1)}`;
    if (ps.length > 1) {
      const [a, b] = [...ps].sort((x, y) => x.from - y.from), rows = names.map(t => [t, terminalFigure(t, a), terminalFigure(t, b)]), m = moved(rows[0][2], rows[0][1], 'kbd');
      return say(`${rows[0][0]} ${m.word}${m.by ? ` ${m.by}` : ''}, from ${amount(rows[0][1], 'kbd')} in ${span(a.from, a.to)} to ${amount(rows[0][2], 'kbd')} in ${span(b.from, b.to)}.`,
        { table: names.length > 1 ? { head: ['Terminal', span(a.from, a.to), span(b.from, b.to), 'Change'], rows: rows.map(([t, x, y]) => [t, number(x, 1), number(y, 1), signed(y - x)]) } : null, notes: [INCLUDES], ...T });
    }
    const rows = names.map(t => [t, terminalFigure(t, ps[0])]).sort((a, b) => b[1] - a[1]);
    return say(`${rows[0][0]} produced more than ${rows[1][0]} in ${span(ps[0].from, ps[0].to)}: ${amount(rows[0][1], 'kbd')} against ${amount(rows[1][1], 'kbd')}.`,
      { table: rows.length > 2 ? { head: ['Terminal', 'Output in kbd'], rows: rows.map(([t, v]) => [t, number(v, 1)]) } : null, notes: [INCLUDES], ...T });
  }

  // Which terminals account for a change in production
  function driversAnswer(p, base, only) {
    const before = base || earlier(p);
    if (!before) return say(`There is no earlier period in the data to compare ${span(p.from, p.to)} with. ${covers}`, T);
    const now = figure('liquids', p).v, then = figure('liquids', before).v, diff = now - then;
    const list = Object.keys(terminals.monthly).map(t => { const b = terminalFigure(t, p), a = terminalFigure(t, before); return [t, a, b, b - a]; }).sort((a, b) => Math.abs(b[3]) - Math.abs(a[3]));
    const wanted = only || (diff < 0 ? -1 : 1), same = list.filter(r => r[3] * wanted > .05), sign = d => `${d < 0 ? '−' : '+'}${number(Math.abs(d), 1)}`;
    const names = same.slice(0, 3).map(r => `${r[0]} (${sign(r[3])})`);
    const lead = Math.abs(diff) < .5 ? `Production of crude and condensate barely moved: ${amount(now, 'kbd')} in ${span(p.from, p.to)}, against ${amount(then, 'kbd')} in ${span(before.from, before.to)}.`
      : `Production of crude and condensate ${diff < 0 ? 'fell' : 'rose'} ${amount(Math.abs(diff), 'kbd')}, from ${amount(then, 'kbd')} in ${span(before.from, before.to)} to ${amount(now, 'kbd')} in ${span(p.from, p.to)}.`;
    return say(`${lead}${names.length ? ` The terminals that ${wanted < 0 ? 'fell' : 'rose'} most were ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} kbd.` : ''}`, {
      table: { head: ['Terminal', 'Before', 'After', 'Change'], rows: list.filter(r => Math.abs(r[3]) > .05).slice(0, 7).map(r => [r[0], number(r[1], 1), number(r[2], 1), sign(r[3])]) },
      notes: ['This shows where production changed. The data does not record causes, such as repairs or outages.'], ...T });
  }

  function whyAnswer(k, p, base) {
    if (['crude', 'liquids'].includes(k)) return driversAnswer(p, base);
    const before = base || earlier(p);
    if (k === 'value' && before) {
      const barrels = q => range(q).reduce((t, i) => t + at('exports', i) * days[i], 0);
      const price = q => 1e6 * figure('value', q).v / barrels(q), a = figure('value', before).v, b = figure('value', p).v;
      const v = moved(b, a, 'US$bn'), vol = moved(barrels(p), barrels(before), ''), pr = moved(price(p), price(before), 'US$/bbl');
      return say(`Export value ${v.word} ${v.by}, from ${amount(a, 'US$bn')} in ${span(before.from, before.to)} to ${amount(b, 'US$bn')} in ${span(p.from, p.to)}. The number of barrels exported ${vol.word} ${vol.by}, and the average price per barrel ${pr.word} ${pr.by}.`,
        { notes: dataNotes(['value'], [p]), sources: sourceIds(['value']), chart: 'earnings' });
    }
    const a = base ? compareAnswer(k, [base, p]) : valueAnswer(k, p);
    a.notes.unshift('The data shows how much this changed, but not why.');
    return a;
  }

  // Everything else
  function defineAnswer(q) {
    const words = ` ${q.clean.replace(/-/g, ' ')} `, { units, terms } = window.DOCS;
    const hits = [...terms.map(([t, unit, text]) => [t, text, unit]), ...units.flatMap(([u, full, text, eg]) => [[u, `${full}. ${text} ${eg}.`, ''], [full, `Written as ${u}. ${text} ${eg}.`, '']])]
      .filter(([t]) => words.includes(` ${t.toLowerCase().replace(/-/g, ' ')} `) || words.includes(` ${t.toLowerCase().replace(/ price$/, '')} `)).sort((a, b) => b[0].length - a[0].length);
    return hits.length ? say(`${hits[0][0]}: ${hits[0][1]}${hits[0][2] ? ` Measured in ${hits[0][2]}.` : ''}`, { page: 'docs', memory: null }) : null;
  }

  function newsAnswer(q) {
    const topics = [...new Set(news.map(x => x.topic))], wanted = { refinery: 'Refining', imports: 'Refining', price: 'Prices', crude: 'Production', liquids: 'Production' };
    const topic = q.measures.map(k => wanted[k] || (series[k].unit === 'mmscfd' || k === 'flared_share' ? 'Gas' : null)).find(t => topics.includes(t)) || topics.find(t => q.clean.includes(t.toLowerCase()));
    const list = news.filter(x => !topic || x.topic === topic).slice(0, 5);
    return say(topic ? `Saved headlines about ${topic.toLowerCase()}:` : 'The latest saved headlines:', { links: list.map(x => ({ title: x.title, url: x.url, by: `${x.publisher}, ${+x.date.slice(8)} ${NAMES[+x.date.slice(5, 7) - 1]} ${x.date.slice(0, 4)}` })),
      notes: ['Articles use their own sources, so their figures can differ from the dashboard.'], page: 'news' });
  }

  const help = (lead = '') => say(`${lead}I can look up oil production, exports, prices, refining, gas and flaring, and production at each terminal. Ask for a figure, a comparison, a highest or lowest month, or what a term means. ${covers}`, { suggest: true });

  function answer(question, selected, last) {
    const q = read(question), has = k => q.intents.has(k);
    if (!q.clean) return help();
    if (has('define') || /^what (is|are) (an? )?[\w/$% -]+$/.test(q.clean) && !/^what (is|are) the\b/.test(q.clean) && !q.periods.length && !q.places.length && !q.allTerminals && !has('high') && !has('low')) {
      const found = defineAnswer(q);
      if (found) return found;
    }
    if (has('news')) return newsAnswer(q);
    if (has('forecast')) return say(`I can't forecast. I only look up published figures. ${covers}`, { suggest: true });
    if (q.missing) return say(`The dashboard has no data on ${q.missing[1]}.`, { suggest: true });
    if (q.outside && !q.periods.length) return say(`That period is outside the data. ${covers}`);

    // Fill gaps from the question before
    let { measures, places, allTerminals } = q, periods = q.periods, borrowed = false;
    const nothing = !measures.length && !places.length && !allTerminals;
    // Only when every word was understood: "what about ghana" is not a follow-on
    if (nothing && last && !q.spare.length && (q.followOn || q.periods.length || q.intents.size)) {
      ({ measures, places, allTerminals } = last);
      if (!q.intents.size) for (const k of last.intents) q.intents.add(k);
      borrowed = true;
    }
    if (last && !periods.length && (borrowed || q.followOn)) periods = last.periods;
    if (has('source')) {
      const ids = measures.length ? sourceIds(measures) : places.length || allTerminals ? [terminals.source] : Object.keys(sources);
      return say(ids.length === 1 ? `These figures come from ${sources[ids[0]].publisher}: ${sources[ids[0]].dataset}.` : 'The figures come from these publishers:',
        { table: ids.length > 1 ? { head: ['Publisher', 'Data'], rows: ids.map(i => [sources[i].publisher, sources[i].dataset]) } : null, page: 'docs' });
    }
    if (has('care')) return say('Treat these figures with care:', { table: { head: ['Issue', 'Months'], rows: [...docs.care.some.map(x => [x.issue, x.months]), ...docs.care.every.map(x => [x.issue, 'All'])] }, page: 'docs' });
    if (!measures.length && !places.length && !allTerminals) {
      if (/^(help|hi|hello|hey)\b|what can (you|i)/.test(q.clean)) return help();
      return help(q.spare.length ? `I couldn't find “${q.spare.slice(0, 3).join(' ')}” in the data. ` : 'I didn’t catch which figure you want. ');
    }

    const k = measures[0], oil = !measures.length || measures.some(m => ['crude', 'liquids', 'condensate'].includes(m));
    const latest = () => places.length || allTerminals || !k ? LAST : series[k].values.findLastIndex(v => v != null);
    const chosen = periods.map(p => p.latest ? { from: latest(), to: latest() } : p);
    // Highest, lowest and by-year questions look at every month unless a period is named
    const wide = (has('high') || has('low') || has('jump') || has('yearly')) && !(allTerminals && !places.length && !has('yearly'));
    const p = chosen[0] || (wide ? { from: 0, to: LAST } : { from: selected.from, to: selected.to });
    const two = chosen.length > 1, base = two ? [...chosen].sort((a, b) => a.from - b.from)[0] : null, end = two ? [...chosen].sort((a, b) => a.from - b.from).at(-1) : p;
    const falling = FALLING.test(q.clean), rising = RISING.test(q.clean);

    let out;
    if ((places.length || allTerminals) && !oil) {
      out = say(`Only production is split by terminal. ${label(k)} is a national figure.`, { suggest: true });
    } else if (places.length > 1) out = terminalsCompared(places, two ? chosen : [p]);
    else if (places.length) {
      out = two ? terminalsCompared(places, chosen) : has('high') || has('low') ? terminalExtreme(places[0], p, has('low')) : terminalAnswer(places[0], p);
      if (has('why')) out.notes.unshift('The data shows how much this changed, but not why.');
    } else if (allTerminals) {
      out = /how many terminals|number of terminals/.test(q.clean) ? countTerminals(p) : two || has('why') || has('jump') || has('change') ? driversAnswer(end, base, falling ? -1 : rising ? 1 : 0) : topTerminals(p, has('low') && !has('high'));
    } else if (has('why')) out = whyAnswer(k, end, base);
    else if (measures.length > 1 && !two) out = sideBySide(measures, p);
    else if (two) out = compareAnswer(k, chosen);
    else if ((has('low') || has('high')) && /\b(which|what) year\b/.test(q.clean)) out = bestYear(k, p, has('low'));
    else if (has('jump')) out = jumpAnswer(k, p, falling, rising);
    else if (has('yearly')) out = yearlyAnswer(k, p);
    else if (has('monthly') && !has('high') && !has('low')) out = monthlyAnswer(k, p);
    else if (has('low') || has('high')) out = extremeAnswer(k, p, has('low'));
    else out = valueAnswer(k, p);

    if (q.outside || chosen.some(c => c.clipped)) out.notes.unshift(`Part of that period is outside the data. ${covers}`);
    if (!chosen.length && !wide) out.notes.unshift('You didn’t name a period, so this uses the one selected on the dashboard.');
    if (two && measures.length > 1) out.notes.unshift(`Only ${lower(label(k))} is compared here. Ask about one measure at a time to compare two periods.`);
    if (q.spare.length) out.notes.unshift(`I didn’t understand “${q.spare.slice(0, 4).join(', ')}”, so this answer ignores it.`);
    out.memory = { measures, places, allTerminals, periods, intents: [...q.intents] };
    return out;
  }

  // The rest is for the search bar, so both read dates and work out figures the same way
  window.ASK = { answer, SUGGESTIONS, MISSING, TERMINALS, LAST, CHART, label, span, readPeriods, figure, terminalFigure, ranked };
})();
