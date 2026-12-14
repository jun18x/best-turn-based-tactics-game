// game.js — the flow of a battle: selecting heroes, moving, striking,
// waiting, undoing, the enemy phase run by ai.js, banners, floating damage
// and the win/lose checks. Rules arithmetic lives in combat.js; this file
// sequences it and animates the result.

import { createBattle, byId, unitAt, living, logLine, carryOver, terrainAt, key } from './state.js';
import { reachableTiles, targetsFrom } from './path.js';
import { forecast, resolveStrike, resolveHeal, canCounter } from './combat.js';
import { planEnemyMove } from './ai.js';
import { CLASSES, TILE, BOARD_X, BOARD_Y } from './config.js';
import { sfx, setMuted } from './audio.js';
import { MAPS } from './maps.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = 1) {
  const game = {
    screen: 'title',                 // 'title' | 'battle' | 'results'
    difficulty: 'normal',
    battle: createBattle(0, 'normal'),
    rng: mulberry32(seed),
    muted: false,
    hoverButton: null,
    busy: false,                     // an animation or the enemy phase is running
    fast: false,                     // test hook: shorten every pause
    undo: null,                      // {unitId, x, y} before the current move
  };
  return game;
}

const sleep = (game, ms) => new Promise(r => setTimeout(r, game.fast ? Math.min(ms, 30) : ms));

export function startCampaign(game) {
  game.battle = createBattle(0, game.difficulty);
  game.screen = 'battle';
  game.undo = null;
  showBanner(game, 'YOUR PHASE', game.battle.map.objective, '#2e7fb8');
  logLine(game.battle, `${game.battle.map.name}: ${game.battle.map.objective}.`);
  sfx.hornPlayer();
}

export function nextMap(game) {
  const carry = carryOver(game.battle);
  const index = Math.min(MAPS.length - 1, game.battle.mapIndex + 1);
  game.battle = createBattle(index, game.difficulty, carry);
  game.screen = 'battle';
  game.undo = null;
  showBanner(game, 'YOUR PHASE', game.battle.map.objective, '#2e7fb8');
  logLine(game.battle, `${game.battle.map.name}: ${game.battle.map.objective}.`);
  sfx.hornPlayer();
}

export function retryMap(game) {
  game.battle = createBattle(game.battle.mapIndex, game.difficulty);
  game.screen = 'battle';
  game.undo = null;
  showBanner(game, 'YOUR PHASE', game.battle.map.objective, '#2e7fb8');
  sfx.hornPlayer();
}

export function toTitle(game) {
  game.battle = createBattle(0, game.difficulty);
  game.screen = 'title';
  game.undo = null;
}

export function toggleMute(game) {
  game.muted = !game.muted;
  setMuted(game.muted);
}

function showBanner(game, text, sub, color) {
  game.battle.banner = { text, sub, color, t: 0 };
}

// ------------------------------------------------------------- player acts
export function clickTile(game, x, y) {
  const { battle } = game;
  if (game.screen !== 'battle' || battle.phase !== 'player' || game.busy) return;
  const clicked = unitAt(battle, x, y);
  const selected = battle.selected != null ? byId(battle, battle.selected) : null;

  if (battle.mode === 'target' && selected) {
    if (clicked && battle.targets.some(t => t.id === clicked.id)) {
      void actOnTarget(game, selected, clicked);
      return;
    }
    if (clicked && clicked.id === selected.id) { waitUnit(game); return; }
    return; // must pick a target, Wait, or Undo
  }

  if (battle.mode === 'move' && selected) {
    if (clicked && clicked.id === selected.id) { enterTargetMode(game, selected); return; }
    if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(game, clicked); return; }
    const node = battle.reachable.get(key(x, y));
    if (node) { void moveSelected(game, selected, node); return; }
    deselect(game);
    return;
  }

  if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(game, clicked);
  else deselect(game);
}

export function selectUnit(game, unit) {
  const { battle } = game;
  battle.selected = unit.id;
  battle.mode = 'move';
  battle.reachable = reachableTiles(battle, unit);
  battle.targets = [];
  battle.forecast = null;
  game.undo = null;
  sfx.select();
}

export function deselect(game) {
  const { battle } = game;
  battle.selected = null;
  battle.mode = 'idle';
  battle.reachable = new Map();
  battle.targets = [];
  battle.forecast = null;
  game.undo = null;
}

async function moveSelected(game, unit, node) {
  game.undo = { unitId: unit.id, x: unit.x, y: unit.y };
  game.busy = true;
  await walkPath(game, unit, node.path);
  unit.moved = true;
  game.busy = false;
  enterTargetMode(game, unit);
}

function enterTargetMode(game, unit) {
  const { battle } = game;
  battle.mode = 'target';
  battle.reachable = new Map();
  battle.targets = targetsFrom(battle, unit, unit);
  battle.forecast = null;
  if (battle.targets.length === 0) {
    // Nothing to hit or mend: the unit simply waits where it stands.
    finishUnit(game, unit);
  }
}

export function undoMove(game) {
  const { battle } = game;
  if (!game.undo || battle.mode !== 'target' || game.busy) return;
  const unit = byId(battle, game.undo.unitId);
  if (!unit) return;
  unit.x = game.undo.x;
  unit.y = game.undo.y;
  unit.px = unit.x;
  unit.py = unit.y;
  unit.moved = false;
  game.undo = null;
  selectUnit(game, unit);
  sfx.move();
}

export function waitUnit(game) {
  const { battle } = game;
  if (battle.selected == null || game.busy) return;
  const unit = byId(battle, battle.selected);
  if (unit) finishUnit(game, unit);
}

function finishUnit(game, unit) {
  unit.acted = true;
  game.undo = null;
  deselect(game);
  if (living(game.battle, 'player').every(u => u.acted)) void endPlayerTurn(game);
}

async function actOnTarget(game, unit, target) {
  game.busy = true;
  game.battle.forecast = null;
  if (target.side === unit.side) {
    const events = resolveHeal(game.battle, unit, target);
    sfx.heal();
    playEvents(game, events);
    await sleep(game, 550);
  } else {
    await strikeWithCounter(game, unit, target);
  }
  game.busy = false;
  if (checkBattleEnd(game)) return;
  finishUnit(game, unit);
}

// Attacker strikes; a surviving defender in range strikes back.
async function strikeWithCounter(game, attacker, defender) {
  await lunge(game, attacker, defender);
  weaponSfx(attacker);
  const events = resolveStrike(game.battle, attacker, defender, game.rng);
  playEvents(game, events);
  await sleep(game, 600);
  if (!defender.dead && canCounter(game.battle, defender, attacker)) {
    await lunge(game, defender, attacker);
    weaponSfx(defender);
    const back = resolveStrike(game.battle, defender, attacker, game.rng);
    playEvents(game, back);
    await sleep(game, 600);
  }
}

function weaponSfx(unit) {
  const weapon = CLASSES[unit.cls].weapon;
  if (weapon === 'bow') sfx.bow();
  else if (weapon === 'staff') sfx.ember();
  else sfx.sword();
}

// -------------------------------------------------------------- enemy phase
export async function endPlayerTurn(game) {
  const { battle } = game;
  if (battle.phase !== 'player' || game.busy) return;
  deselect(game);
  battle.phase = 'enemy';
  showBanner(game, 'ENEMY PHASE', 'The warband moves…', '#b83a2e');
  sfx.hornEnemy();
  game.busy = true;
  await sleep(game, 900);

  for (const enemy of living(battle, 'enemy')) {
    if (enemy.dead || checkBattleEnd(game)) break;
    const plan = planEnemyMove(battle, enemy);
    if (plan.path.length > 1) await walkPath(game, enemy, plan.path);
    const target = plan.target && !plan.target.dead ? plan.target : null;
    if (target) await strikeWithCounter(game, enemy, target);
    enemy.acted = true;
    await sleep(game, 220);
  }
  game.busy = false;
  if (checkBattleEnd(game)) return;

  battle.turn++;
  battle.phase = 'player';
  for (const u of battle.units) { u.acted = false; u.moved = false; }
  applyFortHealing(game);
  showBanner(game, 'YOUR PHASE', `Turn ${battle.turn} — ${battle.map.objective}`, '#2e7fb8');
  sfx.hornPlayer();
}

function applyFortHealing(game) {
  const { battle } = game;
  for (const u of living(battle, 'player')) {
    const heal = terrainAt(battle, u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) {
      const amount = Math.min(heal, u.maxHp - u.hp);
      u.hp += amount;
      battle.floaters.push(floater(u, `+${amount}`, '#7fe08a'));
      logLine(battle, `${u.name} rests on the fort and mends ${amount} HP.`);
    }
  }
}

export function checkBattleEnd(game) {
  const { battle } = game;
  if (battle.result) return true;
  if (living(battle, 'enemy').length === 0) {
    battle.result = 'victory';
    battle.phase = 'over';
    game.screen = 'results';
    sfx.victory();
    return true;
  }
  if (living(battle, 'player').length === 0) {
    battle.result = 'defeat';
    battle.phase = 'over';
    game.screen = 'results';
    sfx.defeat();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- animation
async function walkPath(game, unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = game.fast ? 2 : 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * (s / steps);
      unit.py = from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 0.08;
      await sleep(game, 26);
    }
    sfx.step();
  }
  const end = path[path.length - 1];
  unit.x = end.x;
  unit.y = end.y;
  unit.px = end.x;
  unit.py = end.y;
}

async function lunge(game, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x) * 0.32;
  const dy = Math.sign(defender.y - attacker.y) * 0.32;
  const steps = game.fast ? 2 : 5;
  for (let s = 1; s <= steps; s++) {
    attacker.px = attacker.x + dx * (s / steps);
    attacker.py = attacker.y + dy * (s / steps);
    await sleep(game, 24);
  }
  for (let s = steps - 1; s >= 0; s--) {
    attacker.px = attacker.x + dx * (s / steps);
    attacker.py = attacker.y + dy * (s / steps);
    await sleep(game, 24);
  }
  attacker.px = attacker.x;
  attacker.py = attacker.y;
}

function floater(unit, text, color, big = false) {
  return {
    text, color, big, t: 0,
    x: BOARD_X + unit.px * TILE + TILE / 2,
    y: BOARD_Y + unit.py * TILE + 6,
  };
}

function burst(game, unit, color, count = 14) {
  const cx = BOARD_X + unit.px * TILE + TILE / 2;
  const cy = BOARD_Y + unit.py * TILE + TILE / 2;
  for (let i = 0; i < count; i++) {
    const a = game.rng() * Math.PI * 2;
    const v = 40 + game.rng() * 110;
    game.battle.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + game.rng() * 3, color, t: 0, life: 0.55 + game.rng() * 0.4,
    });
  }
}

function playEvents(game, events) {
  const { battle } = game;
  for (const e of events) {
    if (e.type === 'miss') {
      battle.floaters.push(floater(e.unit, 'MISS', '#cfd8e0'));
      sfx.miss();
    } else if (e.type === 'crit') {
      battle.floaters.push(floater(e.unit, `${e.amount}!`, '#ffd76a', true));
      burst(game, e.unit, '#ffd76a', 20);
      sfx.crit();
    } else if (e.type === 'hit') {
      battle.floaters.push(floater(e.unit, `${e.amount}`, '#ffffff'));
      burst(game, e.unit, '#e0483c', 10);
    } else if (e.type === 'splash') {
      battle.floaters.push(floater(e.unit, `${e.amount}`, '#ffab4a'));
      burst(game, e.unit, '#ff8c2e', 12);
    } else if (e.type === 'heal') {
      battle.floaters.push(floater(e.unit, `+${e.amount}`, '#7fe08a'));
      burst(game, e.unit, '#7fe08a', 12);
    } else if (e.type === 'death') {
      battle.floaters.push(floater(e.unit, 'FALLEN', '#ef9a8f', true));
      burst(game, e.unit, '#8a8f98', 22);
      sfx.death();
    } else if (e.type === 'level') {
      battle.floaters.push(floater(e.unit, `LEVEL ${e.unit.level}!`, '#ffd76a', true));
      burst(game, e.unit, '#ffd76a', 24);
      sfx.level();
    }
  }
}

// Hover drives the forecast card while choosing a target.
export function updateHover(game, x, y) {
  const { battle } = game;
  battle.hover = (x == null) ? null : { x, y };
  battle.forecast = null;
  if (battle.mode === 'target' && battle.selected != null && battle.hover) {
    const unit = byId(battle, battle.selected);
    const target = battle.targets.find(t => t.x === x && t.y === y);
    if (unit && target && target.side !== unit.side) battle.forecast = forecast(battle, unit, target);
  }
}

// Per-frame decay of transient visuals.
export function tick(game, dt) {
  const { battle } = game;
  battle.time += dt;
  if (battle.banner) {
    battle.banner.t += dt;
    if (battle.banner.t > 1.45) battle.banner = null;
  }
  for (const u of battle.units) {
    u.flash = Math.max(0, u.flash - dt * 3.2);
    u.shake = Math.max(0, u.shake - dt * 3.2);
    if (u.dead) u.deathT += dt;
  }
  battle.floaters = battle.floaters.filter(f => (f.t += dt) < 1.15);
  for (const p of battle.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  battle.particles = battle.particles.filter(p => p.t < p.life);
}
