// Alibi: shared utilities. Seeded RNG, small helpers, the clock.
'use strict';
(function (G) {
  const AL = G.AL = G.AL || {};

  AL.hashSeed = str => {
    let h = 0x811c9dc5;
    str = String(str);
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };

  // sfc32, seeded through splitmix32.
  class RNG {
    constructor(seed) {
      let x = seed >>> 0;
      const sm = () => {
        x = (x + 0x9e3779b9) | 0;
        let z = x;
        z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
        z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
        return (z ^ (z >>> 16)) >>> 0;
      };
      this.a = sm(); this.b = sm(); this.c = sm(); this.d = sm();
      for (let i = 0; i < 12; i++) this.u32();
    }
    u32() {
      let { a, b, c, d } = this;
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      this.a = a; this.b = b; this.c = c; this.d = d;
      return t >>> 0;
    }
    next() { return this.u32() / 4294967296; }
    int(n) { return Math.floor(this.next() * n); }
    range(a, b) { return a + this.int(b - a + 1); }
    chance(p) { return this.next() < p; }
    pick(arr) { return arr[this.int(arr.length)]; }
    weighted(arr, wf) {
      let tot = 0;
      for (const x of arr) tot += Math.max(0, wf(x));
      if (tot <= 0) return this.pick(arr);
      let r = this.next() * tot;
      for (const x of arr) { r -= Math.max(0, wf(x)); if (r < 0) return x; }
      return arr[arr.length - 1];
    }
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      return arr;
    }
    fork(tag) { return new RNG((this.u32() ^ AL.hashSeed(tag)) >>> 0); }
  }
  AL.RNG = RNG;

  // The evening runs from 19:00 in ten-minute ticks.
  AL.START_MIN = 19 * 60;
  AL.TICK_MIN = 10;
  AL.TICKS = 31;                 // 19:00 .. 24:00
  AL.DINNER_END = 5;             // dinner is ticks 0..4 (19:00 to 19:40)
  AL.clock = t => {
    const m = AL.START_MIN + t * AL.TICK_MIN;
    const h = Math.floor(m / 60) % 24, mm = m % 60;
    return `${h}:${String(mm).padStart(2, '0')}`;
  };
  // Spoken times: "ten past nine", "half past eight", "nine o'clock".
  const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  AL.spokenTime = t => {
    const m = AL.START_MIN + t * AL.TICK_MIN;
    const h = Math.floor(m / 60), mm = m % 60;
    const hn = HOURS[h % 12], nx = HOURS[(h + 1) % 12];
    if (mm === 0) return h === 24 ? 'midnight' : `${hn} o'clock`;
    if (mm === 30) return `half past ${hn}`;
    if (mm < 30) return `${mm === 10 ? 'ten' : 'twenty'} past ${hn}`;
    return `${mm === 40 ? 'twenty' : 'ten'} to ${nx === 'twelve' && h === 23 ? 'midnight' : nx}`;
  };

  AL.range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
  AL.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  AL.listJoin = (arr, conj = 'and') => arr.length <= 1 ? (arr[0] || '') : arr.length === 2 ? `${arr[0]} ${conj} ${arr[1]}` : `${arr.slice(0, -1).join(', ')} ${conj} ${arr[arr.length - 1]}`;
  AL.cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  AL.popcount = x => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
  AL.bits = x => { const r = []; for (let i = 0; x; i++, x >>>= 1) if (x & 1) r.push(i); return r; };
})(typeof window !== 'undefined' ? window : globalThis);
