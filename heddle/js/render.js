// Heddle: drawing. The draft as a grid you can edit, and the cloth as threads with light and shadow.
'use strict';
(function (G) {
  const H = G.HD;

  // ---------- the draft grid ----------
  // Layout (classic): warp colours, threading above the drawdown; tie-up to the right of the threading; treadling to
  // the right of the drawdown; weft colours at the far right. Shaft 1 is the bottom row of the threading.
  H.DraftView = class {
    constructor(canvas, opts = {}) { this.cv = canvas; this.ctx = canvas.getContext('2d'); this.opts = opts; this.mode = 'color'; this.hover = null; }
    layout(d, availW) {
      const tile = this.opts.tile !== false;
      const visEnds = tile ? Math.min(Math.max(d.ends, d.ends * Math.ceil(48 / d.ends)), Math.max(d.ends, 96)) : d.ends;
      const visPicks = tile ? Math.min(Math.max(d.picks, d.picks * Math.ceil(40 / d.picks)), Math.max(d.picks, 96)) : d.picks;
      const cols = visEnds + d.treadles + 3.2, rows = visPicks + d.shafts + 3.2;
      let c = Math.floor(Math.min((availW - 30) / cols, 760 / rows));
      c = H.clamp(c, 5, this.opts.maxCell || 16);
      const L = { c, visEnds, visPicks, ox: 24 };
      L.colorY = 4; L.threadY = L.colorY + c * 1.4; L.ddY = L.threadY + d.shafts * c + c * 0.6;
      L.tieX = L.ox + visEnds * c + c * 0.6; L.wcX = L.tieX + d.treadles * c + c * 0.4;
      L.W = Math.ceil(L.wcX + c + 6); L.H = Math.ceil(L.ddY + visPicks * c + 6);
      return L;
    }
    draw(d, availW) {
      const L = this.L = this.layout(d, availW), c = L.c, ctx = this.ctx;
      const dpr = window.devicePixelRatio || 1;
      this.cv.width = L.W * dpr; this.cv.height = L.H * dpr; this.cv.style.width = L.W + 'px'; this.cv.style.height = L.H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L.W, L.H);
      const E = d.ends, P = d.picks, dd = d.drawdown(), pal = d.palette.map(H.hex);
      const grid = (x, y, w, h) => {
        ctx.strokeStyle = 'rgba(70,55,40,.18)'; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i <= w; i++) { ctx.moveTo(x + i * c + .5, y); ctx.lineTo(x + i * c + .5, y + h * c); }
        for (let j = 0; j <= h; j++) { ctx.moveTo(x, y + j * c + .5); ctx.lineTo(x + w * c, y + j * c + .5); }
        ctx.stroke();
      };
      const mark = '#2b2622';
      // warp colours
      for (let i = 0; i < L.visEnds; i++) { ctx.fillStyle = pal[d.warpColors[i % E]]; ctx.fillRect(L.ox + i * c, L.colorY, c, c); }
      grid(L.ox, L.colorY, L.visEnds, 1);
      // threading
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(L.ox, L.threadY, L.visEnds * c, d.shafts * c);
      for (let i = 0; i < L.visEnds; i++) {
        const s = d.threading[i % E]; if (s < 0) continue;
        ctx.fillStyle = i >= E ? '#8a7f74' : mark;
        ctx.fillRect(L.ox + i * c + 1.5, L.threadY + (d.shafts - 1 - s) * c + 1.5, c - 2, c - 2);
      }
      grid(L.ox, L.threadY, L.visEnds, d.shafts);
      // shaft numbers
      ctx.fillStyle = '#8a7f74'; ctx.font = `${Math.max(8, c - 3)}px ui-monospace, monospace`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      if (c >= 8) for (let s = 0; s < d.shafts; s++) ctx.fillText(String(s + 1), L.ox - 4, L.threadY + (d.shafts - 1 - s) * c + c / 2 + 1);
      // tie-up
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(L.tieX, L.threadY, d.treadles * c, d.shafts * c);
      const lp = d.isLiftplan();
      for (let t = 0; t < d.treadles; t++) for (let s = 0; s < d.shafts; s++) if (d.tieup[t] >> s & 1) {
        ctx.fillStyle = lp ? '#b8ad9e' : mark;
        ctx.fillRect(L.tieX + t * c + 1.5, L.threadY + (d.shafts - 1 - s) * c + 1.5, c - 2, c - 2);
      }
      grid(L.tieX, L.threadY, d.treadles, d.shafts);
      // drawdown
      for (let p = 0; p < L.visPicks; p++) for (let i = 0; i < L.visEnds; i++) {
        const up = dd[(p % P) * E + (i % E)];
        if (this.mode === 'bw') ctx.fillStyle = up ? '#2b2622' : '#fffdf8';
        else ctx.fillStyle = pal[up ? d.warpColors[i % E] : d.weftColors[p % P]];
        ctx.fillRect(L.ox + i * c, L.ddY + p * c, c, c);
      }
      grid(L.ox, L.ddY, L.visEnds, L.visPicks);
      // treadling
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(L.tieX, L.ddY, d.treadles * c, L.visPicks * c);
      for (let p = 0; p < L.visPicks; p++) for (let t = 0; t < d.treadles; t++) if (d.treadling[p % P] >> t & 1) {
        ctx.fillStyle = p >= P ? '#8a7f74' : mark;
        ctx.fillRect(L.tieX + t * c + 1.5, L.ddY + p * c + 1.5, c - 2, c - 2);
      }
      grid(L.tieX, L.ddY, d.treadles, L.visPicks);
      // weft colours
      for (let p = 0; p < L.visPicks; p++) { ctx.fillStyle = pal[d.weftColors[p % P]]; ctx.fillRect(L.wcX, L.ddY + p * c, c, c); }
      grid(L.wcX, L.ddY, 1, L.visPicks);
      // repeat lines
      ctx.strokeStyle = 'rgba(178,48,48,.75)'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = E; i < L.visEnds; i += E) { ctx.moveTo(L.ox + i * c, L.colorY); ctx.lineTo(L.ox + i * c, L.ddY + L.visPicks * c); }
      for (let p = P; p < L.visPicks; p += P) { ctx.moveTo(L.ox, L.ddY + p * c); ctx.lineTo(L.wcX + c, L.ddY + p * c); }
      ctx.stroke();
      // highlight (e.g. the longest float)
      if (this.highlight) {
        const h = this.highlight; ctx.strokeStyle = '#e0a419'; ctx.lineWidth = 3;
        if (h.kind === 'end') ctx.strokeRect(L.ox + h.i * c, L.ddY, c, Math.min(L.visPicks, P) * c);
        else ctx.strokeRect(L.ox, L.ddY + h.i * c, Math.min(L.visEnds, E) * c, c);
      }
      if (this.hover) {
        const h = this.hover; ctx.strokeStyle = 'rgba(224,164,25,.9)'; ctx.lineWidth = 2;
        if (h.zone === 'dd' || h.zone === 'thread' || h.zone === 'warp') ctx.strokeRect(L.ox + h.i * c, L.colorY, c, L.ddY + L.visPicks * c - L.colorY);
        if (h.zone === 'dd' || h.zone === 'tread' || h.zone === 'weft') ctx.strokeRect(L.ox, L.ddY + h.p * c, L.wcX + c - L.ox, c);
      }
    }
    hit(x, y, d) {
      const L = this.L; if (!L) return null;
      const c = L.c;
      const col = Math.floor((x - L.ox) / c), tcol = Math.floor((x - L.tieX) / c);
      const inEnds = col >= 0 && col < L.visEnds, inTreads = tcol >= 0 && tcol < d.treadles;
      if (y >= L.colorY && y < L.colorY + c && inEnds) return { zone: 'warp', i: col, e: col % d.ends };
      if (y >= L.threadY && y < L.threadY + d.shafts * c) {
        const s = d.shafts - 1 - Math.floor((y - L.threadY) / c);
        if (inEnds) return { zone: 'thread', i: col, e: col % d.ends, s };
        if (inTreads) return { zone: 'tie', t: tcol, s };
      }
      if (y >= L.ddY && y < L.ddY + L.visPicks * c) {
        const row = Math.floor((y - L.ddY) / c);
        if (inEnds) return { zone: 'dd', i: col, e: col % d.ends, p: row, pk: row % d.picks };
        if (inTreads) return { zone: 'tread', p: row, pk: row % d.picks, t: tcol };
        if (x >= L.wcX && x < L.wcX + c) return { zone: 'weft', p: row, pk: row % d.picks };
      }
      return null;
    }
  };

  // ---------- the cloth ----------
  const hash2 = (a, b) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // opts: cell (px per end), back (bool), mode ('cloth' | 'flat'), rows (limit picks drawn, for the loom), ox, oy
  H.renderCloth = function (ctx, d, W, Hh, opts = {}) {
    const cell = opts.cell || 8, back = !!opts.back, flat = opts.mode === 'flat';
    const E = d.ends, P = d.picks, dd = d.drawdown();
    const img = ctx.createImageData(W, Hh), px = img.data;
    // columns: one warp end per `cell` px; rows: each pick has its own height (weftScale)
    const rowH = d.weftScale.map(s => Math.max(1, cell * s));
    const repH = rowH.reduce((a, b) => a + b, 0);
    const yPick = [], yFrac = [];
    {
      let acc = 0, p = 0;
      const N = Math.ceil(repH);
      for (let y = 0; y < N; y++) {
        while (p < P - 1 && y + 0.5 >= acc + rowH[p]) { acc += rowH[p]; p++; }
        yPick.push(p); yFrac.push(H.clamp((y + 0.5 - acc) / rowH[p], 0, 1));
      }
    }
    const repHi = yPick.length;
    const pal = d.palette;
    const wc = d.warpColors.map(i => pal[i] || [128, 128, 128]), fc = d.weftColors.map(i => pal[i] || [128, 128, 128]);
    const jitW = H.range(E).map(e => 0.94 + 0.12 * hash2(e, 7)), jitF = H.range(P).map(p => 0.94 + 0.12 * hash2(p, 13));
    const gap = [34, 28, 22];
    const ww = 0.84, wf = 0.86;
    const isUp = (e, p) => { const v = dd[H.mod(p, P) * E + H.mod(e, E)]; return back ? !v : !!v; };
    const ox = opts.ox || 0, oy = opts.oy || 0;
    let o = 0;
    for (let y = 0; y < Hh; y++) {
      const yy = H.mod(y + oy, repHi), p = yPick[yy], fy = yFrac[yy];
      const pickRow = Math.floor((y + oy) / repHi) * P + p; // absolute pick number (for rows limit)
      for (let x = 0; x < W; x++, o += 4) {
        if (opts.rows != null && pickRow >= opts.rows) { px[o] = 0; px[o + 1] = 0; px[o + 2] = 0; px[o + 3] = 0; continue; }
        let xe = Math.floor((x + ox) / cell), fx = ((x + ox) % cell + 0.5) / cell;
        let e = H.mod(xe, E);
        if (back) e = H.mod(E - 1 - e, E);
        const up = isUp(e, p);
        let col, sh;
        if (flat) {
          col = up ? wc[e] : fc[p]; sh = 1;
        } else if (up) {
          const dx = (fx - 0.5) / (ww / 2);
          if (Math.abs(dx) < 1) {
            col = wc[e];
            let prof = Math.sqrt(1 - dx * dx);
            let along = 1;
            if (fy < 0.28 && !isUp(e, p - 1)) along = 0.5 + 0.5 * (fy / 0.28);
            if (fy > 0.72 && !isUp(e, p + 1)) along = Math.min(along, 0.5 + 0.5 * ((1 - fy) / 0.28));
            const twist = 0.06 * Math.sin((fx * 5 + fy * rowH[p] / cell * 5) * 3.1);
            sh = (0.42 + 0.58 * prof) * along * jitW[e] + twist + (hash2(x + ox, y + oy) - 0.5) * 0.05;
            if (prof > 0.9) sh += (prof - 0.9) * 1.2;
          } else {
            const dy = (fy - 0.5) / (wf / 2);
            if (Math.abs(dy) < 1) { col = fc[p]; sh = 0.38 * Math.sqrt(1 - dy * dy); } else { col = gap; sh = 1; }
          }
        } else {
          const dy = (fy - 0.5) / (wf / 2);
          if (Math.abs(dy) < 1) {
            col = fc[p];
            let prof = Math.sqrt(1 - dy * dy);
            let along = 1;
            const left = back ? 1 : -1;
            if (fx < 0.28 && isUp(e + (back ? 1 : -1), p)) along = 0.5 + 0.5 * (fx / 0.28);
            if (fx > 0.72 && isUp(e - (back ? 1 : -1), p)) along = Math.min(along, 0.5 + 0.5 * ((1 - fx) / 0.28));
            const twist = 0.06 * Math.sin((fy * rowH[p] / cell * 5 - fx * 5) * 3.1);
            sh = (0.42 + 0.58 * prof) * along * jitF[p] + twist + (hash2(x + ox, y + oy) - 0.5) * 0.05;
            if (prof > 0.9) sh += (prof - 0.9) * 1.2;
          } else {
            const dx = (fx - 0.5) / (ww / 2);
            if (Math.abs(dx) < 1) { col = wc[e]; sh = 0.38 * Math.sqrt(1 - dx * dx); } else { col = gap; sh = 1; }
          }
        }
        px[o] = col[0] * sh; px[o + 1] = col[1] * sh; px[o + 2] = col[2] * sh; px[o + 3] = 255;
      }
    }
    ctx.putImageData(img, opts.dx || 0, opts.dy || 0);
    return { repW: E * cell, repH: repHi };
  };

  // A small swatch canvas (for galleries)
  H.swatch = function (d, w, h, cell) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    H.renderCloth(cv.getContext('2d'), d, w, h, { cell });
    return cv;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
