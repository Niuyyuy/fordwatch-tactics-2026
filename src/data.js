// Fordwatch static data: terrain, unit classes, named rosters and the three
// campaign maps. Everything the rules and the renderer agree on lives here.

// 52px tiles keep the whole 15x11 board inside a 1280x720 stage, with room
// for the header, initiative strip and a hint/legend bar under the grid.
export const TILE = 52;
export const COLS = 15;
export const ROWS = 11;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0, glyph: '' },
  '=': { name: 'Ford road', cost: 1, def: 0, avoid: 0, glyph: '' },
  'f': { name: 'Pinewood', cost: 2, def: 1, avoid: 20, glyph: '♣' },
  'h': { name: 'High bank', cost: 2, def: 1, avoid: 10, glyph: '▲', rangeUp: true },
  '~': { name: 'River', cost: 99, def: 0, avoid: 0, glyph: '≈', blocked: true },
  'F': { name: 'Watch fort', cost: 1, def: 2, avoid: 15, glyph: '♜', heal: 4 },
  'v': { name: 'Village', cost: 1, def: 1, avoid: 10, glyph: '⌂', heal: 3 },
  'r': { name: 'Reeds', cost: 2, def: 0, avoid: 25, glyph: '≋' },
};

// range: [min, max] Manhattan distance. skill: one signature move per class.
export const CLASSES = {
  knight:  { label: 'Knight',   hp: 30, atk: 11, def: 7, spd: 5,  move: 4, range: [1, 1], hit: 90, crit: 5,
             skill: { name: 'Shieldwall', cd: 3, blurb: 'Gain +5 Def until your next turn.' }, hue: '#2e7f86', crest: 'shield' },
  rider:   { label: 'Rider',    hp: 26, atk: 10, def: 5, spd: 9,  move: 7, range: [1, 1], hit: 88, crit: 10,
             skill: { name: 'River Charge', cd: 3, blurb: '+4 Atk if you moved 4+ tiles.' }, hue: '#3f9d63', crest: 'lance' },
  archer:  { label: 'Archer',   hp: 22, atk: 10, def: 4, spd: 8,  move: 5, range: [2, 3], hit: 92, crit: 15,
             skill: { name: 'Volley', cd: 4, blurb: 'Strike every foe within range at 60% damage.' }, hue: '#7a9e2e', crest: 'bow' },
  mage:    { label: 'Mage',     hp: 20, atk: 13, def: 3, spd: 6,  move: 4, range: [1, 2], hit: 85, crit: 10,
             skill: { name: 'Ember Nova', cd: 4, blurb: 'Blast a tile and its neighbours; ignores Def.' }, hue: '#8a5fc0', crest: 'orb' },
  cleric:  { label: 'Cleric',   hp: 23, atk: 7,  def: 5, spd: 7,  move: 5, range: [1, 2], hit: 90, crit: 0, healer: true,
             skill: { name: 'Bright Mend', cd: 3, blurb: 'Heal an ally in range for 14.' }, hue: '#d9a441', crest: 'sun' },
  spear:   { label: 'Spearman', hp: 28, atk: 10, def: 6, spd: 6,  move: 5, range: [1, 1], hit: 90, crit: 8,
             skill: { name: 'Brace', cd: 3, blurb: 'Counter first and +3 Atk vs riders until next turn.' }, hue: '#4a7fb5', crest: 'spear' },
  brute:   { label: 'Brute',    hp: 36, atk: 13, def: 5, spd: 4,  move: 4, range: [1, 1], hit: 82, crit: 10,
             skill: { name: 'Sunder', cd: 4, blurb: 'Hit that also strips 3 Def for a round.' }, hue: '#b5502e', crest: 'axe' },
  stalker: { label: 'Stalker',  hp: 22, atk: 11, def: 4, spd: 10, move: 6, range: [1, 1], hit: 94, crit: 25,
             skill: { name: 'Ambush', cd: 3, blurb: '+30 Crit from pinewood or reeds.' }, hue: '#93503f', crest: 'dagger' },
  hexer:   { label: 'Hexer',    hp: 20, atk: 12, def: 3, spd: 7,  move: 4, range: [1, 2], hit: 84, crit: 8,
             skill: { name: 'Wither', cd: 4, blurb: 'Damage and -2 Spd for a round.' }, hue: '#6e3b5e', crest: 'moon' },
  boss:    { label: 'Warlord',  hp: 46, atk: 14, def: 8, spd: 6,  move: 5, range: [1, 2], hit: 88, crit: 12,
             skill: { name: 'Bannerfall', cd: 4, blurb: 'Hit every adjacent foe.' }, hue: '#8c2f39', crest: 'crown' },
};

const u = (cls, name, x, y, side, extra = {}) => ({ cls, name, x, y, side, ...extra });

// Each map: rows of terrain glyphs, the two rosters, and how the fight ends.
export const MAPS = [
  {
    id: 'ford', title: 'Chapter 1 · The Shallow Ford', par: 7,
    objective: 'Rout the raiders holding the ford',
    intro: 'Raiders have dammed the ford road with carts. Clear the crossing before dusk.',
    rows: [
      '....ff....ff...',
      '.f....~~....f..',
      '....h.~~..h....',
      '..f...==...f...',
      '.v....==....v..',
      '......==.......',
      '..r...==...r...',
      '....f.==.f.....',
      '.h....==....h..',
      '...ff.==.ff....',
      '......==.......',
    ],
    player: [
      u('knight', 'Bram', 5, 9, 'player'), u('rider', 'Sella', 4, 10, 'player'),
      u('archer', 'Wren', 6, 10, 'player'), u('cleric', 'Odile', 7, 10, 'player'),
      u('spear', 'Tomas', 8, 9, 'player'),
    ],
    enemy: [
      u('brute', 'Ghor', 8, 2, 'enemy'), u('spear', 'Pell', 8, 3, 'enemy'),
      u('stalker', 'Veska', 3, 4, 'enemy'), u('archer', 'Rook', 10, 2, 'enemy'),
      u('brute', 'Marn', 8, 1, 'enemy'),
    ],
  },
  {
    id: 'pinewood', title: 'Chapter 2 · Pinewood Ambush', par: 8,
    objective: 'Reach and hold the watch fort',
    intro: 'The pinewood road is watched. Take the old fort and break the ambush.',
    rows: [
      'ff..f....f..ff.',
      'f...~~..f....f.',
      '..f.~~..F..f...',
      '.f..==..f....f.',
      '....==.ff..h...',
      '.h..==....f....',
      'ff..==..r...ff.',
      '....==.ff......',
      '.v..==....h..v.',
      '..f.==..f......',
      '....==....f..f.',
    ],
    player: [
      u('knight', 'Bram', 4, 9, 'player'), u('rider', 'Sella', 3, 10, 'player'),
      u('archer', 'Wren', 5, 10, 'player'), u('mage', 'Ivo', 6, 10, 'player'),
      u('cleric', 'Odile', 4, 10, 'player'), u('spear', 'Tomas', 7, 9, 'player'),
    ],
    enemy: [
      u('stalker', 'Veska', 2, 5, 'enemy'), u('stalker', 'Nyx', 11, 4, 'enemy'),
      u('hexer', 'Mother Sable', 9, 1, 'enemy'), u('brute', 'Ghor', 8, 3, 'enemy'),
      u('archer', 'Rook', 12, 2, 'enemy'), u('spear', 'Pell', 7, 5, 'enemy'),
    ],
  },
  {
    id: 'bannerfall', title: 'Chapter 3 · Bannerfall', par: 9,
    objective: 'Defeat Warlord Cassian',
    intro: 'Cassian plants his banner on the far bank. End the raiding season here.',
    rows: [
      '..f...F....f...',
      '.f....==.....f.',
      '....h.==..h....',
      '.ff...==...ff..',
      '......==.......',
      '.r....==....r..',
      '......==.......',
      '..h...==...h...',
      '.v....==....v..',
      '...ff.==.ff....',
      '......==.......',
    ],
    player: [
      u('knight', 'Bram', 5, 9, 'player'), u('rider', 'Sella', 4, 10, 'player'),
      u('archer', 'Wren', 6, 10, 'player'), u('mage', 'Ivo', 8, 10, 'player'),
      u('cleric', 'Odile', 7, 10, 'player'), u('spear', 'Tomas', 9, 9, 'player'),
    ],
    enemy: [
      u('boss', 'Cassian', 7, 1, 'enemy'), u('knight', 'Ser Halden', 5, 2, 'enemy'),
      u('hexer', 'Mother Sable', 9, 2, 'enemy'), u('stalker', 'Nyx', 3, 4, 'enemy'),
      u('archer', 'Rook', 11, 3, 'enemy'), u('brute', 'Marn', 7, 4, 'enemy'),
      u('rider', 'Veska', 10, 5, 'enemy'),
    ],
  },
];

export const SIDE_STYLE = {
  player: { name: 'Fordwatch', main: '#1f7a8c', dark: '#14505c', soft: '#bfe6ec' },
  enemy: { name: 'Raiders', main: '#b5502e', dark: '#7c3319', soft: '#f3cfc0' },
};
