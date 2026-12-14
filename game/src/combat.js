// combat.js — the arithmetic of a fight: the damage forecast the player
// reads before committing, and resolving an attack (hit roll, critical,
// splash, counterattack, experience). Pure rules; animation lives in game.js.

import { terrainAt, logLine } from './state.js';

// One strike from `attacker` onto `defender`, as previewed to the player.
// Hills favour the striker: +1 damage and +10 hit when attacking downhill.
export function strikePreview(battle, attacker, defender) {
  const ground = terrainAt(battle, defender.x, defender.y);
  const perch = terrainAt(battle, attacker.x, attacker.y);
  const highBonus = perch.high && !ground.high ? 1 : 0;
  const dmg = Math.max(1, attacker.atk + highBonus - defender.def - ground.def);
  const hit = clamp(92 - ground.avo + (highBonus ? 10 : 0) - Math.max(0, defender.spd - attacker.spd) * 2, 35, 100);
  return { dmg, hit, crit: attacker.crit };
}

export function canCounter(battle, defender, attacker) {
  if (defender.dead || defender.heal) return false;
  const d = Math.abs(defender.x - attacker.x) + Math.abs(defender.y - attacker.y);
  return d >= defender.range[0] && d <= defender.range[1];
}

// The full forecast card: what you deal, what comes back, who falls.
export function forecast(battle, attacker, defender) {
  const mine = strikePreview(battle, attacker, defender);
  const counter = canCounter(battle, defender, attacker) && defender.hp > mine.dmg
    ? strikePreview(battle, defender, attacker) : null;
  return { attacker, defender, mine, counter };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Resolve one strike. Returns an event list the animator plays back:
// {type:'hit'|'miss'|'crit'|'splash'|'death'|'level', unit, amount}
export function resolveStrike(battle, attacker, defender, rng) {
  const events = [];
  const preview = strikePreview(battle, attacker, defender);
  if (rng() * 100 >= preview.hit) {
    events.push({ type: 'miss', unit: defender });
    logLine(battle, `${attacker.name} swings at ${defender.name} — missed! (${preview.hit}% to hit)`);
    return events;
  }
  const crit = rng() * 100 < preview.crit;
  const amount = crit ? preview.dmg * 2 : preview.dmg;
  applyDamage(battle, attacker, defender, amount, events, crit ? 'crit' : 'hit');
  if (attacker.splash) {
    for (const other of battle.units) {
      if (other.dead || other.id === defender.id || other.side === attacker.side) continue;
      if (Math.abs(other.x - defender.x) + Math.abs(other.y - defender.y) === 1) {
        applyDamage(battle, attacker, other, Math.max(1, Math.floor(amount / 2)), events, 'splash');
      }
    }
  }
  return events;
}

function applyDamage(battle, attacker, target, amount, events, kind) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = 1;
  target.shake = 1;
  if (attacker.side === 'player') battle.stats.dealt += amount; else battle.stats.taken += amount;
  events.push({ type: kind, unit: target, amount });
  logLine(battle, kind === 'crit'
    ? `${attacker.name} crits ${target.name} for ${amount}!`
    : kind === 'splash'
      ? `Ember splash burns ${target.name} for ${amount}.`
      : `${attacker.name} hits ${target.name} for ${amount}.`);
  if (target.hp <= 0 && !target.dead) {
    target.dead = true;
    target.deathT = 0;
    events.push({ type: 'death', unit: target });
    logLine(battle, `${target.name} has fallen.`);
    if (target.side === 'enemy') battle.stats.kills++; else battle.stats.losses++;
    gainXp(battle, attacker, target.boss ? 100 : 40, events);
  } else {
    gainXp(battle, attacker, 12, events);
  }
}

function gainXp(battle, unit, xp, events) {
  if (unit.side !== 'player' || unit.dead) return;
  unit.xp += xp;
  if (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 2;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1;
    events.push({ type: 'level', unit });
    logLine(battle, `${unit.name} reaches level ${unit.level}! +1 ATK, mended 6 HP.`);
  }
}

export function resolveHeal(battle, cleric, ally) {
  const amount = Math.min(cleric.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  battle.stats.healed += amount;
  logLine(battle, `${cleric.name} mends ${ally.name} for ${amount} HP.`);
  return [{ type: 'heal', unit: ally, amount }];
}
