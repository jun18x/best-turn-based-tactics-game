// render.js — everything drawn: the terrain board, unit silhouettes, range
// overlays, the side panel (unit card, damage forecast, turn order, log),
// phase banners, and the title and results screens. Pure drawing; the game
// state it reads lives in game.js.

import {
  VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W,
  CLASSES, DIFFICULTIES, PLAYER_COLORS, ENEMY_COLORS,
} from './config.js';
import { key, terrainAt, living, byId } from './state.js';
import { threatTiles } from './path.js';
import { MAPS } from './maps.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const tileCx = x => BOARD_X + x * TILE + TILE / 2;
const tileCy = y => BOARD_Y + y * TILE + TILE / 2;

// Deterministic per-tile hash so grass and trees never swim between frames.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function draw(ctx, game) {
  const { battle } = game;
  ctx.fillStyle = '#17120e';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTopBar(ctx, game);
  drawBoard(ctx, game);
  drawPanel(ctx, game);
  drawHintBar(ctx, game);
  if (battle.banner) drawBanner(ctx, battle);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'results') drawResults(ctx, game);
}

// ---------------------------------------------------------------- top bar
function drawTopBar(ctx, game) {
  const { battle } = game;
  ctx.fillStyle = '#241a12';
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.fillStyle = '#c8952f';
  ctx.fillRect(0, 56, VIEW_W, 3);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillStyle = '#f3d9a4';
  ctx.fillText('EMBERFALL TACTICS', 24, 29);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = '#c9b18c';
  ctx.fillText(`${battle.map.name} · ${DIFFICULTIES[battle.difficulty].name}`, 330, 30);
  ctx.textAlign = 'right';
  ctx.font = `bold 20px ${FONT}`;
  const phaseText = battle.phase === 'player' ? `TURN ${battle.turn} — YOUR PHASE`
    : battle.phase === 'enemy' ? `TURN ${battle.turn} — ENEMY PHASE` : 'BATTLE OVER';
  ctx.fillStyle = battle.phase === 'player' ? '#7fc4ea' : battle.phase === 'enemy' ? '#ef9a8f' : '#f3d9a4';
  ctx.fillText(phaseText, VIEW_W - 24, 29);
}

// ------------------------------------------------------------------- board
function drawBoard(ctx, game) {
  const { battle } = game;
  // Frame
  ctx.fillStyle = '#0d0a07';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#c8952f';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrain(ctx, battle, x, y);
  }

  // Range overlays: blue = can move there, red wash = can strike there.
  const selected = battle.selected != null ? byId(battle, battle.selected) : null;
  if (selected && battle.mode === 'move' && battle.phase === 'player') {
    ctx.fillStyle = 'rgba(220,60,50,0.30)';
    for (const k of threatTiles(battle, selected, battle.reachable)) {
      const [x, y] = k.split(',').map(Number);
      if (!battle.reachable.has(k)) ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
    }
    for (const node of battle.reachable.values()) {
      ctx.fillStyle = 'rgba(70,150,235,0.42)';
      ctx.fillRect(BOARD_X + node.x * TILE + 1, BOARD_Y + node.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,210,255,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(BOARD_X + node.x * TILE + 1.5, BOARD_Y + node.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
    drawPathPreview(ctx, game, selected);
  }
  if (selected && battle.mode === 'target') {
    for (const t of battle.targets) {
      const ally = t.side === selected.side;
      ctx.strokeStyle = ally ? '#7fe08a' : '#ff5347';
      ctx.lineWidth = 3;
      const pulse = 3 + Math.sin(battle.time * 6) * 2;
      ctx.strokeRect(BOARD_X + t.x * TILE + pulse, BOARD_Y + t.y * TILE + pulse, TILE - pulse * 2, TILE - pulse * 2);
    }
  }

  // Hover cursor
  if (battle.hover && game.screen === 'battle' && battle.phase === 'player') {
    ctx.strokeStyle = 'rgba(255,235,180,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X + battle.hover.x * TILE + 2, BOARD_Y + battle.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }

  const sorted = [...battle.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (unit.dead && unit.deathT > 0.7) continue;
    drawUnit(ctx, game, unit);
  }

  // Particles and floating numbers
  for (const p of battle.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of battle.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    ctx.font = `bold ${f.big ? 30 : 22}px ${FONT}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,10,5,0.85)';
    ctx.strokeText(f.text, f.x, f.y - f.t * 44);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 44);
  }
  ctx.globalAlpha = 1;
}

function drawPathPreview(ctx, game, selected) {
  const { battle } = game;
  if (!battle.hover) return;
  const node = battle.reachable.get(key(battle.hover.x, battle.hover.y));
  if (!node || node.path.length < 2) return;
  ctx.strokeStyle = 'rgba(255,240,190,0.95)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([2, 9]);
  ctx.beginPath();
  node.path.forEach((p, i) => {
    if (i === 0) ctx.moveTo(tileCx(p.x), tileCy(p.y));
    else ctx.lineTo(tileCx(p.x), tileCy(p.y));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fff0be';
  ctx.beginPath();
  ctx.arc(tileCx(battle.hover.x), tileCy(battle.hover.y), 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawTerrain(ctx, battle, x, y) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const kind = battle.terrain[y][x];
  const v = hash(x, y);
  const base = {
    '.': ['#5d7d3c', '#557539', '#648544'],
    'F': ['#3d5c2e', '#38542a', '#436433'],
    'H': ['#8a7a4a', '#827145', '#93824f'],
    'W': ['#2e5f86', '#2a587e', '#33688f'],
    'B': ['#2e5f86', '#2a587e', '#33688f'],
    'T': ['#6e6257', '#675b51', '#75685c'],
    'R': ['#5f5a52', '#59544c', '#666159'],
  }[kind];
  ctx.fillStyle = base[Math.floor(v * 3)];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(20,26,14,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  if (kind === '.' || kind === 'F') {
    ctx.strokeStyle = 'rgba(30,50,20,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + hash(x, y, i + 1) * (TILE - 16);
      const gy = py + 12 + hash(x, y, i + 9) * (TILE - 18);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }
  if (kind === 'F') {
    drawPine(ctx, px + 18, py + 44, 1.05);
    drawPine(ctx, px + 44, py + 40, 0.85);
    drawPine(ctx, px + 32, py + 54, 0.7);
  } else if (kind === 'H') {
    ctx.fillStyle = '#a08c55';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 52);
    ctx.lineTo(px + 32, py + 14);
    ctx.lineTo(px + 56, py + 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath();
    ctx.moveTo(px + 25, py + 25);
    ctx.lineTo(px + 32, py + 14);
    ctx.lineTo(px + 39, py + 25);
    ctx.lineTo(px + 34, py + 29);
    ctx.lineTo(px + 30, py + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,74,40,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px + 32, py + 56, 20, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (kind === 'W' || kind === 'B') {
    ctx.strokeStyle = 'rgba(190,225,250,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18;
      const off = Math.sin(battle.time * 2 + x + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 20 + off, wy - 5, px + 32 + off, wy);
      ctx.quadraticCurveTo(px + 44 + off, wy + 5, px + 56 + off, wy);
      ctx.stroke();
    }
    if (kind === 'B') {
      ctx.fillStyle = '#8a6844';
      ctx.fillRect(px, py + 12, TILE, 40);
      ctx.fillStyle = '#77572f';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 13, py + 12, 3, 40);
      ctx.fillStyle = '#5d4426';
      ctx.fillRect(px, py + 10, TILE, 5);
      ctx.fillRect(px, py + 49, TILE, 5);
    }
  } else if (kind === 'T') {
    ctx.fillStyle = '#8d8175';
    ctx.fillRect(px + 7, py + 18, 50, 38);
    ctx.fillStyle = '#7a6e61';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 7 + i * 13, py + 10, 9, 10);
    ctx.fillStyle = '#4a4038';
    ctx.fillRect(px + 26, py + 36, 12, 20);
    ctx.strokeStyle = 'rgba(40,34,28,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 7, py + 18 + i * 12); ctx.lineTo(px + 57, py + 18 + i * 12); ctx.stroke();
    }
    ctx.fillStyle = '#b83a2e';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 10);
    ctx.lineTo(px + 46, py + 14);
    ctx.lineTo(px + 32, py + 19);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'R') {
    ctx.fillStyle = '#9a948a';
    ctx.fillRect(px + 12, py + 22, 9, 30);
    ctx.fillRect(px + 42, py + 16, 9, 36);
    ctx.fillRect(px + 9, py + 17, 15, 6);
    ctx.fillRect(px + 39, py + 11, 15, 6);
    ctx.fillStyle = '#7e786e';
    ctx.fillRect(px + 24, py + 46, 18, 8);
    ctx.strokeStyle = 'rgba(50,46,40,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 12.5, py + 22.5, 8, 29);
    ctx.strokeRect(px + 42.5, py + 16.5, 8, 35);
  }
}

function drawPine(ctx, cx, baseY, s) {
  ctx.fillStyle = '#5d4426';
  ctx.fillRect(cx - 2 * s, baseY - 8 * s, 4 * s, 8 * s);
  ctx.fillStyle = '#24401f';
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.5) * s;
    const top = baseY - (16 + i * 10) * s;
    ctx.beginPath();
    ctx.moveTo(cx - w, top + 13 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w, top + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,180,90,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx, baseY - 36 * s);
  ctx.lineTo(cx + 5 * s, baseY - 24 * s);
  ctx.lineTo(cx, baseY - 24 * s);
  ctx.closePath();
  ctx.fill();
}

// ------------------------------------------------------------------- units
function drawUnit(ctx, game, unit) {
  const { battle } = game;
  const colors = unit.side === 'player' ? PLAYER_COLORS : ENEMY_COLORS;
  const bob = unit.dead ? 0 : Math.sin(battle.time * 3 + unit.id * 1.7) * 1.6;
  const shakeX = unit.shake > 0 ? Math.sin(battle.time * 70) * 4 * unit.shake : 0;
  const cx = BOARD_X + unit.px * TILE + TILE / 2 + shakeX;
  const cy = BOARD_Y + unit.py * TILE + TILE / 2 + bob;
  const s = unit.boss ? 1.22 : 1;
  const alpha = unit.dead ? Math.max(0, 1 - unit.deathT / 0.7) : 1;
  ctx.globalAlpha = alpha;

  // Shadow + selection ring
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24 * s, 17 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (battle.selected === unit.id && !unit.dead) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 24 * s, 21 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const spent = unit.side === 'player' && unit.acted && battle.phase === 'player';
  const main = spent ? '#5a6672' : colors.main;
  const dark = spent ? '#3c454e' : colors.dark;

  // Cloak / body
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - 15 * s, cy + 24 * s);
  ctx.quadraticCurveTo(cx - 16 * s, cy - 4 * s, cx - 8 * s, cy - 12 * s);
  ctx.lineTo(cx + 8 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx + 16 * s, cy - 4 * s, cx + 15 * s, cy + 24 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.moveTo(cx - 11 * s, cy + 24 * s);
  ctx.quadraticCurveTo(cx - 12 * s, cy - 2 * s, cx - 6 * s, cy - 11 * s);
  ctx.lineTo(cx + 6 * s, cy - 11 * s);
  ctx.quadraticCurveTo(cx + 12 * s, cy - 2 * s, cx + 11 * s, cy + 24 * s);
  ctx.closePath();
  ctx.fill();
  // Belt + trim
  ctx.fillStyle = colors.trim;
  ctx.fillRect(cx - 10 * s, cy + 8 * s, 20 * s, 3.5 * s);

  drawWeapon(ctx, unit, cx, cy, s, colors);

  // Head
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(cx, cy - 19 * s, 8.5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Helm / hood / circlet by class
  const weapon = CLASSES[unit.cls].weapon;
  if (weapon === 'sword' || weapon === 'axe') {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(cx, cy - 20 * s, 9 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - 9 * s, cy - 21 * s, 18 * s, 3 * s);
    if (unit.boss) {
      ctx.fillStyle = '#e8b93c';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 7 * s - 3 * s, cy - 27 * s);
        ctx.lineTo(cx + i * 7 * s, cy - 36 * s);
        ctx.lineTo(cx + i * 7 * s + 3 * s, cy - 27 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = colors.main;
      ctx.fillRect(cx - 2 * s, cy - 32 * s, 4 * s, 7 * s);
    }
  } else if (weapon === 'dagger' || weapon === 'bow') {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(cx, cy - 19 * s, 10 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx, cy - 8 * s, cx - 10 * s, cy - 19 * s);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#e8b93c';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.arc(cx, cy - 22 * s, 8 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  // Eyes
  ctx.fillStyle = '#26221e';
  ctx.fillRect(cx - 4.5 * s, cy - 20 * s, 2.4 * s, 2.4 * s);
  ctx.fillRect(cx + 2.1 * s, cy - 20 * s, 2.4 * s, 2.4 * s);

  if (unit.flash > 0) {
    ctx.globalAlpha = alpha * unit.flash * 0.65;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
  }
  ctx.globalAlpha = 1;

  if (!unit.dead) {
    // HP bar + number
    const w = 44, x0 = cx - w / 2, y0 = cy + 27 * s;
    ctx.fillStyle = 'rgba(10,8,6,0.75)';
    ctx.fillRect(x0 - 1, y0 - 1, w + 2, 8);
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#58c94e' : frac > 0.25 ? '#e8b93c' : '#e0483c';
    ctx.fillRect(x0, y0, w * frac, 6);
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,8,6,0.85)';
    ctx.strokeText(`${unit.hp}`, cx, y0 + 3.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${unit.hp}`, cx, y0 + 3.5);
    if (spent) {
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillStyle = '#cfd8e0';
      ctx.strokeText('DONE', cx, cy - 36 * s);
      ctx.fillText('DONE', cx, cy - 36 * s);
    }
  }
}

function drawWeapon(ctx, unit, cx, cy, s, colors) {
  const weapon = CLASSES[unit.cls].weapon;
  ctx.lineCap = 'round';
  if (weapon === 'sword') {
    // Shield on the left, blade raised on the right.
    ctx.fillStyle = colors.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 20 * s, cy - 6 * s);
    ctx.lineTo(cx - 9 * s, cy - 6 * s);
    ctx.lineTo(cx - 9 * s, cy + 8 * s);
    ctx.quadraticCurveTo(cx - 14.5 * s, cy + 16 * s, cx - 20 * s, cy + 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = colors.trim;
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 13 * s, cy + 6 * s);
    ctx.lineTo(cx + 24 * s, cy - 20 * s);
    ctx.stroke();
    ctx.strokeStyle = '#8a6844';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 10 * s, cy + 10 * s);
    ctx.lineTo(cx + 14 * s, cy + 4 * s);
    ctx.stroke();
  } else if (weapon === 'axe') {
    ctx.strokeStyle = '#8a6844';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 12 * s, cy + 14 * s);
    ctx.lineTo(cx + 22 * s, cy - 18 * s);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(cx + 22 * s, cy - 20 * s);
    ctx.quadraticCurveTo(cx + 36 * s, cy - 14 * s, cx + 33 * s, cy + 2 * s);
    ctx.quadraticCurveTo(cx + 26 * s, cy - 4 * s, cx + 21 * s, cy - 4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (weapon === 'dagger') {
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 3.5 * s;
    for (const sideSign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sideSign * 13 * s, cy + 8 * s);
      ctx.lineTo(cx + sideSign * 21 * s, cy - 8 * s);
      ctx.stroke();
    }
  } else if (weapon === 'bow') {
    ctx.strokeStyle = '#8a6844';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.arc(cx + 16 * s, cy - 2 * s, 17 * s, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 16 * s + 13 * s, cy - 15 * s);
    ctx.lineTo(cx + 16 * s + 13 * s, cy + 11 * s);
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 8 * s, cy - 2 * s);
    ctx.lineTo(cx + 30 * s, cy - 2 * s);
    ctx.stroke();
  } else if (weapon === 'staff') {
    ctx.strokeStyle = '#6e4f2e';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 15 * s, cy + 22 * s);
    ctx.lineTo(cx + 19 * s, cy - 22 * s);
    ctx.stroke();
    const glow = 0.75 + Math.sin(performance.now() / 300 + unit.id) * 0.25;
    ctx.fillStyle = unit.side === 'player' ? `rgba(255,170,60,${glow})` : `rgba(190,90,255,${glow})`;
    ctx.beginPath();
    ctx.arc(cx + 19.5 * s, cy - 26 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(cx + 19.5 * s, cy - 26 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (weapon === 'mace') {
    ctx.strokeStyle = '#8a6844';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(cx + 12 * s, cy + 12 * s);
    ctx.lineTo(cx + 20 * s, cy - 8 * s);
    ctx.stroke();
    ctx.fillStyle = '#d8c26a';
    ctx.beginPath();
    ctx.arc(cx + 21 * s, cy - 13 * s, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8c26a';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(cx + 21 * s + Math.cos(a) * 6 * s, cy - 13 * s + Math.sin(a) * 6 * s);
      ctx.lineTo(cx + 21 * s + Math.cos(a) * 10 * s, cy - 13 * s + Math.sin(a) * 10 * s);
      ctx.stroke();
    }
  }
}

// ------------------------------------------------------------------- panel
export function panelButtons(game) {
  const { battle } = game;
  const buttons = [];
  const y = 468;
  const selected = battle.selected != null ? byId(battle, battle.selected) : null;
  if (game.screen === 'battle' && battle.phase === 'player') {
    if (selected && battle.mode === 'target') {
      buttons.push({ id: 'wait', label: 'Wait here', x: PANEL_X, y, w: 212, h: 44 });
      buttons.push({ id: 'undo', label: 'Undo move', x: PANEL_X + 228, y, w: 212, h: 44 });
    } else {
      buttons.push({ id: 'endturn', label: 'End Turn  ⏎', x: PANEL_X, y, w: PANEL_W, h: 44, primary: true });
    }
  }
  buttons.push({ id: 'sound', label: game.muted ? 'Sound: Off' : 'Sound: On', x: PANEL_X, y: y + 56, w: 212, h: 38 });
  buttons.push({ id: 'title', label: 'Title', x: PANEL_X + 228, y: y + 56, w: 212, h: 38 });
  return buttons;
}

function drawPanel(ctx, game) {
  const { battle } = game;
  const x = PANEL_X;
  ctx.fillStyle = '#241a12';
  roundRect(ctx, x - 12, BOARD_Y - 8, PANEL_W + 24, ROWS * TILE + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#c8952f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Objective + forces
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = '#f3d9a4';
  ctx.fillText('OBJECTIVE', x, BOARD_Y + 12);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = '#e8dcc4';
  wrapText(ctx, battle.map.objective, x, BOARD_Y + 36, PANEL_W, 20);
  const heroes = living(battle, 'player').length;
  const foes = living(battle, 'enemy').length;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillStyle = '#7fc4ea';
  ctx.fillText(`Heroes ${heroes}`, x, BOARD_Y + 74);
  ctx.fillStyle = '#ef9a8f';
  ctx.fillText(`Enemies ${foes}`, x + 130, BOARD_Y + 74);
  ctx.fillStyle = '#c9b18c';
  ctx.fillText(`Turn ${battle.turn}`, x + 270, BOARD_Y + 74);

  // Turn order strip
  drawPhaseChip(ctx, x, BOARD_Y + 92, '1 · YOUR PHASE', battle.phase === 'player', '#2e7fb8');
  drawPhaseChip(ctx, x + 224, BOARD_Y + 92, '2 · ENEMY PHASE', battle.phase === 'enemy', '#b83a2e');

  // Unit card / forecast
  const focus = focusUnit(game);
  if (battle.forecast) drawForecast(ctx, game, x, BOARD_Y + 140);
  else if (focus) drawUnitCard(ctx, game, focus, x, BOARD_Y + 140);
  else {
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = '#a68f68';
    wrapText(ctx, battle.map.brief, x, BOARD_Y + 156, PANEL_W, 20);
  }

  for (const b of panelButtons(game)) drawButton(ctx, b, game);

  // Battle log
  const logY = 592;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillStyle = '#c8952f';
  ctx.fillText('BATTLE LOG', x, logY);
  ctx.font = `14px ${FONT}`;
  battle.log.slice(0, 3).forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#f0e4c8' : '#a68f68';
    ctx.fillText(clip(ctx, line, PANEL_W), x, logY + 22 + i * 19);
  });
}

function drawPhaseChip(ctx, x, y, label, active, color) {
  ctx.fillStyle = active ? color : '#332619';
  roundRect(ctx, x, y, 216, 32, 8);
  ctx.fill();
  if (active) { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = active ? '#ffffff' : '#8a7554';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 108, y + 17);
  ctx.textAlign = 'left';
}

export function focusUnit(game) {
  const { battle } = game;
  if (battle.selected != null) return byId(battle, battle.selected);
  if (battle.hover) {
    return battle.units.find(u => !u.dead && u.x === battle.hover.x && u.y === battle.hover.y) || null;
  }
  return null;
}

function drawUnitCard(ctx, game, unit, x, y) {
  const { battle } = game;
  const cls = CLASSES[unit.cls];
  const colors = unit.side === 'player' ? PLAYER_COLORS : ENEMY_COLORS;
  ctx.fillStyle = '#2e2115';
  roundRect(ctx, x, y, PANEL_W, 196, 10);
  ctx.fill();
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = colors.main;
  ctx.fillRect(x, y, 8, 196);

  ctx.font = `bold 24px ${FONT}`;
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText(`${unit.name}  ·  ${cls.name}${unit.side === 'player' ? '  Lv ' + unit.level : ''}`, x + 20, y + 26);
  // HP bar
  ctx.fillStyle = '#171008';
  ctx.fillRect(x + 20, y + 44, PANEL_W - 40, 16);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#58c94e' : frac > 0.25 ? '#e8b93c' : '#e0483c';
  ctx.fillRect(x + 20, y + 44, (PANEL_W - 40) * frac, 16);
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, x + PANEL_W / 2, y + 52.5);
  ctx.textAlign = 'left';

  const ground = terrainAt(battle, unit.x, unit.y);
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def], ['SPD', unit.spd],
    ['MOV', unit.mov], ['RANGE', unit.range[0] === unit.range[1] ? unit.range[0] : `${unit.range[0]}–${unit.range[1]}`],
    ['CRIT', unit.crit + '%'],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 20 + (i % 3) * 140;
    const sy = y + 88 + Math.floor(i / 3) * 34;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = '#c8952f';
    ctx.fillText(label, sx, sy);
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillStyle = '#f6ecd4';
    ctx.fillText(String(value), sx + 58, sy);
  });
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = '#c9b18c';
  ctx.fillText(`Standing on ${ground.name}${ground.def ? ` (+${ground.def} DEF, ${ground.avo}% dodge)` : ''}${ground.heal ? `, mends ${ground.heal}/turn` : ''}`, x + 20, y + 158);
  ctx.fillStyle = '#a68f68';
  wrapText(ctx, cls.role, x + 20, y + 180, PANEL_W - 40, 18);
}

function drawForecast(ctx, game, x, y) {
  const f = game.battle.forecast;
  ctx.fillStyle = '#2e2115';
  roundRect(ctx, x, y, PANEL_W, 196, 10);
  ctx.fill();
  ctx.strokeStyle = '#e8b93c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = '#f3d9a4';
  ctx.fillText('DAMAGE FORECAST', x + 20, y + 24);

  forecastSide(ctx, x + 20, y + 52, f.attacker, f.mine, f.defender, '#7fc4ea');
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillStyle = '#c8952f';
  ctx.textAlign = 'center';
  ctx.fillText('⚔', x + PANEL_W / 2, y + 104);
  ctx.textAlign = 'left';
  if (f.counter) forecastSide(ctx, x + 20, y + 124, f.defender, f.counter, f.attacker, '#ef9a8f');
  else {
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = '#a68f68';
    ctx.fillText(f.mine.dmg >= f.defender.hp ? `${f.defender.name} falls — no counterattack.` : `${f.defender.name} cannot counter from there.`, x + 20, y + 140);
  }
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = '#c9b18c';
  ctx.fillText('Click the target again to strike · right-click to step back', x + 20, y + 178);
}

function forecastSide(ctx, x, y, unit, strike, foe, color) {
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(`${unit.name} (${unit.hp} HP)`, x, y);
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = '#f6ecd4';
  const ko = strike.dmg >= foe.hp ? '  ·  KO!' : '';
  ctx.fillText(`${strike.dmg} dmg · ${strike.hit}% hit · ${strike.crit}% crit${ko}`, x + 178, y);
}

function drawHintBar(ctx, game) {
  const { battle } = game;
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = '#a68f68';
  ctx.textAlign = 'left';
  const hint = game.screen !== 'battle' ? ''
    : battle.phase === 'enemy' ? 'The enemy is moving…'
    : battle.mode === 'move' ? 'Blue tiles: move range · red wash: strike range · click a blue tile to move, click the unit again to stay'
    : battle.mode === 'target' ? 'Click a highlighted foe to attack (forecast on the right) · Wait ends this unit · Undo takes the move back'
    : 'Click a hero to move them · Enter ends your turn · M mutes';
  ctx.fillText(hint, BOARD_X, VIEW_H - 34);
  ctx.textAlign = 'right';
  ctx.fillText('EMBERFALL TACTICS', VIEW_W - 24, VIEW_H - 34);
  ctx.textAlign = 'left';
}

function drawBanner(ctx, battle) {
  const b = battle.banner;
  const t = b.t;
  const slide = t < 0.25 ? t / 0.25 : t > 1.15 ? Math.max(0, (1.4 - t) / 0.25) : 1;
  const w = 640 * slide;
  const cx = BOARD_X + COLS * TILE / 2;
  ctx.globalAlpha = Math.min(1, slide + 0.2);
  ctx.fillStyle = 'rgba(23,16,10,0.88)';
  ctx.fillRect(cx - w / 2, 300, w, 92);
  ctx.fillStyle = b.color;
  ctx.fillRect(cx - w / 2, 300, w, 4);
  ctx.fillRect(cx - w / 2, 388, w, 4);
  if (slide > 0.7) {
    ctx.textAlign = 'center';
    ctx.font = `bold 42px ${FONT}`;
    ctx.fillStyle = '#f6ecd4';
    ctx.fillText(b.text, cx, 338);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = '#c9b18c';
    ctx.fillText(b.sub || '', cx, 368);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

// ----------------------------------------------------------------- screens
export function titleButtons(game) {
  const buttons = [];
  const diffs = Object.keys(DIFFICULTIES);
  diffs.forEach((d, i) => {
    buttons.push({ id: 'diff:' + d, label: DIFFICULTIES[d].name, x: 340 + i * 208, y: 452, w: 192, h: 48, active: game.difficulty === d });
  });
  buttons.push({ id: 'start', label: '▶  START BATTLE', x: 440, y: 524, w: 400, h: 60, primary: true, big: true });
  return buttons;
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(16,11,7,0.72)';
  ctx.fillRect(0, 59, VIEW_W, VIEW_H - 59);
  ctx.textAlign = 'center';
  ctx.font = `bold 84px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(40,20,5,0.9)';
  ctx.strokeText('EMBERFALL', VIEW_W / 2, 168);
  const grad = ctx.createLinearGradient(0, 120, 0, 200);
  grad.addColorStop(0, '#ffd76a');
  grad.addColorStop(0.55, '#f08c2e');
  grad.addColorStop(1, '#c2432b');
  ctx.fillStyle = grad;
  ctx.fillText('EMBERFALL', VIEW_W / 2, 168);
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText('T A C T I C S', VIEW_W / 2, 222);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = '#d8c49a';
  ctx.fillText('Five heroes. Three maps. One warband to rout — terrain, range and turn order decide it.', VIEW_W / 2, 262);

  // Campaign strip
  MAPS.forEach((map, i) => {
    const x = 250 + i * 270;
    ctx.fillStyle = 'rgba(46,33,21,0.92)';
    roundRect(ctx, x, 300, 254, 104, 10);
    ctx.fill();
    ctx.strokeStyle = '#c8952f';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillStyle = '#f3d9a4';
    ctx.fillText(map.name, x + 127, 330);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = '#c9b18c';
    wrapTextCentered(ctx, map.objective, x + 127, 358, 230, 18);
  });

  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = '#a68f68';
  ctx.fillText('DIFFICULTY', VIEW_W / 2, 434);
  for (const b of titleButtons(game)) drawButton(ctx, b, game);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = '#c9b18c';
  ctx.fillText('Click a hero → blue tiles move, red wash strikes → read the forecast → strike.', VIEW_W / 2, 626);
  ctx.fillText('Forest, hills, ruins and forts blunt damage. Archers cannot shoot adjacent foes.', VIEW_W / 2, 650);
  ctx.textAlign = 'left';
}

export function resultButtons(game) {
  const buttons = [];
  const won = game.battle.result === 'victory';
  if (won && game.battle.mapIndex < MAPS.length - 1) {
    buttons.push({ id: 'next', label: '▶  NEXT MAP', x: 440, y: 520, w: 400, h: 58, primary: true, big: true });
  } else if (won) {
    buttons.push({ id: 'again', label: '▶  PLAY AGAIN', x: 440, y: 520, w: 400, h: 58, primary: true, big: true });
  } else {
    buttons.push({ id: 'retry', label: '↻  RETRY MAP', x: 440, y: 520, w: 400, h: 58, primary: true, big: true });
  }
  buttons.push({ id: 'title', label: 'Title', x: 540, y: 592, w: 200, h: 42 });
  return buttons;
}

function drawResults(ctx, game) {
  const { battle } = game;
  const won = battle.result === 'victory';
  const campaignDone = won && battle.mapIndex === MAPS.length - 1;
  ctx.fillStyle = 'rgba(16,11,7,0.78)';
  ctx.fillRect(0, 59, VIEW_W, VIEW_H - 59);
  ctx.textAlign = 'center';
  ctx.font = `bold 76px ${FONT}`;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(40,20,5,0.9)';
  const headline = campaignDone ? 'EMBERFALL IS FREE' : won ? 'VICTORY' : 'DEFEAT';
  ctx.strokeText(headline, VIEW_W / 2, 176);
  ctx.fillStyle = won ? '#ffd76a' : '#ef9a8f';
  ctx.fillText(headline, VIEW_W / 2, 176);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = '#d8c49a';
  ctx.fillText(
    campaignDone ? 'Warchief Karg is routed and the ford, the ruins and the keep are yours.'
      : won ? `${battle.map.name} is yours. The warband falls back…`
      : 'Your heroes have fallen. The warband holds the field — this time.',
    VIEW_W / 2, 222);

  const s = battle.stats;
  const rows = [
    ['Turns taken', battle.turn],
    ['Enemies routed', s.kills],
    ['Heroes fallen', s.losses],
    ['Damage dealt', s.dealt],
    ['Damage taken', s.taken],
    ['HP mended', s.healed],
  ];
  const rank = !won ? '—' : s.losses === 0 && battle.turn <= 6 ? 'S' : s.losses === 0 ? 'A' : s.losses === 1 ? 'B' : 'C';
  ctx.fillStyle = 'rgba(46,33,21,0.94)';
  roundRect(ctx, 390, 258, 500, 232, 12);
  ctx.fill();
  ctx.strokeStyle = '#c8952f';
  ctx.lineWidth = 2;
  ctx.stroke();
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 32;
    ctx.textAlign = 'left';
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = '#c9b18c';
    ctx.fillText(label, 430, y);
    ctx.textAlign = 'right';
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillStyle = '#f6ecd4';
    ctx.fillText(String(value), 760, y);
  });
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = '#a68f68';
  ctx.fillText('RANK', 828, 320);
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillStyle = rank === 'S' ? '#ffd76a' : '#f6ecd4';
  ctx.fillText(rank, 828, 372);

  for (const b of resultButtons(game)) drawButton(ctx, b, game);
  ctx.textAlign = 'left';
}

// ------------------------------------------------------------------ helpers
export function drawButton(ctx, b, game) {
  const hover = game.hoverButton === b.id;
  ctx.fillStyle = b.primary ? (hover ? '#d9a83e' : '#c8952f') : b.active ? '#2e7fb8' : hover ? '#43301c' : '#332619';
  roundRect(ctx, b.x, b.y, b.w, b.h, 9);
  ctx.fill();
  ctx.strokeStyle = b.primary || b.active ? '#ffe9a8' : '#8a7554';
  ctx.lineWidth = b.primary || b.active ? 2 : 1.5;
  ctx.stroke();
  ctx.font = `bold ${b.big ? 24 : 17}px ${FONT}`;
  ctx.fillStyle = b.primary ? '#2a1c08' : '#f0e4c8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.textAlign = 'left';
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function wrapTextCentered(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, cx, cy);
      line = word;
      cy += lineH;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, cy);
}

function clip(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  while (text.length > 4 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
  return text + '…';
}
