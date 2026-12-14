// state.js — building a battle from a map definition and the small queries
// every other module asks of it (who stands where, who is still standing).

import { CLASSES, DIFFICULTIES, TERRAIN, COLS, ROWS } from './config.js';
import { MAPS } from './maps.js';

let nextId = 1;

export function makeUnit(spec, side, difficulty) {
  const base = CLASSES[spec.cls];
  const diff = side === 'enemy' ? DIFFICULTIES[difficulty] : { enemyHp: 0, enemyAtk: 0 };
  const maxHp = Math.max(1, base.hp + diff.enemyHp);
  return {
    id: nextId++,
    cls: spec.cls,
    name: spec.name,
    side,
    x: spec.x, y: spec.y,
    px: spec.x, py: spec.y,          // pixel-space position, in tiles, for animation
    hp: maxHp, maxHp,
    atk: base.atk + diff.enemyAtk,
    def: base.def, spd: base.spd, mov: base.mov,
    range: base.range, crit: base.crit,
    splash: !!base.splash, boss: !!base.boss,
    heal: base.heal || 0, healRange: base.healRange || 0,
    acted: false, moved: false,
    flash: 0, shake: 0, dead: false, deathT: 0,
    level: 1, xp: 0,
  };
}

// A fresh battle on map `mapIndex`. `carry` optionally maps player names to
// surviving HP/level from the previous map of the campaign.
export function createBattle(mapIndex, difficulty, carry = null) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const spec of map.player) {
    const u = makeUnit(spec, 'player', difficulty);
    if (carry && carry[u.name]) {
      u.level = carry[u.name].level;
      u.maxHp += (u.level - 1) * 2;
      u.atk += u.level - 1;
      u.hp = Math.min(u.maxHp, carry[u.name].hp + 8); // a night's rest between maps
    }
    units.push(u);
  }
  for (const spec of map.enemy) units.push(makeUnit(spec, 'enemy', difficulty));
  return {
    mapIndex, map, difficulty,
    terrain: map.terrain.map(row => row.split('')),
    units,
    turn: 1,
    phase: 'player',            // 'player' | 'enemy' | 'over'
    selected: null,             // unit id
    mode: 'idle',               // 'idle' | 'move' | 'target' | 'anim'
    reachable: new Map(),       // "x,y" -> {cost, path}
    targets: [],                // unit ids attackable/healable right now
    hover: null,                // {x, y}
    forecast: null,             // combat preview for the hovered target
    banner: null,               // {text, sub, t}
    log: [],
    floaters: [],               // rising damage numbers
    particles: [],
    stats: { dealt: 0, taken: 0, kills: 0, losses: 0, healed: 0 },
    result: null,               // 'victory' | 'defeat'
    time: 0,
  };
}

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (battle, x, y) => TERRAIN[battle.terrain[y][x]];
export const unitAt = (battle, x, y) =>
  battle.units.find(u => !u.dead && u.x === x && u.y === y) || null;
export const byId = (battle, id) => battle.units.find(u => u.id === id) || null;
export const living = (battle, side) => battle.units.filter(u => !u.dead && u.side === side);
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function logLine(battle, text) {
  battle.log.unshift(text);
  if (battle.log.length > 7) battle.log.pop();
}

export function carryOver(battle) {
  const carry = {};
  for (const u of living(battle, 'player')) carry[u.name] = { hp: u.hp, level: u.level };
  return carry;
}
