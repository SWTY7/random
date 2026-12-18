# ⌕ Alibi

*Everyone tells the truth, except one person, about half an hour.*

A murder-mystery generator where each case is **simulated and then proved**. A dinner party at a country house is
played out ten minutes at a time: guests drift from room to room, the murderer fetches a weapon while nobody is looking,
keeps an appointment the victim was tricked into, and walks away. Then everyone is questioned. The innocent report
exactly what they saw. The murderer invents a walk through the house for the stretch that matters, and that invention has
to fit around everybody else's truth.

A reasoning engine checks every case before you see it: read honestly, the testimony leaves **exactly one** person who
could have done it.

**Run it:** open `index.html` in a browser. It has no build step, no dependencies and no network calls.
If your browser blocks local files, run `python3 -m http.server` in this folder and go to <http://localhost:8000>.

## Playing

| | |
|---|---|
| 🗝️ **Case file** | The victim, the room, the weapon and where it belongs, the doctor's window for the time of death, and the rules you can rely on. |
| 🗣️ **Interview** | Ask any guest where they were over a half hour, when they saw a particular person, or whether they noticed the weapon. Each question costs one from a fixed budget. |
| 🗺️ **Plan** | Scrub through the evening. Guests appear where testimony puts them: solid when they say so, dashed when someone else saw them. Click a guest to shade every room they *could* have been in, given what you've heard and how far a person can walk. |
| 📋 **Timeline** | Every guest against every ten minutes. Clashing accounts turn red; cells that can only be one room fill in grey. |
| 👮 **Sergeant** | For two questions, tells you how many guests are still possible with what you've heard, and who might be worth asking about what. |
| ⚖️ **Accuse** | Name someone. The solution shows the murderer's story against the truth, why each innocent guest is cleared (with the statements that clear them, marked if you never heard them), and an animated replay of the real evening. |

Three difficulties (5, 6 or 7 suspects; clumsy or careful liars; a guest with a secret who refuses to answer for part
of the evening), a case of the day, and shareable case numbers: the same number always gives the same case.

## How it works

- **The house** (`js/manor.js`): recursive subdivision into rooms, a random spanning tree of doors plus a few extra for
  loops, a garden reached by glass doors, names chosen by position (the best-connected room is the Great Hall).
- **The evening** (`js/sim.js`): agents with temperaments, favourite rooms and likes and dislikes pick goals and walk
  one room per tick. The murderer's plan is a small state machine: fetch the weapon unseen (backing off when the room is
  busy), loiter somewhere quiet, keep the appointment, kill only when alone, leave by an empty doorway.
- **Testimony** (`js/testimony.js`): an innocent's account at each tick is the room and the exact list of people in it
  (the dark garden only gives a partial list). The murderer's lie is sampled from all legal walks between the true
  positions either side of the lie, avoiding the weapon and the body; a careful liar prefers quiet rooms and tells the
  truth about any moment somebody saw them.
- **The solver** (`js/solver.js`): every statement is a constraint on one person at one moment ("Mrs Pell was in the
  Library", "nobody else was in the Library"). The only thing that ties moments together is that nobody crosses more
  than one doorway in ten minutes, so each person's whereabouts are a chain, and a forward-and-backward pass of bitmask
  domains along each chain is *exact*. "Suppose X did it" = drop X's statements, believe everyone else, add the facts
  of the crime (alone with the victim in the body's room inside the doctor's window; alone with the weapon in its room
  before that, inside the window that weapon sightings allow), and check whether any evening survives.
- **Case generation** (`js/casegen.js`): simulate, try many lies, keep one where exactly one hypothesis survives and
  whose number of directly contradicted moments suits the difficulty. A deletion-based minimal core for each innocent
  gives the reason they're cleared, and a greedy cover of those cores sets the question budget.
- **Explanations** (`js/explain.js`): each core is classified as *catches the lie* (two accounts that cannot both be
  true, so the murderer is one of their speakers), *alibi* (too far from the body throughout the window), or *no chance
  at the weapon*, and written out in plain words.

`node tools/check.js [count] [difficulty]` generates cases headlessly and checks that every innocent statement matches
the simulated evening, every move and every lie is a legal walk, the answer is unique, the shortest line of questions
solves the case within budget, and generation is deterministic.
