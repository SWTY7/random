// Text engine: paragraphs, words, sentence starts, timing weights, focus letters, chunks.
// Works in the browser (window.FxText) and in Node (module.exports) for tools/check.js.
(function (root) {
  'use strict';

  const ABBR = new Set(('mr mrs ms mx dr prof sr jr st vs etc eg ie cf al fig figs no nos vol vols pp approx ' +
    'inc ltd co corp mt ft dept est gen gov sen rep rev jan feb mar apr jun jul aug sep sept oct nov dec').split(' '));
  const CLOSERS = /["'”’»)\]]+$/;
  const END_RE = /[.!?…]["'”’»)\]]*$/;
  const CLAUSE_RE = /[,;:—–]["'”’»)\]]*$/;
  const LETTER = /[\p{L}\p{N}]/u;

  // flag bits on each word
  const SENT = 1, PARA = 2;

  function normalize(s) {
    return String(s)
      .replace(/\r\n?/g, '\n')
      .replace(/[­​‌‍﻿]/g, '')
      .replace(/[ \t\f\v  -   　]+/g, ' ');
  }

  // Split into paragraphs. Blank lines separate paragraphs; a text with (almost) no blank
  // lines is taken to put one paragraph on each line.
  function paragraphs(raw) {
    const s = normalize(raw).trim();
    if (!s) return [];
    const lines = s.split('\n');
    const blanks = lines.filter(l => !l.trim()).length;
    const parts = blanks < Math.max(1, lines.length * 0.04) ? lines : s.split(/\n[ ]*\n+/);
    return parts
      .map(p => p.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2').replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);
  }

  function isSentenceEnd(w) {
    if (!END_RE.test(w)) return false;
    const core = w.replace(CLOSERS, '').replace(/^[^\p{L}\p{N}]+/u, '');
    if (/[!?…]$/.test(core) || core.endsWith('..')) return true;
    const stem = core.slice(0, -1);
    if (ABBR.has(stem.toLowerCase().replace(/\./g, ''))) return false;
    if (/^\p{Lu}$/u.test(stem)) return false;              // an initial: "J."
    if (/^(?:\p{L}\.){2,}$/u.test(core)) return false;     // "U.S."
    return true;
  }

  function tokenize(raw) {
    const words = [], fl = [];
    for (const p of paragraphs(raw)) {
      let start = true, first = true;
      for (const w of p.split(' ')) {
        if (!w) continue;
        let f = 0;
        if (first) { f = SENT | PARA; first = false; } else if (start) f = SENT;
        words.push(w); fl.push(f);
        start = isSentenceEnd(w);
      }
    }
    return { words, flags: Uint8Array.from(fl) };
  }

  // How long a word stays up, in units of one word at the set speed.
  function weight(w, nextFlag, smart) {
    if (!smart) return 1;
    let m = 1;
    const core = w.replace(/[^\p{L}\p{N}]/gu, '');
    const L = core.length;
    if (L > 6) m += Math.min(0.8, (L - 6) * 0.08);
    else if (L > 0 && L <= 2) m -= 0.1;
    if (/\d/.test(core)) m += 0.25;
    if (nextFlag & PARA) m += 1.3;
    else if (nextFlag & SENT) m += 0.9;
    else if (CLAUSE_RE.test(w)) m += 0.45;
    return m;
  }

  // pre[i] = total weight of words before i; the time for words a..b is (pre[b]-pre[a]) * msPerWord.
  function prefix(words, flags, smart) {
    const n = words.length, pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + weight(words[i], i + 1 < n ? flags[i + 1] : PARA, smart);
    return pre;
  }

  // Optimal recognition point: the letter the eye should land on, a little left of centre.
  function orp(w) {
    const ch = Array.from(w);
    let a = 0, b = ch.length;
    while (a < b && !LETTER.test(ch[a])) a++;
    while (b > a && !LETTER.test(ch[b - 1])) b--;
    const L = b - a;
    if (L <= 0) return { ch, i: Math.max(0, (ch.length - 1) >> 1) };
    return { ch, i: a + (L <= 1 ? 0 : L <= 5 ? 1 : L <= 9 ? 2 : L <= 13 ? 3 : 4) };
  }

  // End (exclusive) of the chunk that starts at i: up to `size` words, never across a sentence
  // or clause break, and not much wider than `size` average words.
  function chunkEnd(words, flags, i, size) {
    const n = words.length;
    if (size <= 1) return Math.min(n, i + 1);
    const maxChars = size * 7 + 4;
    let j = i + 1, chars = words[i].length;
    while (j < n && j - i < size) {
      if (flags[j] & SENT) break;
      if (CLAUSE_RE.test(words[j - 1])) break;
      if (chars + 1 + words[j].length > maxChars) break;
      chars += 1 + words[j].length;
      j++;
    }
    return j;
  }

  function sentenceStart(flags, i) {
    while (i > 0 && !(flags[i] & SENT)) i--;
    return i;
  }

  // Back one sentence: to the start of this one, or of the previous one if we are already at the start.
  function prevSentence(flags, pos) {
    let j = sentenceStart(flags, pos);
    if (pos - j <= 1 && j > 0) j = sentenceStart(flags, j - 1);
    return j;
  }

  function nextSentence(flags, pos) {
    let j = pos + 1;
    while (j < flags.length && !(flags[j] & SENT)) j++;
    return Math.min(j, flags.length);
  }

  const api = { SENT, PARA, normalize, paragraphs, tokenize, isSentenceEnd, weight, prefix, orp, chunkEnd,
    sentenceStart, prevSentence, nextSentence };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FxText = api;
})(typeof window !== 'undefined' ? window : globalThis);
