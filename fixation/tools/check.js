// Headless check of the text engine: node tools/check.js
const T = require('../js/text.js');
let fail = 0;
const ok = (c, msg) => { if (!c) { fail++; console.log('  FAIL', msg); } };

const t = T.tokenize('Mr. Smith met Dr. J. Doe in the U.S. today. Then he left!\n\n"Why?" she asked. It was 3 p.m., e.g. late.');
const starts = t.words.filter((w, i) => t.flags[i] & T.SENT);
console.log('sentence starts:', starts.join(' | '));
ok(starts.join(' ') === 'Mr. Then "Why?" she It', 'sentence starts ' + starts);
ok(t.flags[t.words.indexOf('"Why?"')] & T.PARA, 'paragraph start');

// one paragraph per line when there are no blank lines
ok(T.paragraphs('one\ntwo\nthree').length === 3, 'line paragraphs');
ok(T.paragraphs('a b\nc d\n\ne f').length === 2, 'blank-line paragraphs');
ok(T.paragraphs('an exam-\nple of wrap\n\nnext').length === 2 && T.paragraphs('an exam-\nple of wrap\n\nnext')[0] === 'an example of wrap', 'dehyphenate');

const o = w => { const r = T.orp(w); return r.ch.slice(0, r.i).join('') + '[' + r.ch[r.i] + ']' + r.ch.slice(r.i + 1).join(''); };
for (const [w, e] of [['a', '[a]'], ['the', 't[h]e'], ['reading', 're[a]ding'], ['"Hello,"', '"H[e]llo,"'], ['comprehension', 'com[p]rehension'], ['—', '[—]']]) ok(o(w) === e, `orp ${w} -> ${o(w)}`);

const pre = T.prefix(t.words, t.flags, true), flat = T.prefix(t.words, t.flags, false);
ok(flat[t.words.length] === t.words.length, 'flat weights');
ok(pre[t.words.length] > t.words.length, 'smart weights add time');

const c = T.tokenize('The quick brown fox jumps over the lazy dog, then sleeps. Done.');
const chunks = []; for (let i = 0; i < c.words.length;) { const j = T.chunkEnd(c.words, c.flags, i, 3); chunks.push(c.words.slice(i, j).join(' ')); i = j; }
console.log('chunks:', chunks.join(' | '));
ok(chunks.every(x => x.split(' ').length <= 3), 'chunk size');
ok(chunks.includes('lazy dog,') || chunks.some(x => x.endsWith('dog,')), 'chunk breaks at comma');
ok(!chunks.some(x => /sleeps\. Done/.test(x)), 'chunk does not cross sentence');

ok(T.prevSentence(c.flags, 5) === 0, 'prev sentence');
const done = c.words.indexOf('Done.');
ok(T.nextSentence(c.flags, 2) === done, 'next sentence');
ok(T.prevSentence(c.flags, done) === 0, 'prev from sentence start goes to previous sentence');

// speed on a large text
const big = ('Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(20) + '\n\n').repeat(2000);
let t0 = Date.now(); const bt = T.tokenize(big); T.prefix(bt.words, bt.flags, true);
console.log(`${bt.words.length} words tokenized in ${Date.now() - t0} ms`);

console.log(fail ? `${fail} failure(s)` : 'all good');
process.exit(fail ? 1 : 0);
