// Mother Tongue: a small formant speech synthesizer, so every word in every language can be heard.
// A glottal pulse train and a noise source feed a cascade of resonators (the vocal tract) whose formant
// frequencies glide between targets for each sound. Fricatives get their own band of filtered noise, stops
// get a closure, a burst and a puff of aspiration. Everything is computed sample by sample, no audio files.
'use strict';
(function (G) {
  const MT = G.MT, P = MT.P;
  const S = MT.Synth = {};
  const SR = 22050;
  S.SR = SR;

  class Reso {
    constructor() { this.a = 1; this.b = 0; this.c = 0; this.y1 = 0; this.y2 = 0; }
    set(f, bw) {
      const T = 1 / SR;
      this.c = -Math.exp(-2 * Math.PI * bw * T);
      this.b = 2 * Math.exp(-Math.PI * bw * T) * Math.cos(2 * Math.PI * f * T);
      this.a = 1 - this.b - this.c;
    }
    run(x) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
  }

  // Vowel formants from height, backness and rounding
  function vowelF(f) {
    const F1 = [290, 420, 580, 760][f.h];
    let F2;
    if (f.b === 0) F2 = [2250, 2050, 1850, 1700][f.h];
    else if (f.b === 1) F2 = [1500, 1400, 1350, 1300][f.h];
    else F2 = [800, 880, 1000, 1150][f.h];
    let F3 = f.b === 0 ? 2900 : 2500;
    if (f.r) { F2 -= f.b === 0 ? 350 : f.b === 1 ? 250 : 80; F3 -= 300; }
    return [F1, F2, F3];
  }
  const LOCUS = { lab: 850, ldent: 1100, dent: 1500, alv: 1700, palv: 2000, pal: 2300, vel: null, uvu: 1200, glot: null };
  // centre, bandwidth, gain. Gains are calibrated so that, against a vowel, s is about −8 dB, ʃ −7, x −11,
  // and the weak f, θ, ɸ around −16 dB, as in real speech.
  const FRIC = {
    lab: [1400, 2500, 0.06], ldent: [5200, 4000, 0.063], dent: [5800, 4000, 0.051], alv: [5600, 1500, 0.132], palv: [3100, 1300, 0.41],
    pal: [3700, 1200, 0.2], vel: [1700, 800, 0.7], uvu: [1150, 600, 1.25], glot: [0, 0, 0],
  };
  const BURST = { lab: [900, 2000], ldent: [1500, 2000], dent: [3800, 2500], alv: [4000, 2500], palv: [3000, 1500], pal: [3000, 1500], vel: [2000, 900], uvu: [1300, 700], glot: [0, 0] };

  // Turn a word into a list of phases, each with targets: dur (s), F[3], B[3], av, af, ff, fb, asp, am (trill)
  function plan(word, stressRule) {
    const st = P.stressPos(word, stressRule || 'initial');
    const ph = [];
    const neighbourVowel = i => {
      for (let k = i + 1; k < word.length; k++) if (P.isV(word[k])) return P.f(word[k]);
      for (let k = i - 1; k >= 0; k--) if (P.isV(word[k])) return P.f(word[k]);
      return P.f('ə');
    };
    for (let i = 0; i < word.length; i++) {
      const f = P.f(word[i]);
      if (!f) continue;
      const last = i === word.length - 1;
      if (!f.c) {
        const F = vowelF(f);
        let dur = 0.115 * (f.long ? 1.75 : 1) * (i === st ? 1.3 : 1) * (last ? 1.25 : 1);
        ph.push({ dur, F, B: f.nas ? [160, 110, 170] : [70, 90, 150], av: 1, af: 0, asp: 0, nas: f.nas, stress: i === st, vowel: true });
        continue;
      }
      const v = neighbourVowel(i);
      const vf = vowelF(v);
      let loc = LOCUS[f.place];
      if (loc === null) loc = f.place === 'vel' ? (v.b === 0 ? 2300 : 1200) : vf[1];
      const F = [260, loc, f.place === 'alv' ? 2700 : vf[2]];
      if (f.sec === 'ʲ') F[1] = Math.max(F[1], 2100);
      if (f.sec === 'ʷ') F[1] = Math.min(F[1], 900);
      const B = [90, 120, 180];
      const m = f.manner;
      if (m === 'stop' || m === 'aff') {
        const burst = BURST[f.place];
        ph.push({ dur: f.place === 'glot' ? 0.06 : 0.065, F, B, av: f.voice ? 0.22 : 0, af: 0, asp: 0, closure: true });
        if (f.place !== 'glot') {
          if (m === 'aff') {
            const fr = FRIC[f.place === 'alv' ? 'alv' : 'palv'];
            ph.push({ dur: 0.08, F, B, av: f.voice ? 0.35 : 0, af: fr[2], ff: fr[0], fb: fr[1], asp: 0 });
          } else {
            ph.push({ dur: 0.012, F, B, av: f.voice ? 0.3 : 0, af: 0.3, ff: burst[0], fb: burst[1], asp: 0.12 });
          }
          if (!f.voice) ph.push({ dur: f.sec === 'ʰ' ? 0.065 : 0.022, F: vf, B: [200, 150, 200], av: 0, af: 0, asp: f.sec === 'ʰ' ? 0.3 : 0.15 });
        }
      } else if (m === 'fric') {
        if (f.place === 'glot') {
          ph.push({ dur: 0.08, F: vf, B: [200, 150, 200], av: f.voice ? 0.4 : 0, af: 0, asp: 0.55 });
        } else {
          const fr = FRIC[f.place];
          ph.push({ dur: 0.1, F, B, av: f.voice ? 0.4 : 0, af: fr[2] * (f.voice ? 0.6 : 1), ff: fr[0], fb: fr[1], asp: 0 });
        }
      } else if (m === 'nas') {
        const nF2 = { lab: 1100, alv: 1500, pal: 2000, vel: 2200, uvu: 1300 }[f.place] || 1400;
        ph.push({ dur: 0.075, F: [250, nF2, 2600], B: [100, 300, 400], av: 0.55, af: 0, asp: 0, nas: 1 });
      } else if (m === 'lat') {
        ph.push({ dur: 0.07, F: [360, f.place === 'pal' ? 2000 : 1100, 2700], B: [80, 150, 200], av: f.voice ? 0.75 : 0, af: f.voice ? 0 : 0.12, ff: 3800, fb: 2500, asp: 0 });
      } else if (m === 'trill') {
        ph.push({ dur: 0.085, F: f.place === 'uvu' ? [450, 1200, 2400] : [420, 1300, 1700], B: [100, 150, 200], av: 0.8, af: 0, asp: 0, am: 27 });
      } else if (m === 'tap') {
        ph.push({ dur: 0.03, F: [350, 1400, 1800], B: [100, 150, 200], av: 0.45, af: 0, asp: 0 });
      } else {
        // approximants
        let AF = [320, 1300, 2400];
        if (f.place === 'pal') AF = [280, 2200, 2950];
        else if (f.place === 'lab') AF = [300, 720, 2300];
        else if (f.place === 'alv') AF = [380, 1250, 1650];
        else if (f.place === 'ldent') AF = [320, 1300, 2300];
        else if (f.place === 'vel') AF = [320, 900, 2400];
        ph.push({ dur: 0.06, F: AF, B: [80, 110, 160], av: 0.8, af: 0, asp: 0 });
      }
    }
    return ph;
  }

  // Render to a Float32Array at SR. opts: f0 (Hz), rate (speed factor), stress rule
  S.render = (word, opts = {}) => {
    const ph = plan(word, opts.stress);
    const rate = opts.rate || 1;
    const f0 = opts.f0 || 120;
    if (!ph.length) return new Float32Array(1);
    // timeline
    let t = 0.04;
    for (const p of ph) { p.t0 = t; p.dur /= rate; t += p.dur; p.t1 = t; p.tc = (p.t0 + p.t1) / 2; }
    const total = t + 0.08;
    const N = Math.ceil(total * SR);
    const out = new Float32Array(N);
    const R = [new Reso(), new Reso(), new Reso(), new Reso(), new Reso()];
    const fr = new Reso(), nasal = new Reso();
    R[3].set(3400, 250); R[4].set(4200, 300); nasal.set(260, 100);
    let phase = 0, prevFlow = 0, prevNoise = 0, seed = 12345;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 8) & 0xffff) / 32768 - 1; };
    const stressT = (ph.find(p => p.stress) || ph[0]).tc;
    // interpolation helpers
    const frame = 32;
    let cur = null;
    const interpF = (time, k) => {
      // formants glide between phase centres
      if (time <= ph[0].tc) return ph[0].F[k];
      for (let i = 0; i < ph.length - 1; i++) {
        const a = ph[i], b = ph[i + 1];
        if (time <= b.tc) {
          const u = (time - a.tc) / (b.tc - a.tc);
          // stay near the target for the steady part of vowels
          const s = u < 0.5 ? Math.pow(u * 2, a.vowel ? 2.2 : 1) / 2 : 1 - Math.pow((1 - u) * 2, b.vowel ? 2.2 : 1) / 2;
          return a.F[k] + (b.F[k] - a.F[k]) * s;
        }
      }
      return ph[ph.length - 1].F[k];
    };
    const ramp = 0.008;
    const interpA = (time, key) => {
      // amplitudes switch quickly at phase edges
      let idx = ph.length - 1;
      for (let i = 0; i < ph.length; i++) if (time < ph[i].t1) { idx = i; break; }
      const p = ph[idx];
      let v = p[key] || 0;
      if (time < p.t0) return idx === 0 ? v * Math.max(0, 1 - (p.t0 - time) / ramp) : v;
      if (time > p.t1) return v * Math.max(0, 1 - (time - p.t1) / 0.03);
      const prev = ph[idx - 1], next = ph[idx + 1];
      if (prev && time - p.t0 < ramp) { const u = (time - p.t0) / ramp; v = (prev[key] || 0) * (1 - u) * 0.5 + v * (0.5 + 0.5 * u); }
      else if (next && p.t1 - time < ramp) { const u = (p.t1 - time) / ramp; v = (next[key] || 0) * (1 - u) * 0.5 + v * (0.5 + 0.5 * u); }
      return v;
    };
    const phaseAt = time => { for (const p of ph) if (time < p.t1) return p; return ph[ph.length - 1]; };
    let av = 0, af = 0, asp = 0, ff = 4000, nas = 0, am = 0;
    for (let n = 0; n < N; n++) {
      const time = n / SR;
      if (n % frame === 0) {
        const F1 = interpF(time, 0), F2 = interpF(time, 1), F3 = interpF(time, 2);
        const p = phaseAt(time);
        R[0].set(F1, p.B[0]); R[1].set(F2, p.B[1]); R[2].set(F3, p.B[2]);
        av = interpA(time, 'av'); af = interpA(time, 'af'); asp = interpA(time, 'asp');
        nas = p.nas ? 1 : 0; am = p.am || 0;
        if (p.ff && p.ff !== ff) { ff = p.ff; fr.set(ff, p.fb); }
        cur = p;
      }
      // pitch: declination plus a bump on the stressed vowel
      const decl = 1.08 - 0.22 * (time / total);
      const bump = 0.16 * Math.exp(-Math.pow((time - stressT) / 0.09, 2));
      const F0 = f0 * (decl + bump) * (1 + 0.006 * Math.sin(time * 31));
      phase += F0 / SR;
      if (phase >= 1) phase -= 1;
      // Rosenberg glottal flow, differentiated for lip radiation
      const OQ = 0.42, CQ = 0.16;
      let flow = 0;
      if (phase < OQ) flow = 0.5 * (1 - Math.cos(Math.PI * phase / OQ));
      else if (phase < OQ + CQ) flow = Math.cos(Math.PI * (phase - OQ) / (2 * CQ));
      const glot = (flow - prevFlow) * 18;
      prevFlow = flow;
      const noise = rnd();
      let trill = 1;
      if (am) trill = 0.55 + 0.45 * Math.cos(2 * Math.PI * am * time);
      const src = glot * av * trill + noise * asp * 0.35 + (av > 0 ? noise * 0.015 * av : 0);
      let y = src;
      for (let k = 0; k < 5; k++) y = R[k].run(y);
      if (nas) y = y * 0.55 + nasal.run(src) * 0.9;
      // frication: high-passed noise through its own resonator
      const hp = noise - prevNoise; prevNoise = noise;
      const fz = af > 0 ? fr.run(hp) * af * 2.2 : (fr.run(0), 0);
      out[n] = y + fz;
    }
    // normalize and fade
    let peak = 1e-6;
    for (let n = 0; n < N; n++) peak = Math.max(peak, Math.abs(out[n]));
    const g = 0.85 / peak;
    const fade = Math.floor(0.006 * SR);
    for (let n = 0; n < N; n++) {
      let e = g;
      if (n < fade) e *= n / fade;
      if (n > N - fade) e *= (N - n) / fade;
      out[n] *= e;
    }
    return out;
  };

  // ---- browser playback
  let ctx = null;
  S.play = (word, opts = {}) => {
    if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return 0;
    if (!ctx) ctx = new (G.AudioContext || G.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const data = S.render(word, opts);
    const buf = ctx.createBuffer(1, data.length, SR);
    buf.getChannelData(0).set(data);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = opts.volume ?? 0.8;
    src.connect(gain).connect(ctx.destination);
    const when = Math.max(ctx.currentTime, opts.at || 0);
    src.start(when);
    return when + data.length / SR;
  };
  // Play several words one after another
  S.sequence = (words, opts = {}) => {
    if (!ctx) { if (typeof AudioContext === 'undefined') return; ctx = new (G.AudioContext || G.webkitAudioContext)(); }
    let at = ctx.currentTime + 0.05;
    for (const w of words) at = S.play(w.form, Object.assign({}, opts, w.opts || {}, { at })) + (opts.gap ?? 0.25);
  };
  // A voice for a language, stable from its id
  S.voiceFor = (L) => {
    const h = MT.hashSeed('voice' + L.id + L.name);
    return { f0: 95 + (h % 120), rate: 0.9 + ((h >>> 8) % 30) / 100, stress: L.stress };
  };
})(globalThis);
