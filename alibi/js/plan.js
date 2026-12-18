// Alibi: the floor plan. Rooms, walls with door gaps, the garden, and tokens for the guests.
'use strict';
(function (G) {
  const AL = G.AL;
  const S = 26, TOP = 52, R = 11;
  const NS = 'http://www.w3.org/2000/svg';

  class Plan {
    constructor(svg, c, on) {
      this.svg = svg; this.c = c; this.on = on || {};
      const m = c.manor;
      this.vb = { x: -3 * S - 8, y: 0, w: (m.W + 6) * S + 16, h: TOP + (m.H + 5) * S + 8 };
      svg.setAttribute('viewBox', `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      this.drawStatic();
    }
    px(x) { return x * S; }
    py(y) { return TOP + y * S; }
    centre(r) {
      const room = this.c.manor.rooms[r];
      if (room.kind === 'garden') return { x: this.px(room.x + room.w / 2), y: this.py(room.y + 2.9) };
      return { x: this.px(room.x + room.w / 2), y: this.py(room.y + room.h / 2) + 8 };
    }
    // Position of the i-th of k tokens in a room.
    slot(r, i, k) {
      const room = this.c.manor.rooms[r];
      const c = this.centre(r);
      const wpx = room.w * S - 16;
      const per = Math.max(1, Math.min(k, Math.floor(wpx / (2 * R + 4))));
      const rows = Math.ceil(k / per);
      const row = Math.floor(i / per), col = i % per;
      const inRow = row === rows - 1 ? k - per * (rows - 1) : per;
      return { x: c.x + (col - (inRow - 1) / 2) * (2 * R + 4), y: c.y + (row - (rows - 1) / 2) * (2 * R + 4) };
    }
    doorPoint(a, b) {
      const d = this.c.manor.doors.find(d => d.a === a && d.b === b || d.a === b && d.b === a);
      return d ? { x: this.px(d.x), y: this.py(d.y) } : null;
    }

    drawStatic() {
      const { svg, c } = this, m = c.manor;
      let s = `<defs>
        <pattern id="chk" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><rect width="${S}" height="${S}" fill="#ece2cc"/><rect width="${S / 2}" height="${S / 2}" fill="#e2d5ba"/><rect x="${S / 2}" y="${S / 2}" width="${S / 2}" height="${S / 2}" fill="#e2d5ba"/></pattern>
        <pattern id="brd" width="${S}" height="8" patternUnits="userSpaceOnUse"><rect width="${S}" height="8" fill="#efe4cc"/><path d="M0 7.5 H${S}" stroke="#e1d2b3" stroke-width="1"/></pattern>
        <pattern id="tile" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#e9e3d6"/><path d="M0 0 H12 M0 0 V12" stroke="#d6ccb8" stroke-width="1"/></pattern>
        <pattern id="grass" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#cdd8b6"/><path d="M2 8 l1 -3 M7 4 l1 -3" stroke="#b5c49a" stroke-width="1"/></pattern>
        <filter id="soft"><feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-opacity=".35"/></filter>
      </defs>`;
      // Garden.
      const g = m.rooms[m.garden];
      s += `<rect class="room-fill" x="${this.px(g.x)}" y="${this.py(g.y)}" width="${g.w * S}" height="${g.h * S}" rx="14" fill="url(#grass)"/>`;
      const rng = new AL.RNG(AL.hashSeed(m.name));
      for (let i = 0; i < 22; i++) {
        const x = this.px(g.x + 0.6 + rng.next() * (g.w - 1.2)), y = this.py(g.y + 2.6 + rng.next() * 2.1);
        if (Math.abs(y - this.centre(g.id).y) < 22 && Math.abs(x - this.centre(g.id).x) < 140) continue;
        s += `<circle cx="${x}" cy="${y}" r="${5 + rng.next() * 6}" fill="#9fb284" opacity=".8"/>`;
      }
      s += `<path d="M${this.px(g.x + 1)} ${this.py(g.y + 1.4)} H${this.px(g.x + g.w - 1)}" stroke="#e8dfc7" stroke-width="12" stroke-linecap="round"/>`;
      // Rooms.
      const fillFor = r => r.id === m.hall ? 'url(#chk)' : r.id === m.kitchen ? 'url(#tile)' : r.name === 'Orangery' ? '#e3e8d2' : 'url(#brd)';
      for (const r of m.rooms) {
        if (r.kind === 'garden') continue;
        s += `<rect class="room-fill" x="${this.px(r.x)}" y="${this.py(r.y)}" width="${r.w * S}" height="${r.h * S}" fill="${fillFor(r)}"/>`;
      }
      s += `<g id="shades"></g>`;
      // Walls: every room outline, then the outer wall heavier, then door gaps over them.
      for (const r of m.rooms) if (r.kind !== 'garden') s += `<rect class="wall" x="${this.px(r.x)}" y="${this.py(r.y)}" width="${r.w * S}" height="${r.h * S}"/>`;
      s += `<rect class="wall outer" x="${this.px(0)}" y="${this.py(0)}" width="${m.W * S}" height="${m.H * S}"/>`;
      for (const d of m.doors) {
        const x = this.px(d.x), y = this.py(d.y), h = S * 0.55;
        if (d.vertical) {
          s += `<line class="door" x1="${x}" y1="${y - h}" x2="${x}" y2="${y + h}"/>`;
          s += `<path class="door-swing" d="M${x} ${y - h} A${2 * h} ${2 * h} 0 0 1 ${x + 2 * h * 0.7} ${y + h * 0.4}"/>`;
        } else {
          s += `<line class="door" x1="${x - h}" y1="${y}" x2="${x + h}" y2="${y}" ${d.b === m.garden ? 'style="stroke:#cdd8b6"' : ''}/>`;
          s += `<path class="door-swing" d="M${x - h} ${y} A${2 * h} ${2 * h} 0 0 0 ${x + h * 0.4} ${y - 2 * h * 0.7}"/>`;
        }
      }
      // Labels and markers.
      for (const r of m.rooms) {
        const words = r.name.split(' ');
        const narrow = r.kind !== 'garden' && r.w * S < r.name.length * 7.2 + 10;
        const lx = this.px(r.x + r.w / 2), ly = r.kind === 'garden' ? this.py(r.y + 4.7) : this.py(r.y) + 16;
        if (narrow && words.length > 1) s += `<text class="room-label" x="${lx}" y="${ly}">${words[0]}<tspan x="${lx}" dy="13">${words.slice(1).join(' ')}</tspan></text>`;
        else s += `<text class="room-label" x="${lx}" y="${ly}">${r.name}</text>`;
        if (r.id === c.bodyRoom) s += `<g transform="translate(${this.px(r.x + r.w) - 15} ${this.py(r.y + r.h) - 15})"><title>The body was found here</title><circle r="9" fill="#8b1e1e"/><path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="#fff" stroke-width="2.2"/></g>`;
        if (r.id === c.weaponRoom) s += `<g transform="translate(${this.px(r.x) + 15} ${this.py(r.y + r.h) - 15})"><title>${AL.cap(c.weapon.name)} was kept here</title><rect x="-8" y="-8" width="16" height="16" rx="3" transform="rotate(45)" fill="#b8955a"/><circle r="2.5" fill="#fff"/></g>`;
      }
      s += `<g id="hits">`;
      for (const r of m.rooms) s += `<rect class="room-hit" data-room="${r.id}" x="${this.px(r.x)}" y="${this.py(r.y)}" width="${r.w * S}" height="${r.h * S}" ${r.kind === 'garden' ? 'rx="14"' : ''}><title>${r.name}: ${r.desc}</title></rect>`;
      s += `</g><g id="tray"></g><g id="tokens"></g>`;
      svg.innerHTML = s;
      this.gTokens = svg.querySelector('#tokens');
      this.gShades = svg.querySelector('#shades');
      this.gTray = svg.querySelector('#tray');
      svg.querySelector('#hits').addEventListener('click', e => { const r = e.target.closest('[data-room]'); if (r && this.on.room) this.on.room(+r.dataset.room); });
      this.gTokens.addEventListener('click', e => { const t = e.target.closest('[data-p]'); if (t && this.on.token) this.on.token(+t.dataset.p); });
      this.gTray.addEventListener('click', e => { const t = e.target.closest('[data-p]'); if (t && this.on.token) this.on.token(+t.dataset.p); });
    }

    tokenSVG(p, x, y, cls, extra = '') {
      const person = this.c.people[p];
      const dead = cls.includes('dead');
      return `<g class="token ${cls}" data-p="${p}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" filter="url(#soft)">${extra}` +
        `<circle class="bg" r="${R}" fill="${dead ? '#3b332c' : `hsl(${person.hue} 45% 38%)`}"/>` +
        (cls.includes('conf') ? `<circle class="ring" r="${R + 4}"/>` : '') +
        `<text>${dead ? '✝' : person.initials}</text><title>${person.name}</title></g>`;
    }

    // tokens: [{p, room, cls}], unknown: [p], shades: Map(room -> class)
    render({ tokens, unknown, shades, selected }) {
      let sh = '';
      for (const [r, cls] of shades || []) {
        const room = this.c.manor.rooms[r];
        sh += `<rect class="${cls}" x="${this.px(room.x)}" y="${this.py(room.y)}" width="${room.w * S}" height="${room.h * S}" ${room.kind === 'garden' ? 'rx="14"' : ''}/>`;
      }
      this.gShades.innerHTML = sh;
      const byRoom = new Map();
      for (const t of tokens) { if (!byRoom.has(t.room)) byRoom.set(t.room, []); byRoom.get(t.room).push(t); }
      let s = '';
      for (const [r, list] of byRoom) {
        list.sort((a, b) => a.p - b.p);
        list.forEach((t, i) => { const q = this.slot(r, i, list.length); s += this.tokenSVG(t.p, q.x, q.y, t.cls + (t.p === selected ? ' sel' : '')); });
      }
      this.gTokens.innerHTML = s;
      let tr = '';
      if (unknown && unknown.length) {
        tr += `<text class="lbl" x="${this.px(0)}" y="26">Whereabouts unknown</text>`;
        unknown.forEach((p, i) => { tr += this.tokenSVG(p, this.px(0) + 150 + i * (2 * R + 6), 22, 'inf' + (p === selected ? ' sel' : '')); });
      }
      this.gTray.innerHTML = `<g class="unknown-tray">${tr}</g>`;
    }

    // Free positions, for the replay animation: [{p, x, y, cls}]
    renderFree(list, selected) {
      this.gShades.innerHTML = '';
      this.gTray.innerHTML = '';
      this.gTokens.innerHTML = list.map(t => this.tokenSVG(t.p, t.x, t.y, (t.cls || '') + (t.p === selected ? ' sel' : ''))).join('');
    }
  }

  AL.Plan = Plan;
})(typeof window !== 'undefined' ? window : globalThis);
