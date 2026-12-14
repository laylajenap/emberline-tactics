// Emberline Tactics — static data: terrain, unit classes, and the two maps.
// Everything the rules need lives here so combat, AI and rendering agree.

export const COLS = 13;
export const ROWS = 9;

export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, cover: 0, blocks: false, hint: 'Open ground.' },
  F: { name: 'Cinderwood', cost: 2, cover: 25, blocks: false, hint: 'Forest: +25% evade, costs 2 to enter.' },
  H: { name: 'High ground', cost: 2, cover: 10, blocks: false, hint: 'Hill: +10% hit and +1 range for ranged units.' },
  R: { name: 'Old ruins', cost: 1, cover: 20, blocks: false, hint: 'Ruins: +20% evade.' },
  '~': { name: 'Ashen river', cost: 99, cover: 0, blocks: true, hint: 'River: impassable except at the bridge.' },
  B: { name: 'Stone bridge', cost: 1, cover: 0, blocks: false, hint: 'The only way across the river.' },
  S: { name: 'Ember shrine', cost: 1, cover: 15, blocks: false, hint: 'Shrine: heal 4 HP at the start of your phase.' },
};

export const CLASSES = {
  knight: {
    label: 'Knight', glyph: 'K', hp: 34, move: 4, atk: 10, def: 3, minRange: 1, maxRange: 1, crit: 5,
    ability: 'Bulwark', abilityText: 'Gain +4 DEF and shield adjacent allies (+3 DEF) until your next phase.',
    blurb: 'Armoured anchor. Holds the bridge so others can shoot.',
  },
  archer: {
    label: 'Archer', glyph: 'A', hp: 21, move: 4, atk: 9, def: 1, minRange: 2, maxRange: 3, crit: 15,
    ability: 'Piercing shot', abilityText: 'A shot that ignores cover and deals +3 damage.',
    blurb: 'Long bow. Deadly from a hill, helpless up close.',
  },
  mage: {
    label: 'Pyromancer', glyph: 'M', hp: 19, move: 4, atk: 11, def: 0, minRange: 1, maxRange: 2, crit: 10, splash: 3,
    ability: 'Ember nova', abilityText: 'Blast a 3x3 area for 6 damage to every enemy inside.',
    blurb: 'Splash damage punishes enemies that bunch together.',
  },
  cleric: {
    label: 'Cleric', glyph: 'C', hp: 23, move: 4, atk: 6, def: 1, minRange: 1, maxRange: 1, crit: 5,
    ability: 'Renewal', abilityText: 'Heal every living ally for 5 HP.',
    blurb: 'Mends wounds at range 1-2, or bonks with the mace.',
  },
  scout: {
    label: 'Scout', glyph: 'S', hp: 25, move: 6, atk: 8, def: 2, minRange: 1, maxRange: 1, crit: 25,
    ability: 'Second wind', abilityText: 'Move again this turn, even after attacking.',
    blurb: 'Fast flanker with a keen crit chance. Crosses the ford first.',
  },
  brute: {
    label: 'Ash brute', glyph: 'B', hp: 32, move: 3, atk: 9, def: 3, minRange: 1, maxRange: 1, crit: 5,
    ability: '—', abilityText: '', blurb: 'Slow wall of muscle.',
  },
  skirmisher: {
    label: 'Skirmisher', glyph: 's', hp: 20, move: 6, atk: 7, def: 1, minRange: 1, maxRange: 1, crit: 20,
    ability: '—', abilityText: '', blurb: 'Darts in, stabs, darts out.',
  },
  hexer: {
    label: 'Hexer', glyph: 'H', hp: 18, move: 4, atk: 9, def: 0, minRange: 1, maxRange: 2, crit: 10, splash: 2,
    ability: '—', abilityText: '', blurb: 'Curses that splash onto neighbours.',
  },
  lancer: {
    label: 'Lancer', glyph: 'L', hp: 25, move: 5, atk: 8, def: 2, minRange: 1, maxRange: 1, crit: 10,
    ability: '—', abilityText: '', blurb: 'Charges the weakest target it can reach.',
  },
  slinger: {
    label: 'Slinger', glyph: 'g', hp: 18, move: 4, atk: 7, def: 1, minRange: 2, maxRange: 3, crit: 10,
    ability: '—', abilityText: '', blurb: 'Stones from the ruins.',
  },
  warden: {
    label: 'Ash Warden', glyph: 'W', hp: 40, move: 3, atk: 11, def: 4, minRange: 1, maxRange: 2, crit: 10, splash: 3, boss: true,
    ability: 'Ember slam', abilityText: 'Slams the ground: 5 damage to every adjacent hero.',
    blurb: 'The shrine’s keeper. Defeat the whole raiding party.',
  },
};

export const MAPS = [
  {
    id: 'ford',
    name: 'Map 1 · Ember Ford',
    objective: 'Defeat the Ash Warden and its raiding party',
    rows: [
      '..F....~..H..',
      '.FF.H..~.RR..',
      '....F..~R....',
      'H...F..~..F..',
      '....HH.B...S.',
      '..F....~.F.R.',
      '.R..F..~...F.',
      '..RR.H.~.H...',
      '....F..~..F..',
    ],
    heroes: [
      ['knight', 'Bram', 2, 4], ['archer', 'Wren', 1, 3], ['mage', 'Sola', 1, 5],
      ['cleric', 'Mira', 2, 6], ['scout', 'Fenn', 3, 4],
    ],
    foes: [
      ['warden', 'Ash Warden', 11, 4], ['brute', 'Ghor', 10, 3], ['lancer', 'Vex', 10, 5],
      ['slinger', 'Pell', 11, 1], ['hexer', 'Odra', 11, 7], ['skirmisher', 'Tik', 9, 4],
    ],
  },
  {
    id: 'ruins',
    name: 'Map 2 · Ashen Ruins',
    objective: 'Clear the ruins and bring down the Ash Warden',
    rows: [
      '.RR..F...F.R.',
      '.R..H.RR...F.',
      '..F....~..H..',
      '.H.RF..~.RR..',
      '....F..B...S.',
      '..RR...~.F...',
      '.F..H..~..RR.',
      '..F.RR.~.H.R.',
      '.H...F...F...',
    ],
    heroes: [
      ['knight', 'Bram', 2, 4], ['archer', 'Wren', 1, 2], ['mage', 'Sola', 1, 6],
      ['cleric', 'Mira', 2, 5], ['scout', 'Fenn', 3, 3],
    ],
    foes: [
      ['warden', 'Ash Warden', 11, 4], ['brute', 'Ghor', 10, 4], ['lancer', 'Vex', 9, 6],
      ['slinger', 'Pell', 11, 2], ['hexer', 'Odra', 10, 7], ['skirmisher', 'Tik', 9, 2],
    ],
  },
];

export const DIFFICULTIES = {
  story: { label: 'Story', foeHp: -4, foeAtk: -1, note: 'Gentler raiders' },
  normal: { label: 'Normal', foeHp: 0, foeAtk: 0, note: 'As designed' },
  hard: { label: 'Hard', foeHp: 5, foeAtk: 1, note: 'Tougher, angrier raiders' },
};

export const ABILITY_COOLDOWN = 3;
