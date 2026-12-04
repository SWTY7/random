# 🌳 Mother Tongue

*One small people, one language, four thousand years.*

A simulator of how languages are born, change and die, built around **regular sound change**: the reason linguists
can reconstruct languages that nobody ever wrote down.

Every world starts with a generated proto-language: its sound system, its stress, and a word for each of 135 basic
meanings. Its speakers spread over a generated continent. When a community grows too wide or is cut off by sea, its
speech splits into daughter languages, and each daughter changes on its own: sound laws sweep through every word at
once, words get replaced, drift to neighbouring meanings, or are borrowed from neighbours. After four thousand years
you have a family of about sixteen living languages, each of which you can *hear*.

Then a program, the **machine linguist**, is given only today's word lists and tries to work the whole history
out again. It is graded against the truth. So are you.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.
Every world comes from a seed in the address bar (`index.html#rowan-fen-31`), so you can share one.

## What you can do

| | |
|---|---|
| 🗺️ **Map** | An old-atlas continent with mountains, forests and deserts. Territories are tinted by language, so related languages share a hue. Drag the timeline or press ▶ to watch the family spread, split and swallow its neighbours. Hover a region to see its words for *person* and *water*. |
| 🌳 **Family tree** | Every language that ever existed, laid out against time. Each tick on a branch is a sound change; hover it to read the law, how many words it hit and an example. Orange ticks were caught from a neighbour. |
| 📖 **Words** | Pick a meaning and see the word at every node of the tree, coloured by cognate set, with branches marked where it was borrowed (⇐), newly made (✦) or taken over from a related meaning (↷). Below, each living form is traced step by step back to the proto-language. 🔊 *every language* plays the word down the whole family. |
| 🗣️ **Language panel** | Status and ancestry; inherited, borrowed, new and shifted words; consonant and vowel charts with what was gained or lost since the parent; every sound law from the proto-language down, in order, with examples; the full word list. Click any sound to hear it. |
| 🤖 **Machine linguist** | Cognate detection, a family tree from neighbour joining, a reconstruction of the proto-language, each graded against the truth. A side-by-side of the true and inferred trees with the wrong branches marked; a cognate matrix you can colour by the machine's judgement or the truth; and a pair explorer with the regular sound correspondences between any two languages, a glottochronology estimate of their split date against the real one, and the sound laws that actually produced the correspondences. |
| 🎓 **Be the linguist** | Four kinds of puzzle generated from the current world: **Reconstruct** an ancestor's word from its descendants (scored by phonetic closeness, with the machine's guess for comparison); **Find the condition** under which a sound changed; spot the **loanword**; and pick the **odd one out** among four languages. |
| 📜 **Chronicle** | Splits, deaths and (optionally) every sound change, with links. Click an entry to jump to that year. |

Keys: `Space` play history · `←` `→` step through time · `1`–`5` views.

## How it works

**Sounds** (`js/phon.js`). 186 sounds, each a bundle of features: place, manner, voicing and a secondary articulation
(aspiration, palatalization, labialization) for consonants; height, backness, rounding, nasality and length for vowels.
A change edits features and looks the result up again, so it can only produce real sounds. A feature-based distance
between sounds drives alignment and borrowing.

**Sound laws** (`js/changes.js`). A rule is *focus → output / left _ right*, applied simultaneously to every word, so a
chain shift does not feed itself. About fifty families of change, drawn from what happens in real languages: intervocalic
voicing, lenition, final devoicing, palatalization and assibilation, Grimm-style spirantization, debuccalization,
rhotacism, nasal assimilation, cluster simplification, yod coalescence, prothesis, epenthesis, metathesis, apocope,
syncope, vowel reduction, umlaut, long-vowel shifts, mergers, nasalization, compensatory lengthening, diphthongization,
stress shifts and more. Generators look at the language's current sounds and only propose a change that will actually
hit some words, and write it in standard notation (`p t k → b d g / V_V`). A word is never allowed to lose its last
vowel; there, the change is blocked.

**History** (`js/world.js`). A 100 × 64 continent from value noise, with costs for crossing hills, forests, deserts and
mountains, and occasional boat crossings. Each 25-year step, languages push out from their frontier into empty land or
into a neighbour's; a language with no land left dies, and the winner keeps some of its words. Sound changes happen at a
per-language rate, and neighbours that share a long border may catch the same kind of change (areal spread). Words are
replaced at Swadesh-like rates that depend on how stable the meaning is (pronouns and numerals rarely; colours and
*bad* often), by coinage in the language's own sound pattern, by drift from a related meaning, or by borrowing, with
the loan fitted to the borrower's sounds. A language splits when its territory gets too wide or is cut in pieces.
Languages are named after their own word for *person* (or *speak*, *tongue*, …). Words are immutable records linked to
their history, so the exact derivation of every form is kept. The whole history is deterministic from its seed.

**The machine linguist** (`js/infer.js`). Needleman–Wunsch alignment with feature distances; per language pair, a
log-odds model of which sounds line up among likely cognates against a background of chance alignments between words
of different meanings, then realignment with those learned costs; average-linkage cognate clustering; distances from
the share of non-cognates; neighbour joining with midpoint rooting; Robinson–Foulds comparison of bipartitions with the
true tree; B-cubed precision and recall for cognate sets. Reconstruction aligns a cognate set progressively along the
inferred tree and picks each ancestral sound by Sankoff parsimony with a directional cost, where losing a sound or
weakening it is cheaper than gaining or strengthening it. Glottochronology uses the model's own mean retention rate.

**Speech** (`js/synth.js`). A small formant synthesizer in the Klatt tradition. A Rosenberg glottal pulse with pitch
declination and a stress accent, plus a noise source, feed a cascade of five two-pole resonators whose formant targets
glide between sounds. Fricatives get their own band of high-passed noise, with levels calibrated against the vowels
(s about −6 dB, f and θ about −17 dB). Stops get a closure, a burst shaped by place and an aspiration puff; trills are
amplitude-modulated; nasals add a low murmur. Each language has its own pitch and tempo. `tools/spectro.html` draws
spectrograms of any words, for checking the synthesizer by eye.

`node tools/check.js` checks the sound tables (every sound parses and rebuilds from its features), the rule engine
(environments, simultaneous application, the last-vowel guard, and that every generator on many random languages only
ever makes real sounds), the alignment, neighbour joining and reconstruction machinery, that every sound synthesizes to
finite, audible output, and whole histories for several seeds: tree and history consistency, no one living at sea,
determinism, and that every puzzle's answer is actually right.
