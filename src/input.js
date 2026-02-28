// input.js — keyboard + gamepad input aggregator.
// Keyboard state is tracked here via events. Gamepad state is pulled from gamepad.js.
// isRotatingLeft() and isRotatingRight() are the single source of truth for all input.

import { initGamepad, gamepadRotatingLeft, gamepadRotatingRight } from './gamepad.js';

const keys = {
  rotateLeft:  false,
  rotateRight: false,
};

// Maps key codes to the action they control.
// Controls are inverted: left keys rotate clockwise, right keys counter-clockwise.
const KEY_MAP = {
  ArrowLeft:  'rotateRight',
  KeyF:       'rotateRight',
  ArrowRight: 'rotateLeft',
  KeyJ:       'rotateLeft',
};

function onKeyDown(event) {
  const action = KEY_MAP[event.code];
  if (action) {
    keys[action] = true;
    // Prevent arrow keys from scrolling the page.
    event.preventDefault();
  }
}

function onKeyUp(event) {
  const action = KEY_MAP[event.code];
  if (action) {
    keys[action] = false;
  }
}

export function initInput() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup',   onKeyUp);
  initGamepad();
}

// Merge keyboard and gamepad — either source can drive rotation.
export function isRotatingLeft()  { return keys.rotateLeft  || gamepadRotatingLeft();  }
export function isRotatingRight() { return keys.rotateRight || gamepadRotatingRight(); }
