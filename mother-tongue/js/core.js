// Mother Tongue: shared utilities. Seeded RNG, value noise, small helpers.
'use strict';
(function (G) {
  const MT = G.MT = G.MT || {};

  MT.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  MT.lerp = (a, b, t) => a + (b - a) * t;

  MT.hashSeed = str => {
    let h = 0x811c9dc5;
    str = String(str);
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };

  function splitmix(x) {
    return () => {
      x = (x + 0x9e3779b9) | 0;
      let z = x;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
      return (z ^ (z >>> 16)) >>> 0;
    };
  }
  // sfc32, seeded through splitmix32.
  class RNG {
    constructor(seed = 1) {
      const sm = splitmix(seed >>> 0);
      this.a = sm(); this.b = sm(); this.c = sm(); this.d = sm();
      for (let i = 0; i < 12; i++) this.u32();
    }
    u32() {
      let a = this.a, b = this.b, c = this.c, d = this.d;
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
    range(a, b) { return a + (b - a) * this.next(); }
    int(n) { return (this.next() * n) | 0; }
    chance(p) { return this.next() < p; }
    pick(arr) { return arr[this.int(arr.length)]; }
    // Pick from [[item, weight], ...]
    weighted(list) {
      let tot = 0;
      for (const e of list) tot += e[1];
      let r = this.next() * tot;
      for (const e of list) { r -= e[1]; if (r < 0) return e[0]; }
      return list[list.length - 1][0];
    }
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      return arr;
    }
    fork() { return new RNG(this.u32()); }
  }
  MT.RNG = RNG;

  // Value-noise fBm in [0, 1].
  MT.makeNoise = seed => {
    seed |= 0;
    const hash = (ix, iy) => {
      let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2246822519)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const vn = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
    return (x, y, oct = 4) => {
      let s = 0, amp = 1, f = 1, norm = 0;
      for (let o = 0; o < oct; o++) { s += amp * vn(x * f + o * 17.3, y * f - o * 9.1); norm += amp; amp *= 0.5; f *= 2.03; }
      return s / norm;
    };
  };

  const SEED_A = ['amber', 'basalt', 'cedar', 'dusk', 'ember', 'flint', 'gale', 'heath', 'ivory', 'juniper', 'kestrel', 'linden', 'marrow', 'nettle', 'oak', 'pine', 'quill', 'rowan', 'sorrel', 'thistle', 'umber', 'vale', 'willow', 'yarrow'];
  const SEED_B = ['ford', 'barrow', 'cairn', 'dell', 'fen', 'glen', 'hearth', 'isle', 'knoll', 'loch', 'moor', 'ness', 'rill', 'scar', 'tor', 'weald'];
  MT.randomSeedName = () => SEED_A[(Math.random() * SEED_A.length) | 0] + '-' + SEED_B[(Math.random() * SEED_B.length) | 0] + '-' + ((Math.random() * 90 + 10) | 0);

  MT.YEARS_PER_TICK = 25;
  MT.yearOf = t => t * MT.YEARS_PER_TICK;

  MT.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  MT.hsl = (h, s, l, a) => a == null ? `hsl(${h.toFixed(1)},${s}%,${l}%)` : `hsla(${h.toFixed(1)},${s}%,${l}%,${a})`;
})(globalThis);
