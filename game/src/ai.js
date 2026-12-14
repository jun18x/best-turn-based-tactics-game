// ai.js — the enemy commander. Each foe scores every tile it can reach:
// damage it would deal, kills it would finish, counters it would eat, cover
// it would stand in, and how close it ends to the fight. The best plan wins;
// with nothing in reach it advances on the nearest hero. Deterministic given
// the board, so an enemy phase can never stall or loop.

import { reachableTiles, targetsFrom } from './path.js';
import { strikePreview, canCounter } from './combat.js';
import { terrainAt, living } from './state.js';

// Returns {path, target|null}: where to walk and who to hit on arrival.
export function planEnemyMove(battle, unit) {
  const reachable = reachableTiles(battle, unit);
  const heroes = living(battle, 'player');
  let best = null;

  for (const node of reachable.values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    const cover = terrainAt(battle, node.x, node.y);
    const nearest = Math.min(...heroes.map(h => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
    let score = cover.def * 3 + cover.avo * 0.08 - nearest * 1.6 - node.cost * 0.1;
    let target = null;

    for (const hero of targetsFrom(battle, ghost, node)) {
      if (hero.side === unit.side) continue;
      const mine = strikePreview(battle, ghost, hero);
      const expected = mine.dmg * (mine.hit / 100) * (1 + mine.crit / 100);
      let value = expected * 4;
      if (mine.dmg >= hero.hp) value += 60;                    // finish them
      if (hero.hp <= hero.maxHp * 0.4) value += 8;             // press the wounded
      if (hero.heal) value += 6;                               // hunt the cleric
      if (unit.splash) value += splashValue(battle, unit, hero);
      if (canCounter(battle, hero, ghost) && hero.hp > mine.dmg) {
        const back = strikePreview(battle, hero, ghost);
        value -= back.dmg * (back.hit / 100) * 3;
        if (back.dmg >= unit.hp) value -= 50;                  // don't suicide
      }
      if (score + value > (best ? best.score : -Infinity)) {
        best = { score: score + value, path: node.path, target: hero };
      }
      target = target || hero;
    }
    if (!best || score > best.score) {
      if (!targetsFrom(battle, ghost, node).some(t => t.side !== unit.side)) {
        best = { score, path: node.path, target: null };
      }
    }
  }
  return best || { path: [{ x: unit.x, y: unit.y }], target: null };
}

function splashValue(battle, unit, hero) {
  let value = 0;
  for (const other of battle.units) {
    if (other.dead || other.id === hero.id || other.side === unit.side) continue;
    if (Math.abs(other.x - hero.x) + Math.abs(other.y - hero.y) === 1) value += 7;
  }
  return value;
}
