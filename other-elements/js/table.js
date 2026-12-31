/* From a list of solved atoms to a periodic table: rows, columns, chemistry, names and colours. Shared with node. */
(function (root) {
  'use strict';
  const LS = 'spdfgh';
  const HOME = ('Hydrogen H,Helium He,Lithium Li,Beryllium Be,Boron B,Carbon C,Nitrogen N,Oxygen O,Fluorine F,Neon Ne,Sodium Na,Magnesium Mg,Aluminium Al,Silicon Si,Phosphorus P,Sulfur S,Chlorine Cl,Argon Ar,Potassium K,Calcium Ca,Scandium Sc,Titanium Ti,Vanadium V,Chromium Cr,Manganese Mn,Iron Fe,Cobalt Co,Nickel Ni,Copper Cu,Zinc Zn,Gallium Ga,Germanium Ge,Arsenic As,Selenium Se,Bromine Br,Krypton Kr,Rubidium Rb,Strontium Sr,Yttrium Y,Zirconium Zr,Niobium Nb,Molybdenum Mo,Technetium Tc,Ruthenium Ru,Rhodium Rh,Palladium Pd,Silver Ag,Cadmium Cd,Indium In,Tin Sn,Antimony Sb,Tellurium Te,Iodine I,Xenon Xe,Caesium Cs,Barium Ba,Lanthanum La,Cerium Ce,Praseodymium Pr,Neodymium Nd,Promethium Pm,Samarium Sm,Europium Eu,Gadolinium Gd,Terbium Tb,Dysprosium Dy,Holmium Ho,Erbium Er,Thulium Tm,Ytterbium Yb,Lutetium Lu,Hafnium Hf,Tantalum Ta,Tungsten W,Rhenium Re,Osmium Os,Iridium Ir,Platinum Pt,Gold Au,Mercury Hg,Thallium Tl,Lead Pb,Bismuth Bi,Polonium Po,Astatine At,Radon Rn,Francium Fr,Radium Ra,Actinium Ac,Thorium Th,Protactinium Pa,Uranium U,Neptunium Np,Plutonium Pu,Americium Am,Curium Cm,Berkelium Bk,Californium Cf,Einsteinium Es,Fermium Fm,Mendelevium Md,Nobelium No,Lawrencium Lr,Rutherfordium Rf,Dubnium Db,Seaborgium Sg,Bohrium Bh,Hassium Hs,Meitnerium Mt,Darmstadtium Ds,Roentgenium Rg,Copernicium Cn,Nihonium Nh,Flerovium Fl,Moscovium Mc,Livermorium Lv,Tennessine Ts,Oganesson Og').split(',').map(s => s.split(' '));
  // measured first ionisation energies at home, eV (Z = 1 to 86)
  const MEASURED = [13.598, 24.587, 5.392, 9.323, 8.298, 11.260, 14.534, 13.618, 17.423, 21.565, 5.139, 7.646, 5.986, 8.152, 10.487, 10.360, 12.968, 15.760, 4.341, 6.113, 6.561, 6.828, 6.746, 6.767, 7.434, 7.902, 7.881, 7.640, 7.726, 9.394, 5.999, 7.899, 9.789, 9.752, 11.814, 14.000, 4.177, 5.695, 6.217, 6.634, 6.759, 7.092, 7.119, 7.361, 7.459, 8.337, 7.576, 8.994, 5.786, 7.344, 8.608, 9.010, 10.451, 12.130, 3.894, 5.212, 5.577, 5.539, 5.473, 5.525, 5.582, 5.644, 5.670, 6.150, 5.864, 5.939, 6.022, 6.108, 6.184, 6.254, 5.426, 6.825, 7.550, 7.864, 7.834, 8.438, 8.967, 8.959, 9.226, 10.438, 6.108, 7.417, 7.286, 8.414, 9.318, 10.749];
  const EV = 27.2114;

  function degeneracy(D, l) {
    if (l === 0) return 1;
    if (D === 2) return 2;
    let a = 2 * l + D - 2;                                   // (2l+D-2) (l+D-3)! / (l! (D-2)!)
    for (let k = l + 1; k <= l + D - 3; k++) a *= k;
    for (let k = 2; k <= D - 2; k++) a /= k;
    return Math.round(a);
  }
  const isHome = w => w.D === 3 && w.g === 2 && Math.abs(w.p - 1) < 1e-9 && Math.abs(w.kappa - 1) < 1e-9 && !w.range;

  /** Work out rows and columns. A new row starts whenever an electron opens a shell number no earlier element used. */
  function layout(els, laws) {
    const cap = l => laws.g * degeneracy(laws.D, l), rows = [];
    let top = 0;
    for (const e of els) {
      const n = Math.max(...e.occ.map(o => parseInt(o[0], 10)));
      if (n > top || !rows.length) { top = Math.max(top, n); rows.push({ n: top, els: [] }); }
      rows[rows.length - 1].els.push(e);
    }
    const sum = e => { const m = [0, 0, 0, 0, 0, 0]; if (e) for (const [k, q] of e.occ) m[LS.indexOf(k.slice(-1))] += q; return m; };
    let before = null; const first = {};
    rows.forEach((row, i) => {
      const last = row.els[row.els.length - 1], a = sum(before), b = sum(last);
      row.gain = b.map((v, l) => v - a[l]);
      row.whole = i < rows.length - 1 || row.gain.every((v, l) => v % cap(l) === 0);
      row.closed = row.gain.every((v, l) => v % cap(l) === 0);
      // who starts filling first in this row?
      const seen = [];
      for (const e of row.els) sum(e).forEach((v, l) => { if (v - a[l] > 0 && !seen.includes(l)) seen.push(l); });
      for (let x = 0; x < seen.length; x++) for (let y = x + 1; y < seen.length; y++) { const k = seen[x] + '<' + seen[y]; first[k] = (first[k] || 0) + 1; }
      before = last;
    });
    let blocks = [];
    rows.forEach((row, i) => {
      row.fill = row.gain.map((v, l) => v > 0 ? Math.max(cap(l), Math.ceil(v / cap(l)) * cap(l)) : 0);
      if (!row.whole && i) rows[i - 1].fill.forEach((v, l) => { row.fill[l] = Math.max(row.fill[l], v); });
      row.fill.forEach((v, l) => { if (v && !blocks.includes(l)) blocks.push(l); });
    });
    // Order the blocks by who fills first on average; ties go to the familiar order s, then high l down to p.
    const fam = l => l === 0 ? -1 : 10 - l;
    const rank = l => blocks.reduce((t, m) => t + (m === l ? 0 : Math.sign((first[m + '<' + l] || 0) - (first[l + '<' + m] || 0) + (fam(m) < fam(l) ? 0.1 : -0.1))), 0);
    blocks = blocks.map(l => [l, rank(l)]).sort((a, b) => a[1] - b[1] || fam(a[0]) - fam(b[0])).map(b => b[0]);
    const width = {}, start = {}; let cols = 0;
    for (const l of blocks) { width[l] = Math.max(...rows.map(r => r.fill[l])); start[l] = cols; cols += width[l]; }
    const place = new Map();
    rows.forEach((row, i) => {
      const slots = [];
      blocks.forEach((l, bi) => { const right = bi > 0; for (let k = 0; k < row.fill[l]; k++) slots.push({ col: start[l] + (right ? width[l] - row.fill[l] : 0) + k, l }); });
      row.els.forEach((e, k) => { const s = slots[Math.min(k, slots.length - 1)]; place.set(e.Z, { row: i, col: s.col, block: s.l, k }); });
      if (row.closed && row.els.length) {                    // closed rows end in the last column, as helium does
        const e = row.els[row.els.length - 1]; if (cols - 1 > place.get(e.Z).col) place.get(e.Z).col = cols - 1;
      }
    });
    return { rows, cols, blocks, start, width, place };
  }

  /** Chemistry by counting: electrons in the outer shell, and places left before the row's closing count. */
  function chemistry(els, laws, lay) {
    const cap = l => laws.g * degeneracy(laws.D, l), out = new Map();
    let C = laws.g;
    lay.rows.forEach((row, i) => {
      const last = row.els[row.els.length - 1], outer = e => e.occ.reduce((t, [k, q]) => t + (parseInt(k, 10) === row.n ? q : 0), 0);
      if (row.closed) C = outer(last); else if (i === 1) C = laws.g * (1 + degeneracy(laws.D, 1));
      row.C = C;
      row.els.forEach((e, k) => {
        const v = outer(e), innerOpen = e.occ.some(([s, q]) => parseInt(s, 10) < row.n && q < cap(LS.indexOf(s.slice(-1)))) && !(k < 2 && v === k + 1);
        const next = els[e.Z], drop = next ? next.I / e.I : 1;
        const inert = (row.closed && e === last) || drop < 0.45;
        const h = C - v;
        let kind = inert ? 'inert' : innerOpen ? 'inner' : v <= h ? 'giver' : 'taker';
        if (!inert && !innerOpen && v === h && v > 1) kind = 'middle';
        out.set(e.Z, { v, h: Math.max(0, h), C, kind, drop });
      });
    });
    return out;
  }
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  /** Giver a loses its outer electrons to taker b: smallest whole-number formula. */
  function formula(a, ca, b, cb) {
    if (!ca || !cb || ca.kind === 'inert' || cb.kind === 'inert' || !ca.v || !cb.h) return null;
    const k = gcd(ca.v, cb.h);
    return [[a, cb.h / k], [b, ca.v / k]];
  }

  // ---------- colour ----------
  function wave(nm) {                                         // CIE 1931 matching functions, Gaussian fit (Wyman et al. 2013)
    const G = (x, m, a, b) => Math.exp(-0.5 * Math.pow((x - m) * (x < m ? a : b), 2));
    return [0.362 * G(nm, 442, 0.0624, 0.0374) + 1.056 * G(nm, 599.8, 0.0264, 0.0323) - 0.065 * G(nm, 501.1, 0.049, 0.0382),
      0.821 * G(nm, 568.8, 0.0213, 0.0247) + 0.286 * G(nm, 530.9, 0.0613, 0.0322),
      1.217 * G(nm, 437, 0.0845, 0.0278) + 0.681 * G(nm, 459, 0.0385, 0.0725)];
  }
  function toRGB([X, Y, Z], level) {
    let c = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
    const lo = Math.min(...c); if (lo < 0) c = c.map(v => v - lo);
    const m = Math.max(...c); if (!(m > 0)) return [0, 0, 0];
    return c.map(v => Math.round(255 * Math.pow(v / m, 1 / 2.2) * (level === undefined ? 1 : level)));
  }
  const lineRGB = nm => toRGB(wave(nm), Math.min(1, 0.25 + 1.2 * Math.sqrt(wave(nm).reduce((a, b) => a + b, 0))));
  function glow(e, scale) {                                          // colour of a discharge tube, or null when nothing visible comes out
    const s = [0, 0, 0]; let any = 0;
    for (const [nm0, w] of e.lines) { const nm = nm0 * (scale || 1); if (nm < 380 || nm > 750) continue; const c = wave(nm); for (let k = 0; k < 3; k++) s[k] += w * c[k]; any += w * (c[0] + c[1] + c[2]); }
    return any > 1e-5 ? toRGB(s) : null;
  }
  function hue([r, g, b]) {
    const m = Math.max(r, g, b), n = Math.min(r, g, b), d = m - n; if (d < 40) return 'white';
    const h = 60 * (m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return h < 14 || h >= 338 ? 'red' : h < 38 ? 'orange' : h < 68 ? 'yellow' : h < 160 ? 'green' : h < 195 ? 'cyan' : h < 250 ? 'blue' : h < 295 ? 'violet' : 'pink';
  }

  // ---------- names ----------
  const ROOTS = {
    red: ['rutil', 'cinnab', 'sanguin', 'eryth', 'miniat', 'cocc'], orange: ['croc', 'kirrh', 'ember', 'fulv', 'saffr'], yellow: ['xanth', 'lute', 'ochr', 'gambog', 'flav'],
    green: ['prasin', 'smaragd', 'virid', 'verdigr', 'chrysopr'], cyan: ['glauc', 'aerin', 'thalass', 'beryll'], blue: ['caerul', 'lazul', 'sapph', 'indig', 'azur'],
    violet: ['ianth', 'porphyr', 'amethyst', 'viol', 'murex'], pink: ['rhodon', 'rosal', 'carnat', 'fuchs'], white: ['leuc', 'candel', 'argyr', 'niv'], dark: ['scot', 'tenebr', 'caligin', 'nyct', 'umbr', 'ereb', 'occult'],
    big: ['megal', 'ampl', 'platyn'], small: ['micr', 'exigu', 'pusill'], tight: ['tenac', 'pertin', 'avar'], loose: ['lysid', 'prodig', 'fugac']
  };
  const MEANS = { red: 'burns red', orange: 'burns orange', yellow: 'burns yellow', green: 'burns green', cyan: 'burns sea-green', blue: 'burns blue', violet: 'burns violet', pink: 'burns pink', white: 'burns white', dark: 'its light is invisible', big: 'a very large atom', small: 'a very small atom', tight: 'keeps hold of its electrons', loose: 'gives an electron away easily' };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  function names(els, laws, chem, eyes) {
    const out = new Map();
    if (isHome(laws)) { els.forEach(e => out.set(e.Z, { name: HOME[e.Z - 1][0], sym: HOME[e.Z - 1][1], why: '' })); return out; }
    const base = [laws.D, laws.g, laws.p, laws.kappa, laws.range || 0].join('/'), syms = new Set(['H']), used = new Set(), roots = new Set();
    const med = els.map(e => e.R).sort((a, b) => a - b)[els.length >> 1], mi = els.map(e => e.I).sort((a, b) => a - b)[els.length >> 1];
    for (const e of els) {
      if (e.Z === 1) { out.set(1, { name: 'Hydrogen', sym: 'H', why: 'One electron, one proton: the same idea in every universe.' }); continue; }
      const R = rng(hash(base + '#' + e.Z)), pick = a => a[Math.floor(R() * a.length)], c = chem.get(e.Z), rgb = glow(e, eyes);
      const tail = c.kind === 'inert' ? 'on' : c.kind === 'taker' ? 'ine' : c.kind === 'giver' || c.kind === 'inner' ? 'ium' : pick(['um', 'ite', 'ur']);
      const traits = [rgb ? hue(rgb) : 'dark'];
      if (e.R > med * 1.6) traits.push('big'); if (e.R < med * 0.6) traits.push('small');
      if (e.I > mi * 1.7) traits.push('tight'); if (e.I < mi * 0.6) traits.push('loose');
      let name = '', why = '';
      if (R() < 0.55) {
        const t = pick(traits), free = ROOTS[t].filter(r => !roots.has(r));
        if (free.length) { const r = pick(free); roots.add(r); name = r + tail; why = 'Named because it ' + (t === 'dark' ? 'seems not to glow: ' + MEANS[t] : /^a /.test(MEANS[t]) ? 'is ' + MEANS[t] : MEANS[t]) + '.'; }
      }
      for (let guard = 0; !name || used.has(name); guard++) {
        const on = ['b', 'br', 'c', 'd', 'dr', 'f', 'g', 'gl', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'qu', 'r', 's', 'st', 't', 'th', 'tr', 'v', 'w', 'y', 'z', 'sk', 'ph'], vo = ['a', 'e', 'i', 'o', 'u', 'ae', 'y', 'o', 'a', 'e'], co = ['l', 'n', 'r', 'ss', 'nd', 'rn', 'st', 'v', 'm', 'd', 'll', 'x', 'th', 'sk', 'g'];
        const place = pick(on) + pick(vo) + pick(co) + (R() < 0.45 ? pick(vo) + pick(['l', 'n', 'r', 'v', 'd', 'm']) : '');
        name = place + tail; const P = place[0].toUpperCase() + place.slice(1);
        why = pick(['Named after the town of ' + P + pick(['a', 'by', 'wick', 'o', 'holm']) + ', where it was first refined.', 'Named after ' + P + pick(['e', 'a', 'us', 'en']) + ', who isolated it.', 'Named after ' + P + pick(['os', 'a', 'ir', 'is']) + ', a minor moon.', 'Named after ' + P + pick(['a', 'os', 'un']) + ', a spirit of the mines.']);
        if (guard > 40) name += e.Z;
      }
      used.add(name); name = name[0].toUpperCase() + name.slice(1);
      let sym = ''; const lc = name.toLowerCase();
      for (const s of [lc[0], ...[...lc.slice(1)].map(ch => lc[0] + ch), ...[...'abcdefghijklmnopqrstuvwxyz'].map(ch => lc[0] + ch), ...[...'abcdefghijklmnopqrstuvwxyz'].map(ch => lc[1] + ch)]) { const S = s[0].toUpperCase() + s.slice(1); if (!syms.has(S)) { sym = S; break; } }
      syms.add(sym); out.set(e.Z, { name, sym, why });
    }
    return out;
  }

  const api = { HOME, MEASURED, EV, LS, degeneracy, isHome, layout, chemistry, formula, glow, lineRGB, wave, names, rng, hash };
  if (typeof module !== 'undefined') module.exports = api; else root.OE = api;
})(this);
