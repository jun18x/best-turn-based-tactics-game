# EMBERFALL TACTICS — turn-based grid tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jun18x/best-turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jun18x/best-turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game built with vanilla JavaScript and
Canvas 2D — no libraries, no network, runs offline in a desktop browser.
Five heroes, three maps, one warband to rout: terrain, range and turn
order decide it.

## The campaign

- **Map 1 — Ashen Ford**: a river cuts the field and the bridge is the
  only dry crossing. Forest and the old fort blunt arrows.
- **Map 2 — Ruins of Vhal**: broken walls give heavy cover; two shamans
  splash anyone who bunches up.
- **Map 3 — Emberfall Keep**: Warchief Karg holds the gate with brutes at
  his shoulders.

Heroes carry their wounds and levels between maps. Three difficulties:
Story, Normal, Hard.

## How it plays

- Click a hero: **blue tiles** are the move range (terrain costs apply —
  forest and hills cost 2, the river is impassable), the **red wash** is
  everywhere they could strike from. A dotted path previews the route.
- After moving, click a highlighted foe. The **damage forecast** shows
  damage, hit and crit chances for both sides before you commit —
  including whether the foe can counter, and whether the blow is a KO.
- **Five classes**: Knight (armoured front line), Rogue (fast, 25%
  crit), Archer (range 2–3, cannot shoot adjacent foes), Mage (ember
  magic splashes foes beside the target), Cleric (mends allies within
  2 tiles).
- **Terrain matters**: forest, hills, ruins and forts add defence and
  dodge; attacking downhill from a hill adds damage and accuracy; forts
  mend whoever rests on them.
- The **enemy commander** scores every reachable tile — damage, kills,
  counters it would eat, cover, distance — and hunts the wounded and the
  cleric. Expect focus fire.
- Kills grant experience; levelling mends and strengthens a hero.
  Victory and defeat screens tally the battle and award a rank.

Controls: mouse to select, move and strike; right-click or Esc steps
back (undo a move); Enter ends your turn; Space waits; M mutes.
Synthesised WebAudio cues throughout — no audio assets.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`,
  one clear job per file: config, maps, state, path, combat, ai, audio,
  render, input, game, shots, main).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `serve.ts` — `node serve.ts` serves `game/` at http://localhost:8080.
- `screenshots/` — four real renders of the running game.
