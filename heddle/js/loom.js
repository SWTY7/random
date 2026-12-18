// Heddle: the loom at work. Treadles go down, shafts rise, the shuttle crosses the shed, the beater packs the pick
// into the cloth. Drawn from above, cloth growing towards you.
'use strict';
(function (G) {
  const H = G.HD;

  H.Loom = class {
    constructor(canvas, info) {
      this.cv = canvas; this.ctx = canvas.getContext('2d'); this.info = info;
      this.d = null; this.pick = 0; this.phase = 0; this.playing = false; this.speed = 1; this.sound = false;
      this.last = 0; this.raf = 0; this.audio = null;
      this.cloth = document.createElement('canvas');
    }
    load(d, prewoven = 0) { this.d = d; this.pick = prewoven; this.phase = 0; this.clothFor = -1; this.draw(); }
    play(on) {
      this.playing = on;
      if (on && !this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); }
    }
    stop() { this.playing = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    tick(t) {
      this.raf = 0;
      if (!this.playing) return;
      const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
      const before = this.phase;
      this.phase += dt * this.speed * 0.9;
      if (before < 0.72 && this.phase >= 0.72) this.clack();
      if (before < 0.2 && this.phase >= 0.2) this.swish();
      if (this.phase >= 1) { this.phase = 0; this.pick++; }
      this.draw();
      this.raf = requestAnimationFrame(tt => this.tick(tt));
    }
    step() { this.phase = 0; this.pick++; this.clack(); this.draw(); }
    ensureAudio() {
      if (!this.sound) return null;
      if (!this.audio) { try { this.audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (this.audio.state === 'suspended') this.audio.resume();
      return this.audio;
    }
    noise(dur, freq, q, gain) {
      const A = this.ensureAudio(); if (!A) return;
      const n = Math.floor(A.sampleRate * dur), buf = A.createBuffer(1, n, A.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      const src = A.createBufferSource(); src.buffer = buf;
      const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = A.createGain(); g.gain.value = gain;
      src.connect(f); f.connect(g); g.connect(A.destination); src.start();
    }
    clack() { this.noise(0.09, 420, 2, 0.9); }
    swish() { this.noise(0.35, 2400, 0.7, 0.12); }

    draw() {
      const d = this.d; if (!d) return;
      const cv = this.cv, ctx = this.ctx;
      const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 900, Hh = cv.clientHeight || 540;
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = Hh * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#2a211b'; ctx.fillRect(0, 0, W, Hh);
      const E = d.ends, P = d.picks, nE = Math.min(E * Math.max(1, Math.floor(96 / E)), 120);
      const left = 70, right = W - 170, cw = (right - left) / nE;
      const pk = H.mod(this.pick, P), ph = this.phase;
      const lift = d.lift(pk);
      const liftAmt = ph < 0.15 ? ph / 0.15 : ph < 0.8 ? 1 : Math.max(0, 1 - (ph - 0.8) / 0.2);
      // geometry
      const beamY = 22, shaftTop = 60, shaftGap = Math.min(18, 150 / d.shafts), shaftBot = shaftTop + d.shafts * shaftGap;
      const reedRest = shaftBot + 34, fell = reedRest + 70;
      const beat = ph > 0.62 && ph < 0.82 ? Math.sin((ph - 0.62) / 0.2 * Math.PI) : 0;
      const reedY = reedRest + beat * (fell - reedRest - 6);
      // warp beam
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(left - 30, beamY - 10, right - left + 60, 20);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(left - 30, beamY - 10, right - left + 60, 5);
      // warp threads
      for (let i = 0; i < nE; i++) {
        const e = i % E, s = d.threading[e], up = s >= 0 && (lift >> s & 1);
        const c = d.palette[d.warpColors[e]] || [200, 200, 200];
        const x = left + (i + 0.5) * cw;
        const b = up ? 1 + 0.25 * liftAmt : 1 - 0.25 * liftAmt;
        ctx.strokeStyle = H.hex(c.map(v => v * b));
        ctx.lineWidth = Math.max(1, cw * 0.6);
        ctx.beginPath(); ctx.moveTo(x, beamY + 10); ctx.lineTo(x, fell); ctx.stroke();
      }
      // shafts and heddles
      for (let s = 0; s < d.shafts; s++) {
        const up = lift >> s & 1, y = shaftTop + (d.shafts - 1 - s) * shaftGap - (up ? liftAmt * 4 : 0);
        ctx.fillStyle = up && liftAmt > 0 ? '#c9a46a' : '#7a5a3c';
        ctx.fillRect(left - 14, y, right - left + 28, Math.max(3, shaftGap * 0.35));
        ctx.fillStyle = '#d8cbb5'; ctx.font = '11px ui-monospace, monospace'; ctx.textAlign = 'right';
        ctx.fillText(String(s + 1), left - 20, y + shaftGap * 0.35);
        for (let i = 0; i < nE; i++) if (d.threading[i % E] === s) {
          ctx.fillStyle = '#f3ead6'; ctx.beginPath(); ctx.arc(left + (i + 0.5) * cw, y + shaftGap * 0.18, Math.max(1.4, cw * 0.28), 0, 6.3); ctx.fill();
        }
      }
      // cloth (newest pick at the fell)
      const woven = this.pick + (ph >= 0.72 ? 1 : 0);
      if (this.clothFor !== woven) this.renderCloth(woven, right - left, Hh - fell);
      ctx.drawImage(this.cloth, left, fell, this.cloth.width / dpr, this.cloth.height / dpr);
      // breast beam shadow
      const gr = ctx.createLinearGradient(0, Hh - 40, 0, Hh); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.5)');
      ctx.fillStyle = gr; ctx.fillRect(left, Hh - 40, right - left, 40);
      // the weft in the shed
      const wc = d.palette[d.weftColors[pk]] || [200, 60, 60];
      if (ph >= 0.2 && ph < 0.75) {
        const prog = H.clamp((ph - 0.2) / 0.42, 0, 1), dir = this.pick % 2 ? -1 : 1;
        const sx = dir > 0 ? left - 40 + prog * (right - left + 80) : right + 40 - prog * (right - left + 80);
        const wy = reedY + 18 + (fell - reedY - 18) * Math.max(0, (ph - 0.62) / 0.13);
        ctx.strokeStyle = H.hex(wc); ctx.lineWidth = 2.5 * (d.weftScale[pk] || 1);
        ctx.beginPath(); ctx.moveTo(dir > 0 ? left - 40 : right + 40, wy); ctx.lineTo(sx, wy); ctx.stroke();
        if (prog < 1) this.shuttle(ctx, sx, wy, dir, wc);
      }
      // reed / beater
      ctx.fillStyle = '#4b3523'; ctx.fillRect(left - 24, reedY - 6, right - left + 48, 12);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(left - 24, reedY - 6, right - left + 48, 3);
      // treadles
      const tx = right + 40, tw = Math.min(14, 110 / d.treadles);
      const press = d.treadling[pk];
      ctx.fillStyle = '#d8cbb5'; ctx.font = '12px ui-sans-serif, system-ui'; ctx.textAlign = 'left';
      ctx.fillText('treadles', tx, shaftTop - 12);
      for (let t = 0; t < d.treadles; t++) {
        const down = press >> t & 1;
        const y0 = shaftTop + (down ? liftAmt * 30 : 0);
        ctx.fillStyle = down ? '#e0a419' : '#7a5a3c';
        ctx.fillRect(tx + t * (tw + 3), y0, tw, 120);
      }
      // label
      const shafts = []; for (let s = 0; s < d.shafts; s++) if (lift >> s & 1) shafts.push(s + 1);
      const treads = []; for (let t = 0; t < d.treadles; t++) if (press >> t & 1) treads.push(t + 1);
      if (this.info) this.info(`Pick ${this.pick + 1} (row ${pk + 1} of the repeat) · treadle ${treads.join(' + ') || 'none'} · lifting shaft${shafts.length === 1 ? '' : 's'} ${shafts.join(', ') || 'none'}`);
    }
    shuttle(ctx, x, y, dir, wc) {
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = '#b98b55'; ctx.beginPath();
      ctx.moveTo(-34, 0); ctx.quadraticCurveTo(-20, -9, 0, -9); ctx.quadraticCurveTo(20, -9, 34, 0); ctx.quadraticCurveTo(20, 9, 0, 9); ctx.quadraticCurveTo(-20, 9, -34, 0); ctx.fill();
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(-14, -4, 28, 8);
      ctx.fillStyle = H.hex(wc); ctx.fillRect(-11, -3, 22, 6);
      ctx.restore();
    }
    renderCloth(woven, w, h) {
      const dpr = window.devicePixelRatio || 1, d = this.d;
      const cell = Math.max(2, (w / Math.min(d.ends * Math.max(1, Math.floor(96 / d.ends)), 120)));
      const rows = Math.ceil(h / (cell * 0.7)) + 2;
      const first = Math.max(0, woven - rows);
      const sub = d.clone();
      const n = woven - first;
      this.clothFor = woven;
      const cv = this.cloth;
      cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (n <= 0) return;
      // a draft whose picks are the woven ones, newest first
      sub.treadling = []; sub.weftColors = []; sub.weftScale = [];
      for (let i = woven - 1; i >= first; i--) { const p = H.mod(i, d.picks); sub.treadling.push(d.treadling[p]); sub.weftColors.push(d.weftColors[p]); sub.weftScale.push(d.weftScale[p]); }
      // sub pick 0 is the newest, drawn at the top of the cloth, right against the fell
      H.renderCloth(ctx, sub, cv.width, cv.height, { cell: cell * dpr, rows: n });
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
