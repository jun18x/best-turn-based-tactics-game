// input.js — mouse and keyboard: tile clicks, button hit-testing, hover for
// the forecast card, and shortcuts (Enter ends the turn, Esc steps back,
// M mutes). Coordinates are converted into the 1280x720 logical view.

import { VIEW_W, VIEW_H, TILE, BOARD_X, BOARD_Y, COLS, ROWS } from './config.js';
import { panelButtons, titleButtons, resultButtons } from './render.js';
import {
  clickTile, deselect, endPlayerTurn, undoMove, waitUnit,
  startCampaign, nextMap, retryMap, toTitle, toggleMute, updateHover,
} from './game.js';
import { createBattle } from './state.js';
import { sfx } from './audio.js';

export function viewScale(canvas) {
  const scale = Math.min(canvas.clientWidth / VIEW_W, canvas.clientHeight / VIEW_H);
  return {
    scale,
    ox: (canvas.clientWidth - VIEW_W * scale) / 2,
    oy: (canvas.clientHeight - VIEW_H * scale) / 2,
  };
}

function toView(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const { scale, ox, oy } = viewScale(canvas);
  return {
    x: (event.clientX - rect.left - ox) / scale,
    y: (event.clientY - rect.top - oy) / scale,
  };
}

function tileAt(point) {
  const x = Math.floor((point.x - BOARD_X) / TILE);
  const y = Math.floor((point.y - BOARD_Y) / TILE);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}

function buttonsFor(game) {
  if (game.screen === 'title') return titleButtons(game);
  if (game.screen === 'results') return resultButtons(game);
  return panelButtons(game);
}

export function pressButton(game, id) {
  if (id.startsWith('diff:')) {
    game.difficulty = id.slice(5);
    game.battle = createBattle(0, game.difficulty);
    sfx.select();
  } else if (id === 'start' || id === 'again') startCampaign(game);
  else if (id === 'next') nextMap(game);
  else if (id === 'retry') retryMap(game);
  else if (id === 'title') toTitle(game);
  else if (id === 'sound') toggleMute(game);
  else if (id === 'endturn') void endPlayerTurn(game);
  else if (id === 'wait') waitUnit(game);
  else if (id === 'undo') undoMove(game);
}

export function attachInput(canvas, game) {
  canvas.addEventListener('pointermove', event => {
    const point = toView(canvas, event);
    const tile = tileAt(point);
    if (tile) updateHover(game, tile.x, tile.y);
    else updateHover(game, null, null);
    const hit = buttonsFor(game).find(b =>
      point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    game.hoverButton = hit ? hit.id : null;
    canvas.style.cursor = hit || tile ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', event => {
    const point = toView(canvas, event);
    if (event.button === 2) { // right-click steps back
      if (game.battle.mode === 'target') undoMove(game);
      else deselect(game);
      return;
    }
    const hit = buttonsFor(game).find(b =>
      point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (hit) { pressButton(game, hit.id); return; }
    const tile = tileAt(point);
    if (tile) clickTile(game, tile.x, tile.y);
  });

  canvas.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      if (game.screen === 'title') startCampaign(game);
      else if (game.screen === 'battle') void endPlayerTurn(game);
      else if (game.screen === 'results') pressButton(game, resultButtons(game)[0].id);
    } else if (event.key === 'Escape') {
      if (game.battle.mode === 'target') undoMove(game);
      else deselect(game);
    } else if (event.key === 'm' || event.key === 'M') {
      toggleMute(game);
    } else if (event.key === ' ') {
      event.preventDefault();
      if (game.screen === 'battle' && game.battle.mode === 'target') waitUnit(game);
    }
  });
}
