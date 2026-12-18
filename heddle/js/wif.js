// Heddle: WIF (Weaving Information File) import and export, the plain-text format most weaving programs share.
'use strict';
(function (G) {
  const H = G.HD;

  H.toWIF = function (d) {
    const L = [];
    const today = new Date().toDateString();
    L.push('[WIF]', 'Version=1.1', `Date=${today}`, 'Developers=heddle', 'Source Program=Heddle', 'Source Version=1.0', '');
    L.push('[CONTENTS]', 'COLOR PALETTE=yes', 'TEXT=yes', 'WEAVING=yes', 'WARP=yes', 'WEFT=yes', 'COLOR TABLE=yes', 'THREADING=yes', 'TIEUP=yes', 'TREADLING=yes', 'WARP COLORS=yes', 'WEFT COLORS=yes', '');
    L.push('[TEXT]', `Title=${d.name}`, '');
    L.push('[COLOR PALETTE]', `Entries=${d.palette.length}`, 'Range=0,255', '');
    L.push('[WEAVING]', `Shafts=${d.shafts}`, `Treadles=${d.treadles}`, 'Rising Shed=yes', '');
    L.push('[WARP]', `Threads=${d.ends}`, 'Color=1', '');
    L.push('[WEFT]', `Threads=${d.picks}`, 'Color=1', '');
    L.push('[COLOR TABLE]'); d.palette.forEach((c, i) => L.push(`${i + 1}=${c.join(',')}`)); L.push('');
    L.push('[THREADING]'); d.threading.forEach((s, i) => { if (s >= 0) L.push(`${i + 1}=${s + 1}`); }); L.push('');
    L.push('[TIEUP]'); d.tieup.forEach((m, t) => { const ss = []; for (let s = 0; s < d.shafts; s++) if (m >> s & 1) ss.push(s + 1); if (ss.length) L.push(`${t + 1}=${ss.join(',')}`); }); L.push('');
    L.push('[TREADLING]'); d.treadling.forEach((m, p) => { const ts = []; for (let t = 0; t < d.treadles; t++) if (m >> t & 1) ts.push(t + 1); if (ts.length) L.push(`${p + 1}=${ts.join(',')}`); }); L.push('');
    L.push('[WARP COLORS]'); d.warpColors.forEach((c, i) => L.push(`${i + 1}=${c + 1}`)); L.push('');
    L.push('[WEFT COLORS]'); d.weftColors.forEach((c, i) => L.push(`${i + 1}=${c + 1}`)); L.push('');
    return L.join('\r\n');
  };

  H.fromWIF = function (text) {
    const sec = {};
    let cur = null;
    for (let line of text.split(/\r?\n/)) {
      line = line.replace(/;.*$/, '').trim();
      if (!line) continue;
      const m = /^\[(.+)\]$/.exec(line);
      if (m) { cur = m[1].trim().toUpperCase(); sec[cur] = sec[cur] || {}; continue; }
      const eq = line.indexOf('=');
      if (cur && eq > 0) sec[cur][line.slice(0, eq).trim().toLowerCase()] = line.slice(eq + 1).trim();
    }
    if (!sec.WEAVING) throw new Error('No [WEAVING] section: is this a WIF file?');
    const shafts = +sec.WEAVING.shafts || 4;
    const rising = !/^(no|false|0)$/i.test(sec.WEAVING['rising shed'] || 'yes');
    const ends = +(sec.WARP && sec.WARP.threads) || 0, picksDeclared = +(sec.WEFT && sec.WEFT.threads) || 0;
    if (shafts > 24) throw new Error(`This draft needs ${shafts} shafts; Heddle handles up to 24.`);
    const nums = s => s.split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
    const threading = new Array(ends).fill(-1);
    for (const [k, v] of Object.entries(sec.THREADING || {})) { const i = +k - 1, s = nums(v)[0]; if (i >= 0 && i < ends && s) threading[i] = s - 1; }
    // treadling or liftplan
    let treadles = +sec.WEAVING.treadles || shafts, tieup = [], treadling = [];
    const full = (1 << shafts) - 1;
    if (sec.LIFTPLAN && !sec.TREADLING) {
      treadles = shafts; tieup = H.range(shafts).map(i => 1 << i);
      const picks = Math.max(picksDeclared, ...Object.keys(sec.LIFTPLAN).map(Number));
      treadling = new Array(picks).fill(0);
      for (const [k, v] of Object.entries(sec.LIFTPLAN)) { let m = 0; for (const s of nums(v)) if (s <= shafts) m |= 1 << (s - 1); treadling[+k - 1] = rising ? m : full & ~m; }
    } else {
      if (treadles > 24) throw new Error(`This draft needs ${treadles} treadles; Heddle handles up to 24.`);
      tieup = new Array(treadles).fill(0);
      for (const [k, v] of Object.entries(sec.TIEUP || {})) { let m = 0; for (const s of nums(v)) if (s <= shafts) m |= 1 << (s - 1); if (+k - 1 < treadles) tieup[+k - 1] = m; }
      if (!rising) tieup = tieup.map(m => full & ~m);
      const keys = Object.keys(sec.TREADLING || {}).map(Number);
      const picks = Math.max(picksDeclared, keys.length ? Math.max(...keys) : 0);
      treadling = new Array(picks).fill(0);
      for (const [k, v] of Object.entries(sec.TREADLING || {})) { let m = 0; for (const t of nums(v)) if (t <= treadles) m |= 1 << (t - 1); treadling[+k - 1] = m; }
    }
    // colours
    const range = (sec['COLOR PALETTE'] && sec['COLOR PALETTE'].range || '0,255').split(',').map(Number);
    const scale = 255 / ((range[1] || 255) - (range[0] || 0));
    const palette = [];
    const ct = sec['COLOR TABLE'] || {};
    const maxC = Math.max(0, ...Object.keys(ct).map(Number));
    for (let i = 1; i <= maxC; i++) { const v = ct[String(i)]; palette.push(v ? v.split(',').map(x => Math.round((+x - (range[0] || 0)) * scale)) : [128, 128, 128]); }
    if (!palette.length) palette.push([236, 228, 210], [44, 62, 92]);
    const defWarp = (+(sec.WARP && sec.WARP.color) || 1) - 1, defWeft = (+(sec.WEFT && sec.WEFT.color) || (palette.length > 1 ? 2 : 1)) - 1;
    const warpColors = new Array(ends).fill(Math.min(defWarp, palette.length - 1));
    for (const [k, v] of Object.entries(sec['WARP COLORS'] || {})) if (+k - 1 < ends) warpColors[+k - 1] = Math.min(palette.length - 1, (+v || 1) - 1);
    const weftColors = new Array(treadling.length).fill(Math.min(defWeft, palette.length - 1));
    for (const [k, v] of Object.entries(sec['WEFT COLORS'] || {})) if (+k - 1 < treadling.length) weftColors[+k - 1] = Math.min(palette.length - 1, (+v || 1) - 1);
    const name = (sec.TEXT && sec.TEXT.title) || 'Imported draft';
    return new H.Draft({ name, family: 'imported', shafts, treadles, threading, tieup, treadling, palette, warpColors, weftColors, weftScale: treadling.map(() => 1) });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
