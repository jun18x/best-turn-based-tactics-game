// path.js — movement on the grid: Dijkstra over terrain costs, the tiles a
// unit can reach this turn, and the route it walks to get there. Enemy units
// block the way; allies can be passed through but not stopped on.

import { COLS, ROWS } from './config.js';
import { key, inBoard, terrainAt, unitAt } from './state.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Returns a Map of "x,y" -> {x, y, cost, path:[{x,y}...]} for every tile the
// unit may end its move on, including its own tile at cost 0.
export function reachableTiles(battle, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(battle, nx, ny).moveCost;
      if (!isFinite(step)) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  // Cannot stop on a tile an ally already holds.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(battle, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Every tile the unit could attack from somewhere it can move to — the red
// danger overlay shown beside the blue move range.
export function threatTiles(battle, unit, reachable) {
  const threat = new Set();
  const [lo, hi] = unit.range;
  for (const node of reachable.values()) {
    for (let dx = -hi; dx <= hi; dx++) {
      for (let dy = -hi; dy <= hi; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < lo || d > hi) continue;
        const x = node.x + dx, y = node.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) threat.add(key(x, y));
      }
    }
  }
  return threat;
}

// Foes (or, for a cleric, wounded allies) the unit can act on from `from`.
export function targetsFrom(battle, unit, from) {
  const out = [];
  for (const other of battle.units) {
    if (other.dead || other.id === unit.id) continue;
    const d = Math.abs(other.x - from.x) + Math.abs(other.y - from.y);
    if (other.side !== unit.side && d >= unit.range[0] && d <= unit.range[1]) out.push(other);
    else if (unit.heal && other.side === unit.side && other.hp < other.maxHp && d <= unit.healRange) out.push(other);
  }
  return out;
}
