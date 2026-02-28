// collision.js — angle normalization and collision detection. Pure logic, no rendering.

import { normalizeAngle } from './ball.js';
import { COLLISION_DEPTH } from './config.js';

// Returns true if ballAngle falls inside the hole's arc.
// Handles the wrap-around case where a hole crosses the 0/2π boundary.
//
// Example (wrap-around):
//   hole.start = 5.8, hole.end = 6.8 → normalizes to start=5.8, end=0.52
//   ball at angle 0.1 → 0.1 >= 5.8 is false, 0.1 <= 0.52 is true → collision
function angleInHole(ballAngle, hole) {
  const angle = normalizeAngle(ballAngle);
  const start = normalizeAngle(hole.start);
  const end   = normalizeAngle(hole.end);

  if (start <= end) {
    // Normal case: hole arc sits within one sweep of 0 → 2π.
    return angle >= start && angle <= end;
  } else {
    // Wrap-around case: hole crosses the 0/2π boundary.
    return angle >= start || angle <= end;
  }
}

// Returns true if the ball has fallen through a hole — triggers game over.
// Scans all sections that have reached COLLISION_DEPTH and checks every hole.
export function checkCollision(ballAngle, sections) {
  for (const section of sections) {
    if (section.z <= COLLISION_DEPTH) {
      for (const hole of section.holes) {
        if (angleInHole(ballAngle, hole)) {
          return true;
        }
      }
    }
  }
  return false;
}
