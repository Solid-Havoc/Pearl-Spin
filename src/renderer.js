// renderer.js — all canvas drawing. Reads state only, never mutates it.
// Photorealistic underwater style: stone brick tunnel, natural ocean palette.

import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  BALL_RADIUS,
  COLLISION_DEPTH,
  TUBE_SPAWN_Z,
  PERSPECTIVE_K,
  ELLIPSE_FLATTEN_RATIO,
  COLOR_BACKGROUND,
  COLOR_BALL_CORE,
  COLOR_BALL_GLOW,
  COLOR_BALL_MID,
  COLOR_GAMEOVER_BG,
  COLOR_GAMEOVER_TEXT,
  COLOR_GAMEOVER_SUB,
  OCEAN_TOP,
  OCEAN_BOTTOM,
  STONE_COLORS,
  CAUSTIC_COLOR,
  TWO_PI,
} from './config.js';

import { normalizeAngle } from './ball.js';

// ─── Visual rendering constants ───────────────────────────────────────────────

// Brick tunnel
const BRICKS_PER_RING  = 28;
const MORTAR_GAP       = 0.018;  // radians between bricks
const RING_OPACITY_MIN = 0.08;

// Bubble trail
const BUBBLE_SPAWN_CHANCE = 0.45;
const BUBBLE_MIN_RADIUS   = 1.5;
const BUBBLE_MAX_RADIUS   = 4.5;
const BUBBLE_LIFETIME     = 52;

// Fog vignette
const FOG_INNER_STOP = 0.42;
const FOG_OPACITY    = 0.58;

// Coral
const CORAL_COUNT = 12;
const CORAL_PALETTES = [
  // Type 0: Branching — warm red-orange
  ['#b04828', '#c85838', '#d06848', '#a03820'],
  // Type 1: Sea fan — deep purple-pink
  ['#8a2858', '#a03468', '#b84078', '#782048'],
  // Type 2: Brain coral — olive-green-brown
  ['#6b7040', '#7a8050', '#8b9058', '#5a6030'],
  // Type 3: Tube sponge — warm yellow-orange-pink
  ['#c89038', '#d8a048', '#e8a858', '#c07830'],
];

// Fish (5 species)
const FISH_COUNT = 8;
const FISH_SPECIES = [
  { // Clownfish
    bodyH: 0.52, headBlunt: 0.72,
    back: '#d04810', belly: '#e86828', fin: '#b83808', tailC: '#c84010',
    pattern: 'bands',
  },
  { // Blue tang
    bodyH: 0.60, headBlunt: 0.65,
    back: '#1540a0', belly: '#2050c0', fin: '#1838b0', tailC: '#d8b830',
    pattern: 'solidAccent',
  },
  { // Angelfish
    bodyH: 0.82, headBlunt: 0.50,
    back: '#b0b8c8', belly: '#c8d0d8', fin: '#90a0b0', tailC: '#90a0b0',
    pattern: 'stripes',
  },
  { // Parrotfish
    bodyH: 0.50, headBlunt: 0.82,
    back: '#188868', belly: '#40b090', fin: '#107850', tailC: '#188868',
    pattern: 'gradient',
  },
  { // Butterflyfish
    bodyH: 0.72, headBlunt: 0.55,
    back: '#e0c020', belly: '#f0d838', fin: '#c8a810', tailC: '#c8a810',
    pattern: 'eyestripe',
  },
];

// Jellyfish
const JELLYFISH_COUNT  = 3;
const JELLYFISH_COLORS = [
  'rgba(220, 200, 210,', // translucent pink-white
  'rgba(190, 200, 220,', // translucent blue-white
  'rgba(210, 190, 220,', // translucent lavender
  'rgba(220, 210, 200,', // translucent warm white
];

// Caustics
const CAUSTIC_COUNT = 7;

// Particulate motes
const MOTE_COUNT = 35;

// Canvas center
const CX = CANVAS_WIDTH  / 2;
const CY = CANVAS_HEIGHT / 2;

// Approximate background color at tunnel center — used for bubble erosion painting.
const EROSION_COLOR = '#071c2c';

// ─── Bubble particle state ────────────────────────────────────────────────────

let bubbles = [];

export function resetParticles() {
  bubbles = [];
}

function spawnBubble(x, y) {
  bubbles.push({
    x:       x + (Math.random() - 0.5) * 10,
    y:       y + (Math.random() - 0.5) * 10,
    radius:  BUBBLE_MIN_RADIUS + Math.random() * (BUBBLE_MAX_RADIUS - BUBBLE_MIN_RADIUS),
    vx:      (Math.random() - 0.5) * 1.0,
    vy:      -(0.4 + Math.random() * 0.8),
    life:    BUBBLE_LIFETIME,
    maxLife: BUBBLE_LIFETIME,
  });
}

function updateBubbles(x, y) {
  if (Math.random() < BUBBLE_SPAWN_CHANCE) spawnBubble(x, y);
  for (const b of bubbles) {
    b.x += b.vx;
    b.y += b.vy;
    b.life--;
  }
  bubbles = bubbles.filter(b => b.life > 0);
}

function drawBubbles(ctx) {
  for (const b of bubbles) {
    const opacity = (b.life / b.maxLife) * 0.35;
    ctx.save();
    ctx.globalAlpha = opacity;
    // Transparent bubble with specular highlight
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(200, 220, 230, 0.6)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // Tiny specular dot
    ctx.beginPath();
    ctx.arc(b.x - b.radius * 0.3, b.y - b.radius * 0.3, b.radius * 0.25, 0, TWO_PI);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fill();
    ctx.restore();
  }
}

// ─── Caustics ─────────────────────────────────────────────────────────────────
// Slow-moving translucent light patches simulating sunlight through water.

let caustics = [];

function initCaustics() {
  for (let i = 0; i < CAUSTIC_COUNT; i++) {
    caustics.push({
      ox:    Math.random() * CANVAS_WIDTH,
      oy:    Math.random() * CANVAS_HEIGHT * 0.6,
      rx:    60 + Math.random() * 120,
      ry:    40 + Math.random() * 80,
      speed: 0.15 + Math.random() * 0.25,
      phase: Math.random() * TWO_PI,
    });
  }
}

function drawCaustics(ctx, t) {
  ctx.save();
  for (const c of caustics) {
    const x = c.ox + Math.sin(t * c.speed + c.phase) * 50;
    const y = c.oy + Math.cos(t * c.speed * 0.7 + c.phase) * 30;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, c.rx);
    grad.addColorStop(0, CAUSTIC_COLOR);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, c.rx, c.ry, t * 0.03 + c.phase, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
}

// ─── Particulate motes ────────────────────────────────────────────────────────
// Tiny floating specks — organic debris in the water column.

let motes = [];

function initMotes() {
  for (let i = 0; i < MOTE_COUNT; i++) {
    motes.push({
      x:  Math.random() * CANVAS_WIDTH,
      y:  Math.random() * CANVAS_HEIGHT,
      r:  0.5 + Math.random() * 1.2,
      vx: (Math.random() - 0.5) * 0.15,
      vy: -(0.05 + Math.random() * 0.15),
      opacity: 0.08 + Math.random() * 0.14,
    });
  }
}

function drawMotes(ctx, t) {
  for (const m of motes) {
    m.x += m.vx + Math.sin(t * 0.3 + m.y * 0.01) * 0.08;
    m.y += m.vy;
    // Wrap around
    if (m.y < -5) { m.y = CANVAS_HEIGHT + 5; m.x = Math.random() * CANVAS_WIDTH; }
    if (m.x < -5) m.x = CANVAS_WIDTH + 5;
    if (m.x > CANVAS_WIDTH + 5) m.x = -5;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TWO_PI);
    ctx.fillStyle = `rgba(180, 200, 210, ${m.opacity})`;
    ctx.fill();
  }
}

// ─── Coral ────────────────────────────────────────────────────────────────────
// 4 types: 0 = staghorn branches, 1 = sea fan, 2 = brain coral, 3 = tube sponge.

let corals = [];

function initCoral() {
  const spacing = CANVAS_WIDTH / CORAL_COUNT;
  for (let i = 0; i < CORAL_COUNT; i++) {
    const x    = spacing * i + spacing * (0.15 + Math.random() * 0.7);
    const type = Math.floor(Math.random() * 4);
    const pal  = CORAL_PALETTES[type];
    corals.push({
      x,
      height:    40 + Math.random() * 55,
      scale:     0.65 + Math.random() * 0.70,
      color:     pal[0],
      color2:    pal[1],
      highlight: pal[2],
      shadow:    pal[3],
      type,
      phase:     Math.random() * TWO_PI,
      swaySpeed: 0.30 + Math.random() * 0.35,
      // Branch data for type 0
      branches:  generateBranches(),
      // Tube sponge data for type 3
      tubes:     generateTubes(),
    });
  }
}

function generateBranches() {
  const branches = [];
  const count = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    branches.push({
      level: 0.25 + Math.random() * 0.65,
      angle: (Math.random() - 0.5) * 1.4,
      length: 0.25 + Math.random() * 0.20,
      curve: (Math.random() - 0.5) * 0.5,
    });
  }
  return branches;
}

function generateTubes() {
  const count = 2 + Math.floor(Math.random() * 2);
  const tubes = [];
  for (let i = 0; i < count; i++) {
    tubes.push({
      xOff: (Math.random() - 0.5) * 0.4,
      hFrac: 0.5 + Math.random() * 0.5,
      width: 0.10 + Math.random() * 0.08,
    });
  }
  return tubes;
}

// Type 0: Staghorn branching coral — organic curved branches.
function drawBranchingCoral(ctx, c) {
  const h = c.height * c.scale;
  ctx.lineCap = 'round';

  // Main trunk — slight bezier curve.
  ctx.strokeStyle = c.color;
  ctx.lineWidth   = 4 * c.scale;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(h * 0.05, -h * 0.5, 0, -h);
  ctx.stroke();

  // Sub-branches
  for (const b of c.branches) {
    const by = -h * b.level;
    const bLen = h * b.length;
    const endX = Math.sin(b.angle) * bLen;
    const endY = by - Math.cos(b.angle) * bLen;
    ctx.lineWidth = Math.max(1.5, 2.5 * c.scale);
    ctx.strokeStyle = c.color2;
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.quadraticCurveTo(endX * 0.5 + b.curve * bLen, (by + endY) * 0.5, endX, endY);
    ctx.stroke();
    // Bulbous tip
    ctx.beginPath();
    ctx.arc(endX, endY, 2.5 * c.scale, 0, TWO_PI);
    ctx.fillStyle = c.highlight;
    ctx.fill();
  }
}

// Type 1: Sea fan (gorgonian) — delicate radiating network.
function drawSeaFan(ctx, c) {
  const h = c.height * c.scale;
  ctx.lineCap = 'round';

  // Central stem
  ctx.strokeStyle = c.shadow;
  ctx.lineWidth   = 2.5 * c.scale;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -h * 0.3);
  ctx.stroke();

  // Fan of thin branches radiating from stem top
  const lineCount = 14;
  const spread    = Math.PI * 0.65;
  for (let i = 0; i < lineCount; i++) {
    const frac  = i / (lineCount - 1);
    const angle = -(Math.PI / 2) - spread / 2 + spread * frac;
    const len   = (h * 0.7) * (0.70 + Math.sin(frac * Math.PI) * 0.30);
    const endX  = Math.cos(angle) * len;
    const endY  = -h * 0.3 + Math.sin(angle) * len;
    ctx.lineWidth = (1.0 + Math.sin(frac * Math.PI) * 0.5) * c.scale;
    ctx.strokeStyle = i % 2 === 0 ? c.color : c.color2;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.3);
    ctx.quadraticCurveTo(endX * 0.4, -h * 0.3 + endY * 0.3, endX, endY);
    ctx.stroke();
  }

  // Cross-connections (thin horizontal links between branches)
  ctx.lineWidth   = 0.6 * c.scale;
  ctx.strokeStyle = c.highlight + '60';
  for (let row = 0; row < 3; row++) {
    const rowFrac = 0.3 + row * 0.25;
    const y = -h * 0.3 - h * 0.7 * rowFrac * 0.6;
    const halfW = h * 0.3 * (1 - rowFrac * 0.3);
    ctx.beginPath();
    ctx.moveTo(-halfW, y);
    ctx.lineTo(halfW, y);
    ctx.stroke();
  }
}

// Type 2: Brain coral — rounded dome with wavy ridged surface.
function drawBrainCoral(ctx, c) {
  const h = c.height * c.scale;
  const w = h * 0.75;

  // Dome body
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.35, w, h * 0.55, 0, 0, TWO_PI);
  const dGrad = ctx.createRadialGradient(0, -h * 0.4, 0, 0, -h * 0.35, w);
  dGrad.addColorStop(0, c.highlight);
  dGrad.addColorStop(1, c.shadow);
  ctx.fillStyle = dGrad;
  ctx.fill();

  // Wavy ridges
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.35, w, h * 0.55, 0, 0, TWO_PI);
  ctx.clip();
  ctx.lineWidth = 1.2 * c.scale;
  const ridgeCount = 9;
  for (let r = 0; r < ridgeCount; r++) {
    const ry = -h * 0.7 + (h * 0.7 / ridgeCount) * r;
    ctx.strokeStyle = r % 2 === 0 ? c.color2 + 'a0' : c.color + '80';
    ctx.beginPath();
    ctx.moveTo(-w * 1.1, ry);
    for (let px = -w * 1.1; px <= w * 1.1; px += 3) {
      ctx.lineTo(px, ry + Math.sin(px * 0.18 + r * 1.7) * 3.5);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Type 3: Tube sponge — cylindrical tubes with openings.
function drawTubeSponge(ctx, c) {
  const h = c.height * c.scale;

  for (const tube of c.tubes) {
    const tx = tube.xOff * h;
    const th = h * tube.hFrac;
    const tw = h * tube.width;

    // Tube body — two vertical sides + fill
    const bodyGrad = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0);
    bodyGrad.addColorStop(0, c.shadow);
    bodyGrad.addColorStop(0.5, c.color);
    bodyGrad.addColorStop(1, c.shadow);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(tx - tw, -th, tw * 2, th);

    // Horizontal texture bands
    ctx.strokeStyle = c.color2 + '50';
    ctx.lineWidth = 0.7;
    for (let band = 0; band < 4; band++) {
      const by = -th * (0.2 + band * 0.2);
      ctx.beginPath();
      ctx.moveTo(tx - tw, by);
      ctx.lineTo(tx + tw, by);
      ctx.stroke();
    }

    // Opening at top — dark interior ellipse
    ctx.beginPath();
    ctx.ellipse(tx, -th, tw, tw * 0.4, 0, 0, TWO_PI);
    ctx.fillStyle = '#1a0e08';
    ctx.fill();
    ctx.strokeStyle = c.highlight;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function drawCoral(ctx, t) {
  for (const c of corals) {
    const sway = Math.sin(t * c.swaySpeed + c.phase) * 0.035;
    ctx.save();
    ctx.translate(c.x, CANVAS_HEIGHT);
    ctx.rotate(sway);
    ctx.globalAlpha = 0.90;
    switch (c.type) {
      case 0: drawBranchingCoral(ctx, c); break;
      case 1: drawSeaFan(ctx, c);         break;
      case 2: drawBrainCoral(ctx, c);     break;
      case 3: drawTubeSponge(ctx, c);     break;
    }
    ctx.restore();
  }
}

// ─── Fish ─────────────────────────────────────────────────────────────────────
// 5 distinct species with realistic proportions and markings.

let fish = [];

function createFish(spreadAcrossScreen) {
  const goRight = Math.random() > 0.5;
  const rand = Math.random();
  const y = rand < 0.4
    ? 18  + Math.random() * CANVAS_HEIGHT * 0.22
    : rand < 0.75
      ? CANVAS_HEIGHT * 0.72 + Math.random() * CANVAS_HEIGHT * 0.22
      : CANVAS_HEIGHT * 0.25 + Math.random() * CANVAS_HEIGHT * 0.45;

  return {
    x:         spreadAcrossScreen ? Math.random() * CANVAS_WIDTH
                                  : (goRight ? -40 : CANVAS_WIDTH + 40),
    y,
    vx:        (0.40 + Math.random() * 1.0) * (goRight ? 1 : -1),
    size:      14 + Math.random() * 14,
    species:   Math.floor(Math.random() * FISH_SPECIES.length),
    tailPhase: Math.random() * TWO_PI,
  };
}

function initFish() {
  for (let i = 0; i < FISH_COUNT; i++) fish.push(createFish(true));
}

function updateFish() {
  for (let i = 0; i < fish.length; i++) {
    const f = fish[i];
    f.x += f.vx;
    if (f.vx > 0 && f.x > CANVAS_WIDTH + 45)  fish[i] = createFish(false);
    if (f.vx < 0 && f.x < -45)                  fish[i] = createFish(false);
  }
}

function drawRealisticFish(ctx, f, t) {
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.vx < 0) ctx.scale(-1, 1);
  ctx.globalAlpha = 0.88;

  const sp      = FISH_SPECIES[f.species];
  const s       = f.size;
  const bh      = s * sp.bodyH;
  const tailWag = Math.sin(t * 4.5 + f.tailPhase) * 0.25;
  const nose    = s * sp.headBlunt;

  // ── Tail ──
  ctx.save();
  ctx.rotate(tailWag);
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, 0);
  ctx.bezierCurveTo(-s * 0.85, -bh * 0.3, -s * 1.2, -bh * 0.55, -s * 1.15, -bh * 0.65);
  ctx.moveTo(-s * 0.55, 0);
  ctx.bezierCurveTo(-s * 0.85,  bh * 0.3, -s * 1.2,  bh * 0.55, -s * 1.15,  bh * 0.65);
  ctx.lineTo(-s * 0.55, 0);
  ctx.closePath();
  ctx.fillStyle = sp.tailC;
  ctx.fill();
  ctx.restore();

  // ── Body (bezier outline) ──
  ctx.beginPath();
  ctx.moveTo(nose, 0);
  // Upper contour
  ctx.bezierCurveTo(s * 0.5, -bh * 0.85, -s * 0.1, -bh * 0.95, -s * 0.55, -bh * 0.15);
  // Lower contour
  ctx.bezierCurveTo(-s * 0.1,  bh * 0.95,  s * 0.5,  bh * 0.85, nose, 0);
  ctx.closePath();

  // Gradient fill — darker back, lighter belly
  const bodyGrad = ctx.createLinearGradient(0, -bh, 0, bh * 0.8);
  bodyGrad.addColorStop(0, sp.back);
  bodyGrad.addColorStop(0.55, sp.belly);
  bodyGrad.addColorStop(1, sp.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = sp.back;
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // ── Species-specific markings (clipped to body) ──
  ctx.save();
  // Re-create body path for clipping
  ctx.beginPath();
  ctx.moveTo(nose, 0);
  ctx.bezierCurveTo(s * 0.5, -bh * 0.85, -s * 0.1, -bh * 0.95, -s * 0.55, -bh * 0.15);
  ctx.bezierCurveTo(-s * 0.1,  bh * 0.95,  s * 0.5,  bh * 0.85, nose, 0);
  ctx.closePath();
  ctx.clip();

  if (sp.pattern === 'bands') {
    // Clownfish: 3 white bands with thin black edges
    const bandPositions = [0.25, 0.55, 0.80];
    for (const bx of bandPositions) {
      const x = nose - (nose + s * 0.55) * bx;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x - s * 0.065, -bh, s * 0.13, bh * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(x - s * 0.04, -bh, s * 0.08, bh * 2);
    }
  } else if (sp.pattern === 'stripes') {
    // Angelfish: 3-4 dark vertical stripes
    for (let si = 0; si < 4; si++) {
      const x = nose * 0.8 - si * s * 0.28;
      ctx.fillStyle = 'rgba(20, 20, 30, 0.50)';
      ctx.fillRect(x - s * 0.03, -bh, s * 0.06, bh * 2);
    }
  } else if (sp.pattern === 'eyestripe') {
    // Butterflyfish: bold black bar through the eye area
    ctx.fillStyle = 'rgba(15, 15, 15, 0.70)';
    ctx.fillRect(s * 0.32, -bh, s * 0.12, bh * 2);
    // White accent band behind it
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(s * 0.18, -bh, s * 0.08, bh * 2);
  } else if (sp.pattern === 'solidAccent') {
    // Blue tang: yellow accent on tail end
    ctx.fillStyle = '#d8b830' + '40';
    ctx.fillRect(-s * 0.7, -bh, s * 0.35, bh * 2);
  }
  // gradient pattern: no extra markings needed

  ctx.restore();

  // ── Dorsal fin ──
  const finWave = Math.sin(t * 3.5 + f.tailPhase) * 0.08;
  ctx.beginPath();
  ctx.moveTo(s * 0.15, -bh * 0.80);
  ctx.quadraticCurveTo(s * -0.05 + finWave * s, -bh * 1.25, -s * 0.35, -bh * 0.65);
  ctx.lineTo(s * 0.15, -bh * 0.80);
  ctx.fillStyle = sp.fin + '70';
  ctx.fill();

  // ── Pectoral fin ──
  ctx.save();
  ctx.translate(s * 0.22, bh * 0.10);
  ctx.rotate(Math.sin(t * 3 + f.tailPhase) * 0.18);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.15, bh * 0.35, -s * 0.10, bh * 0.45);
  ctx.lineTo(0, 0);
  ctx.fillStyle = sp.fin + '50';
  ctx.fill();
  ctx.restore();

  // ── Scale hints (faint arcs along midline) ──
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 0.5;
  for (let sc = 0; sc < 5; sc++) {
    const sx = nose * 0.5 - sc * s * 0.18;
    ctx.beginPath();
    ctx.arc(sx, 0, s * 0.07, -0.8, 0.8);
    ctx.stroke();
  }

  // ── Lateral line ──
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(nose * 0.7, -bh * 0.05);
  ctx.lineTo(-s * 0.45, -bh * 0.05);
  ctx.stroke();

  // ── Eye ──
  const eyeX = s * 0.42;
  const eyeY = -bh * 0.12;
  const eyeR = s * 0.075;
  // Iris ring (gold-amber)
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR * 1.4, 0, TWO_PI);
  ctx.fillStyle = '#a08020';
  ctx.fill();
  // Pupil
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR, 0, TWO_PI);
  ctx.fillStyle = '#0a0a10';
  ctx.fill();
  // Specular highlight
  ctx.beginPath();
  ctx.arc(eyeX + eyeR * 0.35, eyeY - eyeR * 0.35, eyeR * 0.30, 0, TWO_PI);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

function drawFish(ctx, t) {
  for (const f of fish) drawRealisticFish(ctx, f, t);
}

// ─── Jellyfish ────────────────────────────────────────────────────────────────
// Translucent, organic jellyfish — no glow halos, visible internal structure.

let jellyfish = [];

function createJellyfish(startAtBottom) {
  const size          = 20 + Math.random() * 24;
  const tentacleCount = 5 + Math.floor(Math.random() * 4);
  const tentacles     = [];
  for (let i = 0; i < tentacleCount; i++) {
    tentacles.push({
      xFrac:  -0.80 + (1.60 / (tentacleCount - 1)) * i,
      length: (1.4 + Math.random() * 1.0) * size,
    });
  }
  // 4 oral arms (thicker, shorter, centered)
  const oralArms = [];
  for (let i = 0; i < 4; i++) {
    oralArms.push({
      xFrac:  -0.30 + (0.60 / 3) * i,
      length: (0.6 + Math.random() * 0.4) * size,
    });
  }

  const ox = 70 + Math.random() * (CANVAS_WIDTH - 140);
  const colorBase = JELLYFISH_COLORS[Math.floor(Math.random() * JELLYFISH_COLORS.length)];
  return {
    x: ox, ox,
    y:           startAtBottom ? CANVAS_HEIGHT + size * 3 : Math.random() * CANVAS_HEIGHT,
    vy:          -(0.12 + Math.random() * 0.20),
    wobbleSpeed: 0.35 + Math.random() * 0.40,
    wobble:      Math.random() * TWO_PI,
    size,
    colorBase,   // e.g. 'rgba(220, 200, 210,'
    tentacles,
    oralArms,
  };
}

function initJellyfish() {
  for (let i = 0; i < JELLYFISH_COUNT; i++) jellyfish.push(createJellyfish(false));
}

function updateJellyfish(t) {
  for (let i = 0; i < jellyfish.length; i++) {
    const j = jellyfish[i];
    j.y += j.vy;
    j.x  = j.ox + Math.sin(t * j.wobbleSpeed + j.wobble) * 28;
    if (j.y < -j.size * 4) jellyfish[i] = createJellyfish(true);
  }
}

function drawSingleJellyfish(ctx, j, t) {
  ctx.save();
  ctx.translate(j.x, j.y);

  const s  = j.size;
  const cb = j.colorBase; // 'rgba(R, G, B,'

  // ── Bell (bezier dome) — two translucent layers ──
  // Outer bell
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.bezierCurveTo(-s, -s * 0.9, -s * 0.3, -s * 1.3, 0, -s * 1.2);
  ctx.bezierCurveTo(s * 0.3, -s * 1.3, s, -s * 0.9, s, 0);
  ctx.closePath();
  ctx.fillStyle = cb + '0.18)';
  ctx.fill();
  ctx.strokeStyle = cb + '0.30)';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // Inner bell (smaller, slightly more opaque)
  ctx.beginPath();
  ctx.moveTo(-s * 0.7, -s * 0.05);
  ctx.bezierCurveTo(-s * 0.7, -s * 0.7, -s * 0.2, -s * 1.0, 0, -s * 0.95);
  ctx.bezierCurveTo(s * 0.2, -s * 1.0, s * 0.7, -s * 0.7, s * 0.7, -s * 0.05);
  ctx.closePath();
  ctx.fillStyle = cb + '0.12)';
  ctx.fill();

  // ── Radial canals (4 internal lines) ──
  ctx.strokeStyle = cb + '0.10)';
  ctx.lineWidth = 0.8;
  for (let c = 0; c < 4; c++) {
    const angle = -Math.PI / 2 + (c / 3) * Math.PI * 0.6 - Math.PI * 0.3;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.quadraticCurveTo(
      Math.cos(angle) * s * 0.4, -s * 0.6,
      Math.cos(angle) * s * 0.7, -s * 0.1
    );
    ctx.stroke();
  }

  // ── Oral arms (4 thicker, shorter wavy lines from bell center) ──
  ctx.lineWidth = 2.0;
  for (const arm of j.oralArms) {
    const startX = arm.xFrac * s;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    const segs = 5;
    for (let seg = 1; seg <= segs; seg++) {
      const progress = seg / segs;
      const ty = progress * arm.length * 0.6;
      const tx = startX + Math.sin(t * 1.5 + j.wobble + arm.xFrac * 3 + seg * 1.1) * s * 0.25;
      ctx.lineTo(tx, ty);
    }
    ctx.strokeStyle = cb + '0.18)';
    ctx.stroke();
  }

  // ── Tentacles (thin, translucent) ──
  ctx.lineWidth = 0.8;
  for (const tent of j.tentacles) {
    const startX = tent.xFrac * s;
    ctx.beginPath();
    ctx.moveTo(startX, 0);
    const segments = 8;
    for (let seg = 1; seg <= segments; seg++) {
      const progress = seg / segments;
      const ty = progress * tent.length;
      const tx = startX + Math.sin(t * 1.8 + j.wobble + tent.xFrac * 4 + seg * 0.9) * s * 0.42;
      ctx.lineTo(tx, ty);
    }
    ctx.strokeStyle = cb + '0.15)';
    ctx.stroke();
  }

  ctx.restore();
}

function drawJellyfish(ctx, t) {
  for (const j of jellyfish) drawSingleJellyfish(ctx, j, t);
}

// ─── Setup ────────────────────────────────────────────────────────────────────

export function initRenderer(canvas) {
  initCaustics();
  initMotes();
  initCoral();
  initFish();
  initJellyfish();
  return canvas.getContext('2d');
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clearCanvas(ctx) {
  // Ocean depth gradient — lighter at top, near-black at bottom.
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  grad.addColorStop(0, OCEAN_TOP);
  grad.addColorStop(1, OCEAN_BOTTOM);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function projectRing(z) {
  const rx = PERSPECTIVE_K / z;
  const ry = rx * ELLIPSE_FLATTEN_RATIO;
  return { rx, ry };
}

function angleToScreen(angle, rx, ry) {
  return {
    x: CX + Math.cos(angle) * rx,
    y: CY + Math.sin(angle) * ry,
  };
}

// Deterministic per-brick hash — stable across frames so bricks don't flicker.
function brickHash(i, z) {
  return ((i * 7919 + Math.floor(z) * 104729) & 0xFFFF) / 0xFFFF;
}

// ─── Brick Tunnel ─────────────────────────────────────────────────────────────

// Returns true if the given angle falls inside any hole (wrap-around safe).
function isAngleInHole(angle, holes) {
  const a = normalizeAngle(angle);
  for (const hole of holes) {
    const s = normalizeAngle(hole.start);
    const e = normalizeAngle(hole.end);
    if (s <= e) {
      if (a >= s && a <= e) return true;
    } else {
      if (a >= s || a <= e) return true;
    }
  }
  return false;
}

// Returns true if the angle is within `margin` radians of any hole boundary.
function isNearHoleEdge(angle, holes, margin) {
  const a = normalizeAngle(angle);
  for (const hole of holes) {
    const s = normalizeAngle(hole.start);
    const e = normalizeAngle(hole.end);
    const ds = Math.min(Math.abs(a - s), TWO_PI - Math.abs(a - s));
    const de = Math.min(Math.abs(a - e), TWO_PI - Math.abs(a - e));
    if (ds < margin || de < margin) return true;
  }
  return false;
}

function drawBubbleErosion(ctx, hole, rx, ry, wallThickness, sectionZ) {
  const scale = Math.max(0.3, COLLISION_DEPTH / sectionZ);
  const edges = [normalizeAngle(hole.start), normalizeAngle(hole.end)];

  for (const edgeAngle of edges) {
    for (let b = 0; b < 5; b++) {
      // Deterministic offsets using trig on fixed seeds.
      const da  = Math.sin(b * 2.3 + edgeAngle * 5.1) * 0.05;
      const dr  = Math.cos(b * 3.7 + edgeAngle * 7.3) * wallThickness * 0.55;
      const a   = edgeAngle + da;
      const er  = (1.8 + Math.abs(Math.sin(b * 1.7 + edgeAngle * 11)) * 2.8) * scale;
      const bx  = CX + Math.cos(a) * (rx + dr);
      const by  = CY + Math.sin(a) * (ry + dr * ELLIPSE_FLATTEN_RATIO);

      // Stone-colored bubble outline (bubble impression in the wall)
      ctx.beginPath();
      ctx.arc(bx, by, er, 0, TWO_PI);
      ctx.fillStyle = EROSION_COLOR;
      ctx.fill();
      // Faint ring around it — looks like a bubble imprint
      ctx.beginPath();
      ctx.arc(bx, by, er + 0.8, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(120, 105, 80, 0.25)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
}

function drawBrickRing(ctx, section) {
  const { rx, ry } = projectRing(section.z);

  // Depth fade
  const depthRange = TUBE_SPAWN_Z - COLLISION_DEPTH;
  const depthT     = Math.max(0, Math.min(1, (section.z - COLLISION_DEPTH) / depthRange));
  const opacity    = RING_OPACITY_MIN + (1 - RING_OPACITY_MIN) * (1 - depthT);

  // Wall thickness scales with perspective — thicker when close.
  const wallThickness = Math.max(3, 14 * (COLLISION_DEPTH / section.z));

  const brickArc  = TWO_PI / BRICKS_PER_RING;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.lineCap     = 'butt';

  for (let i = 0; i < BRICKS_PER_RING; i++) {
    const brickStart  = i * brickArc;
    const brickEnd    = brickStart + brickArc - MORTAR_GAP;
    const brickCenter = (brickStart + brickEnd) / 2;

    // Skip bricks whose center falls inside a hole.
    if (isAngleInHole(brickCenter, section.holes)) continue;

    // Bricks near hole edges: randomly skip some for irregular edge.
    if (isNearHoleEdge(brickCenter, section.holes, brickArc * 0.6)) {
      if (brickHash(i, section.z) > 0.55) continue;
    }

    // Deterministic stone color per brick.
    const colorIdx = Math.floor(brickHash(i, section.z) * STONE_COLORS.length);
    const baseColor = STONE_COLORS[colorIdx];

    // ── Draw the brick as a thick arc stroke ──
    ctx.lineWidth   = wallThickness;
    ctx.strokeStyle = baseColor;
    ctx.beginPath();
    ctx.ellipse(CX, CY, rx, ry, 0, brickStart, brickEnd);
    ctx.stroke();

    // ── Bevel highlight on outer edge — gives 3D depth ──
    ctx.lineWidth   = Math.max(0.8, wallThickness * 0.18);
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.12)';
    ctx.beginPath();
    ctx.ellipse(CX, CY,
      rx + wallThickness * 0.38,
      ry + wallThickness * 0.38 * ELLIPSE_FLATTEN_RATIO,
      0, brickStart + 0.005, brickEnd - 0.005);
    ctx.stroke();

    // ── Shadow on inner edge ──
    ctx.lineWidth   = Math.max(0.6, wallThickness * 0.14);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.beginPath();
    ctx.ellipse(CX, CY,
      rx - wallThickness * 0.38,
      ry - wallThickness * 0.38 * ELLIPSE_FLATTEN_RATIO,
      0, brickStart + 0.005, brickEnd - 0.005);
    ctx.stroke();
  }

  // ── Bubbly erosion at hole edges ──
  for (const hole of section.holes) {
    drawBubbleErosion(ctx, hole, rx, ry, wallThickness, section.z);
  }

  ctx.restore();
}

function drawTube(ctx, sections) {
  const sorted = [...sections].sort((a, b) => b.z - a.z);
  for (const section of sorted) drawBrickRing(ctx, section);
}

// ─── Fog vignette ─────────────────────────────────────────────────────────────

function drawFog(ctx) {
  const reach = Math.max(CANVAS_WIDTH, CANVAS_HEIGHT) * 0.78;
  const fog   = ctx.createRadialGradient(CX, CY, 0, CX, CY, reach);
  fog.addColorStop(0,              'rgba(0,0,0,0)');
  fog.addColorStop(FOG_INNER_STOP, 'rgba(0,0,0,0)');
  fog.addColorStop(1,              `rgba(6,22,38,${FOG_OPACITY})`);
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

// ─── Ball ─────────────────────────────────────────────────────────────────────

function drawBall(ctx, ball) {
  const { rx, ry } = projectRing(COLLISION_DEPTH);
  const { x, y }   = angleToScreen(ball.angle, rx, ry);

  // Bubble trail — updated and drawn before the ball so ball renders on top.
  updateBubbles(x, y);
  drawBubbles(ctx);

  // Soft warm glow (much subtler than old neon).
  const glowRadius = BALL_RADIUS * 2.5;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
  glow.addColorStop(0,   COLOR_BALL_GLOW);
  glow.addColorStop(1,   'rgba(0, 0, 0, 0)');
  ctx.beginPath();
  ctx.arc(x, y, glowRadius, 0, TWO_PI);
  ctx.fillStyle = glow;
  ctx.fill();

  // Pearl body — warm cream with depth shading.
  const core = ctx.createRadialGradient(x - 3, y - 3, 0, x, y, BALL_RADIUS);
  core.addColorStop(0,   '#fffff5');
  core.addColorStop(0.4, COLOR_BALL_CORE);
  core.addColorStop(1,   COLOR_BALL_MID);
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS, 0, TWO_PI);
  ctx.fillStyle = core;
  ctx.fill();

  // Subtle iridescent highlight — faint pink-blue shift, upper-left.
  const irid = ctx.createRadialGradient(x - 4, y - 4, 0, x - 2, y - 2, BALL_RADIUS * 0.6);
  irid.addColorStop(0, 'rgba(200, 180, 220, 0.10)');
  irid.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS, 0, TWO_PI);
  ctx.fillStyle = irid;
  ctx.fill();

  // Hard specular dot — classic pearl shine.
  ctx.beginPath();
  ctx.arc(x - BALL_RADIUS * 0.32, y - BALL_RADIUS * 0.32, 2, 0, TWO_PI);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.fill();
}

// ─── HUD ──────────────────────────────────────────────────────────────────────

function drawHUD(ctx, ringsCleared, gamepadConnected) {
  const PAD = 20;
  ctx.save();
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'top';
  ctx.font         = '14px sans-serif';
  ctx.fillStyle    = COLOR_GAMEOVER_SUB;
  ctx.fillText('RINGS', PAD, PAD);
  ctx.font         = 'bold 36px sans-serif';
  ctx.fillStyle    = COLOR_GAMEOVER_TEXT;
  ctx.fillText(ringsCleared, PAD, PAD + 18);

  if (gamepadConnected) {
    const dotX = CANVAS_WIDTH - PAD - 6;
    const dotY = PAD + 6;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 6, 0, TWO_PI);
    ctx.fillStyle = '#5aa88a';
    ctx.fill();
    ctx.font        = 'bold 12px sans-serif';
    ctx.textAlign   = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle   = '#5aa88a';
    ctx.fillText('GP', dotX - 10, PAD);
  }

  ctx.restore();
}

// ─── Game Over overlay ────────────────────────────────────────────────────────

function drawGameOver(ctx, ringsCleared, gamepadConnected) {
  ctx.fillStyle = COLOR_GAMEOVER_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  ctx.font      = 'bold 64px sans-serif';
  ctx.fillStyle = COLOR_GAMEOVER_TEXT;
  ctx.fillText('GAME OVER', CX, CY - 50);

  ctx.font      = '30px sans-serif';
  ctx.fillStyle = COLOR_GAMEOVER_SUB;
  ctx.fillText(`Rings cleared: ${ringsCleared}`, CX, CY + 10);

  ctx.font      = '22px sans-serif';
  ctx.fillStyle = COLOR_GAMEOVER_TEXT;
  ctx.fillText('Press R to continue', CX, CY + 55);

  if (gamepadConnected) {
    ctx.fillStyle = '#5aa88a';
    ctx.fillText('Press Start to continue', CX, CY + 88);
  }
}

// ─── Top-level render ─────────────────────────────────────────────────────────

// state = { ball, sections, gameOver, ringsCleared, gamepadConnected }
export function render(ctx, state) {
  const t = performance.now() / 1000;

  clearCanvas(ctx);

  // Atmosphere — behind everything.
  drawCaustics(ctx, t);
  drawMotes(ctx, t);

  // Background wildlife.
  drawCoral(ctx, t);
  updateJellyfish(t);
  drawJellyfish(ctx, t);
  updateFish();
  drawFish(ctx, t);

  // Brick tunnel.
  drawTube(ctx, state.sections);

  // Depth fog — after tunnel but before ball.
  drawFog(ctx);

  // Pearl + bubble trail.
  drawBall(ctx, state.ball);

  // UI overlay.
  if (state.gameOver) {
    drawGameOver(ctx, state.ringsCleared, state.gamepadConnected);
  } else {
    drawHUD(ctx, state.ringsCleared, state.gamepadConnected);
  }
}

// ─── Title screen ─────────────────────────────────────────────────────────────

// state = { gamepadConnected, lastRingsCleared }
export function renderTitle(ctx, { gamepadConnected, lastRingsCleared }) {
  const t = performance.now() / 1000;

  clearCanvas(ctx);

  drawCaustics(ctx, t);
  drawMotes(ctx, t);
  drawCoral(ctx, t);
  updateJellyfish(t);
  drawJellyfish(ctx, t);
  updateFish();
  drawFish(ctx, t);
  drawFog(ctx);

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  // Title
  ctx.font        = 'bold 82px sans-serif';
  ctx.fillStyle   = '#d4e8f0';
  ctx.shadowColor = 'rgba(80, 140, 180, 0.50)';
  ctx.shadowBlur  = 22;
  ctx.fillText('PEARL SPIN', CX, CY - 118);

  // Tagline
  ctx.shadowBlur  = 0;
  ctx.font        = '17px sans-serif';
  ctx.fillStyle   = 'rgba(160, 195, 210, 0.85)';
  ctx.fillText('Rotate the pearl to pass through each ring', CX, CY - 50);

  // Controls hint
  ctx.font      = '15px sans-serif';
  ctx.fillStyle = 'rgba(120, 160, 180, 0.65)';
  ctx.fillText('\u2190 F  rotate left          J \u2192  rotate right', CX, CY - 18);

  // Play prompt (pulses gently)
  const pulse     = 0.65 + 0.35 * Math.sin(t * 2.6);
  ctx.globalAlpha = pulse;
  ctx.font        = 'bold 22px sans-serif';
  ctx.fillStyle   = '#d4e8f0';
  ctx.shadowColor = 'rgba(80, 140, 180, 0.40)';
  ctx.shadowBlur  = 10;
  ctx.fillText('Press Space to play', CX, CY + 42);

  if (gamepadConnected) {
    ctx.fillStyle   = '#5aa88a';
    ctx.shadowColor = 'rgba(90, 168, 138, 0.40)';
    ctx.fillText('Press Start to play', CX, CY + 78);
  }

  // Last score
  ctx.globalAlpha = 0.85;
  ctx.shadowBlur  = 0;
  if (lastRingsCleared > 0) {
    const scoreY = gamepadConnected ? CY + 128 : CY + 100;
    ctx.font      = '16px sans-serif';
    ctx.fillStyle = 'rgba(140, 180, 150, 0.80)';
    ctx.fillText(`Last score: ${lastRingsCleared} rings`, CX, scoreY);
  }

  ctx.restore();
}
