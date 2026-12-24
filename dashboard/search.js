// Finds what the reader typed in the search bar: measures, terminals, dates, cards,
// dictionary terms and headlines. This file only matches words. dashboard.js draws the results.
//
// window.SEARCH.find(text, items) returns
//   { words, periods, outside, missing, corrected, hits, loose }
// items are { kind, title, words, text }. A word in the title counts for most, then words
// (other names for the same thing), then text (a longer description).
// periods are the dates named, as { from, to } positions in months.
(() => {
  const { MISSING, TERMINALS, readPeriods, LAST } = window.ASK;

  // Other names people may type for a measure
  const NAMES_FOR = {
    crude: 'oil production output produced', exports: 'oil shipped sold abroad cargoes', refinery: 'refineries refining refined intake',
    value: 'export earnings income worth sales dollars', price: 'oil crude cost per barrel', imports: 'oil imported bought',
    gas: 'natural gas production produced', liquids: 'oil and condensate total production', condensate: 'light oil production',
    blended: 'condensate production', unblended: 'condensate production', gas_exports: 'lng nlng liquefied exported sold abroad',
    domestic: 'local gas sold in nigeria power stations', field_use: 'gas used reinjected fuel fields', flared: 'flaring flare burned burnt gas',
    flared_share: 'flaring flare burned rate percentage', shrinkage: 'gas lost', associated: 'gas from oil wells', nonassociated: 'non associated gas fields',
  };

  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const SKIP = new Set('a an the of in on at for from to by and or vs versus compare with is was were what how much many show me my find nigeria nigerian terminal terminals'.split(' '));
  const split = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9%$]+/).filter(Boolean);

  // Dates as people type them in a search: 2025-03, 03/2025, 12 March 2025, Q1 2025, "march" on its own
  function readDates(text) {
    const t = text.toLowerCase().replace(/[’‘']s\b/g, '').replace(/[?!,;"“”]/g, ' ')
      .replace(/\b(20\d\d)[-/](0?[1-9]|1[0-2])(?:[-/]\d{1,2})?\b/g, (_, y, m) => `${SHORT[m - 1]} ${y}`)
      .replace(/\b(?:\d{1,2}\/)?(0?[1-9]|1[0-2])\/(20\d\d)\b/g, (_, m, y) => `${SHORT[m - 1]} ${y}`)
      .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?(?: of)? (?=${MONTH}\\b)`, 'g'), '')
      .replace(new RegExp(`\\b(${MONTH}) \\d{1,2}(?:st|nd|rd|th)?(?= |$)`, 'g'), '$1')
      .replace(new RegExp(`\\b(${MONTH}) (and|&) (${MONTH}) (20\\d\\d)\\b`, 'g'), '$1 $4 and $3 $4') // "mar and apr 2025" share the year
      // The reader for questions wants "in" before a month that has no year
      .replace(new RegExp(`(^|\\s)(?<!(?:to|until|through|and|in|for|since|between|from|[-–])\\s*)(${MONTH})\\b(?!\\s*20\\d\\d)`, 'g'), '$1in $2')
      .replace(/\s+/g, ' ').trim();
    const { found, rest, outside } = readPeriods(t);
    return { periods: found.map(p => p.latest ? { from: LAST, to: LAST } : { from: p.from, to: p.to }), rest, outside: !!outside };
  }

  // How many letters differ, counting two swapped letters as one
  function distance(a, b) {
    const d = [...Array(a.length + 1)].map((_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }

  // Whole word 3, start of a word 2. "exports" also finds "export".
  const fits = (word, list) => Math.max(0, ...list.map(w => w === word || w === `${word}s` || `${w}s` === word ? 3 : w.startsWith(word) ? 2 : 0));

  function find(text, items) {
    const plain = split(text).join(' ');
    // A card's full title is never a date, even when it has a year in it
    const isTitle = items.some(x => x.kind === 'card' && split(x.title).join(' ') === plain);
    const { periods, rest, outside } = isTitle ? { periods: [], rest: text, outside: false } : readDates(text);
    const kept = split(rest).filter(w => !SKIP.has(w) && !/^\d+$/.test(w));
    const all = kept.length ? kept : split(rest).filter(w => /^terminals?$/.test(w)); // on its own, the word lists them all
    const index = items.map(item => ({ item, title: split(item.title), words: split(item.words || ''), text: split(item.text || '') }));

    // A word found nowhere is probably misspelt, so use the closest one
    const known = [...new Set(index.filter(x => !['news', 'term'].includes(x.item.kind)).flatMap(x => [...x.title, ...x.words]))].filter(w => w.length > 3);
    let corrected = false;
    const words = all.map(w => {
      if (w.length < 4 || index.some(x => fits(w, [...x.title, ...x.words, ...x.text]))) return w;
      const near = known.map(k => [distance(w, k), k]).filter(([d]) => d <= (w.length > 6 ? 2 : 1)).sort((a, b) => a[0] - b[0])[0];
      if (near) corrected = true;
      return near ? near[1] : w;
    });

    const scored = index.map(({ item, title, words: other, text: long }) => {
      const each = words.map(w => fits(w, title) * 4 || fits(w, other) * 2 || fits(w, long));
      const name = title.join(' '), phrases = isTitle ? [plain] : [plain, words.join(' ')];
      let score = each.reduce((a, b) => a + b, 0);
      if (score && phrases.includes(name)) score += 40;
      else if (score && phrases.some(p => p && name.startsWith(p))) score += 15;
      if (item.claim) score -= 20; // a finding comes after the charts it draws on
      return { item, score, met: each.filter(Boolean).length };
    }).filter(x => x.met);
    // Results that fit every word. If there are none, those that fit the most
    const most = Math.max(0, ...scored.map(x => x.met));
    const hits = scored.filter(x => x.met === most).sort((a, b) => b.score - a.score); // equal scores keep the order of items
    const missing = MISSING.find(([re]) => re.test(text.toLowerCase()));
    return { words, periods, outside, corrected: corrected ? words.join(' ') : '', missing: missing ? missing[1] : '',
      hits: hits.map(x => ({ ...x.item, score: x.score })), loose: most < words.length };
  }

  window.SEARCH = { find, NAMES_FOR, places: Object.fromEntries(TERMINALS) };
})();
