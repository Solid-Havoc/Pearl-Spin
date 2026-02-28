// tube.js — tube section management and spawning. No rendering here.

import {
  TUBE_SECTION_COUNT,
  TUBE_SECTION_SPACING,
  TUBE_SPEED,
  COLLISION_DEPTH,
  TUBE_SPAWN_Z,
  HOLE_MIN_ARC,
  HOLE_MAX_ARC,
  TWO_PI,
} from './config.js';

// ─── Section factory ──────────────────────────────────────────────────────────

// Generates a single hole with a random start angle and a random arc size
// between HOLE_MIN_ARC and HOLE_MAX_ARC.
// end may exceed TWO_PI — collision.js handles wrap-around via normalizeAngle.
function generateHole() {
  const arc   = HOLE_MIN_ARC + Math.random() * (HOLE_MAX_ARC - HOLE_MIN_ARC);
  const start = Math.random() * TWO_PI;
  const end   = start + arc;
  return { start, end };
}

// Creates one tube section at the given z depth with one randomly placed hole.
export function createTubeSection(z) {
  return {
    z,
    holes: [ generateHole() ],
  };
}

// ─── Initial tube ─────────────────────────────────────────────────────────────

// Builds the starting array of sections evenly spaced along the z-axis.
// The nearest section is farthest from COLLISION_DEPTH so the player has
// a moment to react before the first ring arrives.
export function createInitialTube() {
  const sections = [];
  for (let i = 0; i < TUBE_SECTION_COUNT; i++) {
    // i=0 is the nearest section, i=TUBE_SECTION_COUNT-1 is deepest.
    const z = COLLISION_DEPTH + TUBE_SECTION_SPACING + i * TUBE_SECTION_SPACING;
    sections.push(createTubeSection(z));
  }
  return sections;
}

// ─── Per-frame update ─────────────────────────────────────────────────────────

// Advances all sections toward the player by TUBE_SPEED each frame.
// Does NOT remove sections — cullAndSpawnSections handles that separately
// so the game loop can check collisions before culling.
export function updateTube(sections) {
  for (const section of sections) {
    section.z -= TUBE_SPEED;
  }
}

// Removes any sections that have passed COLLISION_DEPTH and spawns a
// replacement at TUBE_SPAWN_Z to keep the tube continuous.
// Called AFTER checkCollision in the game loop.
// Returns the number of sections cleared — used by the game loop to track progress.
export function cullAndSpawnSections(sections) {
  let cleared = 0;
  for (let i = sections.length - 1; i >= 0; i--) {
    if (sections[i].z < COLLISION_DEPTH) {
      sections.splice(i, 1);
      sections.push(createTubeSection(TUBE_SPAWN_Z));
      cleared++;
    }
  }
  return cleared;
}
