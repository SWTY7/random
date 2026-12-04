// Mother Tongue: the meanings every language has a word for, and the proto-language that starts it all.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P;
  const LX = MT.LX = {};

  // [key, gloss, stability 1 (fragile) .. 5 (very stable), syllables hint, related meanings a word may drift to]
  const MEANINGS = [
    ['i', 'I', 5, 1, ['we']], ['you', 'you', 5, 1, []], ['we', 'we', 5, 1, ['i']], ['this', 'this', 4, 1, ['that']], ['that', 'that', 4, 1, ['this']],
    ['who', 'who', 5, 1, ['what']], ['what', 'what', 5, 1, ['who']], ['not', 'not', 4, 1, []], ['all', 'all', 3, 2, ['many']], ['many', 'many', 3, 2, ['all', 'big']],
    ['one', 'one', 5, 1, []], ['two', 'two', 5, 1, []], ['three', 'three', 5, 2, []], ['four', 'four', 5, 2, []], ['five', 'five', 4, 2, ['hand']],
    ['big', 'big', 3, 2, ['long', 'many']], ['long', 'long', 3, 2, ['big']], ['small', 'small', 2, 2, ['child']], ['new', 'new', 3, 2, ['young']], ['old', 'old', 3, 2, []],
    ['good', 'good', 2, 2, ['new']], ['bad', 'bad', 1, 2, ['rotten']], ['rotten', 'rotten', 2, 2, ['bad', 'smell']], ['red', 'red', 3, 2, ['blood']], ['green', 'green', 2, 2, ['grass', 'yellow']],
    ['yellow', 'yellow', 2, 2, ['green']], ['white', 'white', 3, 2, ['bright']], ['black', 'black', 3, 2, ['night']], ['bright', 'bright', 2, 2, ['white', 'sun']], ['cold', 'cold', 3, 2, ['ice', 'winter']],
    ['warm', 'warm', 3, 2, ['fire', 'summer']], ['full', 'full', 3, 2, []], ['dry', 'dry', 2, 2, []], ['wet', 'wet', 2, 2, ['water']], ['sharp', 'sharp', 2, 2, ['knife']],
    ['person', 'person', 3, 2, ['man']], ['man', 'man', 3, 2, ['person', 'husband']], ['woman', 'woman', 3, 2, ['wife', 'mother']], ['child', 'child', 3, 2, ['small', 'son']], ['mother', 'mother', 4, 2, ['woman']],
    ['father', 'father', 4, 2, ['man']], ['son', 'son', 3, 2, ['child']], ['wife', 'wife', 2, 2, ['woman']], ['husband', 'husband', 2, 2, ['man']], ['name', 'name', 4, 2, ['word']],
    ['head', 'head', 3, 2, ['top']], ['hair', 'hair', 3, 2, ['feather']], ['eye', 'eye', 5, 1, ['see']], ['ear', 'ear', 4, 2, ['hear']], ['nose', 'nose', 4, 2, ['smell']],
    ['mouth', 'mouth', 3, 2, ['tongue']], ['tooth', 'tooth', 5, 1, ['bone']], ['tongue', 'tongue', 4, 2, ['mouth', 'word']], ['hand', 'hand', 3, 1, ['five']], ['foot', 'foot', 3, 1, ['knee']],
    ['knee', 'knee', 4, 2, ['foot']], ['heart', 'heart', 4, 2, ['belly']], ['belly', 'belly', 2, 2, ['heart']], ['blood', 'blood', 4, 2, ['red']], ['bone', 'bone', 4, 2, ['tooth']],
    ['skin', 'skin', 3, 2, ['bark']], ['feather', 'feather', 3, 2, ['hair', 'wing']], ['wing', 'wing', 3, 2, ['feather']], ['horn', 'horn', 4, 2, []], ['tail', 'tail', 3, 2, []],
    ['sun', 'sun', 4, 2, ['day', 'bright']], ['moon', 'moon', 4, 2, ['month', 'night']], ['month', 'month', 3, 2, ['moon']], ['star', 'star', 4, 2, []], ['day', 'day', 3, 2, ['sun']],
    ['night', 'night', 4, 2, ['black', 'moon']], ['water', 'water', 5, 2, ['rain', 'river']], ['rain', 'rain', 3, 2, ['water']], ['river', 'river', 2, 2, ['water']], ['sea', 'sea', 2, 2, ['lake']],
    ['lake', 'lake', 2, 2, ['sea']], ['stone', 'stone', 4, 2, ['mountain']], ['mountain', 'mountain', 3, 3, ['stone']], ['earth', 'earth', 3, 2, ['sand']], ['sand', 'sand', 2, 2, ['earth']],
    ['fire', 'fire', 4, 2, ['warm', 'burn']], ['smoke', 'smoke', 3, 2, ['cloud']], ['cloud', 'cloud', 2, 2, ['smoke']], ['wind', 'wind', 3, 2, []], ['ice', 'ice', 3, 2, ['cold']],
    ['summer', 'summer', 2, 3, ['warm', 'year']], ['winter', 'winter', 2, 3, ['cold', 'year']], ['year', 'year', 3, 2, ['winter', 'summer']], ['tree', 'tree', 3, 2, ['wood']], ['wood', 'wood', 2, 2, ['tree']],
    ['bark', 'bark', 2, 2, ['skin']], ['leaf', 'leaf', 3, 2, ['grass']], ['grass', 'grass', 2, 2, ['leaf', 'green']], ['seed', 'seed', 3, 2, ['fruit']], ['fruit', 'fruit', 2, 2, ['seed']],
    ['dog', 'dog', 3, 2, []], ['bird', 'bird', 3, 2, ['wing']], ['fish', 'fish', 4, 2, []], ['snake', 'snake', 3, 2, ['worm']], ['worm', 'worm', 2, 2, ['snake']],
    ['louse', 'louse', 4, 2, []], ['egg', 'egg', 4, 2, ['seed']], ['horse', 'horse', 2, 3, []], ['wolf', 'wolf', 2, 2, ['dog']], ['meat', 'meat', 3, 2, ['eat']],
    ['salt', 'salt', 2, 2, []], ['knife', 'knife', 2, 2, ['sharp']], ['house', 'house', 2, 2, []], ['road', 'road', 2, 2, ['go']], ['word', 'word', 2, 2, ['name', 'speak']],
    ['eat', 'eat', 4, 1, ['bite']], ['drink', 'drink', 4, 2, ['water']], ['bite', 'bite', 3, 2, ['eat']], ['see', 'see', 4, 1, ['know', 'eye']], ['hear', 'hear', 4, 2, ['know', 'ear']],
    ['know', 'know', 4, 2, ['see', 'hear']], ['sleep', 'sleep', 4, 2, ['lie']], ['lie', 'lie down', 3, 2, ['sleep']], ['die', 'die', 4, 1, ['kill']], ['kill', 'kill', 3, 2, ['die', 'hit']],
    ['hit', 'hit', 2, 2, ['kill']], ['walk', 'walk', 3, 2, ['go']], ['go', 'go', 3, 1, ['walk', 'road']], ['come', 'come', 4, 1, ['go']], ['give', 'give', 4, 1, ['take']],
    ['take', 'take', 3, 1, ['give']], ['speak', 'speak', 3, 2, ['word', 'tongue']], ['sing', 'sing', 2, 2, ['speak']], ['burn', 'burn', 3, 2, ['fire']], ['fly', 'fly', 3, 2, ['bird']],
    ['swim', 'swim', 3, 2, ['fish']], ['smell', 'smell', 2, 2, ['nose', 'rotten']], ['blow', 'blow', 2, 2, ['wind']], ['top', 'top', 2, 2, ['head']], ['live', 'live', 4, 2, []],
  ];
  LX.MEANINGS = MEANINGS.map(([key, gloss, stab, syl, rel]) => ({ key, gloss, stab, syl, rel }));
  LX.BY_KEY = new Map(LX.MEANINGS.map(m => [m.key, m]));
  // drop links to meanings not in the list, then make the drift links symmetric
  for (const m of LX.MEANINGS) m.rel = m.rel.filter(r => LX.BY_KEY.has(r) && r !== m.key);
  for (const m of LX.MEANINGS) for (const r of m.rel) { const o = LX.BY_KEY.get(r); if (o && !o.rel.includes(m.key)) o.rel.push(m.key); }
  // Swadesh-style replacement rate per 25-year step, by stability
  LX.REPLACE = [0, 0.0105, 0.0075, 0.005, 0.0033, 0.0018];

  // ---- the proto-language
  LX.makeProto = rng => {
    const cons = ['p', 't', 'k', 'm', 'n', 's', 'l', 'j', 'w'];
    if (rng.chance(0.65)) cons.push('b', 'd', 'g');
    if (rng.chance(0.35)) { cons.push('kʷ'); if (cons.includes('g')) cons.push('gʷ'); }
    if (rng.chance(0.2)) cons.push('pʰ', 'tʰ', 'kʰ');
    if (rng.chance(0.8)) cons.push('r');
    for (const [s, p] of [['h', 0.5], ['ŋ', 0.3], ['q', 0.15], ['x', 0.25], ['ʃ', 0.25], ['ʦ', 0.2], ['ʔ', 0.2], ['ɲ', 0.15], ['z', 0.1], ['f', 0.2]]) if (rng.chance(p)) cons.push(s);
    let vowels;
    const vr = rng.next();
    if (vr < 0.55) vowels = ['i', 'e', 'a', 'o', 'u'];
    else if (vr < 0.72) vowels = ['i', 'a', 'u'];
    else vowels = ['i', 'e', 'ɛ', 'a', 'ɔ', 'o', 'u'];
    if (rng.chance(0.25)) vowels.push('ə');
    const longV = rng.chance(0.4);
    const onsetP = rng.range(0.7, 0.95), codaP = rng.range(0.15, 0.5), clusterP = rng.range(0, 0.15);
    const codas = ['n', 'm', 'r', 'l', 's', 'k', 't', 'ŋ', 'h'].filter(c => cons.includes(c));
    const sonorants = ['r', 'l', 'w', 'j'].filter(c => cons.includes(c));
    // Zipf-ish weights so some sounds are commoner than others
    const cw = new Map(cons.map((c, i) => [c, 1 / (1 + 0.15 * i) * rng.range(0.6, 1.4)]));
    const vw = new Map(vowels.map((v, i) => [v, (v === 'a' ? 1.6 : v === 'ə' ? 0.5 : 1) * rng.range(0.7, 1.3)]));
    const stress = rng.chance(0.55) ? 'initial' : rng.chance(0.8) ? 'penult' : 'final';
    return { cons, vowels, longV, onsetP, codaP, clusterP, codas, sonorants, cw, vw, stress };
  };

  function syllable(ph, rng, first, last) {
    const s = [];
    if (rng.chance(first ? ph.onsetP : 0.97)) {
      if (ph.sonorants.length && rng.chance(ph.clusterP)) {
        const st = rng.pick(['p', 't', 'k', 'b', 'd', 'g'].filter(c => ph.cons.includes(c)));
        // stop + liquid onsets only
        const liq = ph.sonorants.filter(r => r === 'r' || (r === 'l' && st !== 't' && st !== 'd'));
        if (st && liq.length) s.push(st, rng.pick(liq));
        else s.push(rng.weighted([...ph.cw]));
      } else s.push(rng.weighted([...ph.cw]));
    }
    let v = rng.weighted([...ph.vw]);
    if (ph.longV && rng.chance(0.18)) v = P.mod(v, { long: 1 }) || v;
    s.push(v);
    if (ph.codas.length && rng.chance(last ? ph.codaP * 1.3 : ph.codaP * 0.6)) s.push(rng.pick(ph.codas));
    return s;
  }
  LX.makeWord = (ph, rng, nsyl) => {
    let w = [];
    for (let i = 0; i < nsyl; i++) w.push(...syllable(ph, rng, i === 0, i === nsyl - 1));
    // no identical consonant clusters across a syllable edge, no vowel hiatus
    const out = [];
    for (const s of w) {
      const prev = out[out.length - 1];
      if (prev !== undefined && prev === s) continue;
      if (prev !== undefined && P.isV(prev) && P.isV(s)) continue;
      out.push(s);
    }
    if (!P.hasVowel(out)) out.push(rng.pick(ph.vowels));
    return out;
  };
  LX.sylCount = (m, rng) => {
    const base = m.syl;
    const r = rng.next();
    return Math.max(1, Math.min(3, base + (r < 0.2 ? -1 : r > 0.8 ? 1 : 0)));
  };

  // A phonology view of a living language, for coining new words that sound like it.
  LX.phonologyOf = (forms, stress) => {
    const cw = new Map(), vw = new Map();
    let fin = 0, total = 0, init = 0;
    for (const w of forms) {
      total++;
      if (P.isC(w[w.length - 1])) fin++;
      if (P.isC(w[0])) init++;
      for (const s of w) {
        const m = P.isV(s) ? vw : cw;
        m.set(s, (m.get(s) || 0) + 1);
      }
    }
    const codas = [...cw.keys()].filter(c => { const f = P.f(c); return f.son >= 1 || f.manner === 'stop'; }).slice(0, 8);
    const cons = [...cw.keys()];
    return {
      cons, vowels: [...vw.keys()].filter(v => !P.f(v).long).concat(vw.size ? [] : ['a']), longV: false, onsetP: Math.max(0.5, init / Math.max(1, total)),
      codaP: Math.min(0.7, fin / Math.max(1, total)), clusterP: 0.03, codas,
      sonorants: ['r', 'l', 'w', 'j'].filter(c => cw.has(c)), cw: new Map([...cw].map(([k, v]) => [k, Math.sqrt(v)])),
      vw: vw.size ? new Map([...vw].map(([k, v]) => [k, Math.sqrt(v)])) : new Map([['a', 1]]), stress,
    };
  };

  // Language names come from the language's own word for "person" or "speak"
  LX.nameFrom = (word, suffixSeed) => {
    let r = P.romanize(word).replace(/[^a-z]/g, '');
    if (!r) r = 'ana';
    if (r.length > 7) r = r.slice(0, 6);
    r = r.replace(/(.)\1\1+/g, '$1$1');
    const suf = ['ic', 'ian', 'ish', 'ese', 'i', 'an', 'ite', 'ean'][suffixSeed % 8];
    let base = r;
    if (/[aeiouy]$/.test(base) && /^[aeiouy]/.test(suf)) base = base.slice(0, -1) || base;
    const name = base + suf;
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
})(globalThis);
