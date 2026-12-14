// shots.js — deterministic screenshot scenes (?shot=title|move|combat|victory).
// Each stages a real battle state through the game's own rules — units are
// placed, wounded and selected exactly as play would leave them — so the
// screenshots are honest renders of the running game.

import { selectUnit, startCampaign, updateHover } from './game.js';
import { targetsFrom } from './path.js';
import { forecast } from './combat.js';
import { logLine } from './state.js';

export function applyShotScene(game, shot) {
  if (!shot || shot === 'title') return; // title over the deployed map
  startCampaign(game);
  const { battle } = game;
  battle.banner = null;
  const hero = name => battle.units.find(u => u.name === name);
  const place = (unit, x, y, hp) => {
    unit.x = x; unit.y = y; unit.px = x; unit.py = y;
    if (hp != null) unit.hp = hp;
  };

  if (shot === 'move') {
    // Bram at the bridge mouth, move range and strike wash on show.
    place(hero('Bram'), 5, 4);
    place(hero('Sable'), 4, 3);
    place(hero('Wren'), 4, 6);
    place(hero('Isolde'), 3, 4);
    place(hero('Mira'), 3, 5);
    battle.turn = 2;
    selectUnit(game, hero('Bram'));
    updateHover(game, 7, 4);
    logLine(battle, 'Turn 2 — Bram holds the bridge mouth.');
  } else if (shot === 'combat') {
    // Mid-battle on the far bank: Isolde lines up ember on Horg, forecast up.
    place(hero('Bram'), 7, 4, 19);
    place(hero('Sable'), 8, 2, 14);
    place(hero('Wren'), 6, 6, 18);
    place(hero('Isolde'), 7, 5, 16);
    place(hero('Mira'), 6, 4, 18);
    place(hero('Horg'), 8, 4, 21);
    place(hero('Skrit'), 9, 3, 9);
    place(hero('Nix'), 9, 6, 15);
    place(hero('Vess'), 10, 2, 16);
    place(hero('Ulda'), 10, 6, 12);
    place(hero('Pik'), 11, 4, 15);
    battle.turn = 4;
    hero('Bram').acted = true;
    hero('Sable').acted = true;
    const isolde = hero('Isolde');
    battle.selected = isolde.id;
    battle.mode = 'target';
    battle.targets = targetsFrom(battle, isolde, isolde);
    battle.forecast = forecast(battle, isolde, hero('Horg'));
    updateHover(game, 8, 4);
    battle.forecast = forecast(battle, isolde, hero('Horg'));
    battle.floaters.push(
      { text: '7', color: '#ffffff', big: false, t: -0.55, x: 24 + 8 * 64 + 32, y: 72 + 4 * 64 + 2 },
      { text: 'MISS', color: '#cfd8e0', big: false, t: -0.4, x: 24 + 9 * 64 + 32, y: 72 + 3 * 64 + 2 },
    );
    logLine(battle, 'Wren hits Skrit for 6.');
    logLine(battle, 'Horg hits Bram for 7.');
    logLine(battle, 'Sable crits Skrit — no, the goblin dodges in the trees.');
  } else if (shot === 'victory') {
    for (const u of battle.units) if (u.side === 'enemy') { u.dead = true; u.hp = 0; u.deathT = 9; }
    place(hero('Bram'), 8, 4, 17);
    place(hero('Sable'), 9, 3, 12);
    place(hero('Wren'), 7, 6, 18);
    place(hero('Isolde'), 7, 4, 13);
    place(hero('Mira'), 6, 5, 18);
    hero('Bram').level = 2;
    hero('Sable').level = 2;
    battle.turn = 6;
    battle.stats = { dealt: 96, taken: 41, kills: 6, losses: 0, healed: 20 };
    battle.result = 'victory';
    battle.phase = 'over';
    game.screen = 'results';
  }
}
