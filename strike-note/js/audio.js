/* Strike Note: playing bells through Web Audio. */
(function () {
  'use strict';
  let ctx = null, master, dry, wet;
  let volume = 0.7;
  const SR = 44100;

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(comp); comp.connect(ctx.destination);
    dry = ctx.createGain(); dry.connect(master);
    // A stone tower: dense decaying noise that loses its treble as it goes.
    const len = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, len, ctx.sampleRate), rnd = SN.rng(99);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; lp += (0.5 * Math.exp(-t * 1.6) + 0.06) * ((rnd() * 2 - 1) - lp); d[i] = i < 300 ? 0 : lp * Math.exp(-t * 3.4); }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(master);
    return ctx;
  }
  function buffer(samples) { const b = ctx.createBuffer(1, samples.length, SR); b.copyToChannel(samples, 0); return b; }
  /** Play a buffer; returns a handle whose hush() fades it out. */
  function play(buf, o) {
    o = o || {}; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = o.gain == null ? 1 : o.gain; s.connect(g);
    let out = g; if (ctx.createStereoPanner && o.pan) { out = ctx.createStereoPanner(); out.pan.value = o.pan; g.connect(out); }
    out.connect(dry); out.connect(wet);
    s.start(o.when || 0);
    return { hush(at, tau) { g.gain.setTargetAtTime(0, at || ctx.currentTime, tau || 0.12); try { s.stop((at || ctx.currentTime) + (tau || 0.12) * 8); } catch (e) { /* already stopped */ } } };
  }
  function tone(f, secs) {
    const n = Math.floor(SR * secs), a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; a[i] = 0.32 * Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 60) * Math.exp(-t * 1.5) * Math.min(1, (n - i) / 2000); }
    return a;
  }
  function wav(samples) {
    const b = new DataView(new ArrayBuffer(44 + samples.length * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, SR, true); b.setUint32(28, SR * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    return new Blob([b], { type: 'audio/wav' });
  }
  SN.audio = { SR, start, buffer, play, tone, wav, now: () => ctx ? ctx.currentTime : 0, setVolume(v) { volume = v; if (master) master.gain.value = v; } };

  // Small shared helpers.
  SN.$ = id => document.getElementById(id);
  SN.store = {
    get(k, d) { try { const v = localStorage.getItem('strike-note:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('strike-note:' + k, JSON.stringify(v)); } catch (e) { /* full or private */ } },
  };
  SN.fit = c => { const d = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h }; };
  SN.font = px => px + 'px "Gill Sans", "Gill Sans MT", Optima, Candara, "Trebuchet MS", sans-serif';
  let tt; SN.toast = t => { const e = SN.$('toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3200); };
  SN.save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  SN.COL = { hum: '#2f62b8', prime: '#0f8f7a', tierce: '#c8402f', quint: '#8a56c2', nominal: '#b87410' };
  SN.signed = (v, d) => { const s = Math.abs(v).toFixed(d || 0); return (+s === 0 ? '' : v > 0 ? '+' : '−') + s; };
})();
