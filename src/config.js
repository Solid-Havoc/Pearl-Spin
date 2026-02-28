// config.js — all game constants live here, no magic numbers elsewhere

// ─── Canvas ───────────────────────────────────────────────────────────────────
export const CANVAS_WIDTH  = 800;
export const CANVAS_HEIGHT = 600;

// ─── Ball ─────────────────────────────────────────────────────────────────────
export const BALL_RADIUS        = 12;     // visual radius in pixels
export const BALL_INITIAL_ANGLE = Math.PI / 2;  // start at bottom of ring (6 o'clock)
export const ROTATION_SPEED     = 0.012;  // radians per frame added per keypress
export const ROTATION_DAMPING   = 0.85;   // friction multiplier applied each frame
export const MAX_ROTATION_SPEED = 0.08;   // clamp so ball doesn't spin uncontrollably

// ─── Tube ─────────────────────────────────────────────────────────────────────
export const TUBE_SECTION_COUNT   = 10;   // number of sections alive at once
export const TUBE_SECTION_SPACING = 60;   // z-distance between sections
export const TUBE_SPEED           = 1.5;  // z units sections advance per frame
export const COLLISION_DEPTH      = 12;   // z value at which collision is tested
export const TUBE_SPAWN_Z         = TUBE_SECTION_COUNT * TUBE_SECTION_SPACING;

// ─── Perspective projection ───────────────────────────────────────────────────
// projectedRadius = PERSPECTIVE_K / z
// Tune PERSPECTIVE_K so the nearest ring fills most of the canvas nicely.
export const PERSPECTIVE_K        = 2800;
export const ELLIPSE_FLATTEN_RATIO = 0.38; // y-radius = x-radius * this (cylinder tilt)

// ─── Holes ────────────────────────────────────────────────────────────────────
// Arc sizes in radians. A full circle is 2π ≈ 6.28.
// Start easy: large holes the player can slip through.
export const HOLE_MIN_ARC = Math.PI * 0.45;  // ~81°  minimum gap
export const HOLE_MAX_ARC = Math.PI * 0.70;  // ~126° maximum gap

// ─── Colors — realistic ocean palette ─────────────────────────────────────────
export const COLOR_BACKGROUND   = '#040e14';  // deep ocean (fallback for gradient)
export const COLOR_BALL_CORE    = '#faf5ea';  // warm pearl cream center
export const COLOR_BALL_GLOW    = 'rgba(255, 250, 235, 0.25)'; // soft warm halo
export const COLOR_BALL_MID     = '#e8dcc8';  // subtle champagne
export const COLOR_GAMEOVER_BG  = 'rgba(6, 24, 32, 0.82)';
export const COLOR_GAMEOVER_TEXT = '#d4e8f0';  // pale ocean blue-white
export const COLOR_GAMEOVER_SUB  = '#7ab0c8';  // muted blue

// Ocean depth gradient
export const OCEAN_TOP    = '#0c3550';  // lighter blue-green near surface
export const OCEAN_BOTTOM = '#040e14';  // near-black at depth

// Stone/brick palette for the tunnel (5 tones for per-brick variation)
export const STONE_COLORS = ['#8B7355', '#9B8565', '#A09078', '#7A6B50', '#B09A7A'];
export const MORTAR_COLOR = '#4A3F30';

// Caustic light
export const CAUSTIC_COLOR = 'rgba(140, 200, 220, 0.06)';

// ─── Math ─────────────────────────────────────────────────────────────────────
export const TWO_PI = Math.PI * 2;
