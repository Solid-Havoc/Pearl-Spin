// gamepad.js — Web Gamepad API handler for the 8BitDo Micro (and any standard gamepad).
// This module is the sole owner of navigator.getGamepads(). Nothing else touches it.
//
// The 8BitDo Micro in X mode uses the Standard Gamepad Mapping:
//   Button  4 = L shoulder       Button  5 = R shoulder
//   Button  9 = Start
//   Button 14 = D-pad Left       Button 15 = D-pad Right
//   Axis   6  = D-pad horizontal (some firmware: -1 = left, +1 = right)

// ─── Button / axis constants ──────────────────────────────────────────────────

const BTN_L          = 4;
const BTN_R          = 5;
const BTN_START      = 9;
const BTN_DPAD_LEFT  = 14;
const BTN_DPAD_RIGHT = 15;
const AXIS_DPAD_H    = 6;    // horizontal D-pad axis on some 8BitDo firmware
const AXIS_DEADZONE  = 0.3;  // ignore axis noise below this magnitude

// ─── Module state ─────────────────────────────────────────────────────────────

let gamepadIndex     = null;   // index of the active gamepad in navigator.getGamepads()
let prevStart        = false;  // Start button state from the previous frame
let startJustPressed = false;  // true for exactly one frame when Start is first pressed

// ─── Connection listeners ─────────────────────────────────────────────────────

export function initGamepad() {
  window.addEventListener('gamepadconnected', (e) => {
    gamepadIndex  = e.gamepad.index;
    prevStart     = false;
    startJustPressed = false;
    console.log(`Gamepad connected: "${e.gamepad.id}" on index ${gamepadIndex}`);
  });

  window.addEventListener('gamepaddisconnected', (e) => {
    if (e.gamepad.index === gamepadIndex) {
      console.log('Gamepad disconnected.');
      gamepadIndex     = null;
      prevStart        = false;
      startJustPressed = false;
    }
  });
}

// ─── Per-frame poll ───────────────────────────────────────────────────────────

// Must be called once at the TOP of every game loop frame, before reading input.
// Reads the latest gamepad snapshot and updates the "just pressed" flag for Start.
export function pollGamepad() {
  if (gamepadIndex === null) return;

  const gp = navigator.getGamepads()[gamepadIndex];
  if (!gp) return;

  const startNow   = gp.buttons[BTN_START]?.pressed ?? false;
  startJustPressed = startNow && !prevStart;
  prevStart        = startNow;
}

// ─── Input queries ────────────────────────────────────────────────────────────

// Returns a live gamepad snapshot, or null if none is connected.
function getGamepad() {
  if (gamepadIndex === null) return null;
  return navigator.getGamepads()[gamepadIndex] ?? null;
}

// True while D-pad Right (inverted), L shoulder, or right axis (inverted) is held.
export function gamepadRotatingLeft() {
  const gp = getGamepad();
  if (!gp) return false;
  const dpadRight = gp.buttons[BTN_DPAD_RIGHT]?.pressed ?? false;
  const lBtn      = gp.buttons[BTN_L]?.pressed           ?? false;
  const axisRight = (gp.axes[AXIS_DPAD_H] ?? 0) > AXIS_DEADZONE;
  return dpadRight || lBtn || axisRight;
}

// True while D-pad Left (inverted), R shoulder, or left axis (inverted) is held.
export function gamepadRotatingRight() {
  const gp = getGamepad();
  if (!gp) return false;
  const dpadLeft = gp.buttons[BTN_DPAD_LEFT]?.pressed  ?? false;
  const rBtn     = gp.buttons[BTN_R]?.pressed           ?? false;
  const axisLeft = (gp.axes[AXIS_DPAD_H] ?? 0) < -AXIS_DEADZONE;
  return dpadLeft || rBtn || axisLeft;
}

// Returns true once on the frame Start is first pressed, then resets.
// Used by the game loop to trigger a restart from the game over screen.
export function consumeStartPress() {
  if (!startJustPressed) return false;
  startJustPressed = false;
  return true;
}

// Whether a gamepad is currently connected and recognised.
export function isGamepadConnected() {
  return gamepadIndex !== null;
}
