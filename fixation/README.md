# Fixation

A speed reader. Open `index.html` in a browser; there is no build step.

## Reading modes

- **Word**: one word at a time in a fixed spot, so your eyes stay still. With **Focus letter** on, each word is placed so that its optimal recognition point (a letter a little left of centre, shown in red) always sits between the two guide marks.
- **Chunk**: 2 to 5 words at a time. Chunks never cross a sentence or clause break and never get too wide.
- **Pacer**: the whole text stays on screen and a highlight moves through it at your speed. The current line is held at the same height and the lines further away fade out.

## Pace

- 100 to 1500 words per minute (slider, `↑` / `↓`, or the − / + buttons).
- **Ramp-up**: starts at a share of your speed (60% by default) and builds to it over a set time (20 s by default). By default it ramps again only after a pause of 30 s or more, or after you open a text. You can make it ramp after every pause instead.
- **Linger on punctuation** (on by default, can be switched off): words stay up longer at sentence and paragraph ends, commas, long words and numbers. The time-left estimate takes this into account.

## Getting text in

- Paste, or drop a file anywhere on the page.
- `.txt`, `.md` (Markdown syntax is stripped), `.html` (the main article is extracted).
- `.epub`, unpacked by the app itself with the browser's `DecompressionStream`.
- `.pdf`, using [pdf.js](https://mozilla.github.io/pdf.js/) 3.11.174, which is downloaded from cdnjs the first time you open a PDF. PDFs need a text layer; scanned pages have none.
- **Link**: fetches the page and extracts the article. Most sites block this (CORS). If you turn it on in Settings, a blocked fetch is retried through the `r.jina.ai` reader service, which means the address you fetch is sent to that service.

PDF and link import are the only features that use the network. Everything else works offline.

## Navigation and stats

- Progress bar to scrub through the text. Dropping the handle snaps to the start of a sentence.
- `Shift+←` / `Shift+→` jump a sentence; `←` / `→` step a word.
- When paused, the sentence around the current word is shown, and you can click any word to jump to it. In the pacer, click any word.
- Your place in every text is remembered.
- Stats: words today, average WPM over the last 7 days (measured from real reading time), total time, a streak, words per day for the last two weeks, speed per session and recent sessions.
- Themes (Auto, Light, Dark, Sepia), four reading fonts, word size and pacer text size.

Texts, positions, settings and stats are kept in this browser's `localStorage`. A text too big to store can still be read until you close the tab.

## Keyboard

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `←` `→` | Previous / next word |
| `Shift` + `←` `→` | Previous / next sentence |
| `↑` `↓` | ±20 wpm |
| `1` `2` `3` | Word, Chunk, Pacer |
| `[` `]` | Fewer / more words per step |
| `O` | Focus letter on / off |
| `Home` | Back to the start |
| `F` | Full screen |
| `L` `S` `,` | Library, Stats, Settings |
| `Esc` | Close a panel |

## Files

- `js/text.js`: splits text into paragraphs, words and sentences; works out timing weights, focus letters and chunks.
- `js/import.js`: Markdown, HTML article extraction, EPUB (a small zip reader), PDF, URL.
- `js/main.js`: playback, ramp-up, the three views, library, stats, settings and keyboard.
- `tools/check.js`: `node tools/check.js` tests the text engine.

A note on speed reading: studies find that comprehension tends to drop as speed rises far past your normal pace, partly because you can no longer glance back. The sample text says so too. Treat speed as a dial, not a score.
