// Mother Tongue: phonology. Every sound is a bundle of features; changes work on features, then look the
// result up again, so a change can only ever produce a real sound.
'use strict';
(function (G) {
  const MT = G.MT;

  const PLACES = ['lab', 'ldent', 'dent', 'alv', 'palv', 'pal', 'vel', 'uvu', 'glot'];
  const PLACE_NAME = { lab: 'bilabial', ldent: 'labiodental', dent: 'dental', alv: 'alveolar', palv: 'postalveolar', pal: 'palatal', vel: 'velar', uvu: 'uvular', glot: 'glottal' };
  const MANNERS = ['stop', 'aff', 'fric', 'nas', 'trill', 'tap', 'lat', 'approx'];
  const MANNER_NAME = { stop: 'stops', aff: 'affricates', fric: 'fricatives', nas: 'nasals', trill: 'trills', tap: 'taps', lat: 'laterals', approx: 'approximants' };
  const SONORITY = { stop: 0, aff: 0.5, fric: 1, nas: 2, lat: 3, trill: 3, tap: 3, approx: 4 };

  // [symbol, place, manner, voiced]
  const CONS = [
    ['p', 'lab', 'stop', 0], ['b', 'lab', 'stop', 1], ['t', 'alv', 'stop', 0], ['d', 'alv', 'stop', 1],
    ['c', 'pal', 'stop', 0], ['ɟ', 'pal', 'stop', 1], ['k', 'vel', 'stop', 0], ['g', 'vel', 'stop', 1],
    ['q', 'uvu', 'stop', 0], ['ɢ', 'uvu', 'stop', 1], ['ʔ', 'glot', 'stop', 0],
    ['ʦ', 'alv', 'aff', 0], ['ʣ', 'alv', 'aff', 1], ['ʧ', 'palv', 'aff', 0], ['ʤ', 'palv', 'aff', 1],
    ['ɸ', 'lab', 'fric', 0], ['β', 'lab', 'fric', 1], ['f', 'ldent', 'fric', 0], ['v', 'ldent', 'fric', 1],
    ['θ', 'dent', 'fric', 0], ['ð', 'dent', 'fric', 1], ['s', 'alv', 'fric', 0], ['z', 'alv', 'fric', 1],
    ['ʃ', 'palv', 'fric', 0], ['ʒ', 'palv', 'fric', 1], ['ç', 'pal', 'fric', 0], ['ʝ', 'pal', 'fric', 1],
    ['x', 'vel', 'fric', 0], ['ɣ', 'vel', 'fric', 1], ['χ', 'uvu', 'fric', 0], ['ʁ', 'uvu', 'fric', 1],
    ['h', 'glot', 'fric', 0], ['ɦ', 'glot', 'fric', 1],
    ['m', 'lab', 'nas', 1], ['n', 'alv', 'nas', 1], ['ɲ', 'pal', 'nas', 1], ['ŋ', 'vel', 'nas', 1], ['ɴ', 'uvu', 'nas', 1],
    ['r', 'alv', 'trill', 1], ['ʀ', 'uvu', 'trill', 1], ['ɾ', 'alv', 'tap', 1],
    ['l', 'alv', 'lat', 1], ['ʎ', 'pal', 'lat', 1], ['ɬ', 'alv', 'lat', 0],
    ['w', 'lab', 'approx', 1], ['ʋ', 'ldent', 'approx', 1], ['ɹ', 'alv', 'approx', 1], ['j', 'pal', 'approx', 1], ['ɰ', 'vel', 'approx', 1],
  ];
  // [symbol, height 0 close..3 open, backness 0 front..2 back, rounded]
  const VOWELS = [
    ['i', 0, 0, 0], ['y', 0, 0, 1], ['ɨ', 0, 1, 0], ['ʉ', 0, 1, 1], ['ɯ', 0, 2, 0], ['u', 0, 2, 1],
    ['e', 1, 0, 0], ['ø', 1, 0, 1], ['ə', 1, 1, 0], ['ɵ', 1, 1, 1], ['ɤ', 1, 2, 0], ['o', 1, 2, 1],
    ['ɛ', 2, 0, 0], ['œ', 2, 0, 1], ['ɜ', 2, 1, 0], ['ɞ', 2, 1, 1], ['ʌ', 2, 2, 0], ['ɔ', 2, 2, 1],
    ['æ', 3, 0, 0], ['ɶ', 3, 0, 1], ['a', 3, 1, 0], ['ɑ', 3, 2, 0], ['ɒ', 3, 2, 1],
  ];
  const NASAL = '̃', LONG = 'ː';
  const SECS = ['', 'ʰ', 'ʲ', 'ʷ'];

  const FEAT = new Map();       // symbol -> features
  const CKEY = new Map();       // place|manner|voice -> base symbol
  const VKEY = new Map();       // h|b|r -> base symbol
  const BASES = new Set();

  function secAllowed(base, sec) {
    if (!sec) return true;
    if (sec === 'ʰ') return !base.voice && (base.manner === 'stop' || base.manner === 'aff') && base.place !== 'glot';
    if (sec === 'ʲ') return base.place !== 'pal' && base.place !== 'glot' && base.manner !== 'approx' && base.manner !== 'tap' && base.place !== 'palv';
    if (sec === 'ʷ') return (base.manner === 'stop' || base.manner === 'fric') && (base.place === 'vel' || base.place === 'uvu');
    return false;
  }

  for (const [sym, place, manner, voice] of CONS) {
    const base = { c: true, base: sym, place, pi: PLACES.indexOf(place), manner, voice, son: SONORITY[manner] };
    CKEY.set(place + '|' + manner + '|' + voice, sym);
    BASES.add(sym);
    for (const sec of SECS) {
      if (!secAllowed(base, sec)) continue;
      const f = Object.freeze(Object.assign({}, base, { sym: sym + sec, sec }));
      FEAT.set(f.sym, f);
    }
  }
  for (const [sym, h, b, r] of VOWELS) {
    VKEY.set(h + '|' + b + '|' + r, sym);
    BASES.add(sym);
    for (const nas of [0, 1]) for (const long of [0, 1]) {
      const s = sym + (nas ? NASAL : '') + (long ? LONG : '');
      FEAT.set(s, Object.freeze({ c: false, sym: s, base: sym, h, b, r, nas, long, son: 5 }));
    }
  }

  const P = MT.P = {};
  P.PLACES = PLACES; P.MANNERS = MANNERS; P.PLACE_NAME = PLACE_NAME; P.MANNER_NAME = MANNER_NAME;
  P.NASAL = NASAL; P.LONG = LONG;
  P.f = sym => FEAT.get(sym);
  P.valid = sym => FEAT.has(sym);
  P.all = () => [...FEAT.keys()];

  // Build a symbol from features, or null if no such sound exists.
  P.make = f => {
    if (f.c) {
      const base = CKEY.get(f.place + '|' + f.manner + '|' + (f.voice ? 1 : 0));
      if (!base) return null;
      const s = base + (f.sec || '');
      return FEAT.has(s) ? s : null;
    }
    const base = VKEY.get(f.h + '|' + f.b + '|' + (f.r ? 1 : 0));
    if (!base) return null;
    return base + (f.nas ? NASAL : '') + (f.long ? LONG : '');
  };
  // Change some features of a sound.
  P.mod = (sym, changes) => {
    const f = FEAT.get(sym);
    if (!f) return null;
    return P.make(Object.assign({}, f, changes));
  };

  // Split a string into sounds. Accepts a few typing shortcuts: ':' for length, '~' for nasal, 'ɡ' for g.
  // bases that Unicode would decompose (ç) are put back together after normalizing
  const RECOMPOSE = [...BASES].filter(b => b.normalize('NFD') !== b).map(b => [new RegExp(b.normalize('NFD'), 'g'), b]);
  P.parse = str => {
    str = String(str).normalize('NFD');
    for (const [re, b] of RECOMPOSE) str = str.replace(re, b);
    str = str.replace(/ɡ/g, 'g').replace(/:/g, LONG).replace(/~/g, NASAL).replace(/[ˈˌ.'\s-]/g, '');
    // precomposed tilde vowels decompose under NFD, which is what we want
    const out = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (!BASES.has(ch)) return null;
      let s = ch; i++;
      const cf = FEAT.get(ch);
      if (cf.c) {
        if (i < str.length && 'ʰʲʷ'.includes(str[i]) && FEAT.has(s + str[i])) { s += str[i]; i++; }
      } else {
        if (i < str.length && str[i] === NASAL) { s += NASAL; i++; }
        if (i < str.length && str[i] === LONG) { s += LONG; i++; }
      }
      out.push(s);
    }
    return out;
  };
  P.str = word => word.join('');

  // Class predicates
  P.isV = s => { const f = FEAT.get(s); return !!f && !f.c; };
  P.isC = s => { const f = FEAT.get(s); return !!f && f.c; };
  P.hasVowel = w => w.some(P.isV);
  P.vowelCount = w => { let n = 0; for (const s of w) if (P.isV(s)) n++; return n; };

  // The vowel that carries stress, by the language's stress rule.
  P.stressPos = (word, rule) => {
    const vs = [];
    for (let i = 0; i < word.length; i++) if (P.isV(word[i])) vs.push(i);
    if (!vs.length) return -1;
    if (rule === 'final') return vs[vs.length - 1];
    if (rule === 'penult') return vs.length >= 2 ? vs[vs.length - 2] : vs[0];
    return vs[0];
  };
  P.STRESS_NAME = { initial: 'the first syllable', penult: 'the second-to-last syllable', final: 'the last syllable' };

  // Phonetic distance in [0, 1]
  const MD = {
    'stop|aff': 0.2, 'aff|fric': 0.2, 'stop|fric': 0.35, 'stop|nas': 0.5, 'nas|approx': 0.55, 'trill|tap': 0.1,
    'lat|trill': 0.25, 'lat|tap': 0.25, 'lat|approx': 0.3, 'trill|approx': 0.3, 'tap|approx': 0.3, 'fric|approx': 0.45,
    'aff|stop': 0.2, 'nas|lat': 0.45, 'fric|trill': 0.5,
  };
  const mannerDist = (a, b) => a === b ? 0 : (MD[a + '|' + b] ?? MD[b + '|' + a] ?? 0.65);
  const DCACHE = new Map();
  P.dist = (a, b) => {
    if (a === b) return 0;
    const key = a + '\u0001' + b;
    let d = DCACHE.get(key);
    if (d !== undefined) return d;
    const x = FEAT.get(a), y = FEAT.get(b);
    if (!x || !y) d = 1;
    else if (!x.c && !y.c) {
      d = Math.abs(x.h - y.h) / 3 * 0.45 + Math.abs(x.b - y.b) / 2 * 0.3 + (x.r !== y.r ? 0.15 : 0) + (x.nas !== y.nas ? 0.1 : 0) + (x.long !== y.long ? 0.07 : 0);
      d = Math.min(0.75, d);
    } else if (x.c && y.c) {
      d = Math.abs(x.pi - y.pi) / 8 * 0.45 + mannerDist(x.manner, y.manner) * 0.55 + (x.voice !== y.voice ? 0.12 : 0) + (x.sec !== y.sec ? 0.1 : 0);
      d = Math.min(1, d);
    } else {
      const c = x.c ? x : y, v = x.c ? y : x;
      d = 0.95;
      if (c.manner === 'approx') {
        if (c.place === 'pal' && v.h === 0 && v.b === 0) d = 0.35;
        else if (c.place === 'lab' && v.h === 0 && v.b === 2) d = 0.35;
        else d = 0.7;
      }
    }
    DCACHE.set(key, d);
    return d;
  };

  // Descriptions
  P.describe = sym => {
    const f = FEAT.get(sym);
    if (!f) return '?';
    if (f.c) {
      const sec = { 'ʰ': 'aspirated ', 'ʲ': 'palatalized ', 'ʷ': 'labialized ' }[f.sec] || '';
      const m = { stop: 'stop', aff: 'affricate', fric: 'fricative', nas: 'nasal', trill: 'trill', tap: 'tap', lat: 'lateral', approx: 'approximant' }[f.manner];
      const voice = (f.manner === 'stop' || f.manner === 'aff' || f.manner === 'fric' || f.manner === 'lat') ? (f.voice ? 'voiced ' : 'voiceless ') : '';
      return sec + voice + PLACE_NAME[f.place] + ' ' + m;
    }
    const h = ['close', 'close-mid', 'open-mid', 'open'][f.h], b = ['front', 'central', 'back'][f.b];
    return (f.long ? 'long ' : '') + (f.nas ? 'nasal ' : '') + h + ' ' + b + ' ' + (f.r ? 'rounded' : 'unrounded') + ' vowel';
  };

  // Romanization, used for language names and a friendlier reading
  const ROM = {
    p: 'p', b: 'b', t: 't', d: 'd', c: 'ky', 'ɟ': 'gy', k: 'k', g: 'g', q: 'q', 'ɢ': 'g', 'ʔ': '',
    'ʦ': 'ts', 'ʣ': 'dz', 'ʧ': 'ch', 'ʤ': 'j', 'ɸ': 'f', 'β': 'v', f: 'f', v: 'v', 'θ': 'th', 'ð': 'dh', s: 's', z: 'z',
    'ʃ': 'sh', 'ʒ': 'zh', 'ç': 'hy', 'ʝ': 'y', x: 'kh', 'ɣ': 'gh', 'χ': 'kh', 'ʁ': 'r', h: 'h', 'ɦ': 'h',
    m: 'm', n: 'n', 'ɲ': 'ny', 'ŋ': 'ng', 'ɴ': 'n', r: 'r', 'ʀ': 'r', 'ɾ': 'r', l: 'l', 'ʎ': 'ly', 'ɬ': 'hl',
    w: 'w', 'ʋ': 'v', 'ɹ': 'r', j: 'y', 'ɰ': 'w',
    i: 'i', y: 'u', 'ɨ': 'y', 'ʉ': 'u', 'ɯ': 'u', u: 'u', e: 'e', 'ø': 'o', 'ə': 'e', 'ɵ': 'o', 'ɤ': 'e', o: 'o',
    'ɛ': 'e', 'œ': 'o', 'ɜ': 'e', 'ɞ': 'o', 'ʌ': 'a', 'ɔ': 'o', 'æ': 'ae', 'ɶ': 'o', a: 'a', 'ɑ': 'a', 'ɒ': 'o',
  };
  P.romanize = word => {
    let s = '';
    for (const sym of word) {
      const f = FEAT.get(sym);
      if (!f) continue;
      let r = ROM[f.base] ?? '';
      if (f.c) { if (f.sec === 'ʰ') r += 'h'; else if (f.sec === 'ʷ') r += 'w'; else if (f.sec === 'ʲ') r += 'y'; }
      else { if (f.nas) r += 'n'; if (f.long && r.length === 1) r += r; }
      s += r;
    }
    return s;
  };
})(globalThis);
