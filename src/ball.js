// ball.js — ball state and update logic. No rendering here.

import {
  BALL_INITIAL_ANGLE,
  ROTATION_SPEED,
  ROTATION_DAMPING,
  MAX_ROTATION_SPEED,
  TWO_PI,
} from './config.js';

// Clamps a value between a min and max.
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Normalizes any angle to the range [0, 2π].
// Exported so collision.js can reuse the same implementation.
export function normalizeAngle(angle) {
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
}

// Returns a fresh ball at its starting position with no velocity.
export function createBall() {
  return {
    angle: BALL_INITIAL_ANGLE,  // radians — position on the ring
    speed: 0,                   // radians per frame — angular velocity
  };
}

// Updates ball state for one frame based on current input.
// Mutates ball in place; returns nothing.
export function updateBall(ball, isLeft, isRight) {
  // Apply input: left is counter-clockwise (negative), right is clockwise (positive).
  if (isLeft)  ball.speed -= ROTATION_SPEED;
  if (isRight) ball.speed += ROTATION_SPEED;

  // Friction: bleed off speed each frame so the ball glides to a stop on release.
  ball.speed *= ROTATION_DAMPING;

  // Clamp so the ball can't spin faster than MAX_ROTATION_SPEED in either direction.
  ball.speed = clamp(ball.speed, -MAX_ROTATION_SPEED, MAX_ROTATION_SPEED);

  // Advance position by current velocity.
  ball.angle += ball.speed;

  // Keep angle in [0, 2π] so collision math stays clean.
  ball.angle = normalizeAngle(ball.angle);
}

// Accessor used by other modules — keeps external code decoupled from the raw object shape.
export function getBallAngle(ball) {
  return ball.angle;
}
