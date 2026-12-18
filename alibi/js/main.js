// Alibi: the detective's desk. Wires the case to the page: the plan, the timeline, interviews, the sergeant,
// the accusation and the solution with a replay of what really happened.
'use strict';
(function () {
  const AL = window.AL;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  let c, K, plan, st;   // case, knowledge, plan view, progress state
  const ui = { tick: AL.DINNER_END, view: 'plan', tab: 'file', selected: -1, who: -1, replay: null, lastAnswer: -1 };

  // ---- Case lifecycle -----------------------------------------------------------------------------------------
  function todaySeed() { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  const saveKey = () => `alibi:v1:${c.diffKey}:${c.seed}`;
  function save() { store.set(saveKey(), st); }

  function load(seed, diff) {
    stopReplay();
    c = AL.generateCase(seed, diff);
    K = new AL.Knowledge(c);
    st = store.get(`alibi:v1:${diff}:${seed}`, null) || { asked: [], solved: null, sergeant: [] };
    st.sergeant = st.sergeant || [];
    for (const q of st.asked) applyQuestion(q, true);
    ui.tick = AL.DINNER_END; ui.selected = -1; ui.lastAnswer = -1;
    ui.who = c.people.find(p => p.id !== c.victim).id;
    location.hash = `s=${seed}&d=${diff}`;
    $('#case-title').textContent = `${c.story.title}, ${c.date}`;
    document.title = `Alibi: ${c.story.title}`;
    plan = new AL.Plan($('#plan'), c, { room: onRoom, token: p => select(p === ui.selected ? -1 : p) });
    const tk = $('#tick');
    tk.min = AL.DINNER_END - 1; tk.max = c.sim.tDisc; tk.value = ui.tick;
    renderAll();
    setTab(st.solved ? 'solution' : 'file');
  }

  function used() { return st.asked.reduce((n, q) => n + (q.type === 'sergeant' ? 2 : 1), 0); }
  function left() { return c.budget - used(); }

  // Ask a question: reveal statements, store the answer.
  function applyQuestion(q, silent) {
    if (q.type === 'sergeant') return null;
    const r = q.type === 'account' ? AL.Testimony.Q.account(c, q.p, q.s) : q.type === 'seen' ? AL.Testimony.Q.seen(c, q.p, q.q) : AL.Testimony.Q.weapon(c, q.p);
    K.add(r.reveal);
    q.text = r.text;
    return r;
  }
  const sameQ = (a, b) => a.type === b.type && a.p === b.p && a.s === b.s && a.q === b.q;
  function ask(q) {
    if (st.solved) return toast('The case is closed.');
    if (st.asked.some(x => sameQ(x, q))) return toast('You have asked that already. It is in the transcript.');
    if (left() < 1) return toast('No questions left. The constables are at the door: time to name someone.');
    applyQuestion(q);
    st.asked.push(q);
    ui.lastAnswer = st.asked.length - 1;
    save();
    if (q.type === 'account') { ui.tick = Math.min(q.s + 1, c.sim.tDisc); }
    renderAll();
    if (left() === 0) toast('That was your last question. Look over your notes, then accuse.');
  }

  // ---- Rendering ----------------------------------------------------------------------------------------------
  function renderAll() {
    renderBudget();
    renderPlan();
    if (ui.view === 'grid') renderGrid();
    renderFile(); renderGuests(); renderInterview(); renderLog();
    if (st.solved) renderSolution();
    $('#btn-play').hidden = !st.solved;
    $('#btn-accuse').disabled = !!st.solved;
    $('#btn-sergeant').disabled = !!st.solved || left() < 2;
    const n = st.asked.filter(q => q.type !== 'sergeant').length;
    $('#tabs [data-tab=log]').innerHTML = `Transcript${n ? `<span class="badge">${n}</span>` : ''}`;
    let sol = $('#tabs [data-tab=solution]');
    if (st.solved && !sol) { sol = document.createElement('button'); sol.dataset.tab = 'solution'; sol.textContent = 'Solution'; $('#tabs').appendChild(sol); }
    if (!st.solved && sol) sol.remove();
  }

  function renderBudget() {
    const u = used(), b = c.budget;
    let pips = '';
    for (let i = 0; i < b; i++) pips += `<span class="pip ${i < u ? 'used' : ''}"></span>`;
    $('#budget').innerHTML = `<span><b>${Math.max(0, b - u)}</b> question${b - u === 1 ? '' : 's'} left</span><span class="pips">${pips}</span>`;
  }

  function tickLabel(t) {
    if (t < AL.DINNER_END) return `<b>${AL.clock(0)}–${AL.clock(AL.DINNER_END - 1)}</b> dinner`;
    const inDW = t >= c.deathWindow[0] && t <= c.deathWindow[1];
    return `<b>${AL.clock(t)}</b> ${t === c.sim.tDisc ? 'the body is found' : inDW ? '<span style="color:var(--ox)">doctor\'s window</span>' : ''}`;
  }

  function renderPlan() {
    const t = ui.tick;
    $('#tick').value = t;
    $('#tick-label').innerHTML = tickLabel(t);
    if (ui.replay) return;
    if (st.solved && ui.truth) { drawTruth(t, 0); setTrace(); return; }
    const tokens = [], unknown = [];
    for (const p of c.people) {
      if (t < AL.DINNER_END) { tokens.push({ p: p.id, room: c.manor.dining, cls: 'self' }); continue; }
      if (p.id === c.victim && t === c.sim.tDisc) { tokens.push({ p: p.id, room: c.bodyRoom, cls: 'dead' }); continue; }
      const ce = K.cell(p.id, t);
      if (ce.rooms.length) {
        for (const r of ce.rooms) {
          const self = ce.claims.some(x => x.room === r && x.kind === 'self');
          tokens.push({ p: p.id, room: r, cls: (self ? 'self' : 'seen') + (ce.conflict ? ' conf' : '') });
        }
        continue;
      }
      const d = K.domain(p.id);
      if (d.ok && AL.popcount(d.D[t]) === 1) tokens.push({ p: p.id, room: AL.bits(d.D[t])[0], cls: 'inf' });
      else unknown.push(p.id);
    }
    const shades = new Map();
    if (ui.selected >= 0 && t >= AL.DINNER_END) {
      const d = K.domain(ui.selected);
      if (d.ok && d.D[t] !== c.solver.full) for (const r of AL.bits(d.D[t])) shades.set(r, AL.popcount(d.D[t]) === 1 ? 'shade-certain' : 'shade-possible');
    }
    plan.render({ tokens, unknown, shades, selected: ui.selected });
    setTrace();
  }

  function setTrace(extra) {
    const el = $('#trace-info');
    if (extra) { el.innerHTML = extra; return; }
    const t = ui.tick;
    if (ui.selected < 0 || t < AL.DINNER_END) {
      el.innerHTML = t < AL.DINNER_END ? 'Everyone was at dinner together until twenty to eight.' : '<span class="dim">Click a guest to see where they could have been. Click a room for what is known about it.</span>';
      return;
    }
    const p = c.people[ui.selected];
    if (st.solved && ui.truth) { el.innerHTML = `${esc(p.name)} was really in the ${c.manor.rooms[c.sim.track[p.id][t]].name}.`; return; }
    const d = K.domain(p.id);
    if (!d.ok) { el.innerHTML = `<span class="x">What you have heard about ${esc(p.name)} does not hang together.</span> Somebody is lying. Check the timeline for red cells, or for a journey too long for the time.`; return; }
    const m = d.D[t];
    const names = AL.bits(m).map(r => c.manor.rooms[r].name);
    el.innerHTML = m === c.solver.full ? `${esc(p.name)} at ${AL.clock(t)}: nothing known; could be anywhere.`
      : names.length === 1 ? `${esc(p.name)} at ${AL.clock(t)}: <b>${names[0]}</b>, by what you have heard.`
      : `${esc(p.name)} at ${AL.clock(t)}: one of ${AL.listJoin(names.map(n => `<b>${n}</b>`), 'or')}, given what you have heard and how far a person can walk.`;
  }

  function onRoom(r) {
    const room = c.manor.rooms[r], t = ui.tick;
    if (t < AL.DINNER_END) return setTrace(`<b>${room.name}</b>: ${room.desc}.`);
    const here = [];
    for (const p of c.people) {
      const ce = K.cell(p.id, t);
      const cl = ce.claims.filter(x => x.room === r);
      if (cl.length) here.push(`${esc(p.name)} (${cl.map(x => x.src === p.id ? 'says so' : 'seen by ' + esc(c.people[x.src].name)).join(', ')})`);
    }
    const emptyBy = K.list.filter(s => s.kind === 'at' && s.t === t && s.room === r && !s.open);
    let s = `<b>${room.name}</b> at ${AL.clock(t)}: ${here.length ? here.join('; ') : 'nobody you know of'}.`;
    if (emptyBy.length) s += ` <span class="dim">Accounts from in the room are complete: anyone else was elsewhere.</span>`;
    if (r === c.weaponRoom) {
      const ws = K.list.filter(x => x.kind === 'weapon').sort((a, b) => a.t - b.t);
      s += ` ${AL.cap(c.weapon.name)}: ${ws.length ? ws.map(x => `${x.present ? 'there' : 'gone'} at ${AL.clock(x.t)} (${esc(c.people[x.sp].name)})`).join(', ') : 'nobody has told you when they saw it.'}`;
    }
    setTrace(s + ` <span class="dim">${room.desc}.</span>`);
  }

  function renderGrid() {
    AL.renderGrid($('#grid'), c, K, { tick: ui.tick, selected: ui.selected, truth: st.solved && ui.truth });
  }

  function renderFile() {
    const s = c.story;
    const diffName = AL.DIFFICULTY[c.diffKey].label;
    $('#tab-file').innerHTML = `
      <h2>${esc(s.title)}</h2>
      <p class="lede">${esc(s.lede)}</p>
      <div class="exhibit"><span class="lbl">Cause of death</span>${esc(s.cause)}</div>
      <div class="exhibit"><span class="lbl">The doctor</span>${esc(s.doctor)}</div>
      <div class="exhibit note"><span class="lbl">Found on the body</span>${esc(s.note)}</div>
      <h3>What you can rely on</h3>
      <ol class="rules">${c.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>
      <h3>How to work</h3>
      <p class="small">Interview guests about where they were, whom they saw, and the weapon. Each question costs one of your ${c.budget}. Their answers go on the plan and the timeline: bold for what someone says of themselves, blue for what others saw. A red cell means two accounts clash. Clashes are not the only tell: a journey can be too long for the time, too.</p>
      <p class="small">Then ask yourself, for each guest: <i>if this one did it, and everyone else is telling the truth, could the evening have happened?</i> Only one guest survives that question.</p>
      <div class="meta"><span>${diffName}</span>·<span>case no. ${c.seed}</span>·<span>${c.people.length - 1} suspects, ${c.manor.rooms.length} rooms</span>·<button id="btn-copy" class="small">Copy link</button></div>`;
    $('#btn-copy').onclick = () => {
      const url = location.href;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link copied. Same case, same answer, on any machine.'), () => toast(url));
      else toast(url);
    };
  }

  function renderGuests() {
    const v = c.people[c.victim];
    let h = `<div class="guest victim"><div>${AL.portrait(v, 64, { dim: true, cross: true })}</div><div><div class="nm">${esc(v.full)} ✝</div><div class="rl">${esc(v.role)}; your host, and the victim</div></div></div>`;
    for (const p of c.people) {
      if (p.id === c.victim) continue;
      h += `<div class="guest" data-p="${p.id}"><div>${AL.portrait(p, 64)}</div><div>
        <div class="nm"><span class="chipdot" style="background:hsl(${p.hue} 45% 38%)"></span>${esc(p.full)}</div>
        <div class="rl">${esc(p.role)}; ${esc(v.first)}'s ${esc(p.relation)}. ${AL.cap(p.temper.t)}.</div>
        <div class="mt"><i>Motive</i>${esc(AL.cap(p.pr === 'they' ? 'they' : p.pr))} ${esc(p.motive)}.</div></div></div>`;
    }
    $('#tab-guests').innerHTML = `<p class="small dim">Everybody had a reason. Motive will not decide this case; the evening will. Click a guest to question them.</p>` + h;
    $$('#tab-guests .guest[data-p]').forEach(el => el.onclick = () => { ui.who = +el.dataset.p; select(ui.who); setTab('interview'); });
  }

  function renderInterview() {
    const p = c.people[ui.who];
    const others = c.people.filter(q => q.id !== p.id);
    const askedQ = q => st.asked.some(x => sameQ(x, q));
    let strip = '<div class="strip">';
    for (const q of c.people) if (q.id !== c.victim) strip += `<button data-who="${q.id}" class="${q.id === p.id ? 'on' : ''}" title="${esc(q.name)}">${AL.portrait(q, 46)}<span>${esc(q.sur)}</span></button>`;
    strip += '</div>';
    const T = c.sim.tDisc;
    let opts = '';
    for (let s = AL.DINNER_END; s <= T; s++) {
      const e = Math.min(s + 2, T);
      const a = askedQ({ type: 'account', p: p.id, s });
      opts += `<option value="${s}" ${a ? 'class="asked"' : ''} ${s === ui.acctStart ? 'selected' : ''}>${AL.clock(s)}${e > s ? '–' + AL.clock(e) : ''}${a ? '  (asked)' : ''}</option>`;
    }
    const seenBtns = others.map(q => {
      const a = askedQ({ type: 'seen', p: p.id, q: q.id });
      return `<button data-seen="${q.id}" class="${a ? 'asked' : ''}" title="${a ? 'Asked already' : 'Costs one question'}"><span class="chipdot" style="background:hsl(${q.hue} 45% 38%)"></span>${esc(q.id === c.victim ? q.name + ' ✝' : q.name)}</button>`;
    }).join('');
    const wAsked = askedQ({ type: 'weapon', p: p.id });
    const mine = st.asked.map((q, i) => ({ q, i })).filter(x => x.q.p === p.id && x.q.type !== 'sergeant').reverse();
    const closed = !!st.solved;
    $('#tab-interview').innerHTML = strip + `
      <div class="who">${AL.portrait(p, 72)}<div><div class="nm">${esc(p.full)}</div><div class="small dim">${esc(p.role)}. ${esc(AL.cap(p.temper.t))}.</div></div></div>
      <div class="qbox"><div class="q">“Where were you, and who was with you, between…”</div>
        <div class="qrow"><select id="acct-start">${opts}</select><button id="btn-acct" class="accent" ${closed ? 'disabled' : ''}>Ask</button><span class="small dim">three moments, ten minutes apart</span></div></div>
      <div class="qbox"><div class="q">“After dinner, when did you see…”</div><div class="people">${seenBtns}</div></div>
      <div class="qbox"><div class="q">“Did you notice ${esc(c.weapon.name)} in the ${esc(c.manor.rooms[c.weaponRoom].name)}?”</div>
        <div class="qrow"><button id="btn-weapon" class="${wAsked ? 'asked' : ''}" ${closed ? 'disabled' : ''}>${wAsked ? 'Asked' : 'Ask'}</button></div></div>
      <div class="answers">${mine.map(x => answerHTML(x.q, x.i)).join('') || '<p class="dim small">Nothing asked yet.</p>'}</div>`;
    $$('#tab-interview [data-who]').forEach(b => b.onclick = () => { ui.who = +b.dataset.who; select(ui.who); renderInterview(); });
    const sel = $('#acct-start');
    if (ui.acctStart == null) ui.acctStart = Math.max(AL.DINNER_END, c.deathWindow[0] - 1);
    sel.value = AL.clamp(ui.acctStart, AL.DINNER_END, T);
    sel.onchange = () => { ui.acctStart = +sel.value; ui.tick = Math.min(+sel.value + 1, T); renderPlan(); if (ui.view === 'grid') renderGrid(); };
    $('#btn-acct').onclick = () => ask({ type: 'account', p: p.id, s: +sel.value });
    $$('#tab-interview [data-seen]').forEach(b => b.onclick = () => { if (!closed) ask({ type: 'seen', p: p.id, q: +b.dataset.seen }); });
    $('#btn-weapon').onclick = () => ask({ type: 'weapon', p: p.id });
  }

  function questionText(q) {
    if (q.type === 'account') { const e = Math.min(q.s + 2, c.sim.tDisc); return `Where were you from ${AL.clock(q.s)} to ${AL.clock(e)}?`; }
    if (q.type === 'seen') return `When did you see ${c.people[q.q].name}?`;
    if (q.type === 'weapon') return `Did you notice ${c.weapon.name}?`;
    return '';
  }
  function answerHTML(q, i, withName) {
    if (q.text == null) applyQuestion(q, true);
    return `<div class="answer ${i === ui.lastAnswer ? 'new' : ''}"><div class="aq">${withName ? `<span class="who-tag" style="color:hsl(${c.people[q.p].hue} 45% 35%)">${esc(c.people[q.p].name)}</span> · ` : ''}${esc(questionText(q))}</div><div class="aa">${esc(q.text)}</div></div>`;
  }

  function renderLog() {
    const items = st.asked.map((q, i) => ({ q, i })).filter(x => x.q.type !== 'sergeant').reverse();
    const serg = st.sergeant.slice().reverse();
    $('#tab-log').innerHTML = (serg.length ? `<h3>The sergeant</h3>${serg.map(s => `<div class="answer"><div class="aq">Sergeant · after ${s.after} questions</div><div class="aa">${esc(s.text)}</div></div>`).join('')}` : '') +
      `<h3>Everything you have been told</h3>` + (items.map(x => answerHTML(x.q, x.i, true)).join('') || '<p class="dim small">Nothing yet. Start with the Interview tab.</p>');
  }

  // ---- The sergeant ------------------------------------------------------------------------------------------
  function sergeant() {
    if (st.solved) return;
    if (left() < 2) return toast('The sergeant needs two questions\' worth of your time, and you have not got it.');
    const ids = c.people.map(p => p.id).filter(i => i !== c.victim);
    const sus = c.solver.suspects(K.list, ids);
    let text;
    if (sus.length === 1) text = `With what you've got, sir, only ${c.people[sus[0]].name} could have done it. Everybody else is ruled out by somebody's word.`;
    else {
      text = `With what you've got, ${sus.length === ids.length ? 'any of them' : sus.length + ' of them'} could still have done it: ${AL.listJoin(sus.map(i => c.people[i].name))}.`;
      // Point at one statement that would clear one of the innocent ones.
      const rng = new AL.RNG(AL.hashSeed(`${c.seed}:${used()}`));
      const innocent = rng.shuffle(sus.filter(h => h !== c.murderer));
      let tip = null;
      for (const h of innocent) {
        const core = (c.cores[h] || []).map(id => c.statements[id]).filter(s => !K.hasId(s.id));
        if (core.length) { tip = core[rng.int(core.length)]; break; }
      }
      if (tip) {
        const who = c.people[tip.sp].name;
        text += tip.kind === 'weapon' ? ` If I were you I'd ask ${who} about ${c.weapon.name}.` : ` If I were you I'd ask ${who} where they were at about ${AL.spokenTime(tip.t)}.`;
      }
    }
    st.asked.push({ type: 'sergeant' });
    st.sergeant.push({ after: st.asked.length - 1, text });
    save();
    renderAll();
    modal(`<h2>The sergeant</h2><p>${esc(text)}</p><div class="row"><button class="accent" data-close>Thank you, Sergeant</button></div>`);
  }

  // ---- Accusation and solution -------------------------------------------------------------------------------
  function accuse() {
    if (st.solved) return;
    let pick = -1;
    const people = c.people.filter(p => p.id !== c.victim);
    const draw = () => {
      modal(`<h2>Name the murderer</h2><p class="small">Once you have named someone the case is closed. ${left() > 0 ? `You still have ${left()} question${left() === 1 ? '' : 's'}.` : ''}</p>
        <div class="pick">${people.map(p => `<button data-pick="${p.id}" class="${p.id === pick ? 'on' : ''}">${AL.portrait(p, 56)}<span>${esc(p.name)}</span></button>`).join('')}</div>
        <div class="row"><button data-close>Not yet</button><button class="accent" id="btn-confirm" ${pick < 0 ? 'disabled' : ''}>${pick < 0 ? 'Choose someone' : 'Accuse ' + esc(c.people[pick].name)}</button></div>`);
      $$('#modal [data-pick]').forEach(b => b.onclick = () => { pick = +b.dataset.pick; draw(); });
      $('#btn-confirm').onclick = () => {
        const ids = people.map(p => p.id);
        const sus = c.solver.suspects(K.list, ids);
        st.solved = { accused: pick, right: pick === c.murderer, proved: sus.length === 1 && sus[0] === c.murderer, left: sus.length, used: used() };
        save();
        const stats = store.get('alibi:stats', { played: 0, right: 0, proved: 0 });
        stats.played++; if (st.solved.right) stats.right++; if (st.solved.proved && st.solved.right) stats.proved++;
        store.set('alibi:stats', stats);
        closeModal();
        ui.truth = true;
        renderAll();
        setTab('solution');
      };
    };
    draw();
  }

  function renderSolution() {
    const s = st.solved, M = c.people[c.murderer], V = c.people[c.victim];
    const X = c.manor.rooms[c.bodyRoom].name, W = c.manor.rooms[c.weaponRoom].name;
    let stars = 0;
    if (s.right) stars = s.proved ? (s.used <= c.minQuestions + 3 ? 3 : 2) : 1;
    let h = `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>`;
    if (s.right) h += `<div class="verdict right">${esc(M.name)} did it.</div><p>${s.proved ? `And what you heard proves it: everyone else is cleared by somebody's word. ${s.used <= c.minQuestions + 3 ? 'Neatly done, in ' + s.used + ' questions.' : `It took ${s.used} questions; it can be done in about ${c.minQuestions}.`}` : `Right, but with what you had heard, ${s.left} of them could still have done it. A lucky guess is still a guess.`}</p>`;
    else h += `<div class="verdict wrong">${esc(c.people[s.accused].name)} is innocent.</div><p>The murderer was <b>${esc(M.name)}</b>. ${s.left === 1 ? 'What you had heard already pointed to them.' : `With what you had heard, ${s.left} could still have done it.`}</p>`;
    // What happened.
    const disc = c.people[c.sim.discoverer];
    h += `<h3>What happened</h3><p>Before dinner, ${esc(M.name)} slipped a note to ${esc(V.name)}: come to the ${X} after dinner, alone. At ${AL.clock(c.sim.tPickup)}, alone in the ${W}, ${M.pr === 'they' ? 'they' : M.pr} took ${esc(c.weapon.name)}. At ${AL.clock(c.sim.tDeath)}, alone with ${esc(V.name)} in the ${X}, ${M.pr} used it. ${AL.cap(M.pr)} ${M.pr === 'they' ? 'were' : 'was'} out of the room ten minutes later. ${esc(disc.name)} found the body at ${AL.clock(c.sim.tDisc)}.</p>`;
    const rows = AL.lieTable(c);
    h += `<p>${esc(M.name)}'s story, against the truth:</p><table class="lie"><tr><th>Time</th><th>Said</th><th>Was</th></tr>${rows.map(r => `<tr class="${r.same ? '' : 'diff'}"><td>${AL.clock(r.t)}</td><td>${r.said}</td><td>${r.was}</td></tr>`).join('')}</table>`;
    if (c.lie.claim >= 0) h += `<p class="small">${esc(M.name)} also claimed ${esc(c.people[c.lie.claim].name)} was with ${M.obj} at ${AL.clock(c.lie.a)}.</p>`;
    if (c.secret.who >= 0) h += `<p class="small">${esc(c.people[c.secret.who].name)}, who would not say where ${c.people[c.secret.who].pr} was from ${AL.clock(c.secret.a)} to ${AL.clock(c.secret.b)}, ${esc(c.secret.what)}. Embarrassing; not criminal.</p>`;
    h += `<p class="small dim">Press ▶ under the plan to watch the evening as it really happened. The timeline now shows the truth.</p>`;
    h += `<h3>Why each of the others is cleared</h3>`;
    for (const p of c.people) {
      if (p.id === c.victim || p.id === c.murderer) continue;
      const e = AL.explain(c, p.id);
      const items = e.ids.map(id => c.statements[id]).sort((a, b) => a.t - b.t);
      const label = { contradiction: 'catches the lie', alibi: 'alibi', weapon: 'no chance at the weapon' }[e.kind] || e.kind;
      h += `<div class="reason"><div class="hd">${AL.portrait(p, 40)}<b>${esc(p.name)}</b><span class="kind ${e.kind}">${label}</span></div><p class="small">${esc(e.text)}</p>
        <ul>${items.map(x => `<li class="${K.hasId(x.id) ? '' : 'unknown'}">${esc(AL.Testimony.describe(c, x))}</li>`).join('')}</ul></div>`;
    }
    h += `<div class="row" style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap"><button class="accent" id="btn-next-case">Next case</button><button id="btn-truth">${ui.truth ? 'Show my notes' : 'Show the truth'} on the plan</button></div>`;
    $('#tab-solution').innerHTML = h;
    $('#btn-next-case').onclick = newCaseDialog;
    $('#btn-truth').onclick = () => { ui.truth = !ui.truth; renderAll(); };
  }

  // ---- Replay of the true evening ----------------------------------------------------------------------------
  function truthSlots(t) {
    const pos = new Map();
    const byRoom = new Map();
    for (const p of c.people) {
      const r = c.sim.track[p.id][Math.min(t, c.sim.tDisc)];
      if (!byRoom.has(r)) byRoom.set(r, []);
      byRoom.get(r).push(p.id);
    }
    for (const [r, list] of byRoom) list.forEach((p, i) => pos.set(p, { r, ...plan.slot(r, i, list.length) }));
    return pos;
  }
  function drawTruth(t, u) {
    const a = truthSlots(t), b = truthSlots(Math.min(t + 1, c.sim.tDisc));
    const list = [];
    for (const p of c.people) {
      const A = a.get(p.id), B = b.get(p.id);
      let x, y;
      if (u <= 0 || A.r === B.r) { x = A.x + (B.x - A.x) * Math.max(0, u); y = A.y + (B.y - A.y) * Math.max(0, u); }
      else {
        const d = plan.doorPoint(A.r, B.r) || { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        if (u < 0.5) { const k = u / 0.5; x = A.x + (d.x - A.x) * k; y = A.y + (d.y - A.y) * k; }
        else { const k = (u - 0.5) / 0.5; x = d.x + (B.x - d.x) * k; y = d.y + (B.y - d.y) * k; }
      }
      const dead = p.id === c.victim && t >= c.sim.tDeath;
      const lying = p.id === c.murderer && t >= c.lie.a && t <= c.lie.b;
      list.push({ p: p.id, x, y, cls: (dead ? 'dead' : '') + (lying ? ' conf' : '') });
    }
    plan.renderFree(list, ui.selected);
  }
  function startReplay() {
    if (ui.replay) return stopReplay();
    ui.truth = true;
    let t = ui.tick >= c.sim.tDisc ? 0 : ui.tick, u = 0, last = performance.now();
    $('#btn-play').textContent = '❚❚';
    const step = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      u += dt / 0.9;
      if (u >= 1) { u = 0; t++; ui.tick = t; $('#tick').value = t; $('#tick-label').innerHTML = tickLabel(t); setTrace(); if (ui.view === 'grid') renderGrid(); }
      if (t >= c.sim.tDisc) { drawTruth(c.sim.tDisc, 0); stopReplay(); return; }
      drawTruth(t, u);
      ui.replay = requestAnimationFrame(step);
    };
    ui.replay = requestAnimationFrame(step);
  }
  function stopReplay() {
    if (ui.replay) cancelAnimationFrame(ui.replay);
    ui.replay = null;
    const b = $('#btn-play'); if (b) b.textContent = '▶';
  }

  // ---- Small UI pieces ---------------------------------------------------------------------------------------
  function select(p) { ui.selected = p; renderPlan(); if (ui.view === 'grid') renderGrid(); }
  function setTab(name) {
    ui.tab = name;
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $$('#right .tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + name));
  }
  function setView(v) {
    ui.view = v;
    $$('#view-seg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    $('#plan-wrap').classList.toggle('on', v === 'plan');
    $('#grid-wrap').classList.toggle('on', v === 'grid');
    if (v === 'grid') renderGrid(); else renderPlan();
  }
  function setTick(t) {
    stopReplay();
    ui.tick = AL.clamp(t, AL.DINNER_END - 1, c.sim.tDisc);
    renderPlan();
    if (ui.view === 'grid') renderGrid();
  }
  let toastTimer = 0;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 3200);
  }
  function modal(html) {
    $('#modal-sheet').innerHTML = html; $('#modal').hidden = false;
    $$('#modal [data-close]').forEach(b => b.onclick = closeModal);
  }
  function closeModal() { $('#modal').hidden = true; }

  function newCaseDialog() {
    const stats = store.get('alibi:stats', { played: 0, right: 0, proved: 0 });
    const today = todaySeed();
    const D = AL.DIFFICULTY;
    const desc = { easy: '5 suspects, 10 rooms, plenty of questions. The murderer lies clumsily.', normal: '6 suspects, 12 rooms. One guest may refuse to talk about part of the evening.', hard: '7 suspects, 13 rooms, a tight budget, a careful liar and a guest with a secret.' };
    modal(`<h2>A new case</h2>
      <p class="small">Every case is a whole evening simulated ten minutes at a time, then checked by a reasoning engine: the testimony, read honestly, points to exactly one person.</p>
      <div class="diffs">${Object.keys(D).map(k => `<button data-diff="${k}"><b>${D[k].label}</b><br><span class="small dim">${desc[k]}</span></button>`).join('')}</div>
      <p class="small" style="margin-top:12px"><label><input type="checkbox" id="chk-today"> Today's case (everyone gets the same one)</label> &nbsp; or case no. <input type="text" id="seed-in" size="9" placeholder="random"></p>
      ${stats.played ? `<p class="small dim">Closed ${stats.played} case${stats.played === 1 ? '' : 's'}: ${stats.right} right, ${stats.proved} proved.</p>` : ''}
      <div class="row"><button data-close>Cancel</button></div>`);
    $$('#modal [data-diff]').forEach(b => b.onclick = () => {
      const typed = $('#seed-in').value.trim();
      const seed = $('#chk-today').checked ? today : typed ? (/^\d+$/.test(typed) ? +typed : AL.hashSeed(typed)) : (Math.random() * 1e9) >>> 0;
      closeModal();
      setTimeout(() => load(seed >>> 0, b.dataset.diff), 10);
    });
  }

  function welcome() {
    modal(`<h2>Alibi</h2>
      <p>A dinner party at a country house. After dinner the guests drift from room to room, ten minutes at a time. Somewhere in the house, the host is killed.</p>
      <p>Every guest will tell you where they were and whom they saw. The innocent tell the truth. The murderer tells the truth too, except about the half hour that matters, and their invented walk through the house has to fit around everybody else's.</p>
      <p>You have a limited number of questions. Ask the right ones, find the story that cannot be true, and name the one person who could have done it.</p>
      <p class="small dim">Each case is generated and simulated from a seed, then checked by a solver so that exactly one answer survives.</p>
      <div class="row"><button class="accent" data-close>Open the case file</button></div>`);
  }

  // ---- Wiring ------------------------------------------------------------------------------------------------
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('#view-seg').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('#tick').addEventListener('input', e => setTick(+e.target.value));
  $('#btn-prev').onclick = () => setTick(ui.tick - 1);
  $('#btn-next').onclick = () => setTick(ui.tick + 1);
  $('#btn-play').onclick = startReplay;
  $('#btn-new').onclick = newCaseDialog;
  $('#btn-accuse').onclick = accuse;
  $('#btn-sergeant').onclick = sergeant;
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  $('#grid').addEventListener('click', e => {
    const td = e.target.closest('td[data-t]'), th = e.target.closest('[data-t]'), row = e.target.closest('[data-p]');
    if (td) { ui.selected = +td.dataset.p; setTick(+td.dataset.t); return; }
    if (th) { setTick(+th.dataset.t); return; }
    if (row) select(+row.dataset.p === ui.selected ? -1 : +row.dataset.p);
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input[type=text], select')) return;
    if (e.key === 'Escape') closeModal();
    if (!$('#modal').hidden) return;
    if (e.key === 'ArrowLeft') { setTick(ui.tick - 1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setTick(ui.tick + 1); e.preventDefault(); }
    if (e.key === 't') setView(ui.view === 'plan' ? 'grid' : 'plan');
  });

  // Start: from the link, or today's case.
  const hp = new URLSearchParams(location.hash.slice(1));
  const seed = hp.has('s') ? (+hp.get('s') >>> 0) : todaySeed();
  const diff = AL.DIFFICULTY[hp.get('d')] ? hp.get('d') : 'normal';
  load(seed, diff);
  if (!store.get('alibi:welcomed', false)) { store.set('alibi:welcomed', true); welcome(); }
})();
