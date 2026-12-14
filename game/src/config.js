// config.js — every constant the game balances on: board geometry, terrain,
// unit classes and difficulty. No logic lives here, only the numbers.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 72;
export const PANEL_X = 816;
export const PANEL_W = 440;

// Terrain: moveCost Infinity = impassable. def is subtracted from incoming
// damage and lowers the attacker's hit chance; avo is the extra dodge.
export const TERRAIN = {
  '.': { name: 'Plain',  moveCost: 1,        def: 0, avo: 0,  heal: 0 },
  'F': { name: 'Forest', moveCost: 2,        def: 1, avo: 15, heal: 0 },
  'H': { name: 'Hill',   moveCost: 2,        def: 1, avo: 10, heal: 0, high: true },
  'W': { name: 'River',  moveCost: Infinity, def: 0, avo: 0,  heal: 0 },
  'B': { name: 'Bridge', moveCost: 1,        def: 0, avo: 0,  heal: 0 },
  'T': { name: 'Fort',   moveCost: 1,        def: 2, avo: 20, heal: 4 },
  'R': { name: 'Ruins',  moveCost: 2,        def: 2, avo: 10, heal: 0 },
};

// Unit classes. range is [min, max] Manhattan distance. weapon drives the
// silhouette drawn in render.js; role text shows on the unit card.
export const CLASSES = {
  knight: { name: 'Knight', weapon: 'sword',  hp: 26, atk: 9,  def: 5, spd: 5, mov: 4, range: [1, 1], crit: 5,
            role: 'Armoured front line. Holds chokepoints.' },
  rogue:  { name: 'Rogue',  weapon: 'dagger', hp: 19, atk: 8,  def: 3, spd: 9, mov: 6, range: [1, 1], crit: 25,
            role: 'Fast skirmisher. High critical chance.' },
  archer: { name: 'Archer', weapon: 'bow',    hp: 18, atk: 8,  def: 2, spd: 7, mov: 5, range: [2, 3], crit: 10,
            role: 'Long bow. Cannot shoot adjacent foes.' },
  mage:   { name: 'Mage',   weapon: 'staff',  hp: 16, atk: 11, def: 1, spd: 6, mov: 4, range: [1, 2], crit: 10, splash: true,
            role: 'Ember magic. Splashes foes beside the target.' },
  cleric: { name: 'Cleric', weapon: 'mace',   hp: 18, atk: 5,  def: 3, spd: 6, mov: 5, range: [1, 1], crit: 0, heal: 10, healRange: 2,
            role: 'Mends allies within 2 tiles for 10 HP.' },
  goblin: { name: 'Goblin', weapon: 'dagger', hp: 15, atk: 7,  def: 2, spd: 8, mov: 5, range: [1, 1], crit: 10,
            role: 'Quick and spiteful.' },
  brute:  { name: 'Brute',  weapon: 'axe',    hp: 30, atk: 11, def: 4, spd: 3, mov: 3, range: [1, 1], crit: 5,
            role: 'Slow wall of muscle.' },
  sniper: { name: 'Sniper', weapon: 'bow',    hp: 16, atk: 8,  def: 1, spd: 7, mov: 4, range: [2, 3], crit: 15,
            role: 'Picks off the wounded from afar.' },
  shaman: { name: 'Shaman', weapon: 'staff',  hp: 17, atk: 10, def: 1, spd: 5, mov: 4, range: [1, 2], crit: 5, splash: true,
            role: 'Hex-fire splashes like ember magic.' },
  warchief: { name: 'Warchief', weapon: 'axe', hp: 38, atk: 13, def: 6, spd: 6, mov: 4, range: [1, 1], crit: 10, boss: true,
            role: 'The Emberfall warchief. Rout his warband.' },
};

export const DIFFICULTIES = {
  story:  { name: 'Story',  enemyHp: -3, enemyAtk: -1, blurb: 'A gentler warband' },
  normal: { name: 'Normal', enemyHp: 0,  enemyAtk: 0,  blurb: 'The intended fight' },
  hard:   { name: 'Hard',   enemyHp: 4,  enemyAtk: 2,  blurb: 'No mercy on the ford' },
};

export const PLAYER_COLORS = { main: '#2e7fb8', dark: '#1b4f74', light: '#9fd4f2', trim: '#ffd76a' };
export const ENEMY_COLORS  = { main: '#b83a2e', dark: '#741f1b', light: '#f2a49f', trim: '#2b2b33' };
