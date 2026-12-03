// Mother Tongue: sound changes. A change is a rule in the linguist's sense, "focus → output / left _ right",
// applied to every word at once. Generators look at a language's current sounds and build a concrete rule
// that will actually do something to it.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P;
  const R = MT.R = {};
  const F = P.f;

  // ---- predicates: (sym, word, index, ctx) -> bool. sym is undefined beyond the word edge.
  const isV = s => s !== undefined && !F(s).c;
  const isC = s => s !== undefined && F(s).c;
  const B = s => s === undefined;
  const CB = s => s === undefined || F(s).c;
  const OBS = { stop: 1, aff: 1, fric: 1 };
  const isObs = s => isC(s) && !!OBS[F(s).manner];
  const isStop = s => isC(s) && F(s).manner === 'stop';
  const isNas = s => isC(s) && F(s).manner === 'nas';
  const isSon = s => isC(s) && !OBS[F(s).manner];
  const isFrontHi = s => s !== undefined && (F(s).c ? F(s).base === 'j' : (F(s).b === 0 && F(s).h <= 1));
  const isFrontV = s => isV(s) && F(s).b === 0;
  const stressed = (s, w, i, x) => isV(s) && i === x.st;
  const unstressed = (s, w, i, x) => isV(s) && i !== x.st;
  R.pred = { isV, isC, B, CB, isObs, isStop, isNas, isSon, isFrontHi, isFrontV, stressed, unstressed };

  // ---- the engine
  function envOK(w, rule, before, after, x) {
    const L = rule.left, Rr = rule.right;
    for (let k = 0; k < L.length; k++) {
      const pos = before - k, pred = L[L.length - 1 - k];
      if (!pred(pos >= 0 ? w[pos] : undefined, w, pos, x)) return false;
    }
    for (let k = 0; k < Rr.length; k++) {
      const pos = after + k, pred = Rr[k];
      if (!pred(pos < w.length ? w[pos] : undefined, w, pos, x)) return false;
    }
    return true;
  }

  // Apply one rule to one word, simultaneously at every match. Returns the same array if nothing changed.
  R.apply = (w, rule, stress) => {
    if (!rule.focus) return w;
    const x = { st: P.stressPos(w, stress) };
    const n = rule.focus.length, out = [];
    let changed = false;
    if (n === 0) {
      for (let p = 0; p <= w.length; p++) {
        if (envOK(w, rule, p - 1, p, x)) {
          const r = rule.out([], w, p, x);
          if (r && r.length) { out.push(...r); changed = true; }
        }
        if (p < w.length) out.push(w[p]);
      }
    } else {
      let i = 0;
      while (i < w.length) {
        if (i + n <= w.length) {
          let ok = true;
          for (let k = 0; k < n && ok; k++) ok = rule.focus[k](w[i + k], w, i + k, x);
          if (ok && envOK(w, rule, i - 1, i + n, x)) {
            const r = rule.out(w.slice(i, i + n), w, i, x);
            if (r) {
              out.push(...r);
              if (r.length !== n || r.some((s, k) => s !== w[i + k])) changed = true;
              i += n;
              continue;
            }
          }
        }
        out.push(w[i]); i++;
      }
    }
    if (!changed || !out.length) return w;
    // A word never loses its last vowel: the change is blocked there, as real languages block it.
    if (!P.hasVowel(out)) return w;
    return out;
  };

  // ---- helpers to build rules
  const ENV = {
    any: { left: [], right: [], s: '' },
    VV: { left: [isV], right: [isV], s: 'V_V' },
    fin: { left: [], right: [B], s: '_#' },
    init: { left: [B], right: [], s: '#_' },
    preC: { left: [], right: [isC], s: '_C' },
    coda: { left: [], right: [CB], s: '_C, _#' },
    postV: { left: [isV], right: [], s: 'V_' },
    preV: { left: [], right: [isV], s: '_V' },
    preFront: { left: [], right: [isFrontHi], s: '_i, _e, _j' },
  };
  R.ENV = ENV;

  const invList = L => [...L.inv];
  // "p t k → b d g"; when many sounds all go to one place, "{f s v …} → ∅"
  R.notation = (from, to) => {
    if (from.length > 4 && to.every(t => t === to[0])) return '{' + from.join(' ') + '} → ' + to[0];
    return from.join(' ') + ' → ' + to.join(' ');
  };
  // A rule that maps each matching sound in the inventory to another sound.
  function mapRule(L, o) {
    const map = new Map();
    for (const s of invList(L)) {
      if (!o.select(F(s), s)) continue;
      const t = o.change(F(s), s);
      if (t === undefined || t === s) continue;
      if (t !== null && t !== '' && !P.valid(t)) continue;
      map.set(s, t);
    }
    if (!map.size) return null;
    const env = o.env || ENV.any;
    const from = [...map.keys()].sort(), to = from.map(s => map.get(s) || '∅');
    const focusPred = o.focusPred || (() => true);
    return {
      kind: o.kind, name: o.name,
      note: R.notation(from, to) + (env.s ? ' / ' + env.s : ''),
      focus: [(s, w, i, x) => map.has(s) && focusPred(s, w, i, x)],
      left: env.left, right: env.right,
      out: segs => { const t = map.get(segs[0]); return t ? [t] : []; },
      map, envKey: Object.keys(ENV).find(k => ENV[k] === env) || null, simple: !o.focusPred,
    };
  }
  const pickEnv = (rng, keys) => ENV[rng.pick(keys)];
  const mostCommonVowel = (L, filt) => {
    let best = null, bn = -1;
    for (const [s, n] of L.counts) if (isV(s) && (!filt || filt(F(s))) && n > bn) { best = s; bn = n; }
    return best;
  };

  // ---- generators. Each takes a language view {inv:Set, counts:Map, stress} and an RNG.
  const GEN = [];
  const gen = (kind, weight, make) => GEN.push({ kind, weight, make });

  // Consonants: lenition and fortition
  gen('voicing', 10, (L, rng) => mapRule(L, {
    kind: 'voicing', name: 'Intervocalic voicing', env: pickEnv(rng, ['VV', 'VV', 'postV']),
    select: f => f.c && OBS[f.manner] && !f.voice && f.place !== 'glot' && f.sec !== 'ʰ',
    change: f => P.make(Object.assign({}, f, { voice: 1 })),
  }));
  gen('spirant', 9, (L, rng) => {
    const labF = rng.chance(0.5);
    const voicedOnly = rng.chance(0.65);
    return mapRule(L, {
      kind: 'spirant', name: voicedOnly ? 'Lenition of voiced stops' : 'Lenition of stops', env: pickEnv(rng, ['VV', 'VV', 'postV', 'any']),
      select: f => f.c && f.manner === 'stop' && f.place !== 'glot' && (!voicedOnly || f.voice) && f.sec !== 'ʰ',
      change: f => P.make(Object.assign({}, f, { manner: 'fric', place: f.place === 'alv' ? 'dent' : f.place === 'lab' && labF ? 'ldent' : f.place })),
    });
  });
  gen('devoice', 8, (L, rng) => mapRule(L, {
    kind: 'devoice', name: 'Final devoicing', env: ENV.fin,
    select: f => f.c && OBS[f.manner] && f.voice && f.place !== 'glot',
    change: f => P.make(Object.assign({}, f, { voice: 0 })),
  }));
  gen('voiceassim', 5, (L, rng) => {
    const r = mapRule(L, {
      kind: 'voiceassim', name: 'Voicing assimilation', env: { left: [], right: [s => isObs(s) && !F(s).voice], s: '_[voiceless obstruent]' },
      select: f => f.c && OBS[f.manner] && f.voice && f.place !== 'glot',
      change: f => P.make(Object.assign({}, f, { voice: 0 })),
    });
    return r;
  });
  gen('grimm', 5, (L, rng) => {
    const labF = rng.chance(0.6);
    return mapRule(L, {
      kind: 'grimm', name: 'Spirantization of voiceless stops', env: pickEnv(rng, ['any', 'any', 'postV', 'coda']),
      select: f => f.c && f.manner === 'stop' && !f.voice && f.place !== 'glot' && f.place !== 'pal',
      change: f => P.make(Object.assign({}, f, { manner: 'fric', sec: f.sec === 'ʰ' ? '' : f.sec, place: f.place === 'alv' ? 'dent' : f.place === 'lab' && labF ? 'ldent' : f.place })),
    });
  });
  gen('aspirate', 3, (L, rng) => mapRule(L, {
    kind: 'aspirate', name: 'Aspiration', env: pickEnv(rng, ['init', 'preV', 'any']),
    select: f => f.c && f.manner === 'stop' && !f.voice && !f.sec && f.place !== 'glot',
    change: f => P.make(Object.assign({}, f, { sec: 'ʰ' })),
  }));
  gen('deasp', 6, (L, rng) => {
    const toFric = rng.chance(0.5);
    return mapRule(L, {
      kind: 'deasp', name: toFric ? 'Aspirates become fricatives' : 'Loss of aspiration',
      select: f => f.c && f.sec === 'ʰ',
      change: f => toFric ? P.make(Object.assign({}, f, { sec: '', manner: 'fric', place: f.place === 'lab' ? 'ldent' : f.place === 'alv' ? 'dent' : f.place })) : P.make(Object.assign({}, f, { sec: '' })),
    });
  });
  gen('affricate', 3, (L, rng) => mapRule(L, {
    kind: 'affricate', name: 'Affrication', env: pickEnv(rng, ['init', 'any', 'preV']),
    select: f => f.c && f.manner === 'stop' && f.place === 'alv' && !f.sec,
    change: f => P.make(Object.assign({}, f, { manner: 'aff' })),
  }));
  gen('deaffricate', 5, (L, rng) => mapRule(L, {
    kind: 'deaffricate', name: 'Deaffrication', env: pickEnv(rng, ['any', 'any', 'VV']),
    select: f => f.c && f.manner === 'aff',
    change: f => P.make(Object.assign({}, f, { manner: 'fric', sec: f.sec === 'ʰ' ? '' : f.sec })),
  }));
  gen('debuccal', 6, (L, rng) => {
    const cands = invList(L).filter(s => isC(s) && F(s).manner === 'fric' && !F(s).voice && F(s).place !== 'glot');
    if (!cands.length) return null;
    const t = rng.pick(cands);
    return mapRule(L, {
      kind: 'debuccal', name: 'Debuccalization', env: pickEnv(rng, ['any', 'coda', 'init', 'VV', 'preV']),
      select: (f, s) => s === t, change: () => 'h',
    });
  });
  gen('hloss', 6, (L, rng) => mapRule(L, {
    kind: 'hloss', name: 'Loss of laryngeals', env: pickEnv(rng, ['any', 'any', 'VV', 'coda', 'init']),
    select: f => f.c && f.place === 'glot',
    change: () => null,
  }));
  gen('rhotacism', 4, (L, rng) => {
    const z = L.inv.has('z') ? 'z' : L.inv.has('s') ? 's' : null;
    if (!z) return null;
    return mapRule(L, { kind: 'rhotacism', name: 'Rhotacism', env: ENV.VV, select: (f, s) => s === z, change: () => 'r' });
  });
  gen('lvoc', 3, (L, rng) => mapRule(L, {
    kind: 'lvoc', name: 'L-vocalization', env: ENV.coda,
    select: f => f.c && f.base === 'l', change: f => 'w',
  }));
  gen('wfort', 4, (L, rng) => {
    const which = rng.pick(['w', 'j']);
    if (!L.inv.has(which)) return null;
    return which === 'w'
      ? mapRule(L, { kind: 'wfort', name: 'Fortition of w', env: pickEnv(rng, ['any', 'init', 'preV']), select: (f, s) => s === 'w', change: () => rng.pick(['v', 'β', 'ʋ', 'gʷ']) })
      : mapRule(L, { kind: 'wfort', name: 'Fortition of j', env: pickEnv(rng, ['init', 'init', 'VV']), select: (f, s) => s === 'j', change: () => rng.pick(['ʤ', 'ʝ', 'ʒ']) });
  });
  gen('labiovelar', 5, (L, rng) => {
    const mode = rng.pick(['labial', 'plain', 'plain']);
    return mapRule(L, {
      kind: 'labiovelar', name: mode === 'labial' ? 'Labiovelars become labials' : 'Delabialization',
      env: mode === 'plain' ? pickEnv(rng, ['any', 'preFront', 'coda']) : ENV.any,
      select: f => f.c && f.sec === 'ʷ',
      change: f => mode === 'labial' ? P.make({ c: true, place: f.manner === 'fric' ? 'ldent' : 'lab', manner: f.manner, voice: f.voice, sec: '' }) : P.make(Object.assign({}, f, { sec: '' })),
    });
  });
  gen('palatal', 10, (L, rng) => {
    const mode = rng.pick(['velar', 'velar', 'dental', 'sibilant', 'secondary']);
    if (mode === 'velar') return mapRule(L, {
      kind: 'palatal', name: 'Palatalization of velars', env: ENV.preFront,
      select: f => f.c && f.place === 'vel' && (f.manner === 'stop' || f.manner === 'fric') && !f.sec,
      change: f => f.manner === 'stop' ? P.make({ c: true, place: 'palv', manner: 'aff', voice: f.voice, sec: '' }) : P.make({ c: true, place: 'pal', manner: 'fric', voice: f.voice, sec: '' }),
    });
    if (mode === 'dental') return mapRule(L, {
      kind: 'palatal', name: 'Assibilation', env: { left: [], right: [s => isFrontHi(s) && F(s).h === 0 || (isC(s) && F(s).base === 'j')], s: '_i, _j' },
      select: f => f.c && f.place === 'alv' && f.manner === 'stop' && !f.sec,
      change: f => P.make({ c: true, place: rng.chance(0.5) ? 'alv' : 'palv', manner: 'aff', voice: f.voice, sec: '' }),
    });
    if (mode === 'sibilant') return mapRule(L, {
      kind: 'palatal', name: 'Palatalization of sibilants', env: ENV.preFront,
      select: f => f.c && f.place === 'alv' && f.manner === 'fric' && !f.sec,
      change: f => P.make({ c: true, place: 'palv', manner: 'fric', voice: f.voice, sec: '' }),
    });
    return mapRule(L, {
      kind: 'palatal', name: 'Secondary palatalization', env: { left: [], right: [s => isV(s) && F(s).b === 0 && F(s).h === 0], s: '_i' },
      select: f => f.c && !f.sec && f.place !== 'pal' && f.place !== 'palv' && f.place !== 'glot' && f.manner !== 'approx' && f.manner !== 'tap',
      change: f => P.make(Object.assign({}, f, { sec: 'ʲ' })),
    });
  });
  gen('depal', 4, (L, rng) => mapRule(L, {
    kind: 'depal', name: 'Loss of palatalization',
    select: f => f.c && f.sec === 'ʲ',
    change: f => {
      if (f.manner === 'stop' && (f.place === 'alv' || f.place === 'vel')) return P.make({ c: true, place: 'palv', manner: 'aff', voice: f.voice, sec: '' });
      if (f.manner === 'nas') return 'ɲ';
      if (f.manner === 'lat') return 'ʎ';
      return P.make(Object.assign({}, f, { sec: '' }));
    },
  }));
  gen('yeismo', 3, (L, rng) => mapRule(L, {
    kind: 'yeismo', name: 'Delateralization', select: f => f.c && f.base === 'ʎ', change: () => 'j',
  }));
  gen('thfront', 4, (L, rng) => {
    const stop = rng.chance(0.5);
    return mapRule(L, {
      kind: 'thfront', name: stop ? 'Stopping of dental fricatives' : 'Th-fronting',
      select: f => f.c && f.place === 'dent' && f.manner === 'fric',
      change: f => stop ? P.make({ c: true, place: 'alv', manner: 'stop', voice: f.voice, sec: f.sec }) : P.make({ c: true, place: 'ldent', manner: 'fric', voice: f.voice, sec: '' }),
    });
  });
  gen('glottal', 4, (L, rng) => mapRule(L, {
    kind: 'glottal', name: 'Glottalization', env: pickEnv(rng, ['fin', 'coda']),
    select: f => f.c && f.manner === 'stop' && !f.voice && f.place !== 'glot' && !f.sec,
    change: () => 'ʔ',
  }));
  gen('uvular', 3, (L, rng) => {
    if (rng.chance(0.5)) return mapRule(L, { kind: 'uvular', name: 'Uvulars merge with velars', select: f => f.c && f.place === 'uvu' && f.manner !== 'trill', change: f => P.make(Object.assign({}, f, { place: 'vel' })) });
    return mapRule(L, { kind: 'uvular', name: 'Uvular r', select: f => f.c && f.base === 'r', change: () => rng.pick(['ʁ', 'ʀ']) });
  });
  gen('rtap', 3, (L, rng) => mapRule(L, { kind: 'rtap', name: 'Rhotic weakening', env: pickEnv(rng, ['VV', 'any']), select: f => f.c && f.base === 'r' && !f.sec, change: () => rng.pick(['ɾ', 'ɹ']) }));
  gen('finalC', 7, (L, rng) => {
    const cls = rng.pick(['stop', 'stop', 'nas', 'fric', 'all']);
    return mapRule(L, {
      kind: 'finalC', name: cls === 'all' ? 'Loss of final consonants' : 'Loss of final ' + P.MANNER_NAME[cls], env: ENV.fin,
      select: f => f.c && (cls === 'all' || f.manner === cls || (cls === 'stop' && f.manner === 'aff')),
      change: () => null,
    });
  });
  gen('finaln', 2, (L, rng) => mapRule(L, { kind: 'finaln', name: 'Velarization of final nasals', env: ENV.fin, select: f => f.c && f.manner === 'nas' && f.base !== 'ŋ', change: () => 'ŋ' }));

  // Consonant clusters
  gen('nasassim', 6, (L, rng) => {
    const NP = { lab: 'm', ldent: 'm', dent: 'n', alv: 'n', palv: 'ɲ', pal: 'ɲ', vel: 'ŋ', uvu: 'ɴ' };
    const r = {
      kind: 'nasassim', name: 'Nasal place assimilation', note: 'N → [α place] / _C[α place]',
      focus: [(s, w, i) => isNas(s) && isObs(w[i + 1]) && NP[F(w[i + 1]).place] && NP[F(w[i + 1]).place] !== F(s).base],
      left: [], right: [isObs],
      out: (segs, w, i) => [NP[F(w[i + 1]).place]],
    };
    return r;
  });
  gen('clusterassim', 5, (L, rng) => ({
    kind: 'clusterassim', name: 'Stop cluster assimilation', note: 'C₁C₂ → C₂C₂ (both stops)',
    focus: [isStop, (s, w, i) => isStop(s) && s !== w[i - 1]], left: [], right: [],
    out: segs => [segs[1], segs[1]],
  }));
  gen('degem', 5, (L, rng) => ({
    kind: 'degem', name: 'Degemination', note: 'CC → C (identical consonants)',
    focus: [isC, (s, w, i) => s === w[i - 1]], left: [], right: [],
    out: segs => [segs[0]],
  }));
  gen('coalesce', 6, (L, rng) => {
    const MAP = { t: 'ʧ', d: 'ʤ', s: 'ʃ', z: 'ʒ', n: 'ɲ', l: 'ʎ', k: 'ʧ', g: 'ʤ', 'ʦ': 'ʧ', 'ʣ': 'ʤ' };
    return {
      kind: 'coalesce', name: 'Yod coalescence', note: Object.keys(MAP).filter(k => L.inv.has(k)).map(k => k + 'j').join(' ') + ' → ' + Object.keys(MAP).filter(k => L.inv.has(k)).map(k => MAP[k]).join(' '),
      focus: [s => s !== undefined && MAP[s] !== undefined, s => s === 'j'], left: [], right: [],
      out: segs => [MAP[segs[0]]],
    };
  });
  gen('initcluster', 3, (L, rng) => ({
    kind: 'initcluster', name: 'Initial cluster simplification', note: '#C₁C₂ → #C₂ (stop before a sonorant)',
    focus: [isStop, isSon], left: [B], right: [],
    out: segs => [segs[1]],
  }));
  gen('metathesis', 2, (L, rng) => rng.chance(0.5) ? {
    kind: 'metathesis', name: 'Metathesis', note: 'sC → Cs / _#',
    focus: [s => s === 's', isStop], left: [], right: [B],
    out: segs => [segs[1], segs[0]],
  } : {
    kind: 'metathesis', name: 'Liquid metathesis', note: 'VR → RV / C_C (R = r, l)',
    focus: [isV, s => s === 'r' || s === 'l'], left: [isC], right: [isC],
    out: segs => [segs[1], segs[0]],
  });
  gen('prothesis', 3, (L, rng) => {
    const v = L.inv.has('e') ? 'e' : L.inv.has('i') ? 'i' : mostCommonVowel(L);
    return {
      kind: 'prothesis', name: 'Prothesis', note: '∅ → ' + v + ' / #_sC',
      focus: [], left: [B], right: [s => s === 's' || s === 'ʃ', isC],
      out: () => [v],
    };
  });
  gen('anaptyxis', 4, (L, rng) => {
    const v = L.inv.has('ə') ? 'ə' : mostCommonVowel(L, f => !f.long && !f.nas) || 'ə';
    return {
      kind: 'anaptyxis', name: 'Epenthesis', note: '∅ → ' + v + ' / C_C#',
      focus: [], left: [isC], right: [isC, B],
      out: () => [v],
    };
  });

  // Vowels
  gen('apocope', 7, (L, rng) => ({
    kind: 'apocope', name: 'Apocope', note: 'V[−stress] → ∅ / _#',
    focus: [(s, w, i, x) => unstressed(s, w, i, x) && P.vowelCount(w) >= 2 && !F(s).long], left: [isC], right: [B],
    out: () => [],
  }));
  gen('syncope', 6, (L, rng) => ({
    kind: 'syncope', name: 'Syncope', note: 'V[−stress] → ∅ / VC_CV',
    focus: [(s, w, i, x) => unstressed(s, w, i, x) && !F(s).long], left: [isV, isC], right: [isC, isV],
    out: () => [],
  }));
  gen('reduction', 7, (L, rng) => {
    const env = pickEnv(rng, ['any', 'fin', 'fin']);
    const r = mapRule(L, {
      kind: 'reduction', name: 'Vowel reduction', env,
      select: f => !f.c && !f.long && !f.nas && f.base !== 'ə', change: () => 'ə', focusPred: unstressed,
    });
    if (r) r.note = 'V[−stress] → ə' + (env.s ? ' / ' + env.s : '');
    return r;
  });
  gen('umlaut', 5, (L, rng) => mapRule(L, {
    kind: 'umlaut', name: 'Umlaut', env: { left: [], right: [isC, s => isV(s) && F(s).b === 0 && F(s).h === 0], s: '_Ci' },
    select: f => !f.c && f.b > 0,
    change: f => P.make(Object.assign({}, f, { b: 0, h: f.h === 3 && f.b === 1 ? 2 : f.h })),
  }));
  gen('raise', 6, (L, rng) => {
    const longs = invList(L).some(s => isV(s) && F(s).long);
    if (longs && rng.chance(0.6)) return mapRule(L, {
      kind: 'raise', name: 'Long vowel shift',
      select: f => !f.c && f.long && f.h > 0,
      change: f => P.make(Object.assign({}, f, { h: f.h - 1, b: f.h === 3 && f.b === 1 ? 0 : f.b })),
    });
    const cands = invList(L).filter(s => isV(s) && F(s).h > 0 && F(s).h < 3 && !F(s).long);
    if (!cands.length) return null;
    const t = rng.pick(cands);
    return mapRule(L, { kind: 'raise', name: 'Vowel raising', env: pickEnv(rng, ['any', 'fin', 'preFront']), select: (f, s) => s === t, change: f => P.make(Object.assign({}, f, { h: f.h - 1 })), focusPred: rng.chance(0.5) ? unstressed : undefined });
  });
  gen('lower', 4, (L, rng) => mapRule(L, {
    kind: 'lower', name: 'Lowering of short high vowels',
    select: f => !f.c && f.h === 0 && !f.long && f.b !== 1,
    change: f => P.make(Object.assign({}, f, { h: 1 })),
  }));
  gen('shorten', 5, (L, rng) => {
    const un = rng.chance(0.5);
    const r = mapRule(L, { kind: 'shorten', name: un ? 'Shortening of unstressed long vowels' : 'Loss of vowel length', select: f => !f.c && f.long, change: f => P.make(Object.assign({}, f, { long: 0 })), focusPred: un ? unstressed : undefined });
    return r;
  });
  gen('lengthen', 4, (L, rng) => mapRule(L, {
    kind: 'lengthen', name: 'Open syllable lengthening', env: { left: [], right: [isC, isV], s: '_CV (stressed)' },
    select: f => !f.c && !f.long, change: f => P.make(Object.assign({}, f, { long: 1 })), focusPred: stressed,
  }));
  gen('front', 4, (L, rng) => mapRule(L, {
    kind: 'front', name: 'Fronting of u', select: f => !f.c && f.b === 2 && f.r && f.h <= 1,
    change: f => P.make(Object.assign({}, f, { b: rng.chance(0.7) ? 0 : 1 })),
  }));
  gen('unround', 4, (L, rng) => mapRule(L, {
    kind: 'unround', name: 'Unrounding', select: f => !f.c && f.b === 0 && f.r,
    change: f => P.make(Object.assign({}, f, { r: 0 })),
  }));
  gen('backround', 4, (L, rng) => mapRule(L, {
    kind: 'backround', name: 'Rounding of open vowels', select: f => !f.c && f.h === 3 && f.b >= 1 && (f.long || rng.chance(0.3)),
    change: f => P.make(Object.assign({}, f, { h: 2, b: 2, r: 1 })),
  }));
  gen('midmerge', 4, (L, rng) => mapRule(L, {
    kind: 'midmerge', name: 'Merger of mid vowels', select: f => !f.c && f.h === 2 && f.b !== 1,
    change: f => P.make(Object.assign({}, f, { h: 1 })),
  }));
  gen('vnasal', 5, (L, rng) => ({
    kind: 'vnasal', name: 'Vowel nasalization', note: 'VN → Ṽ / _C, _#',
    focus: [s => isV(s) && !F(s).nas, isNas], left: [], right: [CB],
    out: segs => [P.mod(segs[0], { nas: 1 })],
  }));
  gen('denasal', 4, (L, rng) => mapRule(L, { kind: 'denasal', name: 'Denasalization', select: f => !f.c && f.nas, change: f => P.make(Object.assign({}, f, { nas: 0 })) }));
  gen('contract', 4, (L, rng) => ({
    kind: 'contract', name: 'Vowel contraction', note: 'V₁V₂ → V₁ː',
    focus: [isV, isV], left: [], right: [],
    out: segs => [P.mod(segs[0], { long: 1 }) || segs[0]],
  }));
  gen('compens', 4, (L, rng) => ({
    kind: 'compens', name: 'Compensatory lengthening', note: 'VC → Vː / _C (C = h, s, x)',
    focus: [s => isV(s) && !F(s).long, s => s === 'h' || s === 's' || s === 'x' || s === 'ɣ' || s === 'ʔ'], left: [], right: [isC],
    out: segs => [P.mod(segs[0], { long: 1 })],
  }));
  gen('breaking', 3, (L, rng) => {
    const r = {
      kind: 'breaking', name: 'Diphthongization', note: 'ɛ ɔ → je wo (stressed)',
      focus: [(s, w, i, x) => stressed(s, w, i, x) && (F(s).base === 'ɛ' || F(s).base === 'ɔ' || F(s).base === 'e' || F(s).base === 'o') && !F(s).long],
      left: [], right: [],
      out: segs => F(segs[0]).b === 0 ? ['j', P.mod(segs[0], { h: 1 })] : ['w', P.mod(segs[0], { h: 1 })],
    };
    const mids = invList(L).filter(s => isV(s) && !F(s).long && F(s).h === 2 && F(s).b !== 1);
    if (mids.length) { r.note = mids.join(' ') + ' → ' + mids.map(s => (F(s).b === 0 ? 'j' : 'w') + P.mod(s, { h: 1 })).join(' ') + ' (stressed)'; r.focus = [(s, w, i, x) => stressed(s, w, i, x) && mids.includes(s)]; }
    else {
      const m2 = invList(L).filter(s => isV(s) && !F(s).long && F(s).h === 1 && F(s).b !== 1);
      if (!m2.length) return null;
      r.note = m2.join(' ') + ' → ' + m2.map(s => (F(s).b === 0 ? 'i' : 'u') + s).join(' ') + ' (stressed)';
      r.focus = [(s, w, i, x) => stressed(s, w, i, x) && m2.includes(s)];
      r.out = segs => [F(segs[0]).b === 0 ? 'i' : 'u', segs[0]];
    }
    return r;
  });
  gen('stress', 3, (L, rng) => {
    const opts = ['initial', 'penult', 'final'].filter(s => s !== L.stress);
    const to = rng.chance(0.85) ? opts.find(o => o !== 'final') || opts[0] : rng.pick(opts);
    return { kind: 'stress', name: 'Stress shift', note: 'stress moves to ' + P.STRESS_NAME[to], stress: to, focus: null };
  });

  R.GEN = GEN;
  // A plain mapping rule in a named environment, for puzzles: map is [[from, to|null], ...]
  R.mapRuleFrom = (pairs, envKey) => {
    const map = new Map(pairs), env = ENV[envKey];
    return {
      focus: [s => map.has(s)], left: env.left, right: env.right,
      out: segs => { const t = map.get(segs[0]); return t ? [t] : []; },
      note: R.notation(pairs.map(p => p[0]), pairs.map(p => p[1] || '∅')) + (env.s ? ' / ' + env.s : ''),
    };
  };
  R.KINDS = [...new Set(GEN.map(g => g.kind))];

  // Build a language view for the generators from a lexicon (array of forms)
  R.view = (forms, stress) => {
    const counts = new Map();
    for (const w of forms) for (const s of w) counts.set(s, (counts.get(s) || 0) + 1);
    return { inv: new Set(counts.keys()), counts, stress };
  };

  // Propose a rule that changes at least `minHits` words. `kinds` optionally restricts the choice (areal spread).
  R.propose = (forms, stress, rng, kinds, minHits = 2) => {
    const L = R.view(forms, stress);
    const pool = kinds ? GEN.filter(g => kinds.includes(g.kind)) : GEN;
    if (!pool.length) return null;
    for (let tries = 0; tries < 14; tries++) {
      const g = rng.weighted(pool.map(g => [g, g.weight]));
      const rule = g.make(L, rng);
      if (!rule) continue;
      if (rule.kind === 'stress') return rule;
      let hits = 0;
      for (const w of forms) { if (R.apply(w, rule, stress) !== w) hits++; if (hits >= minHits) break; }
      if (hits >= minHits) return rule;
    }
    return null;
  };
})(globalThis);
