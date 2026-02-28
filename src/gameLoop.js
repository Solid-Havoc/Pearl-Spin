// gameLoop.js — requestAnimationFrame loop, game state, and restart logic.

import { initInput, isRotatingLeft, isRotatingRight } from './input.js';
import { pollGamepad, consumeStartPress, isGamepadConnected } from './gamepad.js';
import { createBall, updateBall }                     from './ball.js';
import { createInitialTube, updateTube, cullAndSpawnSections } from './tube.js';
import { checkCollision }                             from './collision.js';
import { initRenderer, render, renderTitle, resetParticles } from './renderer.js';

// ─── Module-level state ───────────────────────────────────────────────────────

let ctx;
let ball;
let sections;
let gameOver;
let ringsCleared;
let lastRingsCleared = 0;   // score carried to the title screen after each round
let animFrameId;

// ─── Title key listener ───────────────────────────────────────────────────────
// Any gameplay key starts a round from the title screen.

const PLAY_CODES = new Set([
  'Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'KeyF', 'KeyJ', 'KeyR',
]);

function onTitleKey(event) {
  if (PLAY_CODES.has(event.code)) {
    window.removeEventListener('keydown', onTitleKey);
    event.preventDefault();
    startRound();
  }
}

// ─── Game-over key listener ───────────────────────────────────────────────────

function onRestartKey(event) {
  if (event.code === 'KeyR') {
    window.removeEventListener('keydown', onRestartKey);
    goToTitle();
  }
}

// ─── Game over ────────────────────────────────────────────────────────────────

// Lightweight loop while the game over screen is showing.
// Keeps rAF alive so the gamepad can be polled for the Start button,
// and re-renders each frame so the underwater wildlife keeps animating.
function deadLoop() {
  pollGamepad();

  if (consumeStartPress()) {
    window.removeEventListener('keydown', onRestartKey);
    goToTitle();
    return;
  }

  render(ctx, { ball, sections, gameOver: true, ringsCleared,
                gamepadConnected: isGamepadConnected() });

  animFrameId = requestAnimationFrame(deadLoop);
}

function triggerGameOver() {
  gameOver         = true;
  lastRingsCleared = ringsCleared;   // save score before reset
  window.addEventListener('keydown', onRestartKey);
  animFrameId = requestAnimationFrame(deadLoop);
}

// ─── Title screen loop ────────────────────────────────────────────────────────

// Keeps rAF running on the title screen so the gamepad can be polled
// and the background wildlife keeps animating.
function titleLoop() {
  pollGamepad();

  if (consumeStartPress()) {
    window.removeEventListener('keydown', onTitleKey);
    startRound();
    return;
  }

  renderTitle(ctx, {
    gamepadConnected: isGamepadConnected(),
    lastRingsCleared,
  });

  animFrameId = requestAnimationFrame(titleLoop);
}

function goToTitle() {
  cancelAnimationFrame(animFrameId);
  sections = createInitialTube();   // fresh rings for the background
  resetParticles();
  window.addEventListener('keydown', onTitleKey);
  animFrameId = requestAnimationFrame(titleLoop);
}

// ─── Core loop ────────────────────────────────────────────────────────────────

function loop() {
  // 0. Poll the gamepad snapshot before reading any input this frame.
  pollGamepad();

  // 1. Read input state (keyboard OR gamepad, merged in input.js).
  const isLeft  = isRotatingLeft();
  const isRight = isRotatingRight();

  // 2. Update ball rotation.
  updateBall(ball, isLeft, isRight);

  // 3. Advance tube sections toward the player.
  updateTube(sections);

  // 4. Check for collision at the arrival ring.
  if (checkCollision(ball.angle, sections)) {
    triggerGameOver();
  }

  // 5. Remove sections that have passed and spawn replacements.
  //    Must happen AFTER collision check so arrived sections are still inspectable.
  //    Only count cleared rings while the game is still running.
  if (!gameOver) {
    ringsCleared += cullAndSpawnSections(sections);
  }

  // 6. Render the current frame.
  render(ctx, { ball, sections, gameOver, ringsCleared,
                gamepadConnected: isGamepadConnected() });

  // 7. Schedule next frame only if the game is still running.
  if (!gameOver) {
    animFrameId = requestAnimationFrame(loop);
  }
}

// ─── Init & round management ──────────────────────────────────────────────────

function resetState() {
  ball         = createBall();
  sections     = createInitialTube();
  gameOver     = false;
  ringsCleared = 0;
  resetParticles();
}

function startRound() {
  cancelAnimationFrame(animFrameId);
  resetState();
  animFrameId = requestAnimationFrame(loop);
}

export function startGameLoop(canvas) {
  ctx = initRenderer(canvas);
  initInput();
  // Initialize sections for the title screen background animation.
  sections = createInitialTube();
  resetParticles();
  // Show the title screen before any gameplay begins.
  window.addEventListener('keydown', onTitleKey);
  animFrameId = requestAnimationFrame(titleLoop);
}
