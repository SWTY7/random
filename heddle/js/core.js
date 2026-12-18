// Heddle: shared helpers. Seeded RNG, colour maths, small utilities.
'use strict';
(function (G) {
  const H = G.HD = G.HD || {};

  H.hash = str => {
    let h = 0x811c9dc5;
    str = String(str);
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  };
  class RNG {
    constructor(seed) { this.s = (typeof seed === 'number' ? seed : H.hash(seed)) >>> 0 || 1; }
    next() {
      let t = (this.s = (this.s + 0x6D2B79F5) >>> 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    int(n) { return Math.floor(this.next() * n); }
    range(a, b) { return a + this.int(b - a + 1); }
    chance(p) { return this.next() < p; }
    pick(a) { return a[this.int(a.length)]; }
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  }
  H.RNG = RNG;

  H.clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  H.mod = (a, n) => ((a % n) + n) % n;
  H.gcd = (a, b) => b ? H.gcd(b, a % b) : Math.abs(a);
  H.range = n => Array.from({ length: n }, (_, i) => i);
  H.ESC = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // colours as [r,g,b] 0..255
  H.hex = c => '#' + c.map(v => Math.round(H.clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  H.parseHex = s => { s = s.replace('#', ''); if (s.length === 3) s = s.split('').map(c => c + c).join(''); const n = parseInt(s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  H.lum = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  H.hsl = (h, s, l) => {
    h = H.mod(h, 360) / 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = H.mod(t, 1); return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255].map(Math.round);
  };
  H.mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  if (typeof module !== 'undefined') module.exports = H;
})(typeof globalThis !== 'undefined' ? globalThis : window);
