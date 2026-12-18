// Alibi: the people. Names, occupations, temperaments, who likes whom, and why anyone would want the victim dead.
'use strict';
(function (G) {
  const AL = G.AL;

  const FIRST_M = ['Ambrose', 'Basil', 'Cedric', 'Desmond', 'Edmund', 'Felix', 'Gideon', 'Horace', 'Ivo', 'Jasper', 'Lionel', 'Magnus',
    'Nigel', 'Oswin', 'Percival', 'Quentin', 'Rupert', 'Silas', 'Tobias', 'Virgil', 'Wilfred', 'Alaric', 'Barnaby', 'Crispin', 'Dorian', 'Hector'];
  const FIRST_F = ['Agatha', 'Beatrix', 'Cordelia', 'Delphine', 'Edwina', 'Florence', 'Georgiana', 'Hermione', 'Imogen', 'Juniper', 'Lavinia',
    'Marguerite', 'Nell', 'Octavia', 'Prudence', 'Rosalind', 'Sybil', 'Theodora', 'Ursula', 'Verity', 'Winifred', 'Ada', 'Clementine', 'Honoria'];
  const SURN = ['Ashcombe', 'Blackwood', 'Carrow', 'Dunmore', 'Ellery', 'Fairbairn', 'Greaves', 'Hatherley', 'Inchbald', 'Jessop', 'Kettering',
    'Lowther', 'Mortlake', 'Nettleship', 'Orpington', 'Pellow', 'Quarles', 'Rookwood', 'Sallow', 'Thackery', 'Upcott', 'Vane', 'Wetherby',
    'Yardley', 'Ainsworth', 'Brackenbury', 'Coldridge', 'Drummond', 'Fenwick', 'Gilchrist', 'Holloway', 'Larch', 'Merriweather', 'Pomfrey'];

  // Occupations with a favourite room or two, and a phrase for the dossier.
  const ROLES = [
    { r: 'the family solicitor', fav: ['Estate Office', 'Library'], g: 'any' },
    { r: 'a retired naval surgeon', fav: ['Map Room', 'Smoking Room'], g: 'any' },
    { r: 'a portrait painter', fav: ['Gallery', 'Orangery', 'Morning Room'], g: 'any' },
    { r: 'a concert pianist', fav: ['Music Room'], g: 'any' },
    { r: 'an astronomer', fav: ['Observatory', 'Library'], g: 'any' },
    { r: 'a racehorse trainer', fav: ['Boot Room', 'Garden', 'Card Room'], g: 'any' },
    { r: 'a novelist of some reputation', fav: ['Library', 'Morning Room'], g: 'any' },
    { r: 'the vicar of the parish', fav: ['Chapel', 'Library'], g: 'any' },
    { r: 'a botanist', fav: ['Orangery', 'Garden', 'Still Room'], g: 'any' },
    { r: 'a card-sharp passing as a baronet', fav: ['Card Room', 'Billiard Saloon', 'Smoking Room'], g: 'any' },
    { r: 'the estate steward', fav: ['Estate Office', 'Gun Room'], g: 'any' },
    { r: 'a big-game hunter', fav: ['Trophy Room', 'Gun Room', 'Armoury'], g: 'any' },
    { r: 'a society photographer', fav: ['Gallery', 'Great Hall'], g: 'any' },
    { r: 'an apothecary', fav: ['Still Room', 'Kitchen'], g: 'any' },
    { r: 'a cartographer', fav: ['Map Room', 'Library'], g: 'any' },
    { r: 'a war correspondent', fav: ['Smoking Room', 'Map Room', 'Card Room'], g: 'any' },
    { r: 'an antiques dealer', fav: ['Gallery', 'Armoury', 'Trophy Room'], g: 'any' },
    { r: 'a medium', fav: ['Chapel', 'Observatory', 'Morning Room'], g: 'any' },
  ];
  const RELATIONS = ['nephew', 'niece', 'younger brother', 'younger sister', 'business partner', 'former fiancé', 'former fiancée', 'godchild', 'old school friend', 'creditor', 'tenant', 'neighbour', 'second wife', 'ward'];

  // Why the victim might be killed. Each suspect gets one, so motive alone never decides a case.
  const MOTIVES = [
    v => `stands to inherit a good part of ${v}'s estate`,
    v => `owes ${v} a sum that would ruin them if called in`,
    v => `was written out of ${v}'s will last spring`,
    v => `has been threatened by ${v} with exposure over an old scandal`,
    v => `lost a lawsuit to ${v} and says so loudly`,
    v => `was jilted by ${v}, years ago, and has not forgotten it`,
    v => `believes ${v} cheated their late father in business`,
    v => `would take over ${v}'s seat on the board`,
    v => `was overheard calling ${v} "a man who deserves what is coming"`,
    v => `is being blackmailed, and suspects ${v} is behind it`,
    v => `quarrelled with ${v} over a forged painting`,
    v => `needs ${v}'s signature on a document that ${v} refused to sign`,
  ];
  // Things an innocent person might lie about, or refuse to talk about.
  const SECRETS = [
    'was meeting someone they should not have been meeting',
    'was going through papers in a room they had no business in',
    'was drinking alone, again, after promising not to',
    'was writing a letter they do not want anyone to read',
    'was searching for something they had pawned and replaced with a copy',
    'was making a telephone call to a bookmaker',
  ];

  const TEMPERS = [
    { t: 'sociable', social: 1.6, linger: [2, 4], wander: 0.35, roam: 1.1 },
    { t: 'restless', social: 0.8, linger: [1, 3], wander: 0.6, roam: 1.4 },
    { t: 'solitary', social: 0.25, linger: [3, 6], wander: 0.25, roam: 0.8 },
    { t: 'watchful', social: 0.9, linger: [2, 5], wander: 0.4, roam: 1 },
    { t: 'nervous', social: 1.1, linger: [1, 4], wander: 0.5, roam: 1.2 },
  ];

  const HUE = [8, 28, 45, 95, 150, 185, 205, 230, 265, 300, 330, 350];

  function generateCast(rng, manor, n) {
    const roomNames = new Set(manor.rooms.map(r => r.name));
    const surnames = rng.shuffle(SURN.slice());
    const fm = rng.shuffle(FIRST_M.slice()), ff = rng.shuffle(FIRST_F.slice());
    const roles = rng.shuffle(ROLES.slice());
    const motives = rng.shuffle(MOTIVES.slice());
    const hues = rng.shuffle(HUE.slice());
    const people = [];
    for (let i = 0; i < n; i++) {
      const female = rng.chance(0.5);
      const first = female ? ff.pop() : fm.pop();
      const sur = surnames.pop();
      const title = female ? rng.pick(['Mrs', 'Miss', 'Lady', 'Dr', 'Mrs', 'Miss']) : rng.pick(['Mr', 'Mr', 'Sir', 'Dr', 'Captain', 'Major']);
      const role = roles[i % roles.length];
      const temper = rng.pick(TEMPERS);
      // Favourite rooms that actually exist in this house, otherwise a random room.
      let favs = role.fav.filter(f => roomNames.has(f)).map(f => manor.rooms.find(r => r.name === f).id);
      const interior = manor.rooms.filter(r => r.kind === 'room' && r.id !== manor.dining && r.id !== manor.kitchen);
      while (favs.length < 2) { const r = rng.pick(interior).id; if (!favs.includes(r)) favs.push(r); }
      people.push({
        id: i, female, first, sur, title,
        name: `${title} ${sur}`, full: `${title === 'Miss' || title === 'Mrs' || title === 'Lady' ? title + ' ' + first : first} ${sur}`.replace(/^(Mr|Sir|Dr|Captain|Major) /, ''),
        short: sur, initials: (first[0] + sur[0]).toUpperCase(),
        role: role.r, temper, favs,
        hue: hues[i % hues.length],
        pr: rng.pick(female ? ['she', 'she', 'they'] : ['he', 'he', 'they']),
        face: {
          shape: rng.int(4), hair: rng.int(7), hairTone: rng.int(6), skin: rng.int(6), brow: rng.int(3), nose: rng.int(4),
          mouth: rng.int(4), glasses: rng.chance(0.25), beard: !female && rng.chance(0.35) ? 1 + rng.int(3) : 0, hat: rng.chance(0.18) ? 1 + rng.int(2) : 0,
          collar: rng.int(4), eye: rng.int(3), age: rng.int(3),
        },
      });
    }
    for (const p of people) {
      p.full = `${p.title} ${p.first} ${p.sur}`;
      p.obj = p.pr === 'she' ? 'her' : p.pr === 'he' ? 'him' : 'them';
      p.poss = p.pr === 'she' ? 'her' : p.pr === 'he' ? 'his' : 'their';
    }
    // Relationships: affinity matrix in [-1, 1].
    const aff = people.map(() => people.map(() => 0));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Math.round((rng.next() * 2 - 1) * 10) / 10; aff[i][j] = aff[j][i] = a; }
    return { people, aff, motives, secrets: rng.shuffle(SECRETS.slice()), relations: rng.shuffle(RELATIONS.slice()) };
  }

  AL.generateCast = generateCast;
})(typeof window !== 'undefined' ? window : globalThis);
