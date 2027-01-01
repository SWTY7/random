/* Strike Note: the bell in bronze, bending in one partial at a time (WebGL 2). */
(function () {
  'use strict';
  const NA = 144;
  const VS = `#version 300 es
  in float ang; in vec2 rz; in vec2 nrm; in vec3 disp; in float wn;
  uniform float m, amp; uniform vec4 rot; uniform vec3 view; uniform float zc;
  out vec3 vN; out float vW; out vec3 vP;
  vec3 turn(vec3 p){ p = vec3(rot.x*p.x + rot.y*p.z, p.y, -rot.y*p.x + rot.x*p.z); return vec3(p.x, rot.z*p.y - rot.w*p.z, rot.w*p.y + rot.z*p.z); }
  void main(){
    float c = cos(m*ang), s = sin(m*ang), ca = cos(ang), sa = sin(ang);
    float r = rz.x + disp.x*c*amp, z = rz.y + disp.y*c*amp, t = disp.z*s*amp;
    vec3 p = vec3(r*ca - t*sa, z - zc, r*sa + t*ca);
    float tilt = m*wn*s*amp/max(rz.x, .04);
    vec3 n = normalize(vec3(nrm.x*ca - tilt*sa, nrm.y, nrm.x*sa + tilt*ca));
    p = turn(p); vN = turn(n); vP = p; vW = wn*c;
    float d = 2.75 - p.z;
    gl_Position = vec4(p.x*view.x, (p.y + .04)*view.y, (d - 1.9)*.6 - .6*d*.0 - .5, d/2.75*view.z);
    gl_Position.z = (d - 2.75)*.5*gl_Position.w;
  }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vN; in float vW; in vec3 vP; uniform float tint; out vec4 o;
  void main(){
    vec3 n = normalize(vN); bool back = n.z < 0.; if (back) n = -n;
    vec3 L = normalize(vec3(-.5,.75,.65)), L2 = normalize(vec3(.9,.1,.35)), H = normalize(L + vec3(0,0,1));
    vec3 base = vec3(.70,.47,.20);
    vec3 pole = vW > 0. ? vec3(.86,.26,.17) : vec3(.16,.42,.86);
    base = mix(base, pole, tint*.85*smoothstep(0., 1., abs(vW)));
    float d = max(dot(n,L),0.), d2 = max(dot(n,L2),0.), sp = pow(max(dot(n,H),0.), 38.), rim = pow(1.-max(n.z,0.), 3.);
    vec3 c = base*(.22 + .85*d + .28*d2) + vec3(1.,.86,.6)*sp*.5 + vec3(.5,.62,.66)*rim*.22;
    float node = 1. - smoothstep(.7, 1.7, abs(vW)/max(fwidth(vW),1e-5));
    c = mix(c, vec3(1.,.96,.84), node*.75*tint);
    o = vec4(pow(c, vec3(.88)), 1.);
  }`;
  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) return null;
    const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); return q; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const U = {}; for (const k of ['m', 'amp', 'rot', 'view', 'zc', 'tint']) U[k] = gl.getUniformLocation(pr, k);
    const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    [['ang', 1, 0], ['rz', 2, 4], ['nrm', 2, 12], ['disp', 3, 20], ['wn', 1, 32]].forEach(([k, n, o]) => { const l = gl.getAttribLocation(pr, k); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o); });
    let count = 0, yaw = 0.5, pitch = 0.32, mode = null, zc = 0.4, energy = 1, still = false;
    function set(sol, md) {
      mode = md; const { g, M } = sol, ns = M.ns, X = md.x;
      zc = Math.max(...g.oZ) / 2;
      let mx = 1e-12; const wo = SN.acoustics.normalShape(sol, md, false); for (const v of wo) mx = Math.max(mx, Math.abs(v));
      // Closed outline: up the outside, back down the inside.
      const ring = []; for (let s = 0; s < ns; s++) ring.push([s, 2]); for (let s = ns - 1; s >= 0; s--) ring.push([s, 0]);
      const V = new Float32Array(ring.length * (NA + 1) * 9); let k = 0;
      for (const [s, side] of ring) {
        const n = M.nodeOf[s][side], sg = side ? -1 : 1, i3 = n * 3;
        for (let a = 0; a <= NA; a++) {
          V[k++] = a / NA * 2 * Math.PI; V[k++] = M.R[n]; V[k++] = M.Z[n]; V[k++] = sg * g.nR[s]; V[k++] = sg * g.nZ[s];
          V[k++] = X[i3] / mx; V[k++] = X[i3 + 1] / mx; V[k++] = X[i3 + 2] / mx; V[k++] = wo[s] / mx;
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER, V, gl.DYNAMIC_DRAW);
      if (!count) {
        const I = []; const R = ring.length;
        for (let r = 0; r < R; r++) for (let a = 0; a < NA; a++) { const p = r * (NA + 1) + a, q = ((r + 1) % R) * (NA + 1) + a; I.push(p, q, p + 1, p + 1, q, q + 1); }
        count = I.length; gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.STATIC_DRAW);
      }
    }
    let drag = null;
    canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * 0.01; pitch = Math.max(-1.45, Math.min(1.45, drag[3] + (e.clientY - drag[1]) * 0.01)); });
    canvas.addEventListener('pointerup', () => { drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; });
    function draw(t) {
      if (!mode) return;
      const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const s = Math.min(w / 1.25, h / 1.45);
      gl.uniform3f(U.view, 2 * s / w, 2 * s / h, 1); gl.uniform1f(U.zc, zc); gl.uniform1f(U.m, mode.m);
      if (!drag && !still) yaw += 0.0016;
      gl.uniform4f(U.rot, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
      energy += (1 - energy) * 0.02;
      gl.uniform1f(U.amp, (still ? 0.05 : 0.05 * energy * Math.sin(t * 5.2))); gl.uniform1f(U.tint, 0.62);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    }
    still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { set, draw, kick() { energy = 2.2; } };
  }
  SN.view3d = { create };
})();
