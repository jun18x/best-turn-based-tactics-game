// main.js — boot: size the canvas to the window (letterboxed 1280x720),
// build the game, apply any ?shot= screenshot scene, and run the frame loop.

import { VIEW_W, VIEW_H } from './config.js';
import { createGame, tick } from './game.js';
import { draw } from './render.js';
import { attachInput, viewScale } from './input.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);

const game = createGame(seed);
applyShotScene(game, params.get('shot'));
attachInput(canvas, game);

// Test hook: the verification harness drives the real game through this.
window.__emberfall = game;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(game, dt);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const { scale, ox, oy } = viewScale(canvas);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#14100d';
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, VIEW_H);
  ctx.clip();
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
